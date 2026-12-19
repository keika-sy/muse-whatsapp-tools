#!/usr/bin/env bash
# Multi-akun: satu proses gateway per nomor WA, data+port terpisah.
# Pakai: ./deploy/multi-account.sh <nama> <port>
# Contoh: ./deploy/multi-account.sh kedua 8792
set -euo pipefail
NAME="${1:?nama akun}"; PORT="${2:?port API}"
cd "$(dirname "$0")/.."
mkdir -p "data-$NAME/session"
cat > "/etc/systemd/system/muse-wa-tools-$NAME.service" <<UNIT
[Unit]
Description=Muse WA Tools ($NAME)
After=network-online.target
[Service]
WorkingDirectory=$(pwd)
EnvironmentFile=$(pwd)/.env.$NAME
ExecStart=$(command -v node) src/index.js
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
UNIT
if [ ! -f ".env.$NAME" ]; then
  sed -e "s/^API_PORT=.*/API_PORT=$PORT/" -e "s#^DATA_DIR=.*#DATA_DIR=data-$NAME#" .env.example > ".env.$NAME" || true
  echo "Isi .env.$NAME (OWNER_NUMBERS, AI_*, API_PORT=$PORT, DATA_DIR=data-$NAME), lalu:"
fi
echo "systemctl daemon-reload && systemctl enable --now muse-wa-tools-$NAME"
echo "Pairing: journalctl -u muse-wa-tools-$NAME -f (kode pairing muncul di log/status)"
