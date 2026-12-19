#!/usr/bin/env bash
set -euo pipefail

export PORT="${PORT:-10000}"
export DRY_RUN="${DRY_RUN:-false}"

# Ensure Node backend and Python userbot share the exact same secret inside this container
if [[ -z "${USERBOT_API_SECRET:-}" ]]; then
  export USERBOT_API_SECRET="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
fi
printf '%s' "${USERBOT_API_SECRET}" > /tmp/.userbot_secret
chmod 600 /tmp/.userbot_secret

# Prefer Render Persistent Disk (/var/data) for Telethon session files when available
if [[ -z "${TG_SESSION_NAME:-}" ]]; then
  if [[ -d "/var/data" ]]; then
    export TG_SESSION_NAME="/var/data/epickv2_relayer"
  else
    export TG_SESSION_NAME="/app/userbot/epickv2_relayer"
  fi
fi

if [[ -z "${CARDXABAR_SESSION_NAME:-}" ]]; then
  if [[ -d "/var/data" ]]; then
    export CARDXABAR_SESSION_NAME="/var/data/cardxabar_listener"
  else
    export CARDXABAR_SESSION_NAME="/app/userbot/cardxabar_listener"
  fi
fi

echo "[Epic Gift] Starting Node.js Backend + Mini App + @${BOT_USERNAME:-uz_epic_bot} on port ${PORT}..."
node /app/backend/dist/index.js &
NODE_PID=$!

USERBOT_SUPERVISOR_PID=""
CARDXABAR_SUPERVISOR_PID=""

run_userbot_supervisor() {
  export BACKEND_URL="http://127.0.0.1:${PORT}"
  local logged_waiting=0

  sleep 3
  while kill -0 "${NODE_PID}" 2>/dev/null; do
    # Wait if an interactive Render Shell login is currently in progress
    if [[ -f "/tmp/epickv2_login.lock" ]]; then
      sleep 3
      continue
    fi

    if [[ -n "${TG_SESSION_STRING:-}" || -f "${TG_SESSION_NAME}.session" ]]; then
      logged_waiting=0
      echo "[Epic Gift] Launching @${GIFT_RELAYER_USERNAME:-EpickV2} Userbot (session: ${TG_SESSION_NAME})..."
      (cd /app/userbot && /app/userbot/.venv/bin/python gift_relayer.py) || true
      echo "[Epic Gift] Userbot exited; retrying in 10s..."
      sleep 10
    else
      if [[ "${logged_waiting}" -eq 0 ]]; then
        echo "[Epic Gift] Waiting for @${GIFT_RELAYER_USERNAME:-EpickV2} session (set TG_SESSION_STRING or log in via Admin Panel)..."
        logged_waiting=1
      fi
      sleep 5
    fi
  done
}

run_cardxabar_supervisor() {
  export BACKEND_URL="http://127.0.0.1:${PORT}"
  local logged_waiting=0

  sleep 4
  while kill -0 "${NODE_PID}" 2>/dev/null; do
    if [[ -n "${CARDXABAR_SESSION_STRING:-}" || -f "${CARDXABAR_SESSION_NAME}.session" ]]; then
      logged_waiting=0
      echo "[Epic Gift] Launching read-only CardXabar listener..."
      (cd /app/userbot && /app/userbot/.venv/bin/python cardxabar_listener.py) || true
      echo "[Epic Gift] CardXabar listener exited; retrying in 10s..."
      sleep 10
    else
      if [[ "${logged_waiting}" -eq 0 ]]; then
        echo "[Epic Gift] CardXabar read-only listener idle (connect via Admin Panel or set CARDXABAR_SESSION_STRING)."
        logged_waiting=1
      fi
      sleep 5
    fi
  done
}

# Start @EpickV2 and CardXabar Telethon supervisors automatically when API credentials exist
if [[ -n "${TG_API_ID:-}" && -n "${TG_API_HASH:-}" ]]; then
  run_userbot_supervisor &
  USERBOT_SUPERVISOR_PID=$!
  run_cardxabar_supervisor &
  CARDXABAR_SUPERVISOR_PID=$!
else
  echo "[Epic Gift] Userbot disabled (set TG_API_ID and TG_API_HASH in Render Environment to enable @${GIFT_RELAYER_USERNAME:-EpickV2})"
fi

cleanup() {
  kill "${NODE_PID}" 2>/dev/null || true
  if [[ -n "${USERBOT_SUPERVISOR_PID}" ]]; then
    kill "${USERBOT_SUPERVISOR_PID}" 2>/dev/null || true
  fi
  if [[ -n "${CARDXABAR_SUPERVISOR_PID}" ]]; then
    kill "${CARDXABAR_SUPERVISOR_PID}" 2>/dev/null || true
  fi
}
trap cleanup SIGTERM SIGINT

# Exit cleanly if Node.js process terminates
wait "${NODE_PID}"
