import { useEffect, useMemo, useState } from 'react';
import { Bomb, ChevronDown, Gift } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { GiftArtwork } from '../components/GiftArtwork';
import { TonIcon } from '../components/TonIcon';
import { playClick, playLose, playPeg, playWin } from '../utils/sound';

interface MinesPageProps {
  onBalanceUpdate: (bal: number) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

function calcMult(mineCount: number, revealedCount: number): number {
  if (revealedCount <= 0) return 1.0;
  let prob = 1;
  for (let i = 0; i < revealedCount; i++) {
    prob *= (25 - mineCount - i) / (25 - i);
  }
  return Math.max(1.01, Math.floor((0.97 / prob) * 100) / 100);
}

export function MinesPage({ onBalanceUpdate, onToast }: MinesPageProps) {
  const [bet, setBet] = useState('1.0');
  const [mineCount, setMineCount] = useState(3);
  const [betMode, setBetMode] = useState<'ton' | 'gift'>('ton');
  const [session, setSession] = useState<any>(null);
  const [revealedMines, setRevealedMines] = useState<number[]>([]);
  const [revealedSafe, setRevealedSafe] = useState<number[]>([]);
  const [lastRevealed, setLastRevealed] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiRequest('/games/mines/active')
      .then((res) => {
        if (res.session) {
          setSession(res.session);
          setRevealedSafe(res.session.revealed || []);
          setMineCount(res.session.mineCount);
        }
      })
      .catch(() => {});
  }, []);

  const upcomingStrip = useMemo(() => {
    const startStep = revealedSafe.length + 1;
    const maxSafe = 25 - mineCount;
    const steps: number[] = [];
    for (let i = startStep; i < Math.min(maxSafe, startStep + 5); i++) {
      steps.push(calcMult(mineCount, i));
    }
    const maxMult = calcMult(mineCount, Math.min(maxSafe, 22));
    return { steps, maxMult };
  }, [mineCount, revealedSafe.length]);

  const handleStart = async () => {
    const numBet = parseFloat(bet);
    if (!numBet || numBet < 0.05) {
      onToast('Enter a bet amount (min 0.05 TON)', 'error');
      return;
    }
    setBusy(true);
    setRevealedMines([]);
    setRevealedSafe([]);
    setLastRevealed(null);
    try {
      const res = await apiRequest('/games/mines/start', {
        method: 'POST',
        body: JSON.stringify({ bet: numBet, mineCount }),
      });
      setSession(res.session);
      onBalanceUpdate(res.balance);
      playClick();
      triggerHaptic('medium');
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleReveal = async (idx: number) => {
    if (!session || busy || revealedSafe.includes(idx)) return;
    setBusy(true);
    setLastRevealed(idx);
    try {
      const res = await apiRequest('/games/mines/reveal', {
        method: 'POST',
        body: JSON.stringify({ tileIndex: idx }),
      });
      onBalanceUpdate(res.balance);
      if (res.hitMine) {
        setRevealedMines(res.mines || []);
        setSession(null);
        playLose();
        triggerHaptic('heavy');
        onToast('BOOM! Hit a mine!', 'error');
      } else if (res.autoCashedOut) {
        setRevealedSafe(res.revealed || []);
        setRevealedMines(res.mines || []);
        setSession(null);
        playWin();
        triggerHaptic('heavy');
        onToast(`Cleared board! Won +${res.payout} TON!`, 'success');
      } else {
        setSession(res.session);
        setRevealedSafe(res.session.revealed || []);
        playPeg((res.session.revealed || []).length);
        triggerHaptic('light');
      }
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCashout = async () => {
    if (!session || busy) return;
    setBusy(true);
    try {
      const res = await apiRequest('/games/mines/cashout', { method: 'POST' });
      onBalanceUpdate(res.balance);
      setRevealedMines(res.mines || []);
      setSession(null);
      playWin();
      triggerHaptic('heavy');
      onToast(`Cashed out +${res.payout} TON (${res.multiplier}x)!`, 'success');
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const validBet = Number.isFinite(parseFloat(bet)) && parseFloat(bet) >= 0.05;

  return (
    <div className="col" style={{ gap: 12 }}>
      {/* 1:1 Multiplier Pills Strip + Gold Max Pill matching Telegram Screenshot */}
      <div className="mines-mult-row">
        <div className="mines-mult-scroll">
          {upcomingStrip.steps.map((m, idx) => (
            <span
              key={`${mineCount}-${idx}-${m}`}
              className={`mines-mult-pill ${idx === 0 && session ? 'next-active' : ''}`}
            >
              {m.toFixed(2)}x
            </span>
          ))}
        </div>
        <span className="mines-mult-max">
          {upcomingStrip.maxMult >= 1000
            ? `${(upcomingStrip.maxMult / 1000).toFixed(1)}Kx`
            : `${upcomingStrip.maxMult.toFixed(2)}x`}
        </span>
      </div>

      {/* 1:1 Matte-Charcoal 5x5 Grid Board matching Telegram Screenshot */}
      <div className="mines-board-v2">
        {Array.from({ length: 25 }, (_, i) => {
          const isSafe = revealedSafe.includes(i);
          const isBomb = revealedMines.includes(i);
          const isJust = lastRevealed === i;
          return (
            <button
              key={i}
              className={`mine-tile-v2 ${isSafe ? 'safe' : isBomb ? 'bomb' : ''} ${isJust ? 'pop' : ''}`}
              disabled={!session || isSafe || busy}
              onClick={() => handleReveal(i)}
            >
              {isSafe ? (
                <GiftArtwork iconKey="astral_shard" size={34} />
              ) : isBomb ? (
                <div className="mine-bomb-blast">
                  <Bomb size={24} color="#f87171" />
                </div>
              ) : (
                <Gift size={22} className="mine-gift-watermark" />
              )}
            </button>
          );
        })}
      </div>

      {/* 1:1 Bottom Control Section matching Telegram Screenshot */}
      <div className="col" style={{ gap: 10 }}>
        {session ? (
          <button
            className="btn-primary btn-green"
            style={{ padding: '14px 16px' }}
            onClick={handleCashout}
            disabled={busy || revealedSafe.length === 0}
          >
            {revealedSafe.length === 0
              ? 'Tap any gift tile to reveal'
              : `Cash Out ${session.currentPayout.toFixed(2)} TON (${session.currentMultiplier}x)`}
          </button>
        ) : (
          <button
            className={`btn-primary ${validBet ? '' : 'btn-mines-muted'}`}
            style={{ padding: '14px 16px' }}
            onClick={handleStart}
            disabled={busy || !validBet}
          >
            {validBet ? `Start Mines (${parseFloat(bet).toFixed(2)} TON)` : 'Enter a bet amount'}
          </button>
        )}

        {/* 3-Part Bottom Dock: [Gift | TON] | Amount Input | Mines Selector */}
        <div className="mines-bottom-dock">
          <div className="mode-pill-switch">
            <button
              className={`mode-pill-btn ${betMode === 'gift' ? 'active-purple' : ''}`}
              onClick={() => {
                setBetMode('gift');
                onToast('Switch to TON mode or deposit gifts via @giftbackpack', 'info');
              }}
              aria-label="Gift mode"
            >
              <Gift size={16} />
            </button>
            <button
              className={`mode-pill-btn ${betMode === 'ton' ? 'active-purple' : ''}`}
              onClick={() => setBetMode('ton')}
              aria-label="TON mode"
            >
              <TonIcon size={16} />
            </button>
          </div>

          <div className="amount-input-wrap" style={{ flex: 1 }}>
            <input
              type="number"
              step="0.1"
              min="0.05"
              className="amount-input-clean"
              value={bet}
              disabled={Boolean(session)}
              onChange={(e) => setBet(e.target.value)}
              placeholder="Amount"
            />
            <TonIcon size={16} />
          </div>

          <div className="mines-select-wrap">
            <Bomb size={15} color="#4ade80" style={{ flexShrink: 0 }} />
            <select
              className="mines-select-clean"
              value={mineCount}
              disabled={Boolean(session)}
              onChange={(e) => setMineCount(Number(e.target.value))}
              aria-label="Mine count"
            >
              {Array.from({ length: 22 }, (_, i) => i + 3).map((n) => (
                <option key={n} value={n} style={{ background: '#14151e' }}>
                  {n}
                </option>
              ))}
            </select>
            <ChevronDown size={14} color="#94a3b8" style={{ pointerEvents: 'none' }} />
          </div>
        </div>
      </div>
    </div>
  );
}
