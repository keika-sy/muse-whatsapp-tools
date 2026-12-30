import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildChatMessages } from '../src/ai.js';
import { createApiServer } from '../src/api.js';
import { detectAiTrigger, parseCommand } from '../src/commands.js';
import { handleRpc } from '../src/mcp.js';
import { Store } from '../src/store.js';
import { listTools } from '../src/tools.js';
import { extractText, senderNumber, parseChoices, parseMentionTokens, parseReact, buildNativeFlowButtons } from '../src/util.js';

test('parseCommand membedakan perintah kendali dan pertanyaan', () => {
  assert.deepEqual(parseCommand('.muse on'), { name: 'on', arg: '' });
  assert.deepEqual(parseCommand('!keya groups'), { name: 'groups', arg: '' });
  assert.deepEqual(parseCommand('.muse apa kabar?'), { name: 'ask', arg: 'apa kabar?' });
  assert.equal(parseCommand('halo semua'), null);
});

test('detectAiTrigger: prefix, mention, reply — hanya saat AI grup menyala', () => {
  const botJids = ['628111@s.whatsapp.net'];
  assert.equal(
    detectAiTrigger({ text: '.muse halo', botJids, aiEnabled: true }).trigger,
    true,
  );
  assert.equal(
    detectAiTrigger({ text: '.muse halo', botJids, aiEnabled: false }).trigger,
    false,
  );
  const mention = detectAiTrigger({
    text: '@628111 jelaskan ini',
    mentionedJids: botJids,
    botJids,
    aiEnabled: true,
  });
  assert.equal(mention.via, 'mention');
  assert.equal(mention.prompt, 'jelaskan ini');
  assert.equal(
    detectAiTrigger({ text: 'setuju', quotedParticipant: botJids[0], botJids, aiEnabled: true }).via,
    'reply',
  );
  assert.equal(
    detectAiTrigger({ text: 'obrolan biasa', botJids, aiEnabled: true, mode: 'trigger' }).trigger,
    false,
  );
});

test('detectAiTrigger mode selalu: pesan biasa dibalas, command bot lain dilewati', () => {
  const botJids = ['628111@s.whatsapp.net'];
  const plain = detectAiTrigger({ text: 'halo semua, apa kabar?', botJids, aiEnabled: true, mode: 'always' });
  assert.equal(plain.trigger, true);
  assert.equal(plain.via, 'always');
  assert.equal(
    detectAiTrigger({ text: '.menu', botJids, aiEnabled: true, mode: 'always' }).trigger,
    false,
  );
  assert.equal(
    detectAiTrigger({ text: 'halo', botJids, aiEnabled: false, mode: 'always' }).trigger,
    false,
  );
  assert.deepEqual(parseCommand('.muse selalu'), { name: 'selalu', arg: '' });
  assert.deepEqual(parseCommand('.muse panggil'), { name: 'panggil', arg: '' });
});

test('detectAiTrigger anti-dobel sesama AI', () => {
  const base = { botJids: ['628111@s.whatsapp.net'], aiEnabled: true, mode: 'always',
    ignoreNumbers: ['628222'], ownNames: ['Keya', 'Muse'], otherAiNames: ['Qandy'] };
  // Pesan AI lain tanpa sapa nama kita: diam
  assert.equal(detectAiTrigger({ ...base, text: 'Siap, aku tunggu giliran', senderNumber: '628222' }).trigger, false);
  // AI lain menyapa nama kita: boleh jawab
  assert.equal(detectAiTrigger({ ...base, text: 'Halo Keya, salam kenal', senderNumber: '628222' }).trigger, true);
  // Anggota menyapa AI lain saja: bukan giliran kita
  assert.equal(detectAiTrigger({ ...base, text: 'Qandy, tolong jelaskan', senderNumber: '628333' }).trigger, false);
  // Anggota menyapa kita: jawab
  assert.equal(detectAiTrigger({ ...base, text: 'Keya, tolong jelaskan', senderNumber: '628333' }).trigger, true);
  // Owner bicara: selalu jawab
  assert.equal(detectAiTrigger({ ...base, text: 'satu satu jangan spam', senderNumber: '628999', isOwner: true }).trigger, true);
});

