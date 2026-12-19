import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import { config } from './config.js';
import { seedDatabase } from './db/seed.js';
import { setDropBroadcaster, getRecentLiveDrops, getAllGifts, recordLiveDrop } from './services/giftCatalog.js';
import { RocketEngine } from './games/rocketEngine.js';
import { PvpEngine } from './games/pvpEngine.js';
import { TvtEngine } from './games/tvtEngine.js';
import { RaceEngine } from './games/raceEngine.js';
import { apiRouter } from './routes/api.js';
import { adminRouter } from './routes/admin.js';
import { userbotRouter } from './routes/userbot.js';
import { createGamesRouter } from './routes/games.js';
import { startTelegramBot } from './bot/telegramBot.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 1. Initialize SQLite schema & seed catalog
seedDatabase();

const app = express();
const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  },
});

app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '2mb' }));

// 2. Wire Live Drops Socket.IO broadcaster
setDropBroadcaster((drop) => {
  io.emit('live:drop', drop);
});

// 3. Boot real-time multiplayer game loops
const rocket = new RocketEngine(io);
const pvp = new PvpEngine(io);
const tvt = new TvtEngine(io);
const race = new RaceEngine(io);

// Ambient live drop ticker every 14 seconds so header looks alive like @epic_gift_bot
const ambientGifts = getAllGifts().filter((g) => !g.is_balance_reward && g.price >= 0.45 && g.price <= 600);
const ambientUsers = ['elasti', 'Raven_VIP', 'kyugsu', 'venobo3', 'Misty', 'Zebrijwon19', 'nolan', 'Chog', 'Tempest'];
setInterval(() => {
  if (io.engine.clientsCount > 0 && ambientGifts.length > 0) {
    const g = ambientGifts[Math.floor(Math.random() * ambientGifts.length)];
    const u = ambientUsers[Math.floor(Math.random() * ambientUsers.length)];
    recordLiveDrop(null, u, g, 'winter', 'case');
  }
}, 14000);

// 4. Socket.IO initial snapshot on connect
io.on('connection', (socket) => {
  socket.emit('live:drops_init', getRecentLiveDrops(20));
  socket.emit('rocket:state', rocket.getState());
  socket.emit('pvp:state', pvp.getState());
  socket.emit('tvt:state', tvt.getState());
  socket.emit('race:state', race.getState());
});

// 5. API routes & dynamic TonConnect manifest
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: Date.now() });
});
app.get('/tonconnect-manifest.json', (req, res) => {
  const origin =
    config.publicAppUrl && config.publicAppUrl.startsWith('http')
      ? config.publicAppUrl.replace(/\/$/, '')
      : `${req.headers['x-forwarded-proto'] || req.protocol}://${req.get('host')}`;
  res.json({
    url: origin,
    name: 'Epic Gift',
    iconUrl: `${origin}/gifts/diamond_ring.webp`,
  });
});
app.use('/api', apiRouter);
app.use('/api/games', createGamesRouter({ rocket, pvp, tvt, race }));
app.use('/api/admin', adminRouter);
app.use('/api/userbot', userbotRouter);

// 6. Serve built frontend if present (production single-port deployment)
const frontendDist = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// 7. Start Telegram Bot (when BOT_TOKEN is provided)
startTelegramBot();

server.listen(config.port, '0.0.0.0', () => {
  console.log(`[Epic Gift] Backend + Socket.IO running on http://0.0.0.0:${config.port}`);
});
