#!/usr/bin/env bash
# Update gateway Muse WA Tools dari repo, tanpa menyentuh .env dan data/.
set -euo pipefail
cd "$(dirname "$0")"
git pull --ff-only
npm install --omit=dev
npm test
if command -v systemctl >/dev/null && systemctl list-unit-files muse-wa-tools.service >/dev/null 2>&1; then
  systemctl restart muse-wa-tools || sudo systemctl restart muse-wa-tools
  echo "Gateway direstart."
fi
cat <<'PESAN'

PENTING — sinkronisasi hook di VM Muse:
Bandingkan versi di bridge/hook-prompt.md dengan prompt yang TERDAFTAR
di hook muse-wa-bridge-queue. Kalau beda, perbarui prompt hook terdaftar
(hooks.update) — mengubah berkasnya saja tidak mengubah perilaku worker.
Sesudah itu tes dari grup sebagai owner: .muse tes-akses
PESAN