test('perintah ringkas/cari/welcome terparse dan store mendukungnya', () => {
  assert.deepEqual(parseCommand('.muse ringkas'), { name: 'ringkas', arg: '' });
  assert.deepEqual(parseCommand('.muse cari rapat besok'), { name: 'cari', arg: 'rapat besok' });
  assert.deepEqual(parseCommand('.muse welcome off'), { name: 'welcome', arg: 'off' });
});

test('mode ngobrol: AI lain jadi lawan diskusi, command bot tetap dilewati', () => {
  const base = { botJids: ['628111@s.whatsapp.net'], aiEnabled: true, mode: 'always',
    ignoreNumbers: ['628222'], ownNames: ['Keya'], otherAiNames: ['Qandy'], ngobrolActive: true };
  assert.equal(detectAiTrigger({ ...base, text: 'Menurutku AI harus punya rasa penasaran', senderNumber: '628222' }).via, 'ngobrol');
  assert.equal(detectAiTrigger({ ...base, text: '.menu', senderNumber: '628222' }).trigger, false);
  assert.equal(detectAiTrigger({ ...base, text: 'Lu git pull dulu', senderNumber: '628999', isOwner: true, quotedNumber: '628222' }).trigger, false);
  assert.equal(detectAiTrigger({ ...base, text: 'Qandy cek spek VM kamu', senderNumber: '628999', isOwner: true }).trigger, false);
  assert.deepEqual(parseCommand('.muse ngobrol teknologi masa depan'), { name: 'ngobrol', arg: 'teknologi masa depan' });
  assert.deepEqual(parseCommand('.muse stop'), { name: 'stop', arg: '' });
});

test('makeJpegThumbnail membuat thumbnail JPEG kecil', async () => {
  const { makeJpegThumbnail } = await import('../src/wa.js');
  const jpeg = (await import('jpeg-js')).default;
  const data = new Uint8Array(200 * 100 * 4).fill(200);
  const encoded = jpeg.encode({ width: 200, height: 100, data }, 80).data;
  const thumb = makeJpegThumbnail(Buffer.from(encoded));
  assert.ok(thumb && thumb.length > 0);
  assert.equal(makeJpegThumbnail(Buffer.from('bukan jpeg')), undefined);
});

test('parseChoices mengubah penanda pilihan jadi tombol', () => {
  const parsed = parseChoices('Lanjut pull sekarang?\n[PILIHAN: Setuju, lanjut | Nanti saja]');
  assert.equal(parsed.text, 'Lanjut pull sekarang?');
  assert.deepEqual(parsed.choices, ['Setuju, lanjut', 'Nanti saja']);
  assert.deepEqual(parseChoices('jawaban biasa').choices, []);
  assert.equal(parseChoices('x [PILIHAN: a|b|c|d]').choices.length, 3);
});

test('parseMentionTokens mengambil token mention dari teks', () => {
  assert.deepEqual(parseMentionTokens('Halo @867051314767696 dan @6285894697394'), ['867051314767696', '6285894697394']);
  assert.deepEqual(parseMentionTokens('tanpa mention'), []);
});

test('parseReact dan pengingat store', async () => {
  assert.deepEqual(parseReact('[REACT: 🔥] mantap'), { text: 'mantap', emoji: '🔥' });
  const { Store } = await import('../src/store.js');
  const store = new Store('/tmp/muse-wa-test-store.json');
  store.addReminder({ id: 'r1', jid: '1@g.us', text: 'tes', at: Date.now() - 1000 });
  assert.equal(store.dueReminders().length, 1);
  store.removeReminder('r1');
  assert.equal(store.dueReminders().length, 0);
});

test('senderNumber mengutamakan nomor asli di balik LID', () => {
  const msg = {
    key: {
      remoteJid: '120363@g.us',
      participant: '999888@lid',
      participantPn: '6281234567890@s.whatsapp.net',
    },
  };
  assert.equal(senderNumber(msg), '6281234567890');
});

