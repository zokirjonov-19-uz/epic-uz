# Epic Gift — 1:1 Telegram Mini App, Bot & NFT Gift Relayer

To'liq **1 ga 1** arxitekturada yozilgan Telegram NFT Gift platformasi (`@epic_gift_bot` funksionalligi asosida).

## Tarkibi
1. **`frontend/`** — React 18 + TypeScript + Vite + TonConnect UI + Socket.IO Mini App:
   - **Home**: Live Drops lentasi, Rocket / PvP Hub / Play Hub bannerlari va **28 ta keys** (`Free 24h`, `Free`, `Farm`, `Winter`, `Hell`, `Heaven`, `Movie`, `Telegram`, `Space`, `18+`, `Money`, `Pepe`, `Black`, `Onyx Black`, `Arm`, `Heart`, `Oscar`, `Fortune`, `Ring`, `Gem`, `Magic`, `Peach`, `Snoop`, `Kitty`, `Cap`, `Epic`, `VIP`, `Elite`).
   - **Rocket (Crash)**: Real-time Socket.IO raketa, 5s taymer, koeffitsiyentlar tarixi, Auto Cashout, jonli o'yinchilar.
   - **PvP Hub**: `PvP Jackpot` (ulushlar doirasi + ruletka), `TvT` (Ice vs Fire jamoaviy jang + proporsional yutuq taqsimoti), `PvP Leaderboard`.
   - **Play Hub (7 ta o'yin)**: `Upgrade`, `Race` (6 personaj + Photo Finish), `Mines` (5x5, 3–24 mina), `Spins` (6x5 slot, Buy Features, Double Chance, Auto Spin), `Plinko` (Easy/Medium/Hard), `Dice` (0–100 slayder), `Crafts` (9 slot, Safe x3 / Normal x5 / Risky x100).
   - **Navigatsiya**: `Backpack` (Sotish / Userbot orqali yechib olish), `Invite` (10% referal), `Leaderboard` (Global + PvP), `Earn` (Vazifalar + Promokodlar), `Admin Panel`.
2. **`backend/`** — Node.js + TypeScript + Express + Socket.IO + SQLite (`better-sqlite3`) + `grammY` Telegram Bot:
   - Telegram Mini App `initData` HMAC-SHA256 tekshiruvi
   - TON TonConnect depozit intentlari + TonCenter API v2 blokcheyn tekshiruvi
   - Barcha 10 o'yinning server-authoritative dvigatellari
   - Admin API (`users`, `cases/RTP`, `withdrawals`, `promocodes`, `stats`)
   - Userbot ko'prik API (`/api/userbot/*`)
3. **`userbot/`** — Python `Telethon` Userbot (`@giftbackpack` modeli):
   - Kiruvchi Telegram Star Gift / Collectible NFT sovg'alarni tinglab foydalanuvchi Backpack'iga avtomatik qo'shadi
   - Navbatdagi Withdraw so'rovlarini `TransferStarGiftRequest` orqali foydalanuvchiga avtomatik yuboradi

---

## Ishga tushirish

### 1. Konfiguratsiya (`.env`)
`backend/.env` faylida quyidagilarni to'ldiring:
- `BOT_TOKEN` — `@BotFather` dan olingan token
- `PUBLIC_APP_URL` — Mini App joylangan HTTPS domen
- `TON_WALLET_ADDRESS` — Depozitlar tushadigan TON hamyon manzili
- `TONCENTER_API_KEY` — TonCenter API kaliti (avtomatik blokcheyn tasdiqlash uchun)
- `ADMIN_TELEGRAM_IDS` — Admin Telegram ID'lari (vergul bilan ajratilgan)
- `USERBOT_API_SECRET` — Backend va Python Userbot o'rtasidagi maxfiy kalit

### 2. Backend & Frontendni ishga tushirish
```bash
npm run install:all
npm run build
npm run start
```
Yoki development rejimida (2 ta terminalda):
```bash
npm run dev:backend   # http://localhost:4000
npm run dev:frontend  # http://localhost:5173
```

### 3. Python Userbotni ishga tushirish (`@giftbackpack`)
```bash
cd userbot
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# .env ichiga TG_API_ID, TG_API_HASH va USERBOT_API_SECRET yozing
python gift_relayer.py
```
