"""
Epic Gift — Telegram NFT Gift Relayer Userbot (@giftbackpack architecture)
==========================================================================
Listens for incoming Telegram Star Gifts / Collectible NFT Gifts sent to this
relayer account, credits the sender's Backpack via the Node.js backend, and
executes queued outgoing gift withdrawals automatically.

Setup:
  1. pip install -r requirements.txt
  2. cp .env.example .env  (fill TG_API_ID, TG_API_HASH, USERBOT_API_SECRET)
  3. python gift_relayer.py
"""

import asyncio
import logging
import os
from typing import Any, Dict, Optional

import httpx
from dotenv import load_dotenv
from telethon import TelegramClient, events
from telethon.sessions import StringSession
from telethon.tl import functions, types

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("epic-gift-userbot")

TG_API_ID = int(os.getenv("TG_API_ID", "0"))
TG_API_HASH = os.getenv("TG_API_HASH", "")
TG_SESSION_NAME = os.getenv("TG_SESSION_NAME", "epickv2_relayer")
TG_SESSION_STRING = os.getenv("TG_SESSION_STRING", "").strip()
BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:4000").rstrip("/")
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
POLL_INTERVAL = int(os.getenv("POLL_INTERVAL_SECONDS", "5"))
DRY_RUN = os.getenv("DRY_RUN", "true").lower() == "true"

HEADERS = {
    "x-userbot-secret": USERBOT_API_SECRET,
    "Content-Type": "application/json",
}


async def notify_backend_gift_received(payload: Dict[str, Any]) -> None:
    async with httpx.AsyncClient(timeout=15.0) as http:
        resp = await http.post(
            f"{BACKEND_URL}/api/userbot/gift-received",
            headers=HEADERS,
            json=payload,
        )
        resp.raise_for_status()
        logger.info("Credited gift deposit to backend: %s", resp.json())


async def fetch_pending_withdrawals() -> list[Dict[str, Any]]:
    async with httpx.AsyncClient(timeout=15.0) as http:
        resp = await http.get(
            f"{BACKEND_URL}/api/userbot/pending-withdrawals",
            headers=HEADERS,
        )
        resp.raise_for_status()
        return resp.json().get("withdrawals", [])


async def report_withdrawal_status(
    withdrawal_id: str,
    status: str,
    tx_ref: str = "",
    error_message: str = "",
) -> None:
    async with httpx.AsyncClient(timeout=15.0) as http:
        resp = await http.post(
            f"{BACKEND_URL}/api/userbot/withdrawals/{withdrawal_id}/status",
            headers=HEADERS,
            json={
                "status": status,
                "txRef": tx_ref,
                "errorMessage": error_message,
            },
        )
        resp.raise_for_status()


def extract_gift_metadata(action: Any) -> Optional[Dict[str, Any]]:
    """Parse Telethon MessageActionStarGift / MessageActionStarGiftUnique objects."""
    action_cls = type(action).__name__
    if "StarGift" not in action_cls:
        return None

    gift_obj = getattr(action, "gift", None)
    if gift_obj is None:
        return None

    title = getattr(gift_obj, "title", None) or getattr(gift_obj, "slug", "Telegram Gift")
    slug = getattr(gift_obj, "slug", str(getattr(gift_obj, "id", "gift")))
    stars = getattr(gift_obj, "stars", 500) or 500
    # Convert Stars floor price to approximate TON valuation (configurable)
    approx_ton = round(float(stars) * 0.004, 2)

    skin = "Collectible"
    attributes = getattr(gift_obj, "attributes", None) or []
    for attr in attributes:
        if type(attr).__name__ == "StarGiftAttributeModel":
            skin = getattr(attr, "name", skin)
            break

    return {
        "giftSlug": str(slug),
        "giftName": str(title),
        "skin": str(skin),
        "price": max(0.5, approx_ton),
    }


async def process_withdrawals_loop(client: TelegramClient) -> None:
    """Continuously polls backend for queued withdrawals and transfers NFT gifts."""
    logger.info("Withdrawal worker started (poll=%ss, dry_run=%s)", POLL_INTERVAL, DRY_RUN)
    while True:
        try:
            withdrawals = await fetch_pending_withdrawals()
            for item in withdrawals:
                w_id = item["id"]
                target_user = item.get("target_username") or int(item["target_telegram_id"])
                tg_msg_id = item.get("tg_gift_msg_id")

                logger.info(
                    "Processing withdrawal %s -> target=%s gift=%s",
                    w_id,
                    target_user,
                    item.get("gift_name"),
                )
                await report_withdrawal_status(w_id, "processing")

                try:
                    if DRY_RUN:
                        await asyncio.sleep(1.5)
                        await report_withdrawal_status(
                            w_id,
                            "completed",
                            tx_ref=f"dryrun_transfer_{w_id[:8]}",
                        )
                        logger.info("[DRY_RUN] Marked withdrawal %s completed", w_id)
                    else:
                        peer = await client.get_input_entity(target_user)
                        if not tg_msg_id:
                            raise RuntimeError(
                                "Gift has no on-account tg_gift_msg_id; purchase or stock matching gift on relayer account."
                            )
                        # Official MTProto Star Gift transfer call (requires 25 Stars transfer fee on account)
                        input_gift = types.InputSavedStarGiftUser(msg_id=int(tg_msg_id))
                        result = await client(
                            functions.payments.TransferStarGiftRequest(
                                stargift=input_gift,
                                to_id=peer,
                            )
                        )
                        await report_withdrawal_status(
                            w_id,
                            "completed",
                            tx_ref=f"tg_transfer_{getattr(result, 'id', w_id[:8])}",
                        )
                        logger.info("Transferred Star Gift for withdrawal %s", w_id)
                except Exception as exc:
                    logger.exception("Failed withdrawal %s", w_id)
                    await report_withdrawal_status(w_id, "rejected", error_message=str(exc))

        except Exception as exc:
            logger.warning("Withdrawal poll error: %s", exc)

        await asyncio.sleep(POLL_INTERVAL)


