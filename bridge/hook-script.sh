#!/usr/bin/env bash
set -euo pipefail
source "$HATCH_HOOK_RUNTIME"

STATE_DIR="$HOME/hooks/state/muse-wa-bridge-queue"
mkdir -p "$STATE_DIR"
LAST_WAKE_FILE="$STATE_DIR/last_wake"

pending=0
if [[ -d "$HOME/muse-bridge/queue" ]]; then
  pending="$(find "$HOME/muse-bridge/queue" -maxdepth 1 -name '*.json' | wc -l | tr -d ' ')"
fi

if [[ "$pending" =~ ^[0-9]+$ ]] && (( pending > 0 )); then
  now="$(date +%s)"
  last=0
  [[ -f "$LAST_WAKE_FILE" ]] && last="$(cat "$LAST_WAKE_FILE" 2>/dev/null || echo 0)"
  if (( now - last < 60 )); then
    silent "antrean Muse WA menunggu, wake terakhir baru saja" "{\"pending\":$pending}"
  fi
  if [[ "${HATCH_HOOK_DRY_RUN:-0}" != "1" ]]; then
    printf '%s' "$now" > "$LAST_WAKE_FILE"
  fi
  log "wa_queue_pending" "{\"pending\":$pending}"
  wake "pesan grup WhatsApp menunggu jawaban Muse langsung" "{\"pending\":$pending}"
fi

silent "antrean Muse WA kosong" '{"pending":0}'
