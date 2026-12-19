"""
Two-step Telethon authorization helper for @EpickV2 Userbot.
Usage:
  1. python auth_login.py request     -> sends Telegram login code to TG_PHONE
  2. python auth_login.py verify CODE -> completes sign-in (uses TG_2FA_PASSWORD env var if needed)
"""

import asyncio
import json
import os
import sys
from dotenv import load_dotenv
from telethon import TelegramClient
from telethon.errors import SessionPasswordNeededError

load_dotenv()

API_ID = int(os.getenv("TG_API_ID", "0"))
API_HASH = os.getenv("TG_API_HASH", "")
SESSION_NAME = os.getenv("TG_SESSION_NAME", "epickv2_relayer")
PHONE = os.getenv("TG_PHONE", "")
STATE_FILE = ".auth_state.json"


async def request_code() -> None:
    if not API_ID or not API_HASH or not PHONE:
        print("ERROR: Set TG_API_ID, TG_API_HASH, and TG_PHONE first.")
        sys.exit(1)

    client = TelegramClient(SESSION_NAME, API_ID, API_HASH)
    await client.connect()
    if await client.is_user_authorized():
        me = await client.get_me()
        print(f"ALREADY_AUTHORIZED=@{me.username} (id={me.id})")
        await client.disconnect()
        return

    sent = await client.send_code_request(PHONE)
    with open(STATE_FILE, "w", encoding="utf-8") as f:
        json.dump({"phone": PHONE, "phone_code_hash": sent.phone_code_hash}, f)
    print(f"CODE_SENT_TO={PHONE}")
    await client.disconnect()


async def verify_code(code: str) -> None:
    if not os.path.exists(STATE_FILE):
        print("ERROR: Run 'request' first.")
        sys.exit(1)

    with open(STATE_FILE, encoding="utf-8") as f:
        state = json.load(f)

    client = TelegramClient(SESSION_NAME, API_ID, API_HASH)
    await client.connect()
    try:
        await client.sign_in(
            phone=state["phone"],
            code=code.strip(),
            phone_code_hash=state["phone_code_hash"],
        )
    except SessionPasswordNeededError:
        password = os.getenv("TG_2FA_PASSWORD", "")
        if not password:
            print("NEEDS_2FA_PASSWORD")
            await client.disconnect()
            sys.exit(2)
        await client.sign_in(password=password)

    me = await client.get_me()
    if os.path.exists(STATE_FILE):
        os.remove(STATE_FILE)
    print(f"AUTHORIZED=@{me.username} (id={me.id})")
    await client.disconnect()


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python auth_login.py [request | verify CODE]")
        sys.exit(1)
    cmd = sys.argv[1].lower()
    if cmd == "request":
        asyncio.run(request_code())
    elif cmd == "verify" and len(sys.argv) >= 3:
        asyncio.run(verify_code(sys.argv[2]))
    else:
        print("Invalid arguments")
        sys.exit(1)