async def main() -> None:
    if not TG_API_ID or not TG_API_HASH:
        logger.error("Set TG_API_ID and TG_API_HASH in userbot/.env before running.")
        return

    session_obj = StringSession(TG_SESSION_STRING) if TG_SESSION_STRING else TG_SESSION_NAME
    client = TelegramClient(session_obj, TG_API_ID, TG_API_HASH)

    BOT_USERNAME = os.getenv("BOT_USERNAME", "uz_epic_bot")
    CHANNEL_USERNAME = os.getenv("CHANNEL_USERNAME", "EpickV2_uz")
    SUPPORT_USERNAME = os.getenv("SUPPORT_USERNAME", "zokirjonov19")
    last_reply_at: Dict[int, float] = {}

    CARD_NOTIFY_BOTS = {"cardxabarbot", "humocardbot"}

    async def notify_backend_uzs_payment(text: str, source: str) -> None:
        async with httpx.AsyncClient(timeout=15.0) as http:
            resp = await http.post(
                f"{BACKEND_URL}/api/userbot/uzs-payment-detected",
                headers=HEADERS,
                json={"text": text, "source": source},
            )
            resp.raise_for_status()
            logger.info("CardXabar auto-match result: %s", resp.json())

    @client.on(events.NewMessage(incoming=True))
    async def handle_incoming_message(event: events.NewMessage.Event) -> None:
        msg = event.message
        sender = await event.get_sender()
        if sender is None or getattr(sender, "is_self", False):
            return

        sender_username = (getattr(sender, "username", "") or "").lower()
        msg_text = (getattr(msg, "raw_text", "") or "").strip()

        # 0. Automatic @CardXabarBot / @HUMOcardbot incoming UZS payment listener
        if sender_username in CARD_NOTIFY_BOTS and msg_text:
            try:
                await notify_backend_uzs_payment(msg_text, sender_username)
            except Exception:
                logger.exception("Failed to forward %s message to backend", sender_username)
            return

        if getattr(sender, "bot", False):
            return

        action = getattr(msg, "action", None)
        meta = extract_gift_metadata(action) if action is not None else None

        # 1. Handle incoming Telegram NFT Star Gift
        if meta:
            payload = {
                "telegramId": str(sender.id),
                "username": getattr(sender, "username", "") or "",
                "firstName": getattr(sender, "first_name", "") or "Player",
                "tgGiftMsgId": str(msg.id),
                **meta,
            }
            logger.info("Incoming Telegram Gift detected from %s: %s", sender.id, payload)
            try:
                await notify_backend_gift_received(payload)
                await event.reply(
                    f"🎁 Gift '{meta['giftName']}' received and credited to your EpicV2 Backpack!\n\n"
                    f"🚀 Open app: @{BOT_USERNAME}"
                )
            except Exception:
                logger.exception("Failed to notify backend for msg %s", msg.id)
            return

        # 2. Auto-reply to regular private messages / stickers (with 30s per-user cooldown)
        if event.is_private and action is None:
            now = asyncio.get_event_loop().time()
            prev = last_reply_at.get(sender.id, 0.0)
            if now - prev < 30.0:
                return
            last_reply_at[sender.id] = now

            reply_text = (
                "🎁 **Salom! Bu EpicV2 rasmiy Gift Relayer (@EpickV2).**\n\n"
                "Sovg'angizni (Telegram NFT Gift) o'yinga kiritish uchun uni to'g'ridan-to'g'ri shu akkauntga yuboring — "
                "u avtomatik ravishda **Ryukzak (Backpack)** bo'limingizga qo'shiladi!\n\n"
                f"🚀 O'yinni boshlash: @{BOT_USERNAME}\n"
                f"👥 Rasmiy kanal: @{CHANNEL_USERNAME}\n"
                f"🆘 Qo'llab-quvvatlash: @{SUPPORT_USERNAME}"
            )
            try:
                await event.reply(reply_text)
                logger.info("Sent auto-reply to user %s", sender.id)
            except Exception:
                logger.exception("Failed to send auto-reply to %s", sender.id)

    await client.start()
    me = await client.get_me()
    logger.info("Gift Relayer Userbot connected as @%s (id=%s)", me.username, me.id)

    asyncio.create_task(process_withdrawals_loop(client))
    await client.run_until_disconnected()


if __name__ == "__main__":
    asyncio.run(main())