test('extractText membaca caption dan pesan ephemeral', () => {
  assert.equal(extractText({ imageMessage: { caption: 'foto' } }), 'foto');
  assert.equal(
    extractText({ ephemeralMessage: { message: { conversation: 'halo' } } }),
    'halo',
  );
});

test('store menyimpan pesan, pencarian, dan setting AI grup', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'muse-wa-store-'));
  const store = new Store(path.join(dir, 'store.json'));
  store.addMessage({ id: '1', jid: '1@g.us', text: 'rapat besok pagi', timestamp: 1 });
  store.addMessage({ id: '1', jid: '1@g.us', text: 'duplikat', timestamp: 2 });
  assert.equal(store.messages('1@g.us').length, 1);
  assert.equal(store.search('rapat').length, 1);
  store.setGroupAi('1@g.us', true);
  assert.equal(store.groupSettings('1@g.us').aiEnabled, true);
  assert.equal(store.groupSettings('1@g.us').mode, 'always');
  store.setGroupAi('1@g.us', true, 'trigger');
  assert.equal(store.groupSettings('1@g.us').mode, 'trigger');
  store.setGroupWelcome('1@g.us', true);
  assert.equal(store.groupSettings('1@g.us').welcome, true);
  assert.equal(store.searchInChat('1@g.us', 'rapat').length, 1);
  assert.equal(store.searchInChat('1@g.us', 'tidakada').length, 0);
  store.setGroupNgobrol('1@g.us', { topic: 'kopi', turns: 0, maxTurns: 20, startedAt: 1, lastTurnAt: 0 });
  assert.equal(store.groupSettings('1@g.us').ngobrol.topic, 'kopi');
  store.setGroupNgobrol('1@g.us', null);
  assert.equal(store.groupSettings('1@g.us').ngobrol, null);
  assert.equal(store.groupSettings('2@g.us').aiEnabled, false);
});

test('buildChatMessages membawa konteks grup', () => {
  const messages = buildChatMessages({
    groupName: 'Grup Tes',
    history: [{ pushName: 'Budi', text: 'besok libur' }],
    prompt: 'jadi masuk tidak?',
    senderName: 'Ani',
  });
  assert.match(messages[1].content, /Grup Tes/);
  assert.match(messages[1].content, /Budi: besok libur/);
  assert.match(messages[1].content, /Ani/);
});

test('API: health publik, sisanya wajib token, broadcast wajib confirm', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'muse-wa-api-'));
  const store = new Store(path.join(dir, 'store.json'));
  const gateway = {
    status: () => ({ state: 'open', connected: true }),
    listGroups: async () => [{ jid: '1@g.us', subject: 'Tes' }],
    sendText: async (jid, text) => ({ id: 'x', jid, text }),
    broadcast: async (jids) => jids.map((jid) => ({ jid, ok: true })),
  };
  const server = createApiServer({ gateway, store, config: { apiToken: 'rahasia' } });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(`${base}/health`)).status, 200);
    assert.equal((await fetch(`${base}/status`)).status, 401);

    const headers = { authorization: 'Bearer rahasia', 'content-type': 'application/json' };
    const groups = await (await fetch(`${base}/groups`, { headers })).json();
    assert.equal(groups.groups[0].subject, 'Tes');

    const noConfirm = await fetch(`${base}/broadcast`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jids: ['1@g.us'], text: 'halo' }),
    });
    assert.equal(noConfirm.status, 400);

    const sent = await (await fetch(`${base}/send`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jid: '1@g.us', text: 'halo' }),
    })).json();
    assert.equal(sent.ok, true);
  } finally {
    server.close();
  }
});

