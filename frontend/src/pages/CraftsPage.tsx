import { useEffect, useState } from 'react';
import { Hammer, Plus } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { GiftArtwork } from '../components/GiftArtwork';
import { GiftSelectModal } from '../components/GiftSelectModal';
import { TonIcon } from '../components/TonIcon';
import type { AppConfig, GiftItem, InventoryItem, Route } from '../types';

interface CraftsPageProps {
  config: AppConfig | null;
  onNavigate: (r: Route) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type CraftMode = 'safe' | 'normal' | 'risky';

const MODES: Array<{ id: CraftMode; label: string; max: string; color: string; minMult: number; maxMult: number }> = [
  { id: 'safe', label: 'Safe', max: 'X3', color: '#22c55e', minMult: 0.6, maxMult: 3 },
  { id: 'normal', label: 'Normal', max: 'X5', color: '#7c3aed', minMult: 0.35, maxMult: 5 },
  { id: 'risky', label: 'Risky', max: 'X100', color: '#ef4444', minMult: 0.1, maxMult: 100 },
];

export function CraftsPage({ config, onNavigate, onToast }: CraftsPageProps) {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [mode, setMode] = useState<CraftMode>('normal');
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [tape, setTape] = useState<number[]>([0.65, 1.0, 0.35, 1.6, 2.8, 0.65, 5.0, 1.0]);
  const [tapeOffset, setTapeOffset] = useState(0);
  const [craftedResult, setCraftedResult] = useState<{ gift: GiftItem; mult: number } | null>(null);

  const loadInv = () => {
    apiRequest('/backpack').then((res) => setInventory(res.items || [])).catch(() => {});
  };
  useEffect(loadInv, []);

  const selectedGifts = inventory.filter((i) => selectedIds.includes(i.id));
  const totalInput = selectedGifts.reduce((s, g) => s + g.price, 0);

  const handleCraft = async () => {
    if (selectedIds.length < 2 || spinning) return;
    setSpinning(true);
    setCraftedResult(null);
    triggerHaptic('medium');

    try {
      const res = await apiRequest('/games/crafts/spin', {
        method: 'POST',
        body: JSON.stringify({ inventoryIds: selectedIds, mode }),
      });
      setTape(res.tape);
      setTapeOffset(0);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setTapeOffset(-(res.winIndex * 82 - 140));
        });
      });

      setTimeout(() => {
        setSpinning(false);
        setSelectedIds([]);
        setCraftedResult({ gift: res.craftedGift, mult: res.multiplier });
        triggerHaptic('heavy');
        onToast(`Crafted ${res.craftedGift.name} (${res.multiplier}x)!`, 'success');
        loadInv();
      }, 3600);
    } catch (err: any) {
      setSpinning(false);
      onToast(err.message, 'error');
    }
  };

  return (
    <div className="col" style={{ gap: 12 }}>
      {/* 9 Craft Slots (3x3 grid matching Epic Gift video) */}
      <div className="panel col" style={{ gap: 8 }}>
        <div className="row-between">
          <span style={{ fontWeight: 800 }}>Craft Slots {selectedIds.length}/9</span>
          <span className="small-label">Min 2 gifts</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {Array.from({ length: 9 }, (_, idx) => {
            const gift = selectedGifts[idx];
            return (
              <button
                key={idx}
                className="panel col"
                style={{
                  height: 76,
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: gift ? gift.bg_color : 'var(--bg-input)',
                  borderStyle: gift ? 'solid' : 'dashed',
                  borderColor: gift ? 'rgba(139,92,246,0.55)' : 'rgba(255,255,255,0.12)',
                  padding: 6,
                }}
                onClick={() => setShowGiftModal(true)}
              >
                {gift ? (
                  <>
                    <GiftArtwork iconKey={gift.icon_key} size={36} />
                    <span style={{ fontSize: 10, fontWeight: 800 }}>{gift.price} TON</span>
                  </>
                ) : (
                  <Plus size={18} color="#475569" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode Picker: Safe X3 / Normal X5 / Risky X100 */}
      <div className="col" style={{ gap: 6 }}>
        <span className="small-label">Choose mode</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {MODES.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                className="panel col"
                style={{
                  padding: 10,
                  gap: 3,
                  borderColor: active ? m.color : undefined,
                  background: active ? `${m.color}24` : undefined,
                  alignItems: 'center',
                }}
                onClick={() => setMode(m.id)}
              >
                <span style={{ fontSize: 12, fontWeight: 800, color: m.color }}>{m.label}</span>
                <span style={{ fontSize: 18, fontWeight: 900 }}>{m.max}</span>
                <span className="small-label" style={{ fontSize: 10 }}>
                  {m.minMult}x–{m.maxMult}x
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Horizontal Multiplier Tape */}
      <div className="panel col" style={{ gap: 8 }}>
        <div className="row-between">
          <div className="row" style={{ fontWeight: 900 }}>
            <TonIcon size={15} /> {totalInput.toFixed(2)}
          </div>
          <span className="small-label">You get 1 crafted gift</span>
        </div>

        <div className="roulette-viewport" style={{ height: 64 }}>
          <div className="roulette-pointer" />
          <div
            className="roulette-track"
            style={{
              transform: `translateX(${tapeOffset}px)`,
              transition: spinning ? 'transform 3.4s cubic-bezier(0.12, 0.85, 0.18, 1)' : 'none',
            }}
          >
            {tape.map((m, i) => (
              <div
                key={i}
                style={{
                  width: 74,
                  height: 44,
                  borderRadius: 10,
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 900,
                  fontSize: 13,
                  background: m >= 2 ? 'rgba(34,197,94,0.25)' : m >= 1 ? 'rgba(124,58,237,0.28)' : 'rgba(255,255,255,0.06)',
                  border: m >= 2 ? '1px solid #4ade80' : '1px solid var(--border)',
                }}
              >
                x{m.toFixed(2)}
              </div>
            ))}
          </div>
        </div>
      </div>

      <button
        className="btn-primary"
        onClick={handleCraft}
        disabled={spinning || selectedIds.length < 2}
      >
        <Hammer size={17} />
        <span>
          {spinning
            ? 'Crafting...'
            : selectedIds.length < 2
              ? 'Add at least 2 gifts to start'
              : `Craft ${selectedIds.length} Gifts (${mode.toUpperCase()})`}
        </span>
      </button>

      {craftedResult && (
        <div className="modal-backdrop" onClick={() => setCraftedResult(null)}>
          <div className="modal-card" style={{ alignItems: 'center', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <span className="pill-stat" style={{ color: '#4ade80' }}>x{craftedResult.mult} CRAFTED!</span>
            <GiftArtwork iconKey={craftedResult.gift.icon_key} size={84} />
            <h2 style={{ fontSize: 20, fontWeight: 900 }}>{craftedResult.gift.name}</h2>
            <div className="row" style={{ fontWeight: 800 }}>
              <TonIcon size={16} /> {craftedResult.gift.price} TON
            </div>
            <button className="btn-primary btn-green" onClick={() => setCraftedResult(null)}>
              Collect to Backpack
            </button>
          </div>
        </div>
      )}

      {showGiftModal && (
        <GiftSelectModal
          title="Add Gifts to Craft (2–9)"
          items={inventory}
          selectedIds={selectedIds}
          maxSelect={9}
          relayerUsername={config?.giftRelayerUsername || 'giftbackpack'}
          onToggle={(id) =>
            setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
          }
          onClose={() => setShowGiftModal(false)}
          onOpenBoxes={() => onNavigate({ name: 'home' })}
        />
      )}
    </div>
  );
}
