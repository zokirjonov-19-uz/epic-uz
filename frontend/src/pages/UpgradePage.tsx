import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Gift, Plus, Sparkles, X } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { GiftArtwork } from '../components/GiftArtwork';
import { GiftSelectModal } from '../components/GiftSelectModal';
import { TonIcon } from '../components/TonIcon';
import type { AppConfig, GiftItem, InventoryItem, Route } from '../types';

interface UpgradePageProps {
  config: AppConfig | null;
  onBalanceUpdate: (bal: number) => void;
  onNavigate: (r: Route) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function UpgradePage({ config, onBalanceUpdate, onNavigate, onToast }: UpgradePageProps) {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [allGifts, setAllGifts] = useState<GiftItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [tonStake, setTonStake] = useState('2.0');
  const [targetGift, setTargetGift] = useState<GiftItem | null>(null);
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [showTargetModal, setShowTargetModal] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [pointerDeg, setPointerDeg] = useState(0);
  const [outcome, setOutcome] = useState<{ won: boolean; gift: GiftItem; invId: string | null } | null>(null);

  const loadData = () => {
    apiRequest('/backpack').then((res) => setInventory(res.items || [])).catch(() => {});
    apiRequest('/gifts')
      .then((res) => {
        const list = (res.gifts || []).sort((a: GiftItem, b: GiftItem) => a.price - b.price);
        setAllGifts(list);
        if (!targetGift && list.length > 0) {
          const def = list.find((g: GiftItem) => g.price >= 5 && g.price <= 12) || list[0];
          setTargetGift(def);
        }
      })
      .catch(() => {});
  };

  useEffect(loadData, []);

  const selectedGifts = inventory.filter((i) => selectedIds.includes(i.id));
  const inputTotal = selectedGifts.reduce((s, g) => s + g.price, 0) + (parseFloat(tonStake) || 0);
  const rawChance = targetGift && inputTotal > 0 ? (inputTotal / targetGift.price) * 94 : 0;
  const chancePct = Math.max(0, Math.min(75, Math.round(rawChance * 100) / 100));
  const validChance = rawChance >= 1 && rawChance <= 75;
  const targetMult = targetGift && inputTotal > 0 ? (targetGift.price / inputTotal).toFixed(2) : '0.00';

  const pickByPreset = (preset: { mult?: number; chance?: number }) => {
    if (inputTotal <= 0 || allGifts.length === 0) return;
    const desiredPrice = preset.mult
      ? inputTotal * preset.mult
      : (inputTotal * 94) / (preset.chance || 50);
    let best = allGifts[0];
    let diff = Infinity;
    for (const g of allGifts) {
      const c = (inputTotal / g.price) * 94;
      if (c >= 1 && c <= 75) {
        const d = Math.abs(g.price - desiredPrice);
        if (d < diff) {
          diff = d;
          best = g;
        }
      }
    }
    setTargetGift(best);
  };

  const handleUpgrade = async () => {
    if (!targetGift || spinning) return;
    setSpinning(true);
    setOutcome(null);
    triggerHaptic('medium');

    try {
      const res = await apiRequest('/games/upgrade/spin', {
        method: 'POST',
        body: JSON.stringify({
          inventoryIds: selectedIds,
          targetGiftId: targetGift.id,
          tonStake: parseFloat(tonStake) || 0,
        }),
      });
      onBalanceUpdate(res.balance);
      const nextDeg = Math.floor(pointerDeg / 360) * 360 + 1800 + res.angle;
      setPointerDeg(nextDeg);

      setTimeout(() => {
        setSpinning(false);
        setSelectedIds([]);
        setOutcome({ won: res.won, gift: res.target, invId: res.newInventoryId });
        triggerHaptic(res.won ? 'heavy' : 'light');
        onToast(
          res.won ? `UPGRADE WON! ${res.target.name} added to Backpack!` : 'Upgrade missed — try again!',
          res.won ? 'success' : 'error'
        );
        loadData();
      }, 3900);
    } catch (err: any) {
      setSpinning(false);
      onToast(err.message, 'error');
    }
  };

  const handleQuickSellWin = async () => {
    if (!outcome?.invId) return;
    try {
      const res = await apiRequest('/backpack/sell', {
        method: 'POST',
        body: JSON.stringify({ inventoryIds: [outcome.invId] }),
      });
      onBalanceUpdate(res.balance);
      onToast(`Sold for +${res.credited} TON!`, 'success');
      setOutcome(null);
    } catch (err: any) {
      onToast(err.message, 'error');
    }
  };

  const radius = 96;
  const circumference = 2 * Math.PI * radius;
  const dashLength = (chancePct / 100) * circumference;

  const quickTargets = allGifts.filter((g) => {
    if (inputTotal <= 0) return true;
    const c = (inputTotal / g.price) * 94;
    return c >= 2 && c <= 75;
  }).slice(0, 10);

  return (
    <div className="col" style={{ gap: 12 }}>
      {/* Enhanced Multi-Ring Radar Upgrade Wheel */}
      <div
        className={`upgrade-stage ${
          outcome ? (outcome.won ? 'stage-win' : 'stage-lose') : ''
        }`}
      >
        <div className="upgrade-wheel-wrap">
          <svg width="244" height="244" viewBox="0 0 244 244" style={{ transform: 'rotate(-90deg)' }}>
            <defs>
              <linearGradient id="upgArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#4ade80" />
                <stop offset="100%" stopColor="#16a34a" />
              </linearGradient>
            </defs>
            {/* Outer decorative degree ticks */}
            {Array.from({ length: 48 }, (_, i) => {
              const a = (i * 360) / 48;
              const rad = (a * Math.PI) / 180;
              const r1 = 114;
              const r2 = i % 4 === 0 ? 107 : 110;
              return (
                <line
                  key={i}
                  x1={122 + r1 * Math.cos(rad)}
                  y1={122 + r1 * Math.sin(rad)}
                  x2={122 + r2 * Math.cos(rad)}
                  y2={122 + r2 * Math.sin(rad)}
                  stroke={i % 4 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.1)'}
                  strokeWidth={i % 4 === 0 ? 1.8 : 1}
                />
              );
            })}
            {/* Track & Glow Arc */}
            <circle cx="122" cy="122" r={radius} fill="rgba(10,12,20,0.75)" stroke="rgba(255,255,255,0.08)" strokeWidth="14" />
            <circle
              cx="122"
              cy="122"
              r={radius}
              fill="none"
              stroke="url(#upgArcGrad)"
              strokeWidth="14"
              strokeDasharray={`${dashLength} ${circumference}`}
              strokeLinecap="round"
              style={{
                transition: 'stroke-dasharray 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
                filter: 'drop-shadow(0 0 12px rgba(34, 197, 94, 0.72))',
              }}
            />
            <circle cx="122" cy="122" r="74" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="1" strokeDasharray="4 4" />
          </svg>

          {/* Precision Rotating Metallic Pointer */}
          <div
            className="upgrade-pointer-arm"
            style={{
              transform: `rotate(${pointerDeg}deg)`,
              transition: spinning ? 'transform 3.8s cubic-bezier(0.1, 0.88, 0.14, 1)' : 'none',
            }}
          >
            <svg width="24" height="30" viewBox="0 0 24 30" style={{ filter: 'drop-shadow(0 0 10px #fff)' }}>
              <polygon points="12,28 3,5 12,10 21,5" fill="#ffffff" />
              <circle cx="12" cy="12" r="3" fill="#22c55e" />
            </svg>
          </div>

          {/* Wheel Center Showcase */}
          <div className="upgrade-center-hub">
            {targetGift ? (
              <GiftArtwork iconKey={targetGift.icon_key} size={64} animated={!spinning} />
            ) : (
              <Sparkles size={34} color="#64748b" />
            )}
            <div style={{ fontSize: 22, fontWeight: 900, color: '#4ade80', lineHeight: 1.1, marginTop: 2 }}>
              {chancePct.toFixed(1)}%
            </div>
            <div className="row" style={{ gap: 6, marginTop: 2 }}>
              <span className="small-label" style={{ color: '#e2e8f0' }}>x{targetMult}</span>
              {outcome && (
                <span style={{ fontSize: 10, fontWeight: 900, color: outcome.won ? '#4ade80' : '#f87171' }}>
                  {outcome.won ? 'WON!' : 'MISS'}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Input <-> Target Selector Row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 8 }}>
        <button className="panel col" style={{ alignItems: 'center', minHeight: 108, justifyContent: 'center', gap: 5 }} onClick={() => setShowGiftModal(true)}>
          <div className="upgrade-slot-badge">
            <Gift size={18} color="#4ade80" />
          </div>
          <div style={{ fontWeight: 800, fontSize: 13 }}>
            {selectedIds.length > 0 ? `${selectedIds.length} Gift(s)` : 'Select Gifts'}
          </div>
          <span className="small-label">Total: {inputTotal.toFixed(2)} TON</span>
        </button>

        <div className="upgrade-arrow-circle">
          <ArrowRight size={16} color="#fff" />
        </div>

        <button className="panel col" style={{ alignItems: 'center', minHeight: 108, justifyContent: 'center', gap: 3 }} onClick={() => setShowTargetModal(true)}>
          {targetGift ? (
            <>
              <GiftArtwork iconKey={targetGift.icon_key} size={48} />
              <div style={{ fontWeight: 800, fontSize: 12, textAlign: 'center' }}>{targetGift.name}</div>
              <div className="row" style={{ fontSize: 11, fontWeight: 800, color: '#38bdf8' }}>
                <TonIcon size={11} /> {targetGift.price}
              </div>
            </>
          ) : (
            <>
              <Plus size={22} color="#a78bfa" />
              <div style={{ fontWeight: 800, fontSize: 13 }}>Choose Target</div>
            </>
          )}
        </button>
      </div>

      {/* Quick Target Carousel for 1-Tap Switching */}
      {quickTargets.length > 0 && (
        <div className="col" style={{ gap: 5 }}>
          <div className="row-between">
            <span className="small-label">Quick Target Gifts</span>
            <button className="small-label" style={{ color: '#4ade80' }} onClick={() => setShowTargetModal(true)}>
              Browse all &gt;
            </button>
          </div>
          <div className="live-drops-scroll" style={{ gap: 7, paddingBottom: 2 }}>
            {quickTargets.map((g) => {
              const isSel = targetGift?.id === g.id;
              return (
                <button
                  key={g.id}
                  className={`upg-quick-card ${isSel ? 'active' : ''}`}
                  onClick={() => setTargetGift(g)}
                >
                  <GiftArtwork iconKey={g.icon_key} size={36} />
                  <span className="upg-quick-price">
                    <TonIcon size={10} /> {g.price}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TON Stake Input + Presets (X2 X4 X8 25% 50% 75%) */}
      <div className="panel col" style={{ gap: 8, background: '#14151e' }}>
        <div className="row-between">
          <span className="small-label">TON Stake</span>
          <div className="amount-input-wrap" style={{ width: 150, padding: '6px 10px' }}>
            <input
              type="number"
              step="0.5"
              min="0"
              className="amount-input-clean"
              style={{ textAlign: 'right' }}
              value={tonStake}
              onChange={(e) => setTonStake(e.target.value)}
            />
            <TonIcon size={15} />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6 }}>
          {[
            { label: 'X2', p: { mult: 2 } },
            { label: 'X4', p: { mult: 4 } },
            { label: 'X8', p: { mult: 8 } },
            { label: '25%', p: { chance: 25 } },
            { label: '50%', p: { chance: 50 } },
            { label: '75%', p: { chance: 75 } },
          ].map((btn) => (
            <button
              key={btn.label}
              className="btn-secondary"
              style={{ padding: '8px 4px', borderRadius: 10, fontSize: 12, fontWeight: 800 }}
              onClick={() => pickByPreset(btn.p)}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <button
          className="btn-primary btn-green"
          style={{ padding: '14px 16px' }}
          onClick={handleUpgrade}
          disabled={spinning || !targetGift || !validChance}
        >
          {spinning
            ? 'Spinning Upgrade...'
            : !validChance
              ? 'Adjust stake or target (1%–75%)'
              : `Upgrade for ${targetGift?.name} (${chancePct}%)`}
        </button>
      </div>

      {/* Celebratory Win Modal */}
      {outcome?.won && (
        <div className="modal-backdrop" onClick={() => setOutcome(null)}>
          <div className="modal-card" style={{ alignItems: 'center', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <span className="pill-stat" style={{ color: '#4ade80' }}>
              <CheckCircle2 size={14} /> UPGRADE SUCCESS!
            </span>
            <GiftArtwork iconKey={outcome.gift.icon_key} size={96} animated />
            <h2 style={{ fontSize: 21, fontWeight: 900 }}>{outcome.gift.name}</h2>
            <div className="row" style={{ fontWeight: 900, fontSize: 16 }}>
              <TonIcon size={16} /> {outcome.gift.price} TON
            </div>
            <div className="col" style={{ width: '100%' }}>
              {outcome.invId && (
                <button className="btn-primary btn-gold" onClick={handleQuickSellWin}>
                  Sell for {(outcome.gift.price * 0.95).toFixed(2)} TON
                </button>
              )}
              <button className="btn-primary btn-green" onClick={() => setOutcome(null)}>
                Keep in Backpack
              </button>
            </div>
          </div>
        </div>
      )}

      {showGiftModal && (
        <GiftSelectModal
          title="Select up to 6 gifts"
          items={inventory}
          selectedIds={selectedIds}
          maxSelect={6}
          relayerUsername={config?.giftRelayerUsername || 'giftbackpack'}
          onToggle={(id) =>
            setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
          }
          onClose={() => setShowGiftModal(false)}
          onOpenBoxes={() => onNavigate({ name: 'home' })}
        />
      )}

      {showTargetModal && (
        <div className="modal-backdrop" onClick={() => setShowTargetModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="row-between">
              <h3 style={{ fontWeight: 800 }}>Choose Target Gift</h3>
              <button className="back-btn" onClick={() => setShowTargetModal(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="gift-grid" style={{ maxHeight: 380, overflowY: 'auto' }}>
              {allGifts.map((g) => (
                <button
                  key={g.id}
                  className={`gift-card rarity-${g.rarity} ${targetGift?.id === g.id ? 'selected' : ''}`}
                  style={{ background: g.bg_color }}
                  onClick={() => {
                    setTargetGift(g);
                    setShowTargetModal(false);
                  }}
                >
                  <span className="gift-price-tag">
                    {g.price} <TonIcon size={11} />
                  </span>
                  <GiftArtwork iconKey={g.icon_key} size={50} />
                  <span className="gift-name">{g.name}</span>
                  <span className="gift-skin-pill">{g.skin}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
