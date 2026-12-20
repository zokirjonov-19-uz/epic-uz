import { Router } from 'express';
import { authMiddleware, type AuthedRequest } from '../auth/telegramAuth.js';
import type { RocketEngine } from '../games/rocketEngine.js';
import type { PvpEngine } from '../games/pvpEngine.js';
import type { TvtEngine, TeamSide } from '../games/tvtEngine.js';
import type { RaceEngine } from '../games/raceEngine.js';
import type { ArenaEngine } from '../games/arenaEngine.js';
import {
  cashoutMinesGame,
  getActiveMinesSession,
  playCrafts,
  playDice,
  playPlinko,
  playSpins,
  playUpgrade,
  PLINKO_TABLES,
  revealMinesTile,
  startMinesGame,
  type CraftMode,
  type PlinkoDifficulty,
} from '../games/playHubGames.js';
import { getEscapeState, playEscape } from '../games/escapeEngine.js';

export function createGamesRouter(engines: {
  rocket: RocketEngine;
  pvp: PvpEngine;
  tvt: TvtEngine;
  race: RaceEngine;
  arena: ArenaEngine;
}) {
  const router = Router();
  router.use(authMiddleware);

  // ===== ROCKET =====
  router.get('/rocket/state', (_req, res) => {
    res.json(engines.rocket.getState());
  });
  router.post('/rocket/bet', (req: AuthedRequest, res) => {
    try {
      const { amount, autoCashout } = req.body || {};
      res.json(engines.rocket.placeBet(req.user!.id, Number(amount), autoCashout ? Number(autoCashout) : undefined));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Rocket bet failed' });
    }
  });
  router.post('/rocket/cashout', (req: AuthedRequest, res) => {
    try {
      res.json(engines.rocket.cashout(req.user!.id));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Cashout failed' });
    }
  });

  // ===== PVP JACKPOT =====
  router.get('/pvp/state', (_req, res) => {
    res.json(engines.pvp.getState());
  });
  router.post('/pvp/join', (req: AuthedRequest, res) => {
    try {
      const { amount = 0, inventoryIds = [] } = req.body || {};
      res.json(engines.pvp.joinBattle(req.user!.id, Number(amount), inventoryIds));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to join PvP' });
    }
  });

  // ===== TVT ICE VS FIRE =====
  router.get('/tvt/state', (_req, res) => {
    res.json(engines.tvt.getState());
  });
  router.post('/tvt/join', (req: AuthedRequest, res) => {
    try {
      const { team, amount = 0, inventoryIds = [] } = req.body || {};
      if (team !== 'ice' && team !== 'fire') {
        res.status(400).json({ error: 'Choose ice or fire' });
        return;
      }
      res.json(engines.tvt.joinTeam(req.user!.id, team as TeamSide, Number(amount), inventoryIds));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to join TvT' });
    }
  });

  // ===== RACE =====
  router.get('/race/state', (_req, res) => {
    res.json(engines.race.getState());
  });
  router.post('/race/bet', (req: AuthedRequest, res) => {
    try {
      const { racerId, amount } = req.body || {};
      res.json(engines.race.placeBet(req.user!.id, String(racerId), Number(amount)));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Race bet failed' });
    }
  });

  // ===== UPGRADE =====
  router.post('/upgrade/spin', (req: AuthedRequest, res) => {
    try {
      const { inventoryIds = [], targetGiftId, tonStake = 0 } = req.body || {};
      res.json(playUpgrade(req.user!.id, inventoryIds, String(targetGiftId), Number(tonStake)));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Upgrade failed' });
    }
  });

  // ===== MINES =====
  router.get('/mines/active', (req: AuthedRequest, res) => {
    res.json({ session: getActiveMinesSession(req.user!.id) });
  });
  router.post('/mines/start', (req: AuthedRequest, res) => {
    try {
      const { bet, mineCount } = req.body || {};
      res.json(startMinesGame(req.user!.id, Number(bet), Number(mineCount)));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Mines start failed' });
    }
  });
  router.post('/mines/reveal', (req: AuthedRequest, res) => {
    try {
      const { tileIndex } = req.body || {};
      res.json(revealMinesTile(req.user!.id, Number(tileIndex)));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Mines reveal failed' });
    }
  });
  router.post('/mines/cashout', (req: AuthedRequest, res) => {
    try {
      res.json(cashoutMinesGame(req.user!.id));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Mines cashout failed' });
    }
  });

  // ===== SPINS =====
  router.post('/spins/play', (req: AuthedRequest, res) => {
    try {
      const { bet, doubleChance = false, buyFeature = false } = req.body || {};
      res.json(playSpins(req.user!.id, Number(bet), Boolean(doubleChance), Boolean(buyFeature)));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Spin failed' });
    }
  });

  // ===== PLINKO =====
  router.get('/plinko/config', (_req, res) => {
    res.json(PLINKO_TABLES);
  });
  router.post('/plinko/drop', (req: AuthedRequest, res) => {
    try {
      const { bet, difficulty = 'medium' } = req.body || {};
      res.json(playPlinko(req.user!.id, Number(bet), difficulty as PlinkoDifficulty));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Plinko drop failed' });
    }
  });

  // ===== DICE =====
  router.post('/dice/roll', (req: AuthedRequest, res) => {
    try {
      const { bet, threshold = 50, mode = 'higher' } = req.body || {};
      res.json(playDice(req.user!.id, Number(bet), Number(threshold), mode === 'lower' ? 'lower' : 'higher'));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Dice roll failed' });
    }
  });

  // ===== CRAFTS =====
  router.post('/crafts/spin', (req: AuthedRequest, res) => {
    try {
      const { inventoryIds = [], mode = 'normal' } = req.body || {};
      res.json(playCrafts(req.user!.id, inventoryIds, mode as CraftMode));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Craft failed' });
    }
  });

  // ===== ESCAPE =====
  router.get('/escape/state', (req: AuthedRequest, res) => {
    res.json(getEscapeState(req.user!.id));
  });
  router.post('/escape/play', (req: AuthedRequest, res) => {
    try {
      const { bet, mode = 'lite', idempotencyKey } = req.body || {};
      res.json(
        playEscape(
          req.user!.id,
          Number(bet),
          String(mode || 'lite'),
          typeof idempotencyKey === 'string' ? idempotencyKey : undefined
        )
      );
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Escape round failed' });
    }
  });

  // ===== ARENA (PvP) =====
  router.get('/arena/state', (_req, res) => {
    res.json(engines.arena.getState());
  });
  router.post('/arena/join', (req: AuthedRequest, res) => {
    try {
      const { roomId = '1', amount = 0, inventoryIds = [] } = req.body || {};
      res.json(
        engines.arena.joinRoom(
          req.user!.id,
          String(roomId),
          Number(amount) || 0,
          Array.isArray(inventoryIds) ? inventoryIds : []
        )
      );
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Arena join failed' });
    }
  });

  return router;
}
