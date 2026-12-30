export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function normalizeNumber(value) {
  return String(value || '').replace(/\D/g, '');
}

export function toUserJid(value) {
  const raw = String(value || '').trim();
  if (raw.endsWith('@s.whatsapp.net') || raw.endsWith('@lid')) return raw;
  const number = normalizeNumber(raw);
  if (!number) throw new Error(`Nomor tidak valid: ${value}`);
  return `${number}@s.whatsapp.net`;
}

export function isGroupJid(jid) {
  return String(jid || '').endsWith('@g.us');
}

export function assertJid(jid) {
  const raw = String(jid || '').trim();
  if (!/^[\w.-]+@(g\.us|s\.whatsapp\.net|lid|bot)$/.test(raw)) {
    throw new Error(`JID tidak valid: ${jid}`);
  }
  return raw;
}

export function numberFromJid(jid) {
  return normalizeNumber(String(jid || '').split('@')[0].split(':')[0]);
}

/** Nomor pengirim asli, menangani LID: utamakan participantPn/remoteJidAlt. */
export function senderNumber(msg) {
  const key = msg?.key || {};
  const candidates = [
    key.participantPn,
    key.participantAlt,
    key.participant,
    key.remoteJidAlt,
    key.remoteJid,
  ];
  for (const candidate of candidates) {
    if (candidate && String(candidate).endsWith('@s.whatsapp.net')) {
      return numberFromJid(candidate);
    }
  }
  return numberFromJid(key.participant || key.remoteJid || '');
}

export function unwrapMessage(message) {
  let current = message || {};
  for (let i = 0; i < 5; i += 1) {
    const inner =
      current.ephemeralMessage?.message ||
      current.viewOnceMessage?.message ||
      current.viewOnceMessageV2?.message ||
      current.documentWithCaptionMessage?.message;
    if (!inner) break;
    current = inner;
  }
  return current;
}

/** Ketukan tombol native-flow masuk sebagai interactiveResponseMessage. */
export function nativeFlowReplyText(m) {
  const params = m.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;
  if (!params) return '';
  try {
    const parsed = JSON.parse(params);
    return parsed.id || parsed.display_text || '';
  } catch { return ''; }
}

export function extractText(message) {
  const m = unwrapMessage(message);
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    // ID tombol didahulukan: label tampil bisa beda dari perintahnya
    // (mis. tombol "Matikan Auto-react" ber-ID ".muse react off").
    m.buttonsResponseMessage?.selectedButtonId ||
    m.buttonsResponseMessage?.selectedDisplayText ||
    m.listResponseMessage?.singleSelectReply?.selectedRowId ||
    m.listResponseMessage?.title ||
    m.templateButtonReplyMessage?.selectedId ||
    m.templateButtonReplyMessage?.selectedDisplayText ||
    nativeFlowReplyText(m) ||
    ''
  );
}

export function messageType(message) {
  const m = unwrapMessage(message);
  return Object.keys(m)[0] || 'unknown';
}

export function contextInfo(message) {
  const m = unwrapMessage(message);
  for (const value of Object.values(m)) {
    if (value && typeof value === 'object' && value.contextInfo) return value.contextInfo;
  }
  return {};
}

export function truncate(text, max = 4000) {
  const raw = String(text || '');
  return raw.length > max ? `${raw.slice(0, max)}…` : raw;
}

/**
 * Penanda pilihan di akhir jawaban AI: [PILIHAN: Label 1 | Label 2]
 * Gateway mengubahnya jadi tombol quick-reply WhatsApp (maks 3).
 * Ketukan tombol masuk lagi sebagai pesan teks berisi labelnya.
 */
export function parseChoices(text) {
  const raw = String(text || '');
  const match = raw.match(/\[PILIHAN:\s*([^\]]+)\]\s*$/i);
  if (!match) return { text: raw, choices: [] };
  const choices = match[1].split('|').map((c) => c.trim()).filter(Boolean).slice(0, 3);
  if (!choices.length) return { text: raw, choices: [] };
  return { text: raw.slice(0, match.index).trimEnd(), choices };
}

/**
 * Mention di teks jawaban AI ditulis @<angka>: nomor WA (628...) atau
 * ID LID peserta grup. Gateway mengubahnya jadi mention sungguhan
 * (mentionedJid) supaya tampil sebagai nama, bukan angka mentah.
 */
export function parseMentionTokens(text) {
  return [...String(text || '').matchAll(/@(\d{8,20})\b/g)].map((m) => m[1]);
}

/** Penanda reaksi di awal jawaban AI: [REACT: 🔥] -> react ke pesan pemicu. */
export function parseReact(text) {
  const raw = String(text || '');
  const match = raw.match(/^\s*\[REACT:\s*([^\]]{1,8})\]\s*/i);
  if (!match) return { text: raw, emoji: '' };
  return { text: raw.slice(match[0].length), emoji: match[1].trim() };
}

/** URL webhook aman: http/https publik saja, bukan localhost/IP privat. */
export function isSafeWebhookUrl(raw) {
  let url;
  try { url = new URL(String(raw || '')); } catch { return false; }
  if (!['http:', 'https:'].includes(url.protocol)) return false;
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host === '::1') return false;
  const m = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) || (a === 169 && b === 254)) return false;
  }
  return true;
}

/** Penanda kartu rich di awal jawaban AI: [KARTU: Judul] -> kartu native-flow. */
export function parseCard(text) {
  const raw = String(text || '');
  const match = raw.match(/^\s*\[KARTU:\s*([^\]]{1,60})\]\s*/i);
  if (!match) return { text: raw, title: '' };
  return { text: raw.slice(match[0].length), title: match[1].trim() };
}

/** Tombol native-flow format proto resmi Baileys (quick_reply/single_select). */
export function buildNativeFlowButtons(buttons) {
  return (buttons || []).slice(0, 3).map((b) => {
    if (Array.isArray(b.sections)) {
      return { name: 'single_select', buttonParamsJson: JSON.stringify({ title: String(b.text || 'Pilih'), sections: b.sections }) };
    }
    return { name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: String(b.text || ''), id: String(b.id || b.text || '') }) };
  });
}
