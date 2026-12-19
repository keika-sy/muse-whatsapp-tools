const jidProp = { type: 'string', description: 'JID grup (…@g.us) atau pengguna (…@s.whatsapp.net)' };
const groupJidProp = { type: 'string', description: 'JID grup (…@g.us)' };

function tool(name, description, properties, required, run) {
  return {
    name,
    description,
    inputSchema: { type: 'object', properties, required, additionalProperties: false },
    run,
  };
}

const enc = encodeURIComponent;

/** Definisi MCP tools: permukaan kendali Muse atas akun WhatsApp terpairing. */
export const TOOLS = [
  tool('wa_status', 'Status koneksi WhatsApp, akun terpairing, dan konfigurasi AI diskusi.', {}, [],
    (api) => api('GET', '/status')),
  tool('wa_list_groups', 'Daftar semua grup yang diikuti akun terpairing, termasuk status AI per grup.', {}, [],
    (api) => api('GET', '/groups')),
  tool('wa_group_info', 'Detail grup: subjek, deskripsi, owner, dan daftar peserta/admin.',
    { jid: groupJidProp }, ['jid'],
    (api, args) => api('GET', `/groups/${enc(args.jid)}`)),
  tool('wa_get_messages', 'Riwayat pesan terakhir yang terekam di satu chat/grup.',
    { jid: jidProp, limit: { type: 'number', description: 'Maksimal pesan (default 50)' } }, ['jid'],
    (api, args) => api('GET', `/messages?jid=${enc(args.jid)}&limit=${args.limit || 50}`)),
  tool('wa_search_messages', 'Cari teks di semua riwayat pesan terekam.',
    { query: { type: 'string' }, limit: { type: 'number' } }, ['query'],
    (api, args) => api('GET', `/messages/search?q=${enc(args.query)}&limit=${args.limit || 50}`)),
  tool('wa_send_text', 'Kirim pesan teks ke grup/pengguna. Bisa mention dan quote (quotedId).',
    {
      jid: jidProp,
      text: { type: 'string' },
      mentions: { type: 'array', items: { type: 'string' }, description: 'Nomor/JID yang di-mention' },
      quotedId: { type: 'string', description: 'ID pesan yang dibalas (quote)' },
    }, ['jid', 'text'],
    (api, args) => api('POST', '/send', args)),
  tool('wa_send_media', 'Kirim media dari URL http(s) atau base64 berkas lokal: image, video, audio, atau document.',
    {
      jid: jidProp,
      type: { type: 'string', enum: ['image', 'video', 'audio', 'document'] },
      url: { type: 'string' },
      base64: { type: 'string', description: 'Isi berkas base64 (maks 16 MB), alternatif url' },
      caption: { type: 'string' },
      fileName: { type: 'string' },
      mimetype: { type: 'string' },
      ptt: { type: 'boolean', description: 'Audio sebagai voice note' },
    }, ['jid', 'type'],
    (api, args) => api('POST', '/send-media', args)),
  tool('wa_send_buttons', 'Kirim pesan dengan tombol quick-reply (maks 3 pilihan). Ketukan tombol masuk lagi sebagai pesan teks berisi labelnya — cocok untuk persetujuan/pilihan owner.',
    {
      jid: jidProp,
      text: { type: 'string' },
      choices: { type: 'array', items: { type: 'string' }, description: 'Label tombol, maks 3, singkat' },
      footer: { type: 'string' },
      quotedId: { type: 'string' },
    }, ['jid', 'text', 'choices'],
    (api, args) => api('POST', '/send-buttons', args)),
  tool('wa_send_poll', 'Kirim polling native WhatsApp (minimal 2 pilihan, selectableCount default 1).',
    {
      jid: jidProp,
      name: { type: 'string', description: 'Pertanyaan polling' },
      values: { type: 'array', items: { type: 'string' }, description: 'Pilihan polling, minimal 2' },
      selectableCount: { type: 'number' },
      quotedId: { type: 'string' },
    }, ['jid', 'name', 'values'],
    (api, args) => api('POST', '/send-poll', args)),
  tool('wa_send_poll', 'Kirim polling grup (judul + 2-12 pilihan).',
    {
      jid: jidProp,
      name: { type: 'string' },
      values: { type: 'array', items: { type: 'string' } },
      selectableCount: { type: 'number' },
    }, ['jid', 'name', 'values'],
    (api, args) => api('POST', '/send-poll', args)),
  tool('wa_broadcast', 'Kirim teks yang sama ke banyak grup/chat berurutan dengan jeda. Butuh confirm: true.',
    {
      jids: { type: 'array', items: { type: 'string' } },
      text: { type: 'string' },
      delayMs: { type: 'number', description: 'Jeda antar kiriman (default 1500)' },
      confirm: { type: 'boolean' },
    }, ['jids', 'text', 'confirm'],
    (api, args) => api('POST', '/broadcast', args)),
  tool('wa_react', 'Beri reaksi emoji ke pesan. Emoji kosong menghapus reaksi.',
    { jid: jidProp, messageId: { type: 'string' }, emoji: { type: 'string' } }, ['jid', 'messageId', 'emoji'],
    (api, args) => api('POST', '/react', args)),
  tool('wa_delete_message', 'Hapus pesan (untuk semua orang bila diizinkan WhatsApp).',
    { jid: jidProp, messageId: { type: 'string' } }, ['jid', 'messageId'],
    (api, args) => api('POST', '/delete', args)),
  tool('wa_edit_message', 'Edit pesan teks yang dikirim akun terpairing.',
    { jid: jidProp, messageId: { type: 'string' }, text: { type: 'string' } }, ['jid', 'messageId', 'text'],
    (api, args) => api('POST', '/edit', args)),
  tool('wa_mark_read', 'Tandai pesan sebagai dibaca.',
    { jid: jidProp, messageId: { type: 'string' } }, ['jid', 'messageId'],
    (api, args) => api('POST', '/read', args)),
  tool('wa_presence', 'Kirim presence: composing, paused, recording, available, unavailable.',
    { jid: jidProp, type: { type: 'string' } }, ['jid'],
    (api, args) => api('POST', '/presence', args)),
  tool('wa_group_participants', 'Kelola peserta grup: add, remove, promote, demote.',
    {
      jid: groupJidProp,
      participants: { type: 'array', items: { type: 'string' }, description: 'Nomor telepon atau JID' },
      action: { type: 'string', enum: ['add', 'remove', 'promote', 'demote'] },
    }, ['jid', 'participants', 'action'],
    (api, args) => api('POST', `/groups/${enc(args.jid)}/participants`, args)),
  tool('wa_group_update', 'Ubah subjek/deskripsi grup, setting grup, atau nyala-matikan AI diskusi grup.',
    {
      jid: groupJidProp,
      subject: { type: 'string' },
      description: { type: 'string' },
      setting: { type: 'string', enum: ['announcement', 'not_announcement', 'locked', 'unlocked'] },
      aiEnabled: { type: 'boolean' },
      aiMode: { type: 'string', enum: ['always', 'trigger'], description: 'always = balas pesan biasa tanpa command; trigger = hanya mention/quote/.muse' },
    }, ['jid'],
    async (api, args) => {
      const results = {};
      if (args.subject !== undefined) results.subject = await api('POST', `/groups/${enc(args.jid)}/subject`, { subject: args.subject });
      if (args.description !== undefined) results.description = await api('POST', `/groups/${enc(args.jid)}/description`, { description: args.description });
      if (args.setting !== undefined) results.setting = await api('POST', `/groups/${enc(args.jid)}/settings`, { setting: args.setting });
      if (args.aiEnabled !== undefined) results.ai = await api('POST', `/groups/${enc(args.jid)}/ai`, { enabled: args.aiEnabled, mode: args.aiMode });
      if (!Object.keys(results).length) throw new Error('Tidak ada perubahan yang diminta');
      return results;
    }),
  tool('wa_group_invite', 'Ambil link undangan grup, atau reset (revoke: true).',
    { jid: groupJidProp, revoke: { type: 'boolean' } }, ['jid'],
    (api, args) => (args.revoke
      ? api('POST', `/groups/${enc(args.jid)}/invite/revoke`, {})
      : api('GET', `/groups/${enc(args.jid)}/invite`))),
  tool('wa_create_group', 'Buat grup baru dengan peserta awal.',
    { subject: { type: 'string' }, participants: { type: 'array', items: { type: 'string' } } }, ['subject'],
    (api, args) => api('POST', '/groups', args)),
  tool('wa_join_group', 'Gabung grup lewat link/kode undangan.',
    { invite: { type: 'string' } }, ['invite'],
    (api, args) => api('POST', '/groups/join', args)),
  tool('wa_leave_group', 'Keluar dari grup.',
    { jid: groupJidProp }, ['jid'],
    (api, args) => api('POST', `/groups/${enc(args.jid)}/leave`, {})),
  tool('wa_check_number', 'Cek apakah nomor terdaftar di WhatsApp.',
    { number: { type: 'string' } }, ['number'],
    (api, args) => api('POST', '/check-number', args)),
];

export function listTools() {
  return TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));
}

export async function callTool(name, args, api) {
  const found = TOOLS.find((item) => item.name === name);
  if (!found) throw new Error(`Tool tidak dikenal: ${name}`);
  return found.run(api, args || {});
}
