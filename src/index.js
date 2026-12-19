#!/usr/bin/env node
import { AiClient } from './ai.js';
import { createApiServer } from './api.js';
import { loadConfig } from './config.js';
import { Store } from './store.js';
import { WhatsAppGateway } from './wa.js';

// Satu error socket/undici jangan membunuh gateway: catat, tetap hidup.
// systemd tetap jadi pengaman terakhir kalau proses benar-benar macet.
process.on('uncaughtException', (error) => console.error('[app] uncaughtException:', error?.message || error));
process.on('unhandledRejection', (error) => console.error('[app] unhandledRejection:', error?.message || error));

const config = loadConfig();
const store = new Store(config.storeFile);
const ai = new AiClient(config.ai);
const gateway = new WhatsAppGateway({ config, store, ai });
const server = createApiServer({ gateway, store, config });

server.listen(config.apiPort, config.apiHost, () => {
  console.log(`[api] http://${config.apiHost}:${config.apiPort} (token wajib, lihat data/api-token.txt)`);
  console.log(`[ai] ${ai.enabled ? `diskusi otomatis siap: ${config.ai.model}` : 'diskusi otomatis mati (AI_BASE_URL/AI_MODEL kosong)'}`);
});

await gateway.start();

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    console.log(`\n[app] ${signal}, berhenti…`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
