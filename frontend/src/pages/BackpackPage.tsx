import { useEffect, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Coins, ExternalLink, Package, Send, X } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { GiftArtwork } from '../components/GiftArtwork';
import { TonIcon } from '../components/TonIcon';
import { formatTon } from '../utils/formatNumber';
import type { InventoryItem, Route } from '../types';

interface BackpackPageProps {
  onBalanceUpdate: (bal: number) => void;
  onNavigate: (r: Route) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function BackpackPage({ onBalanceUpdate, onNavigate, onToast }: BackpackPageProps) {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [totalValue, setTotalValue] = useState(0);
  const [sellBackPct, setSellBackPct] = useState(95);
  const [relayer, setRelayer] = useState('giftbackpack');
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingKey, setCancellingKey] = useState<string | null>(null);

  const loadBackpack = () => {
    setLoading(true);
    apiRequest('/backpack')
      .then((res) => {
        setItems(res.items || []);
        setWithdrawals(res.withdrawals || []);
        setTotalValue(res.totalValue || 0);
        setSellBackPct(res.sellBackPct || 95);
        setRelayer(res.giftRelayerUsername || 'giftbackpack');
        setSelected([]);
      })
      .catch((err) => onToast(err.message, 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(loadBackpack, []);

  const available = items.filter((i) => i.status === 'available');

  const toggleSelect = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSell = async (ids: string[]) => {
    if (ids.length === 0) return;
    try {
      const res = await apiRequest('/backpack/sell', {
        method: 'POST',
        body: JSON.stringify({ inventoryIds: ids }),
      });
      onBalanceUpdate(res.balance);
      triggerHaptic('medium');
      onToast(`Sold ${res.soldCount} gift(s) for +${formatTon(res.credited)} TON`, 'success');
      loadBackpack();
    } catch (err: any) {
      onToast(err.message, 'error');
    }
  };

  const handleWithdraw = async (inventoryId: string) => {
    try {
      await apiRequest('/backpack/withdraw', {
        method: 'POST',
        body: JSON.stringify({ inventoryId }),
      });
      triggerHaptic('medium');
      onToast(`Withdrawal queued for @${relayer} delivery!`, 'success');
      loadBackpack();
    } catch (err: any) {
      onToast(err.message, 'error');
    }
  };

  const handleCancelWithdrawal = async (payload: { withdrawalId?: string; inventoryId?: string }) => {
    const key = payload.withdrawalId || payload.inventoryId || '';
    if (cancellingKey) return;
    setCancellingKey(key);
    try {
      await apiRequest('/backpack/withdraw/cancel', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      triggerHaptic('medium');
      onToast('Yechib olish arizasi bekor qilindi — gift Backpack’ga qaytdi!', 'success');
      loadBackpack();
    } catch (err: any) {
      onToast(err.message || 'Bekor qilishda xato', 'error');
    } finally {
      setCancellingKey(null);
    }
  };

  const selectedValue = available
    .filter((i) => selected.includes(i.id))
    .reduce((s, i) => s + i.price, 0);

  return (
    <div className="col" style={{ gap: 12 }}>
      {/* Summary Header Card */}
      <div className="panel" style={{ background: 'linear-gradient(135deg, rgba(124,58,237,0.22), #161824)' }}>
        <div className="row-between">
          <div>
            <div className="small-label">My Backpack</div>
            <div className="row" style={{ marginTop: 4, fontSize: 22, fontWeight: 900 }}>
              <TonIcon size={20} />
              <span>{formatTon(totalValue)}</span>
              <span className="muted" style={{ fontSize: 12 }}>({available.length} gifts)</span>
            </div>
          </div>
          <a
            href={`https://t.me/${relayer}`}
            target="_blank"
            rel="noreferrer"
            className="btn-deposit"
            style={{ textDecoration: 'none', fontSize: 12 }}
          >
            <Send size={13} /> Deposit Gift
          </a>
        </div>
        <p className="muted" style={{ marginTop: 8 }}>
          Send Telegram Collectible Gifts to <strong style={{ color: '#c4b5fd' }}>@{relayer}</strong> — our Userbot credits them here automatically.
        </p>
      </div>

      {/* Action Bar */}
      {available.length > 0 && (
        <div className="row" style={{ gap: 8 }}>
          <button
            className="btn-primary btn-gold"
            style={{ padding: '10px 12px', fontSize: 13 }}
            onClick={() => handleSell(selected.length > 0 ? selected : available.map((i) => i.id))}
          >
            <Coins size={15} />
            <span>
              {selected.length > 0
                ? `Sell ${selected.length} (${formatTon((selectedValue * sellBackPct) / 100)} TON)`
                : `Sell All (${formatTon((totalValue * sellBackPct) / 100)} TON)`}
            </span>
          </button>
          <button
            className="btn-primary btn-green"
            style={{ padding: '10px 12px', fontSize: 13, width: 'auto', flexShrink: 0 }}
            onClick={() => onNavigate({ name: 'upgrade' })}
          >
            Upgrade
          </button>
        </div>
      )}

      {/* Gifts Grid */}
      {loading ? (
        <div className="panel muted" style={{ textAlign: 'center', padding: 30 }}>Loading Backpack...</div>
      ) : items.length === 0 ? (
        <div className="panel col" style={{ alignItems: 'center', padding: '32px 16px', textAlign: 'center', gap: 10 }}>
          <Package size={42} color="#64748b" />
          <h3 style={{ fontSize: 17, fontWeight: 800 }}>Backpack is Empty</h3>
          <p className="muted">Open gift boxes on Home or deposit gifts via @{relayer}</p>
          <button className="btn-primary" style={{ maxWidth: 220 }} onClick={() => onNavigate({ name: 'home' })}>
            Open Boxes
          </button>
        </div>
      ) : (
        <div className="gift-grid">
          {items.map((item) => {
            const isSel = selected.includes(item.id);
            const pending = item.status === 'withdraw_pending';
            const isBlack = item.skin === 'Black';
            const isOnyx = item.skin === 'Onyx Black';
            const bdClass = isBlack ? 'backdrop-black' : isOnyx ? 'backdrop-onyx' : '';
            const pillClass = isBlack ? 'pill-black' : isOnyx ? 'pill-onyx' : '';
            const pendingWithdrawal = pending
              ? withdrawals.find((w) => w.inventory_id === item.id && w.status === 'pending')
              : null;

            return (
              <div
                key={item.id}
                className={`gift-card rarity-${item.rarity} ${bdClass} ${isSel ? 'selected' : ''}`}
                style={{ ...(bdClass ? {} : { background: item.bg_color }), cursor: pending ? 'default' : 'pointer' }}
                onClick={() => !pending && toggleSelect(item.id)}
              >
                <span className="gift-price-tag">
                  {formatTon(item.price)} <TonIcon size={12} />
                </span>
                <GiftArtwork iconKey={item.icon_key} size={58} />
                <span className="gift-name">{item.name}</span>
                <span className={`gift-skin-pill ${pillClass}`}>{pending ? 'Pending...' : item.skin}</span>
                {!pending ? (
                  <div className="row" style={{ width: '100%', marginTop: 4, gap: 5 }} onClick={(e) => e.stopPropagation()}>
                    <button
                      className="btn-secondary"
                      style={{ flex: 1, padding: '6px 4px', borderRadius: 8, fontSize: 11, fontWeight: 700 }}
                      onClick={() => handleSell([item.id])}
                    >
                      Sell
                    </button>
                    <button
                      className="btn-deposit"
                      style={{ flex: 1, padding: '6px 4px', borderRadius: 8, fontSize: 11, justifyContent: 'center' }}
                      onClick={() => handleWithdraw(item.id)}
                    >
                      Withdraw <ArrowUpRight size={11} />
                    </button>
                  </div>
                ) : (
                  pendingWithdrawal && (
                    <div className="row" style={{ width: '100%', marginTop: 4 }} onClick={(e) => e.stopPropagation()}>
                      <button
                        className="btn-primary btn-red"
                        disabled={cancellingKey === pendingWithdrawal.id || cancellingKey === item.id}
                        style={{ padding: '6px 6px', borderRadius: 8, fontSize: 11, fontWeight: 800, gap: 4 }}
                        onClick={() => handleCancelWithdrawal({ withdrawalId: pendingWithdrawal.id, inventoryId: item.id })}
                      >
                        <X size={12} />
                        <span>{cancellingKey === pendingWithdrawal.id ? '...' : 'Bekor qilish'}</span>
                      </button>
                    </div>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Withdrawal History */}
      {withdrawals.length > 0 && (
        <div className="panel col" style={{ gap: 8 }}>
          <h3 style={{ fontSize: 14, fontWeight: 800 }}>Recent Withdrawals</h3>
          {withdrawals.map((w) => (
            <div key={w.id} className="row-between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', gap: 8 }}>
              <div className="row" style={{ minWidth: 0 }}>
                <GiftArtwork iconKey={w.icon_key} size={32} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{w.gift_name}</div>
                  <div className="muted">@{w.target_username || w.target_telegram_id}</div>
                </div>
              </div>
              <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                <span
                  className="pill-stat"
                  style={{
                    color:
                      w.status === 'completed'
                        ? '#4ade80'
                        : w.status === 'rejected' || w.status === 'cancelled'
                          ? '#f87171'
                          : '#fbbf24',
                  }}
                >
                  {w.status === 'completed' && <CheckCircle2 size={12} />}
                  {w.status}
                </span>
                {w.status === 'pending' && (
                  <button
                    className="btn-primary btn-red"
                    disabled={cancellingKey === w.id}
                    style={{ width: 'auto', padding: '5px 9px', borderRadius: 8, fontSize: 11, fontWeight: 800, gap: 3 }}
                    onClick={() => handleCancelWithdrawal({ withdrawalId: w.id })}
                  >
                    <X size={12} />
                    <span>{cancellingKey === w.id ? '...' : 'Bekor qilish'}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <a
        href={`https://t.me/${relayer}`}
        target="_blank"
        rel="noreferrer"
        className="muted row"
        style={{ justifyContent: 'center', textDecoration: 'none', padding: 6 }}
      >
        <span>Gift Relayer: @{relayer}</span> <ExternalLink size={12} />
      </a>
    </div>
  );
}
