import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import { config } from './config.js';
import { flushCloudBackup, restoreSqliteFromCloud, startCloudBackupLoop } from './db/cloudSync.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function bootstrap() {
  // 0. Restore persistent SQLite snapshot from PostgreSQL (DATABASE_URL) BEFORE opening better-sqlite3
  await restoreSqliteFromCloud();

  // Dynamic imports ensure better-sqlite3 opens the freshly restored DB file
  const { db } = await import('./db/database.js');
  const { seedDatabase, rebuildPaidCasePools } = await import('./db/seed.js');
  const { setDropBroadcaster, getRecentLiveDrops } = await import('./services/giftCatalog.js');
  const { startLivePriceSync } = await import('./services/priceSyncService.js');
  const { RocketEngine } = await import('./games/rocketEngine.js');
  const { PvpEngine } = await import('./games/pvpEngine.js');
  const { TvtEngine } = await import('./games/tvtEngine.js');
  const { RaceEngine } = await import('./games/raceEngine.js');
  const { apiRouter } = await import('./routes/api.js');
  const { adminRouter } = await import('./routes/admin.js');
  const { userbotRouter } = await import('./routes/userbot.js');
  const { createGamesRouter } = await import('./routes/games.js');
  const { startTelegramBot } = await import('./bot/telegramBot.js');

  // 1. Initialize SQLite schema & seed catalog
  seedDatabase();
  startCloudBackupLoop(db);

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

  // 3b. Sync live Telegram NFT Gift floor prices (MRKT / Portals / Getgems / Fragment) & rebalance paid case tiers
  startLivePriceSync(io, () => {
    rebuildPaidCasePools();
  });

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

  // Flush final DB backup to PostgreSQL on Render shutdown / redeploy
  let shuttingDown = false;
  const gracefulShutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    await flushCloudBackup();
    process.exit(0);
  };
  process.on('SIGTERM', () => { void gracefulShutdown(); });
  process.on('SIGINT', () => { void gracefulShutdown(); });

  server.listen(config.port, '0.0.0.0', () => {
    console.log(`[Epic Gift] Backend + Socket.IO running on http://0.0.0.0:${config.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[Epic Gift] Fatal bootstrap error:', err);
  process.exit(1);
});
