#!/usr/bin/env node
import readline from 'node:readline';
import { createApiClient } from './client.js';
import { callTool, listTools } from './tools.js';

/**
 * MCP server (stdio, JSON-RPC per baris) supaya Muse bisa memakai
 * WhatsApp terpairing sebagai tools: baca grup, kirim, broadcast, kelola
 * peserta, nyala-matikan AI diskusi, dll.
 *
 * Daftarkan di klien MCP dengan command: node /path/muse-whatsapp-tools/src/mcp.js
 * Server utama (src/index.js) harus jalan; MCP ini hanya jembatan ke API lokalnya.
 */
export async function handleRpc(message, api) {
  const { id, method, params } = message || {};
  const respond = (result) => ({ jsonrpc: '2.0', id, result });
  const fail = (code, text) => ({ jsonrpc: '2.0', id, error: { code, message: text } });

  if (method === 'initialize') {
    return respond({
      protocolVersion: params?.protocolVersion || '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'muse-whatsapp-tools', version: '0.1.0' },
    });
  }
  if (method === 'notifications/initialized' || method === 'notifications/cancelled') return null;
  if (method === 'ping') return respond({});
  if (method === 'tools/list') return respond({ tools: listTools() });
  if (method === 'tools/call') {
    try {
      const result = await callTool(params?.name, params?.arguments || {}, api);
      return respond({
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        isError: false,
      });
    } catch (error) {
      return respond({
        content: [{ type: 'text', text: `Error: ${error.message}` }],
        isError: true,
      });
    }
  }
  if (id === undefined) return null;
  return fail(-32601, `Method tidak dikenal: ${method}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const api = createApiClient();
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', async (line) => {
    if (!line.trim()) return;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    const response = await handleRpc(message, api);
    if (response) process.stdout.write(`${JSON.stringify(response)}\n`);
  });
}
