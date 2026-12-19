#!/usr/bin/env node
import { createApiClient } from './client.js';

const HELP = `muse-wa — kendali WhatsApp terpairing dari terminal

  muse-wa status
  muse-wa groups
  muse-wa info <groupJid>
  muse-wa messages <jid> [limit]
  muse-wa search <kata...>
  muse-wa send <jid> <teks...>\n  muse-wa media-file <jid> <path> [caption...]\n  muse-wa buttons <jid> "<teks>" "<Pilihan 1|Pilihan 2>"
  muse-wa poll <jid> "<pertanyaan>" "<Pilihan 1|Pilihan 2>"
  muse-wa broadcast --to <jid1,jid2> --confirm <teks...>
  muse-wa ai-on <groupJid> | ai-off <groupJid> | ai-panggil <groupJid>\n  muse-wa ngobrol <groupJid> [topik...] | ngobrol-stop <groupJid>
  muse-wa invite <groupJid>
  muse-wa check <nomor>
`;

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const api = createApiClient();
  const print = (value) => console.log(JSON.stringify(value, null, 2));

  switch (command) {
    case 'status':
      return print(await api('GET', '/status'));
    case 'groups':
      return print(await api('GET', '/groups'));
    case 'info':
      return print(await api('GET', `/groups/${encodeURIComponent(rest[0])}`));
    case 'messages':
      return print(await api('GET', `/messages?jid=${encodeURIComponent(rest[0])}&limit=${rest[1] || 50}`));
    case 'search':
      return print(await api('GET', `/messages/search?q=${encodeURIComponent(rest.join(' '))}`));
    case 'send':
      return print(await api('POST', '/send', { jid: rest[0], text: rest.slice(1).join(' ') }));
    case 'media-file': {
      const { readFile } = await import('node:fs/promises');
      const ext = String(rest[1] || '').split('.').pop().toLowerCase();
      const type = ext === 'webp' && rest.slice(2).includes('--stiker') ? 'sticker'
        : ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext) ? 'image'
        : ['mp4', 'mov', 'webm'].includes(ext) ? 'video'
        : ['mp3', 'ogg', 'opus', 'm4a', 'wav'].includes(ext) ? 'audio' : 'document';
      const data = await readFile(rest[1]);
      // Thumbnail JPEG wajib untuk gambar: tanpa itu sebagian klien (WA Beta)
      // membuang pesan gambar diam-diam. --thumb <path> atau berkas
      // <nama>.thumb.jpg di sebelahnya dipakai otomatis.
      let thumbnailBase64 = '';
      const args = rest.slice(2);
      const thumbIdx = args.indexOf('--thumb');
      const thumbPath = thumbIdx >= 0 ? args[thumbIdx + 1] : String(rest[1]).replace(/\.[^.]+$/, '.thumb.jpg');
      if (thumbIdx >= 0) args.splice(thumbIdx, 2);
      try { thumbnailBase64 = (await readFile(thumbPath)).toString('base64'); } catch { /* tanpa thumbnail */ }
      return print(await api('POST', '/send-media', {
        jid: rest[0], type, base64: data.toString('base64'), thumbnailBase64,
        caption: args.filter((a) => a !== '--ptt' && a !== '--stiker' && a !== '--ptv').join(' '),
        ptt: args.includes('--ptt'),
        ptv: args.includes('--ptv'),
        mimetype: ext === 'ogg' || ext === 'opus' ? 'audio/ogg; codecs=opus' : ext === 'mp3' ? 'audio/mpeg' : '',
        fileName: String(rest[1]).split('/').pop(),
      }));
    }
    case 'buttons':
      return print(await api('POST', '/send-buttons', {
        jid: rest[0], text: rest[1], choices: String(rest[2] || '').split('|').map((c) => c.trim()).filter(Boolean),
      }));
    case 'poll':
      return print(await api('POST', '/send-poll', {
        jid: rest[0], name: rest[1], values: String(rest[2] || '').split('|').map((c) => c.trim()).filter(Boolean),
      }));
    case 'poll':
      return print(await api('POST', '/send-poll', {
        jid: rest[0], name: rest[1],
        values: String(rest[2] || '').split('|').map((c) => c.trim()).filter(Boolean),
      }));
    case 'broadcast': {
      const toIndex = rest.indexOf('--to');
      const confirm = rest.includes('--confirm');
      const jids = toIndex >= 0 ? rest[toIndex + 1].split(',').filter(Boolean) : [];
      const text = rest.filter((arg, index) => arg !== '--confirm' && index !== toIndex && index !== toIndex + 1).join(' ');
      return print(await api('POST', '/broadcast', { jids, text, confirm }));
    }
    case 'ai-on':
    case 'ai-off':
    case 'ai-panggil':
      return print(await api('POST', `/groups/${encodeURIComponent(rest[0])}/ai`, {
        enabled: command !== 'ai-off',
        mode: command === 'ai-panggil' ? 'trigger' : 'always',
      }));
    case 'ngobrol':
      return print(await api('POST', `/groups/${encodeURIComponent(rest[0])}/ngobrol`, { topic: rest.slice(1).join(' ') }));
    case 'ngobrol-stop':
      return print(await api('POST', `/groups/${encodeURIComponent(rest[0])}/ngobrol`, { stop: true }));
    case 'invite':
      return print(await api('GET', `/groups/${encodeURIComponent(rest[0])}/invite`));
    case 'check':
      return print(await api('POST', '/check-number', { number: rest[0] }));
    default:
      console.log(HELP);
      if (command && command !== 'help') process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
});
