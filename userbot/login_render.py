"""
Interactive 1-command Telethon login helper for Render Shell.
Saves the authorized session directly to Render's Persistent Disk (/var/data)
so @EpickV2 starts automatically and survives redeploys without pasting secrets
into chat or GitHub.

Usage in Render Shell:
  /app/userbot/.venv/bin/python /app/userbot/login_render.py
"""

import asyncio
import getpass
import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from telethon import TelegramClient
from telethon.errors import SessionPasswordNeededError
from telethon.sessions import StringSession

load_dotenv()

LOCK_FILE = Path("/tmp/epickv2_login.lock")
DEFAULT_PHONE = "+2348104792386"


def resolve_session_base() -> str:
    env_name = os.getenv("TG_SESSION_NAME", "").strip()
    if env_name:
        return env_name
    if Path("/var/data").is_dir():
        return "/var/data/epickv2_relayer"
    return str(Path(__file__).resolve().parent / "epickv2_relayer")


async def main() -> None:
    api_id_raw = os.getenv("TG_API_ID", "").strip()
    api_hash = os.getenv("TG_API_HASH", "").strip()

    if not api_id_raw or not api_hash:
        print(
            "\n[XATO] Render Environment Variables ichida TG_API_ID yoki TG_API_HASH topilmadi!\n"
            "Avval Render -> Environment bo'limiga TG_API_ID va TG_API_HASH ni qo'shing.\n"
        )
        sys.exit(1)

    try:
        api_id = int(api_id_raw)
    except ValueError:
        print("\n[XATO] TG_API_ID faqat raqamlardan iborat bo'lishi kerak.\n")
        sys.exit(1)

    session_base = resolve_session_base()
    session_file = Path(f"{session_base}.session")
    session_file.parent.mkdir(parents=True, exist_ok=True)

    LOCK_FILE.write_text(str(os.getpid()), encoding="utf-8")
    client = TelegramClient(session_base, api_id, api_hash)

    try:
        await client.connect()

        if not await client.is_user_authorized():
            phone_input = input(
                f"Telefon raqamni kiriting [Enter = {DEFAULT_PHONE}]: "
            ).strip()
            phone = phone_input or DEFAULT_PHONE

            print(f"\n{phone} raqamiga Telegram kodi yuborilmoqda...")
            await client.send_code_request(phone)
            code = input("Telegram'dan kelgan kodni kiriting: ").strip().replace(" ", "")

            try:
                await client.sign_in(phone=phone, code=code)
            except SessionPasswordNeededError:
                password = getpass.getpass("2FA bulutli parolni kiriting: ")
                await client.sign_in(password=password)

        me = await client.get_me()
        session_string = StringSession.save(client.session)
        await client.disconnect()

        if session_file.exists():
            os.chmod(session_file, 0o600)

        username = f"@{me.username}" if getattr(me, "username", None) else "(usernamesiz)"
        print("\n============================================================")
        print(f"[TAYYOR] Muvaffaqiyatli kirildi: {username} (ID: {me.id})")
        print(f"Sessiya saqlandi: {session_file}")

        if os.path.ismount("/var/data"):
            print(
                "\nRender Persistent Disk (/var/data) ulangan!"
                "\n@EpickV2 5-10 soniya ichida avtomatik ishga tushadi va"
                "\nqayta deploy bo'lganda ham sessiya o'chib ketmaydi."
            )
        else:
            print(
                "\n[DIQQAT] Render'da Persistent Disk (/var/data) ulanmagan!"
                "\n@EpickV2 hozir 5-10 soniya ichida ishga tushadi, lekin keyingi"
                "\nredeployda sessiya o'chib ketmasligi uchun quyidagi satrni"
                "\nRender -> Environment -> TG_SESSION_STRING ga qo'shib saqlang:\n"
            )
            print(session_string)
            print("\n(Ushbu satrni hech kimga yubormang!)")
        print("============================================================\n")
    finally:
        if client.is_connected():
            await client.disconnect()
        if LOCK_FILE.exists():
            LOCK_FILE.unlink()


if __name__ == "__main__":
    asyncio.run(main())
