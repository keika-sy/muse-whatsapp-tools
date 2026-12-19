#!/usr/bin/env node
import { createApiClient } from './client.js';

const HELP = `muse-wa — kendali WhatsApp terpairing dari terminal

  muse-wa status
  muse-wa groups
  muse-wa info <groupJid>
  muse-wa messages <jid> [limit]
  muse-wa search <kata...>
  muse-wa send <jid> <teks...>\n  muse-wa buttons <jid> "<teks>" "<Pilihan 1|Pilihan 2>"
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
    case 'buttons':
      return print(await api('POST', '/send-buttons', {
        jid: rest[0], text: rest[1], choices: String(rest[2] || '').split('|').map((c) => c.trim()).filter(Boolean),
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
