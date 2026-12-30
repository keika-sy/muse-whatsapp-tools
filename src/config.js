import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeNumber } from './util.js';

export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Parser .env sederhana, tanpa dependency. Env asli selalu menang. */
export function loadDotEnv(file = path.join(projectRoot, '.env')) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

function resolveDataDir() {
  const raw = process.env.DATA_DIR || './data';
  return path.isAbsolute(raw) ? raw : path.join(projectRoot, raw);
}

/**
 * Token API: dari env, atau file data/api-token.txt.
 * File dibuat sekali dengan mode 600 supaya MCP/CLI lokal bisa membacanya
 * tanpa token pernah ditulis ke repo atau chat.
 */
export function resolveApiToken(dataDir) {
  if (process.env.API_TOKEN) return process.env.API_TOKEN;
  const file = path.join(dataDir, 'api-token.txt');
  if (fs.existsSync(file)) {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing) return existing;
  }
  fs.mkdirSync(dataDir, { recursive: true });
  const token = crypto.randomBytes(24).toString('hex');
  fs.writeFileSync(file, `${token}\n`, { mode: 0o600 });
  return token;
}

export function parseQuickReplyButtons(raw) {
  const value = String(raw || '').trim();
  if (!value || value.toLowerCase() === 'off') return [];
  return value.split('|').map((part) => {
    const [text, ...rest] = part.split('=');
    const label = text.trim();
    return label ? { text: label, id: rest.join('=').trim() || label } : null;
  }).filter(Boolean).slice(0, 3);
}

export function loadConfig() {
  loadDotEnv();
  const dataDir = resolveDataDir();
  fs.mkdirSync(dataDir, { recursive: true });
  return {
    dataDir,
    sessionDir: path.join(dataDir, 'session'),
    storeFile: path.join(dataDir, 'store.json'),
    waPhone: normalizeNumber(process.env.WA_PHONE || ''),
    ownerNumbers: String(process.env.OWNER_NUMBERS || '')
      .split(',')
      .map(normalizeNumber)
      .filter(Boolean),
    // Anti-dobel sesama AI di satu grup: nomor AI lain yang pesannya tidak
    // dibalas otomatis, nama sendiri, dan nama AI lain (sapaan nama).
    ignoreNumbers: String(process.env.IGNORE_NUMBERS || '')
      .split(',')
      .map(normalizeNumber)
      .filter(Boolean),
    botName: process.env.BOT_NAME || 'Muse',
    // Menu gaya location+thumbnail (seperti .menu bot WA umumnya):
    // thumbnail JPEG 300x300 baseline dari gambar Muse pemiliknya.
    menuThumbnail: process.env.MENU_THUMBNAIL || '',
    menuLocationName: process.env.MENU_LOCATION_NAME || '',
    menuLocationAddress: process.env.MENU_LOCATION_ADDRESS || 'Muse WA Tools',
    menuLat: Number(process.env.MENU_LAT || -6.2),
    menuLng: Number(process.env.MENU_LNG || 106.816666),
    ownerName: process.env.OWNER_NAME || 'owner',
    ownNames: String(process.env.OWN_NAMES || process.env.BOT_NAME || 'Muse')
      .split(',').map((n) => n.trim()).filter(Boolean),
    otherAiNames: String(process.env.OTHER_AI_NAMES || '')
      .split(',').map((n) => n.trim()).filter(Boolean),
    apiHost: process.env.API_HOST || '127.0.0.1',
    apiPort: Number(process.env.API_PORT || 8791),
    apiToken: resolveApiToken(dataDir),
    waDisabled: process.env.WA_DISABLED === '1',
    ai: {
      baseUrl: String(process.env.AI_BASE_URL || '').replace(/\/$/, ''),
      apiKey: process.env.AI_API_KEY || '',
      model: process.env.AI_MODEL || '',
      systemPrompt: process.env.AI_SYSTEM_PROMPT || '',
      // Kepribadian custom (opsional). Kosong = ikuti kepribadian Muse pemiliknya.
      persona: process.env.BOT_PERSONA || '',
      autoReact: process.env.AUTO_REACT !== 'off',
      // Tombol quick-reply bawaan kartu (opsional): "Label=pesan|Label 2".
      // Kosong/off = tidak ada tombol template; Muse memberi pilihan
      // kontekstual sendiri lewat penanda [PILIHAN: ...].
      quickReplyButtons: parseQuickReplyButtons(process.env.QUICK_REPLY_BUTTONS),
      botName: process.env.BOT_NAME || 'Muse',
      ownerName: process.env.OWNER_NAME || 'owner',
      partnerNames: String(process.env.OTHER_AI_NAMES || '').split(',').map((n) => n.trim()).filter(Boolean),
      cooldownMs: Number(process.env.AI_COOLDOWN_MS || 4000),
      rateLimit: Number(process.env.AI_RATE_LIMIT || 5), // pemicu per pengirim non-owner
      rateWindowMs: Number(process.env.AI_RATE_WINDOW_MS || 300_000),
      ngobrolIntervalMs: Number(process.env.NGOBROL_INTERVAL_MS || 30_000),
      claimWaitMs: Number(process.env.CLAIM_WAIT_MS || 1200),
      debounceMs: Number(process.env.DEBOUNCE_MS || 3000),
      ngobrolMaxTurns: Number(process.env.NGOBROL_MAX_TURNS || 12),
      ngobrolMaxMs: Number(process.env.NGOBROL_MAX_MS || 2_700_000),
      maxHistory: Number(process.env.AI_MAX_HISTORY || 12),
      maxAnswerChars: Number(process.env.AI_MAX_ANSWER_CHARS || 1000),
    },
  };
}

/** Konfigurasi sisi klien (MCP/CLI): alamat API + token yang sama. */
export function loadClientConfig() {
  loadDotEnv();
  const dataDir = resolveDataDir();
  const host = process.env.API_HOST || '127.0.0.1';
  const port = Number(process.env.API_PORT || 8791);
  return {
    baseUrl: process.env.MUSE_WA_API_URL || `http://${host}:${port}`,
    token: resolveApiToken(dataDir),
  };
}
