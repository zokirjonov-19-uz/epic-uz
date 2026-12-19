# Render 1-Oylik Serverga Joylash Yo'riqnomasi (`epic-uz`)

Ushbu loyiha Render'da **1 ta Web Service** (Starter tarif — **\$7/oy**, 24/7 uxlamasdan ishlaydi + 1 GB Persistent Disk bilan ma'lumotlar bazasi saqlanib qoladi) ichida to'liq ishlaydi:
- **Telegram Mini App** (HTTPS)
- **Backend API + Socket.IO** (Rocket, PvP, TvT, Race, 7 ta Play Hub o'yini, Admin Panel)
- **Telegram Bot (`@uz_epic_bot`)** — avtomatik HTTPS Menu Button + Telegram Stars to'lovi
- **Python Userbot (`@EpickV2`)** — ixtiyoriy, `TG_API_ID`, `TG_API_HASH`, `TG_SESSION_STRING` kiritilsa avtomatik ishga tushadi

## 1-qadam: Render'da Blueprint yaratish
1. [https://dashboard.render.com](https://dashboard.render.com) ga kiring (GitHub hisobingiz `zokirjonov-19-uz` bilan).
2. Yuqoridan **New +** -> **Blueprint** ni bosing.
3. **`zokirjonov-19-uz/epic-uz`** repozitoriyini tanlang. Render `render.yaml` faylini avtomatik topadi!

## 2-qadam: Maxfiy kalitlarni kiritish (Environment Variables)
Blueprint ekranida faqat quyidagi maxfiy qiymatlarni kiriting (qolgan barchasi — `@uz_epic_bot`, `@EpickV2_uz`, `@zokirjonov19`, `@EpickV2`, TON hamyon, Admin ID `7559431670` — allaqachon `render.yaml` da to'ldirilgan!):
- `BOT_TOKEN` — `@BotFather` tokeni
- `TONCENTER_API_KEY` — TonCenter API kaliti
- `TG_API_ID` — `my.telegram.org` dan olingan API ID *(Userbot uchun)*
- `TG_API_HASH` — `my.telegram.org` dan olingan API Hash *(Userbot uchun)*
- `TG_SESSION_STRING` — `@EpickV2` Telethon StringSession *(ixtiyoriy — Userbotni 24/7 ishlatish uchun)*

## 3-qadam: Deploy va `@EpickV2` Userbot'ni ulash
- **Apply / Deploy** tugmasini bosing (Docker build ~3–4 daqiqa davom etadi).
- Deploy tugagach, Render sizga **`https://epic-uz.onrender.com`** kabi HTTPS manzil beradi.
- Bot yoqilishi bilan **`@uz_epic_bot`** ning **Menu Button ("start")** va `/start` tugmasi o'sha HTTPS manzilga **avtomatik** sozlanadi!
- **Render Free tarifida Userbot (`@EpickV2`) ni ulash (Shell kerak emas!):**
  1. `@uz_epic_bot` -> Mini App -> **Admin Panel** -> **Userbot** bo'limiga kiring (faqat Admin ID `7559431670` ko'ra oladi).
  2. `+2348104792386` raqamiga **Telegram kodi yuborish** -> kodni kiritib **Tasdiqlash** bosing.
  3. Chiqqan `TG_SESSION_STRING` kodini **Nusxalash** bosib, Render -> **Environment** -> `TG_SESSION_STRING` ga qo'shib **Save** bosing.

> **Eslatma (Render Free haqida):** Render Free tarifida server 15 daqiqa faoliyatsiz qolsa uxlaydi va Persistent Disk yo'qligi sababli SQLite bazasi qayta ishga tushganda yangilanadi. Doimiy 24/7 ishlashi va foydalanuvchi ma'lumotlari saqlanishi uchun Render **Starter (\$7/oy)** tarifiga o'tish tavsiya etiladi.
