"""
Non-interactive JSON CLI helper for logging in @EpickV2 from the Admin Panel.
Reads JSON payload from stdin so OTP codes and 2FA passwords are never passed
as process command-line arguments.

Modes:
  python web_auth.py send-code    (stdin: {"phone": "+234..."})
  python web_auth.py verify-code  (stdin: {"code": "12345", "password": ""})
"""

import asyncio
import json
import os
import shutil
import sys
from pathlib import Path

from dotenv import load_dotenv
from telethon import TelegramClient
from telethon.errors import (
    FloodWaitError,
    PasswordHashInvalidError,
    PhoneCodeExpiredError,
    PhoneCodeInvalidError,
    PhoneNumberInvalidError,
    SessionPasswordNeededError,
)
from telethon.sessions import StringSession

load_dotenv()

TEMP_SESSION_BASE = "/tmp/epickv2_web_auth"
TEMP_STATE_FILE = Path("/tmp/epickv2_web_auth_state.json")


def resolve_target_session_base() -> str:
    env_name = os.getenv("TG_SESSION_NAME", "").strip()
    if env_name:
        return env_name
    if Path("/var/data").is_dir():
        return "/var/data/epickv2_relayer"
    return str(Path(__file__).resolve().parent / "epickv2_relayer")


def emit(data: dict, code: int = 0) -> None:
    print(json.dumps(data, ensure_ascii=False))
    sys.exit(code)


def get_api_creds() -> tuple[int, str]:
    api_id_raw = os.getenv("TG_API_ID", "").strip()
    api_hash = os.getenv("TG_API_HASH", "").strip()
    if not api_id_raw or not api_hash:
        emit(
            {
                "ok": False,
                "error": "Render Environment ichida TG_API_ID yoki TG_API_HASH kiritilmagan.",
            }
        )
    try:
        return int(api_id_raw), api_hash
    except ValueError:
        emit({"ok": False, "error": "TG_API_ID noto'g'ri formatda (raqam bo'lishi kerak)."})
    raise RuntimeError("unreachable")


def cleanup_temp() -> None:
    for suffix in (".session", ".session-journal"):
        p = Path(f"{TEMP_SESSION_BASE}{suffix}")
        if p.exists():
            p.unlink(missing_ok=True)
    TEMP_STATE_FILE.unlink(missing_ok=True)


async def handle_send_code(payload: dict) -> None:
    phone = str(payload.get("phone", "")).strip()
    if not phone:
        emit({"ok": False, "error": "Telefon raqam kiritilmadi."})

    api_id, api_hash = get_api_creds()
    cleanup_temp()

    client = TelegramClient(TEMP_SESSION_BASE, api_id, api_hash)
    try:
        await client.connect()
        sent = await client.send_code_request(phone)
        TEMP_STATE_FILE.write_text(
            json.dumps({"phone": phone, "phone_code_hash": sent.phone_code_hash}),
            encoding="utf-8",
        )
        await client.disconnect()
        emit(
            {
                "ok": True,
                "message": f"{phone} raqamiga Telegram kodi yuborildi.",
            }
        )
    except PhoneNumberInvalidError:
        emit({"ok": False, "error": "Telefon raqam noto'g'ri (+ bilan to'liq kiriting)."})
    except FloodWaitError as e:
        emit({"ok": False, "error": f"Telegram cheklovi: {e.seconds} soniya kuting."})
    except Exception as e:
        emit({"ok": False, "error": f"Kod yuborishda xato: {e}"})
    finally:
        if client.is_connected():
            await client.disconnect()


async def handle_verify_code(payload: dict) -> None:
    code = str(payload.get("code", "")).strip().replace(" ", "").replace("-", "")
    password = str(payload.get("password", "")).strip()

    if not TEMP_STATE_FILE.exists():
        emit({"ok": False, "error": "Avval 'Kod yuborish' tugmasini bosing."})

    state = json.loads(TEMP_STATE_FILE.read_text(encoding="utf-8"))
    phone = state["phone"]
    phone_code_hash = state["phone_code_hash"]

    api_id, api_hash = get_api_creds()
    client = TelegramClient(TEMP_SESSION_BASE, api_id, api_hash)
    try:
        await client.connect()
        if not await client.is_user_authorized():
            if code:
                try:
                    await client.sign_in(
                        phone=phone,
                        code=code,
                        phone_code_hash=phone_code_hash,
                    )
                except SessionPasswordNeededError:
                    if not password:
                        emit(
                            {
                                "ok": False,
                                "needsPassword": True,
                                "error": "Bu akkauntda 2FA (bulutli parol) yoqilgan. Parolni kiriting.",
                            }
                        )
                    await client.sign_in(password=password)
            elif password:
                await client.sign_in(password=password)
            else:
                emit({"ok": False, "error": "Telegram kodini kiriting."})

        me = await client.get_me()
        session_string = StringSession.save(client.session)
        await client.disconnect()

        # Copy authorized session into active TG_SESSION_NAME path so start.sh picks it up immediately
        target_base = resolve_target_session_base()
        target_session = Path(f"{target_base}.session")
        target_session.parent.mkdir(parents=True, exist_ok=True)
        temp_session = Path(f"{TEMP_SESSION_BASE}.session")
        if temp_session.exists():
            staging = Path(f"{target_base}.session.tmp")
            shutil.copy2(temp_session, staging)
            os.chmod(staging, 0o600)
            os.replace(staging, target_session)

        cleanup_temp()

        emit(
            {
                "ok": True,
                "username": getattr(me, "username", "") or "",
                "userId": int(me.id),
                "sessionString": session_string,
            }
        )
    except PhoneCodeInvalidError:
        emit({"ok": False, "error": "Kiritilgan kod noto'g'ri. Qayta tekshiring."})
    except PhoneCodeExpiredError:
        cleanup_temp()
        emit({"ok": False, "error": "Kod muddati tugagan. Yangidan 'Kod yuborish' bosing."})
    except PasswordHashInvalidError:
        emit({"ok": False, "needsPassword": True, "error": "2FA parol noto'g'ri."})
    except FloodWaitError as e:
        emit({"ok": False, "error": f"Telegram cheklovi: {e.seconds} soniya kuting."})
    except Exception as e:
        emit({"ok": False, "error": f"Kirishda xato: {e}"})
    finally:
        if client.is_connected():
            await client.disconnect()


async def main() -> None:
    if len(sys.argv) < 2:
        emit({"ok": False, "error": "Action missing"})
    action = sys.argv[1]
    raw = sys.stdin.read().strip()
    payload = json.loads(raw) if raw else {}

    if action == "send-code":
        await handle_send_code(payload)
    elif action == "verify-code":
        await handle_verify_code(payload)
    else:
        emit({"ok": False, "error": f"Unknown action: {action}"})


if __name__ == "__main__":
    asyncio.run(main())
