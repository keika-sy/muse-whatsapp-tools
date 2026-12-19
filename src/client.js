import { loadClientConfig } from './config.js';

/** Klien HTTP kecil yang dipakai MCP server dan CLI. */
export function createApiClient(overrides = {}) {
  const config = { ...loadClientConfig(), ...overrides };
  return async function apiCall(method, path, body) {
    const response = await fetch(`${config.baseUrl}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${config.token}`,
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.ok === false) {
      throw new Error(payload.error || `API menolak (${response.status})`);
    }
    return payload;
  };
}
