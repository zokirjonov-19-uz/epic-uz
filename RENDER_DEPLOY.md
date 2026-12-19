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

## 3-qadam: Deploy!
- **Apply / Deploy** tugmasini bosing (Docker build ~3–4 daqiqa davom etadi).
- Deploy tugagach, Render sizga **`https://epic-uz.onrender.com`** kabi HTTPS manzil beradi.
- Bot yoqilishi bilan **`@uz_epic_bot`** ning **Menu Button ("Open App")** va `/start` tugmasi o'sha HTTPS manzilga **avtomatik** sozlanadi!

> **Muhim eslatma:** Render'da deploy bo'lgach, ushbu test VM'dagi eski `@uz_epic_bot` polling'i bilan to'qnashuv (`409 Conflict`) bo'lmasligi uchun faqat bitta serverda botni ishlatish kerak. Render ishga tushganidan so'ng menga aytsangiz, bu yerdagi vaqtinchalik serverni o'chirib qo'yaman!