test('MCP: initialize, tools/list, tools/call', async () => {
  const api = async (method, pathName) => ({ method, path: pathName });
  const init = await handleRpc({ id: 1, method: 'initialize', params: {} }, api);
  assert.equal(init.result.serverInfo.name, 'muse-whatsapp-tools');

  const listed = await handleRpc({ id: 2, method: 'tools/list' }, api);
  assert.ok(listed.result.tools.length >= 15);
  assert.ok(listTools().some((item) => item.name === 'wa_broadcast'));

  const called = await handleRpc(
    { id: 3, method: 'tools/call', params: { name: 'wa_list_groups', arguments: {} } },
    api,
  );
  assert.equal(called.result.isError, false);
  assert.match(called.result.content[0].text, /\/groups/);

  const unknown = await handleRpc(
    { id: 4, method: 'tools/call', params: { name: 'tidak_ada', arguments: {} } },
    api,
  );
  assert.equal(unknown.result.isError, true);
});

import { nativeFlowReplyText, isSafeWebhookUrl } from '../src/util.js';

test('parseReact memotong penanda dan menyisakan teks bersih', () => {
  assert.deepEqual(parseReact('[REACT: 🔥] halo cuy'), { text: 'halo cuy', emoji: '🔥' });
  assert.deepEqual(parseReact('halo'), { text: 'halo', emoji: '' });
});

test('nativeFlowReplyText membaca ketukan tombol', () => {
  const m = { interactiveResponseMessage: { nativeFlowResponseMessage: { paramsJson: '{"id":".muse kuis"}' } } };
  assert.equal(nativeFlowReplyText(m), '.muse kuis');
});

test('isSafeWebhookUrl menolak localhost dan IP privat', () => {
  assert.equal(isSafeWebhookUrl('https://example.com/hook'), true);
  assert.equal(isSafeWebhookUrl('http://localhost:8791/status'), false);
  assert.equal(isSafeWebhookUrl('http://169.254.169.254/latest'), false);
  assert.equal(isSafeWebhookUrl('http://192.168.1.1/x'), false);
  assert.equal(isSafeWebhookUrl('ftp://example.com'), false);
});

import { parseCard } from '../src/util.js';
test('parseCard memotong penanda kartu', () => {
  assert.deepEqual(parseCard('[KARTU: Hasil Tes] isi'), { text: 'isi', title: 'Hasil Tes' });
  assert.deepEqual(parseCard('biasa'), { text: 'biasa', title: '' });
});

test('buildNativeFlowButtons format proto Baileys resmi', () => {
  const b = buildNativeFlowButtons([{ text: 'Ya', id: 'ya' }, { text: 'Menu', sections: [{ title: 'G', rows: [{ title: 'A', id: '.a' }] }] }]);
  assert.equal(b[0].name, 'quick_reply');
  assert.deepEqual(JSON.parse(b[0].buttonParamsJson), { display_text: 'Ya', id: 'ya' });
  assert.equal(b[1].name, 'single_select');
});

test('persona custom masuk system prompt, kosong = ikut Muse pemilik', () => {
  const custom = buildChatMessages({ prompt: 'halo', persona: 'santai gaul' })[0].content;
  assert.match(custom, /Kepribadianmu di grup ini: santai gaul/);
  const def = buildChatMessages({ prompt: 'halo' })[0].content;
  assert.match(def, /Ikuti kepribadian Muse pemilikmu/);
});

test('parseQuickReplyButtons custom dan off', async () => {
  const { parseQuickReplyButtons } = await import('../src/config.js');
  assert.deepEqual(parseQuickReplyButtons(''), []);
  assert.deepEqual(parseQuickReplyButtons('off'), []);
  assert.deepEqual(parseQuickReplyButtons('Detail=Jelasin dong|Ringkas'), [
    { text: 'Detail', id: 'Jelasin dong' }, { text: 'Ringkas', id: 'Ringkas' },
  ]);
});

test('ketukan tombol memakai ID, bukan label tampil', () => {
  assert.equal(extractText({ templateButtonReplyMessage: { selectedId: '.muse react off', selectedDisplayText: 'Matikan Auto-react' } }), '.muse react off');
  assert.equal(extractText({ buttonsResponseMessage: { selectedButtonId: '.muse help', selectedDisplayText: 'Lihat Command' } }), '.muse help');
});
