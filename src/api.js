import crypto from 'node:crypto';
import http from 'node:http';

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 24 * 1024 * 1024) {
        reject(Object.assign(new Error('Body terlalu besar'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Body harus JSON valid'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function authorized(req, token) {
  const header = req.headers.authorization || '';
  const presented = header.startsWith('Bearer ') ? header.slice(7) : req.headers['x-api-key'] || '';
  const a = Buffer.from(String(presented));
  const b = Buffer.from(String(token));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * HTTP API lokal (default 127.0.0.1 + token wajib).
 * Ini permukaan yang dipakai MCP tools dan CLI untuk mengontrol WhatsApp.
 */
export function createApiServer({ gateway, store, config }) {
  const routes = [
    ['GET', /^\/status$/, async () => gateway.status()],
    ['GET', /^\/groups$/, async () => ({ groups: await gateway.listGroups() })],
    ['POST', /^\/groups$/, async (body) => gateway.createGroup(body.subject, body.participants || [])],
    ['POST', /^\/groups\/join$/, async (body) => gateway.joinGroup(body.invite)],
    ['GET', /^\/groups\/([^/]+)$/, async (_body, match) => gateway.groupInfo(decodeURIComponent(match[1]))],
    ['POST', /^\/groups\/([^/]+)\/leave$/, async (_body, match) => gateway.leaveGroup(decodeURIComponent(match[1]))],
    ['POST', /^\/groups\/([^/]+)\/subject$/, async (body, match) => gateway.updateSubject(decodeURIComponent(match[1]), body.subject)],
    ['POST', /^\/groups\/([^/]+)\/description$/, async (body, match) => gateway.updateDescription(decodeURIComponent(match[1]), body.description)],
    ['POST', /^\/groups\/([^/]+)\/settings$/, async (body, match) => gateway.groupSettings(decodeURIComponent(match[1]), body.setting)],
    ['POST', /^\/groups\/([^/]+)\/participants$/, async (body, match) =>
      gateway.participants(decodeURIComponent(match[1]), body.participants, body.action)],
    ['GET', /^\/groups\/([^/]+)\/invite$/, async (_body, match) => gateway.inviteCode(decodeURIComponent(match[1]))],
    ['POST', /^\/groups\/([^/]+)\/invite\/revoke$/, async (_body, match) => gateway.revokeInvite(decodeURIComponent(match[1]))],
    ['POST', /^\/groups\/([^/]+)\/ai$/, async (body, match) => {
      const jid = decodeURIComponent(match[1]);
      return { jid, ...store.setGroupAi(jid, body.enabled, body.mode) };
    }],
    ['POST', /^\/groups\/([^/]+)\/ngobrol$/, async (body, match) => {
      const jid = decodeURIComponent(match[1]);
      return body.stop ? gateway.stopNgobrol(jid) : gateway.startNgobrol(jid, body.topic || '');
    }],
    ['GET', /^\/messages$/, async (_body, _match, url) => {
      const jid = url.searchParams.get('jid') || '';
      const limit = Number(url.searchParams.get('limit') || 50);
      return { jid, messages: store.messages(jid, limit) };
    }],
    ['GET', /^\/messages\/search$/, async (_body, _match, url) => ({
      query: url.searchParams.get('q') || '',
      messages: store.search(url.searchParams.get('q') || '', Number(url.searchParams.get('limit') || 50)),
    })],
    ['POST', /^\/send$/, async (body) =>
      gateway.sendText(body.jid, body.text, { mentions: body.mentions || [], quotedId: body.quotedId || '' })],
    ['POST', /^\/send-media$/, async (body) => gateway.sendMedia(body.jid, body)],
    ['POST', /^\/send-poll$/, async (body) => gateway.sendPoll(body.jid, body.name, body.values, body)],
    ['POST', /^\/send-buttons$/, async (body) =>
      gateway.sendButtons(body.jid, body.text, body.choices, { footer: body.footer, quotedId: body.quotedId || '' })],
    ['POST', /^\/broadcast$/, async (body) => {
      if (body.confirm !== true) {
        throw Object.assign(new Error('Broadcast butuh confirm: true'), { statusCode: 400 });
      }
      return { results: await gateway.broadcast(body.jids, body.text, { delayMs: body.delayMs }) };
    }],
    ['POST', /^\/react$/, async (body) => gateway.react(body.jid, body.messageId, body.emoji, body)],
    ['POST', /^\/delete$/, async (body) => gateway.deleteMessage(body.jid, body.messageId, body)],
    ['POST', /^\/edit$/, async (body) => gateway.editMessage(body.jid, body.messageId, body.text)],
    ['POST', /^\/read$/, async (body) => gateway.markRead(body.jid, body.messageId, body)],
    ['POST', /^\/presence$/, async (body) => gateway.presence(body.jid, body.type)],
    ['POST', /^\/check-number$/, async (body) => gateway.checkNumber(body.number)],
  ];

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (req.method === 'GET' && (url.pathname === '/ui' || url.pathname === '/')) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end(DASHBOARD_HTML);
      }
      if (req.method === 'GET' && url.pathname === '/health') {
        return sendJson(res, 200, { ok: true, state: gateway.status().state });
      }
      if (!authorized(req, config.apiToken)) {
        return sendJson(res, 401, { ok: false, error: 'Token API salah atau kosong' });
      }
      for (const [method, pattern, handler] of routes) {
        if (req.method !== method) continue;
        const match = url.pathname.match(pattern);
        if (!match) continue;
        const body = method === 'POST' ? await readBody(req) : {};
        const result = await handler(body, match, url);
        return sendJson(res, 200, { ok: true, ...result });
      }
      return sendJson(res, 404, { ok: false, error: `Route tidak ada: ${req.method} ${url.pathname}` });
    } catch (error) {
      return sendJson(res, error.statusCode || 400, { ok: false, error: error.message });
    }
  });
}

const DASHBOARD_HTML = `<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Muse WA Tools</title>
<style>body{font-family:system-ui;background:#0b141a;color:#e9edef;margin:0;padding:24px}
.card{background:#1f2c34;border-radius:16px;padding:18px;margin:12px 0}
h1{font-size:20px}.ok{color:#00a884}.muted{color:#8696a0}li{margin:6px 0}</style></head>
<body><h1>🤖 Muse WA Tools</h1><div class="card" id="status">Memuat…</div>
<div class="card"><b>Grup</b><ul id="groups"></ul></div>
<script>
const token = localStorage.getItem('waToken') || prompt('Token API (data/api-token.txt)');
localStorage.setItem('waToken', token);
const h = { authorization: 'Bearer ' + token };
fetch('/status', { headers: h }).then(r => r.json()).then(s => {
  document.getElementById('status').innerHTML =
    'Koneksi: <b class="ok">' + s.state + '</b><br>Akun: ' + (s.me || '-') +
    '<br>AI: ' + (s.aiConfigured ? s.aiModel : 'mati') + '<br>Uptime: ' + s.uptimeSec + ' dtk';
});
fetch('/groups', { headers: h }).then(r => r.json()).then(d => {
  document.getElementById('groups').innerHTML = (d.groups || []).map(g =>
    '<li>' + g.subject + ' <span class="muted">AI ' + (g.aiEnabled ? 'ON ' + g.aiMode : 'OFF') + '</span></li>').join('');
});
</script></body></html>`;
