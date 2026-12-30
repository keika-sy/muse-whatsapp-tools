const PREFIX = /^[.!](?:muse|keya)\b\s*/i;
const RESERVED = new Set(['on', 'off', 'status', 'help', 'groups', 'ai', 'selalu', 'panggil', 'always', 'trigger', 'ringkas', 'cari', 'welcome', 'ngobrol', 'stop', 'tes-akses', 'poll', 'ingetin', 'persona', 'ingat', 'fakta', 'lupa', 'moderasi', 'ringkas-harian', 'statistik', 'export', 'plugin', 'webhook', 'ngobrol-harian', 'level', 'kuis', 'pin', 'jadwal', 'slowmode', 'goodbye', 'react']);

/**
 * Perintah kendali di dalam WhatsApp: .muse on/off/status/help/groups
 * dan .muse ai <pertanyaan> (paksa tanya, owner saja).
 * Selain kata cadangan itu, .muse <teks> dianggap pertanyaan diskusi.
 */
export function parseCommand(text) {
  const raw = String(text || '').trim();
  if (!PREFIX.test(raw)) return null;
  const rest = raw.replace(PREFIX, '').trim();
  if (!rest) return { name: 'help', arg: '' };
  const [first, ...tail] = rest.split(/\s+/);
  const word = first.toLowerCase();
  if (RESERVED.has(word)) return { name: word, arg: tail.join(' ').trim() };
  return { name: 'ask', arg: rest };
}

/**
 * Kapan AI ikut diskusi grup:
 * - prefix .muse <pertanyaan> (selalu, kalau AI grup menyala)
 * - bot di-mention
 * - pesan membalas (quote) pesan bot
 * Grup yang AI-nya mati tidak pernah dibalas otomatis.
 */
export function detectAiTrigger({ text, mentionedJids = [], botJids = [], quotedParticipant = '', aiEnabled = false, mode = 'always', senderNumber = '', ignoreNumbers = [], ownNames = [], otherAiNames = [], isOwner = false, ngobrolActive = false, quotedNumber = '' }) {
  const command = parseCommand(text);
  if (command?.name === 'ask') {
    return { trigger: aiEnabled, via: 'prefix', prompt: command.arg };
  }
  if (!aiEnabled) return { trigger: false, via: null, prompt: '' };

  // Anti-dobel sesama AI: sapaan nama menentukan giliran, dan pesan dari
  // akun AI lain tidak dibalas otomatis (kecuali menyapa nama kita atau
  // owner yang bicara). Tanpa ini dua AI mode-selalu saling membalas
  // tanpa henti (terbukti di Gudang Toko, 19 Des 2026).
  const plainText = String(text || '');
  const named = (names) => names.some((name) =>
    new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(plainText));
  const botSetEarly = new Set(botJids.filter(Boolean));
  const mentionedEarly = mentionedJids.some((jid) => botSetEarly.has(jid));
  // Tag mention sungguhan = sapaan, walau nama kita tidak tertulis.
  const ownNamed = named(ownNames) || mentionedEarly;
  // Manusia me-quote pesan AI lain: itu ditujukan ke AI itu, bukan kita —
  // berlaku juga untuk owner dan sesi ngobrol (insiden "Lu git pull dulu"
  // yang dikutip dari Qandy tapi Keya ikut menjawab, 19 Des 2026).
  if (quotedNumber && ignoreNumbers.includes(quotedNumber) && !ownNamed) {
    return { trigger: false, via: null, prompt: '' };
  }
  // Sesi ngobrol yang disengaja owner: AI lain memang lawan diskusi,
  // anti-dobel dilonggarkan (tempo dan batas giliran diatur gateway).
  if (ngobrolActive) {
    // Manusia menyapa AI lain saja: itu bukan giliran kita, sesi atau bukan.
    if (!ignoreNumbers.includes(senderNumber) && named(otherAiNames) && !ownNamed) {
      return { trigger: false, via: null, prompt: '' };
    }
    const plain = String(text || '').trim();
    if (plain && !/^[.!/#]\S/.test(plain)) {
      return { trigger: true, via: 'ngobrol', prompt: plain };
    }
    return { trigger: false, via: null, prompt: '' };
  }
  if (!isOwner && named(otherAiNames) && !ownNamed) {
    return { trigger: false, via: null, prompt: '' };
  }
  if (!isOwner && ignoreNumbers.includes(senderNumber) && !ownNamed) {
    return { trigger: false, via: null, prompt: '' };
  }

  const botSet = new Set(botJids.filter(Boolean));
  const mentioned = mentionedJids.some((jid) => botSet.has(jid));
  const quoted = quotedParticipant && botSet.has(quotedParticipant);
  if (!mentioned && !quoted) {
    // Mode selalu (bawaan saat .muse on): pesan biasa tanpa command pun
    // dibalas, seperti ngobrol langsung. Command bot lain (.menu, !ping,
    // /start, #tag) dilewati supaya tidak ikut campur urusan bot lain.
    const plain = String(text || '').trim();
    if (mode === 'always' && plain && !/^[.!/#]\S/.test(plain)) {
      return { trigger: true, via: 'always', prompt: plain };
    }
    return { trigger: false, via: null, prompt: '' };
  }

  let prompt = String(text || '').trim();
  for (const jid of botJids) {
    const number = String(jid || '').split('@')[0].split(':')[0];
    if (number) prompt = prompt.replaceAll(`@${number}`, '').trim();
  }
  return { trigger: true, via: mentioned ? 'mention' : 'reply', prompt: prompt || 'Halo, ada yang bisa dibantu?' };
}
