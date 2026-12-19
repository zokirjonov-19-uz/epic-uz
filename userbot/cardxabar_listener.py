"""
Epic Gift — Strictly Read-Only @CardXabarBot / @HUMOcardbot Listener
====================================================================
Runs as an independent 24/7 Telethon session (CARDXABAR_SESSION_STRING) on
the Telegram account that receives Uzcard/Humo card notifications.

Security guarantees:
- Strictly READ-ONLY: never sends messages, never replies, never modifies chats.
- Ignores every chat except @CardXabarBot and @HUMOcardbot.
- Forwards incoming card transfer texts to the local Node.js backend for
  exact unique UZS amount matching.
"""

import asyncio
import logging
import os

import httpx
from dotenv import load_dotenv
from telethon import TelegramClient, events
from telethon.sessions import StringSession

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("cardxabar-listener")

TG_API_ID = int(os.getenv("TG_API_ID", "0"))
TG_API_HASH = os.getenv("TG_API_HASH", "")
CARDXABAR_SESSION_NAME = os.getenv("CARDXABAR_SESSION_NAME", "cardxabar_listener")
CARDXABAR_SESSION_STRING = os.getenv("CARDXABAR_SESSION_STRING", "").strip()
BACKEND_URL = os.getenv("BACKEND_URL", "http://127.0.0.1:4000").rstrip("/")

CARD_NOTIFY_BOTS = {"cardxabarbot", "humocardbot"}


def _resolve_userbot_secret() -> str:
    env_val = os.getenv("USERBOT_API_SECRET", "").strip()
    if env_val:
        return env_val
    try:
        with open("/tmp/.userbot_secret", "r", encoding="utf-8") as fh:
            return fh.read().strip()
    except OSError:
        return ""


USERBOT_API_SECRET = _resolve_userbot_secret()
HEADERS = {
    "x-userbot-secret": USERBOT_API_SECRET,
    "Content-Type": "application/json",
}


async def notify_backend_uzs_payment(text: str, source: str) -> None:
    async with httpx.AsyncClient(timeout=15.0) as http:
        resp = await http.post(
            f"{BACKEND_URL}/api/userbot/uzs-payment-detected",
            headers=HEADERS,
            json={"text": text, "source": source},
        )
        resp.raise_for_status()
        logger.info("CardXabar auto-match response (%s): %s", source, resp.json())


async def main() -> None:
    if not TG_API_ID or not TG_API_HASH:
        logger.error("TG_API_ID and TG_API_HASH are required.")
        return

    session_obj = (
        StringSession(CARDXABAR_SESSION_STRING)
        if CARDXABAR_SESSION_STRING
        else CARDXABAR_SESSION_NAME
    )
    client = TelegramClient(session_obj, TG_API_ID, TG_API_HASH)

    @client.on(events.NewMessage(incoming=True))
    async def handle_card_notification(event: events.NewMessage.Event) -> None:
        sender = await event.get_sender()
        if sender is None or getattr(sender, "is_self", False):
            return

        sender_username = (getattr(sender, "username", "") or "").lower()
        if sender_username not in CARD_NOTIFY_BOTS:
            return

        msg_text = (getattr(event.message, "raw_text", "") or "").strip()
        if not msg_text:
            return

        logger.info("Incoming message from @%s (%d chars)", sender_username, len(msg_text))
        try:
            await notify_backend_uzs_payment(msg_text, f"{sender_username}_readonly")
        except Exception:
            logger.exception("Failed to forward @%s message to backend", sender_username)

    await client.start()
    me = await client.get_me()
    logger.info(
        "Read-only CardXabar listener active on @%s (id=%s) — watching %s only.",
        getattr(me, "username", "unknown"),
        me.id,
        ", ".join(sorted(CARD_NOTIFY_BOTS)),
    )
    await client.run_until_disconnected()


if __name__ == "__main__":
    asyncio.run(main())
