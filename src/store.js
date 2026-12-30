import fs from 'node:fs';
import path from 'node:path';

/**
 * State persisten sederhana: riwayat pesan per chat (terbatas) dan
 * pengaturan AI per grup. Ditulis atomik (tmp + rename) supaya restart
 * atau crash tidak merusak file.
 */
export class Store {
  constructor(file, { capPerChat = 300 } = {}) {
    this.file = file;
    this.capPerChat = capPerChat;
    this.data = { messages: {}, groups: {}, lidMap: {}, reminders: [] };
    this.saveTimer = null;
    if (fs.existsSync(file)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          this.data.messages = parsed.messages || {};
          this.data.groups = parsed.groups || {};
          this.data.lidMap = parsed.lidMap || {};
          this.data.reminders = parsed.reminders || [];
        }
      } catch {
        // File rusak: mulai bersih, jangan timpa diam-diam tanpa jejak.
        fs.renameSync(file, `${file}.broken-${Date.now()}`);
      }
    }
  }

  save() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data));
      fs.renameSync(tmp, this.file);
    }, 150);
  }

  learnLid(participant, number) {
    if (!participant || !String(participant).endsWith('@lid') || !number) return;
    if (this.data.lidMap[participant] === number) return;
    this.data.lidMap[participant] = number;
    this.save();
  }

  numberForLid(participant) {
    return this.data.lidMap[participant] || '';
  }

  addMessage(record) {
    const list = this.data.messages[record.jid] || [];
    if (list.some((item) => item.id === record.id)) return record;
    list.push(record);
    this.data.messages[record.jid] = list.slice(-this.capPerChat);
    this.save();
    return record;
  }

  messages(jid, limit = 50) {
    const list = this.data.messages[jid] || [];
    return list.slice(-Math.max(1, Math.min(limit, this.capPerChat)));
  }

  findMessage(jid, messageId) {
    return (this.data.messages[jid] || []).find((item) => item.id === messageId) || null;
  }

  search(query, limit = 50) {
    const needle = String(query || '').toLowerCase();
    if (!needle) return [];
    const results = [];
    for (const list of Object.values(this.data.messages)) {
      for (const item of list) {
        if (String(item.text || '').toLowerCase().includes(needle)) results.push(item);
      }
    }
    return results
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
      .slice(0, Math.max(1, Math.min(limit, 200)));
  }

  searchInChat(jid, query, limit = 5) {
    const needle = String(query || '').toLowerCase();
    if (!needle) return [];
    return (this.data.messages[jid] || [])
      .filter((item) => String(item.text || '').toLowerCase().includes(needle))
      .slice(-Math.max(1, Math.min(limit, 20)))
      .reverse();
  }

  addReminder(reminder) {
    this.data.reminders.push(reminder);
    this.save();
    return reminder;
  }

  dueReminders(now = Date.now()) {
    return this.data.reminders.filter((r) => r.at <= now);
  }

  removeReminder(id) {
    this.data.reminders = this.data.reminders.filter((r) => r.id !== id);
    this.save();
  }

  setGroupSetting(jid, patch) {
    this.data.groups[jid] = { ...this.groupSettings(jid), ...patch, updatedAt: Date.now() };
    this.save();
    return this.data.groups[jid];
  }

  setGroupWelcome(jid, welcome) {
    this.data.groups[jid] = { ...this.groupSettings(jid), welcome: Boolean(welcome), updatedAt: Date.now() };
    this.save();
    return this.data.groups[jid];
  }

  setGroupNgobrol(jid, ngobrol) {
    this.data.groups[jid] = { ...this.groupSettings(jid), ngobrol, updatedAt: Date.now() };
    this.save();
    return this.data.groups[jid];
  }

  groupSettings(jid) {
    const settings = this.data.groups[jid] || { aiEnabled: false };
    // Grup yang sudah ON sebelum mode ada: anggap mode selalu (tanpa command).
    return { mode: 'always', ...settings };
  }

  setGroupAi(jid, aiEnabled, mode) {
    this.data.groups[jid] = {
      ...this.groupSettings(jid),
      aiEnabled: Boolean(aiEnabled),
      ...(mode ? { mode: { selalu: 'always', panggil: 'trigger' }[mode] || (['always','trigger'].includes(mode) ? mode : 'always') } : {}),
      updatedAt: Date.now(),
    };
    this.save();
    return this.data.groups[jid];
  }
}
