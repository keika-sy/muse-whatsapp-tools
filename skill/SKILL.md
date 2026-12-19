---
name: muse-whatsapp-tools
description: Control Keika's paired WhatsApp account in many groups via the muse-whatsapp-tools Baileys gateway — list groups, read/search group history, send text/media, broadcast with confirmation, react/edit/delete, manage participants/subject/settings, toggle per-group AI discussion. Use when Keika asks Muse to act in WhatsApp groups through the paired bot account.
---

# Muse WA Tools

Project: `~/workspace/projects/muse-whatsapp-tools` (README.md there is the
full guide). One WhatsApp account paired via Baileys (`@itsliaaa/baileys`)
sits in groups as a normal member; the gateway exposes a localhost HTTP API
(token in `data/api-token.txt`), an MCP server (`src/mcp.js`, 21 `wa_*`
tools), and a CLI (`src/cli.js`).

## Use

- Prefer MCP tools when registered; otherwise CLI:
  `node ~/workspace/projects/muse-whatsapp-tools/src/cli.js status|groups|messages <jid>|send <jid> <text>|ai-on <jid>|ai-off <jid>`
- Server must be running (`npm start` in the project). Check `status` first;
  `state: open` means WhatsApp is connected. Pairing code appears in the
  server log / status when unregistered.
- In-group discussion is Muse DIRECTLY, not a custom provider (Keika
  corrected this 19 Dec 2026): gateway on VPS -> reverse SSH tunnel
  (VPS 127.0.0.1:18095 -> VM muse-bridge 8095, unit
  vps-muse-bridge-tunnel + restore-services.sh) -> queue -> hook
  muse-wa-bridge-queue (10s) wakes Keya -> answer returns to the group.
  Per-group OFF by default; owner enables with `.muse on` or
  `wa_group_update`/`ai-on`. Default mode is ALWAYS: plain messages are
  answered directly, no command needed (5s debounce merges bursts; other
  bots' commands skipped). `.muse panggil` = mention/quote/prefix only.
  Phone-confirmed 19 Dec 2026 in Gudang Toko.

## Rules

- Never send/broadcast/mutate group state without Keika's explicit intent
  for that exact action. Broadcast always needs confirmation and a delay.
- `data/session` is the WhatsApp account key: never copy, commit, or share it.
- Keep API on localhost; never expose the token.
- Phone verdict rules apply: a send is proven when Keika sees it on his
  phone, not when the API returns ok.
