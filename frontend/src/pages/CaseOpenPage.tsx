import { useEffect, useRef, useState } from 'react';
import { Clock, FastForward, Gift, Sparkles, Wallet } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { GiftArtwork } from '../components/GiftArtwork';
import { TonIcon } from '../components/TonIcon';
import { playLaunch, playWin } from '../utils/sound';
import type { CaseDef, GiftItem, UserProfile } from '../types';

interface CaseOpenPageProps {
  caseId: string;
  user: UserProfile | null;
  onBalanceUpdate: (bal: number) => void;
  onRefreshUser: () => void;
  onOpenDeposit: () => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface CaseItemEntry {
  id: number;
  gift_id: string;
  weight: number;
  gift: GiftItem;
}

function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s`;
}

export function CaseOpenPage({
  caseId,
  user,
  onBalanceUpdate,
  onRefreshUser,
  onOpenDeposit,
  onToast,
}: CaseOpenPageProps) {
  const [caseData, setCaseData] = useState<CaseDef | null>(null);
  const [items, setItems] = useState<CaseItemEntry[]>([]);
  const [topDrops, setTopDrops] = useState<any[]>([]);
  const [reel, setReel] = useState<GiftItem[]>([]);
  const [translateX, setTranslateX] = useState(0);
  const [animDuration, setAnimDuration] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [wonGift, setWonGift] = useState<GiftItem | null>(null);
  const [wonInventoryId, setWonInventoryId] = useState<string | null>(null);
  const [nowTs, setNowTs] = useState(Date.now());
  const spinTimeoutRef = useRef<number | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    apiRequest(`/cases/${caseId}`)
      .then((res) => {
        setCaseData(res.caseData);
        setItems(res.items);
        setTopDrops(res.topDrops || []);
        // Build preview reel
        const preview: GiftItem[] = [];
        for (let i = 0; i < 20; i++) {
          preview.push(res.items[i % res.items.length].gift);
        }
        setReel(preview);
        setTranslateX(0);
        setAnimDuration(0);
      })
      .catch((err) => onToast(err.message, 'error'));
  }, [caseId]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const remainingCooldownMs =
    caseId === 'free24' && user?.free24NextClaimAt ? Math.max(0, user.free24NextClaimAt - nowTs) : 0;

  const finishSpinNow = (gift: GiftItem, invId: string | null) => {
    if (spinTimeoutRef.current) {
      clearTimeout(spinTimeoutRef.current);
      spinTimeoutRef.current = null;
    }
    setSpinning(false);
    setWonGift(gift);
    setWonInventoryId(invId);
    playWin();
    triggerHaptic('heavy');
    onRefreshUser();
  };

  const pendingResultRef = useRef<{ gift: GiftItem; invId: string | null } | null>(null);

  const handleOpenBox = async () => {
    if (!caseData || spinning) return;
    if (caseData.price > 0 && (user?.balance || 0) < caseData.price) {
      onOpenDeposit();
      return;
    }

    setWonGift(null);
    setSpinning(true);
    playLaunch();
    triggerHaptic('medium');

    try {
      const res = await apiRequest(`/cases/${caseData.id}/open`, { method: 'POST' });
      onBalanceUpdate(res.balance);
      setReel(res.reel);
      setAnimDuration(0);
      setTranslateX(0);
      pendingResultRef.current = { gift: res.wonGift, invId: res.inventoryId };

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const vpWidth = viewportRef.current?.clientWidth || 380;
          const slotStride = 94; // 86px width + 8px gap
          const jitter = (Math.random() - 0.5) * 44;
          const targetOffset = res.winIndex * slotStride + 43 - vpWidth / 2 + jitter;
          setAnimDuration(4600);
          setTranslateX(-targetOffset);
        });
      });

      spinTimeoutRef.current = window.setTimeout(() => {
        finishSpinNow(res.wonGift, res.inventoryId);
      }, 4750);
    } catch (err: any) {
      setSpinning(false);
      onToast(err.message, 'error');
    }
  };

  const handleSkipAnimation = () => {
    if (!spinning || !pendingResultRef.current) return;
    setAnimDuration(120);
    finishSpinNow(pendingResultRef.current.gift, pendingResultRef.current.invId);
  };

  const handleQuickSell = async () => {
    if (!wonInventoryId) return;
    try {
      const res = await apiRequest('/backpack/sell', {
        method: 'POST',
        body: JSON.stringify({ inventoryIds: [wonInventoryId] }),
      });
      onBalanceUpdate(res.balance);
      onToast(`Sold for +${res.credited} TON!`, 'success');
      setWonGift(null);
      setWonInventoryId(null);
    } catch (err: any) {
      onToast(err.message, 'error');
    }
  };

  if (!caseData) {
    return <div className="panel muted" style={{ textAlign: 'center', padding: 40 }}>Loading box...</div>;
  }

  const needsDeposit = caseData.price > 0 && (user?.balance || 0) < caseData.price;

  return (
    <div className="col" style={{ gap: 12 }}>
      {/* Box Title + Latest TOP drop */}
      <div className="row-between">
        <div className="row">
          <GiftArtwork iconKey={caseData.icon_key} size={30} accent={caseData.accent_color} />
          <h1 style={{ fontSize: 19, fontWeight: 800 }}>
            {caseData.id === 'free24' ? 'Daily Box' : `${caseData.name} Box`}
          </h1>
        </div>
        <span className="small-label">Latest TOP drops</span>
      </div>

      {topDrops.length > 0 && (
        <div className="panel" style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="row">
            <span className="case-badge badge-new" style={{ position: 'static' }}>HOT</span>
            <GiftArtwork iconKey={topDrops[0].icon_key} size={34} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{topDrops[0].name}</div>
              <div className="row" style={{ gap: 4, fontSize: 12, fontWeight: 700 }}>
                <span>{topDrops[0].price}</span> <TonIcon size={12} />
              </div>
            </div>
          </div>
          <span className="muted">@{topDrops[0].username}</span>
        </div>
      )}

      {/* Horizontal Roulette Strip */}
      <div className="roulette-viewport" ref={viewportRef}>
        <div className="roulette-pointer" />
        <div
          className="roulette-track"
          style={{
            transform: `translateX(${translateX}px)`,
            transition: animDuration > 0 ? `transform ${animDuration}ms cubic-bezier(0.12, 0.85, 0.18, 1)` : 'none',
          }}
        >
          {reel.map((g, idx) => {
            const bdClass = g.skin === 'Black' ? 'backdrop-black' : g.skin === 'Onyx Black' ? 'backdrop-onyx' : '';
            return (
              <div
                key={`${g.id}-${idx}`}
                className={`roulette-slot rarity-${g.rarity} ${bdClass}`}
                style={bdClass ? undefined : { background: g.bg_color }}
              >
                <GiftArtwork iconKey={g.icon_key} size={46} />
                <span style={{ fontSize: 10, fontWeight: 700, opacity: 0.9 }}>{g.price}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Action Button (Open / Skip Animation / Top Up / Cooldown) */}
      {spinning ? (
        <button className="btn-primary btn-gold" onClick={handleSkipAnimation}>
          <FastForward size={18} />
          <span>Skip Animation</span>
        </button>
      ) : remainingCooldownMs > 0 ? (
        <div className="panel" style={{ textAlign: 'center', padding: 14 }}>
          <div className="small-label">Come Back In</div>
          <div className="row" style={{ justifyContent: 'center', marginTop: 6, fontSize: 18, fontWeight: 800, color: '#fbbf24' }}>
            <Clock size={18} />
            <span>{formatCountdown(remainingCooldownMs)}</span>
          </div>
        </div>
      ) : needsDeposit ? (
        <button className="btn-primary btn-red" onClick={onOpenDeposit}>
          <Wallet size={18} />
          <span>Top Up Balance ({caseData.price} TON needed)</span>
        </button>
      ) : (
        <button
          id="btn-open-case"
          className={`btn-primary ${caseData.id === 'free24' ? 'btn-gold' : ''}`}
          onClick={handleOpenBox}
        >
          <Gift size={18} />
          <span>
            {caseData.id === 'free24'
              ? 'Open Daily Box'
              : caseData.price === 0
                ? `Open Free Box (${user?.freeBoxUnlocked || 0} left)`
                : `Open for ${caseData.price} TON`}
          </span>
        </button>
      )}

      {/* Collections in this Box */}
      <div className="row-between" style={{ marginTop: 6 }}>
        <div className="row">
          <Sparkles size={16} color="#fbbf24" />
          <h2 style={{ fontSize: 15, fontWeight: 800 }}>
            {caseData.id === 'free24' ? 'Daily Rewards' : 'Collections in this Box'}
          </h2>
        </div>
        <span className="pill-stat" style={{ fontSize: 11 }}>{items.length} gifts</span>
      </div>

      <div className="gift-grid">
        {items.map((entry) => {
          const isBlack = entry.gift.skin === 'Black';
          const isOnyx = entry.gift.skin === 'Onyx Black';
          const bdClass = isBlack ? 'backdrop-black' : isOnyx ? 'backdrop-onyx' : '';
          const pillClass = isBlack ? 'pill-black' : isOnyx ? 'pill-onyx' : '';
          return (
            <div
              key={entry.id}
              className={`gift-card rarity-${entry.gift.rarity} ${bdClass}`}
              style={bdClass ? undefined : { background: entry.gift.bg_color }}
            >
              <span className="gift-price-tag">
                {entry.gift.price} <TonIcon size={12} />
              </span>
              <GiftArtwork iconKey={entry.gift.icon_key} size={62} />
              <span className="gift-name">{entry.gift.name}</span>
              <span className={`gift-skin-pill ${pillClass}`}>{entry.gift.skin}</span>
            </div>
          );
        })}
      </div>

      {/* Win Modal */}
      {wonGift && (
        <div className="modal-backdrop" onClick={() => setWonGift(null)}>
          <div className="modal-card" style={{ textAlign: 'center', alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontSize: 20, fontWeight: 900, color: wonGift.is_balance_reward ? '#4ade80' : '#fbbf24' }}>
              {wonGift.is_balance_reward ? 'Balance Increased!' : 'You Won a Gift!'}
            </h2>
            <p className="muted">
              {wonGift.is_balance_reward
                ? 'Your TON balance has been credited instantly'
                : 'Added to your Backpack — keep, upgrade, or sell it!'}
            </p>
            <div
              className={wonGift.skin === 'Black' ? 'backdrop-black' : wonGift.skin === 'Onyx Black' ? 'backdrop-onyx' : ''}
              style={{
                width: 124,
                height: 124,
                borderRadius: 24,
                ...(wonGift.skin === 'Black' || wonGift.skin === 'Onyx Black' ? {} : { background: wonGift.bg_color }),
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '2px solid rgba(255,255,255,0.22)',
              }}
            >
              <GiftArtwork iconKey={wonGift.icon_key} size={86} />
            </div>
            <div style={{ fontSize: 18, fontWeight: 800 }}>{wonGift.name}</div>
            {wonGift.skin && (
              <span
                className={`gift-skin-pill ${
                  wonGift.skin === 'Black' ? 'pill-black' : wonGift.skin === 'Onyx Black' ? 'pill-onyx' : ''
                }`}
              >
                {wonGift.skin}
              </span>
            )}
            <div className="row" style={{ justifyContent: 'center', fontWeight: 800, fontSize: 15 }}>
              <TonIcon size={16} /> <span>{wonGift.price} TON</span>
            </div>
            <div className="col" style={{ width: '100%' }}>
              {wonInventoryId && (
                <button className="btn-primary btn-gold" onClick={handleQuickSell}>
                  Sell for {(wonGift.price * 0.95).toFixed(2)} TON
                </button>
              )}
              <button className="btn-primary btn-green" onClick={() => setWonGift(null)}>
                Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
