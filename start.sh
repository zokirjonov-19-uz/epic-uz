#!/usr/bin/env bash
set -euo pipefail

export PORT="${PORT:-10000}"

echo "[Epic Gift] Starting Node.js Backend + Mini App + @${BOT_USERNAME:-uz_epic_bot} on port ${PORT}..."
node /app/backend/dist/index.js &
NODE_PID=$!

# Start @EpickV2 Telethon Userbot automatically if credentials + session are configured
if [[ -n "${TG_API_ID:-}" && -n "${TG_API_HASH:-}" && ( -n "${TG_SESSION_STRING:-}" || -f "${TG_SESSION_NAME:-/app/userbot/epickv2_relayer}.session" ) ]]; then
  echo "[Epic Gift] Waiting 3s before launching @${GIFT_RELAYER_USERNAME:-EpickV2} Userbot..."
  sleep 3
  export BACKEND_URL="http://127.0.0.1:${PORT}"
  (cd /app/userbot && /app/userbot/.venv/bin/python gift_relayer.py) &
  USERBOT_PID=$!
  echo "[Epic Gift] Userbot started (PID=${USERBOT_PID})"
else
  echo "[Epic Gift] Userbot skipped (set TG_API_ID, TG_API_HASH, and TG_SESSION_STRING to enable @EpickV2 relayer)"
fi

# Exit cleanly if Node.js process terminates
wait "${NODE_PID}"
