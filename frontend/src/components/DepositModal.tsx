import { useState } from 'react';
import { useTonConnectUI, useTonWallet } from '@tonconnect/ui-react';
import { CheckCircle2, Copy, ExternalLink, Star, Wallet, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useI18n } from '../i18n/translations';
import { playWin } from '../utils/sound';
import { TonIcon } from './TonIcon';
import type { AppConfig } from '../types';

interface DepositModalProps {
  config: AppConfig | null;
  onClose: () => void;
  onBalanceUpdate: (newBalance: number) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const QUICK_TON = [1, 5, 10, 25, 50, 100];
const STARS_PACKAGES = [
  { stars: 50, ton: 0.25 },
  { stars: 100, ton: 0.5 },
  { stars: 250, ton: 1.25 },
  { stars: 500, ton: 2.5 },
  { stars: 1000, ton: 5.0 },
  { stars: 2500, ton: 12.5 },
];

export function DepositModal({ config, onClose, onBalanceUpdate, onToast }: DepositModalProps) {
  const { t } = useI18n();
  const [tonConnectUI] = useTonConnectUI();
  const wallet = useTonWallet();

  const [method, setMethod] = useState<'ton' | 'stars'>('ton');
  const [amount, setAmount] = useState('5');
  const [selectedStars, setSelectedStars] = useState(250);
  const [loading, setLoading] = useState(false);

  const [tonIntent, setTonIntent] = useState<{
    id: string;
    amount: number;
    memo: string;
    walletAddress: string;
    amountNano: string;
  } | null>(null);

  const [starsIntent, setStarsIntent] = useState<{
    id: string;
    stars: number;
    tonAmount: number;
    invoiceUrl: string | null;
  } | null>(null);

  const handleCreateTon = async () => {
    const num = parseFloat(amount);
    if (!num || num < 0.05) {
      onToast('Minimum deposit is 0.05 TON', 'error');
      return;
    }
    setLoading(true);
    try {
      const { intent: created } = await apiRequest('/deposit/intent', {
        method: 'POST',
        body: JSON.stringify({
          amount: num,
          walletAddress: wallet?.account?.address || '',
        }),
      });
      setTonIntent(created);

      if (wallet) {
        try {
          await tonConnectUI.sendTransaction({
            validUntil: Math.floor(Date.now() / 1000) + 600,
            messages: [
              {
                address: created.walletAddress,
                amount: created.amountNano,
              },
            ],
          });
          onToast('Transaction sent! Checking TON blockchain...', 'info');
        } catch {
          onToast('Transaction cancelled in wallet — transfer manually with the memo below', 'info');
        }
      }
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateStars = async () => {
    setLoading(true);
    try {
      const { intent } = await apiRequest('/deposit/stars-intent', {
        method: 'POST',
        body: JSON.stringify({ stars: selectedStars }),
      });
      setStarsIntent(intent);

      const tgWebApp = (window as any).Telegram?.WebApp;
      if (intent.invoiceUrl && typeof tgWebApp?.openInvoice === 'function') {
        tgWebApp.openInvoice(intent.invoiceUrl, (status: string) => {
          if (status === 'paid') {
            playWin();
            onToast(`Paid ${intent.stars} Stars! Updating balance...`, 'success');
            onClose();
          }
        });
      } else if (intent.invoiceUrl) {
        window.open(intent.invoiceUrl, '_blank');
      }
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOnChain = async () => {
    if (!tonIntent) return;
    setLoading(true);
    try {
      const res = await apiRequest(`/deposit/${tonIntent.id}/verify`, { method: 'POST' });
      if (res.verified) {
        playWin();
        onBalanceUpdate(res.balance);
        onToast(`+${tonIntent.amount} TON credited!`, 'success');
        onClose();
      } else {
        onToast(res.error || 'Waiting for blockchain confirmation', 'info');
      }
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDevInstantConfirm = async (depositId: string, creditAmount: number) => {
    setLoading(true);
    try {
      const res = await apiRequest(`/deposit/${depositId}/dev-confirm`, { method: 'POST' });
      playWin();
      onBalanceUpdate(res.balance);
      onToast(`+${creditAmount} TON added to balance!`, 'success');
      onClose();
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    onToast(`${label} copied`, 'success');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <div className="row">
            {method === 'ton' ? <TonIcon size={22} /> : <Star size={22} color="#facc15" fill="#facc15" />}
            <h2 style={{ fontSize: 18, fontWeight: 800 }}>{t('depositTitle')}</h2>
          </div>
          <button className="back-btn" onClick={onClose} aria-label="Close deposit modal">
            <X size={18} />
          </button>
        </div>

        {/* Payment Method Switcher: TON Wallet vs Telegram Stars */}
        <div className="seg-tabs">
          <button
            className={`seg-tab row ${method === 'ton' ? 'active' : ''}`}
            style={{ justifyContent: 'center', gap: 5 }}
            onClick={() => {
              setMethod('ton');
              setStarsIntent(null);
            }}
          >
            <TonIcon size={14} /> <span>{t('tonTab')}</span>
          </button>
          <button
            className={`seg-tab row ${method === 'stars' ? 'active' : ''}`}
            style={{ justifyContent: 'center', gap: 5 }}
            onClick={() => {
              setMethod('stars');
              setTonIntent(null);
            }}
          >
            <Star size={14} color="#facc15" fill="#facc15" /> <span>{t('starsTab')}</span>
          </button>
        </div>

        {method === 'ton' ? (
          <>
            {/* TonConnect Wallet Status */}
            <div className="panel" style={{ padding: 12, background: 'var(--bg-input)' }}>
              <div className="row-between">
                <div>
                  <div className="small-label">TON Wallet (TonConnect)</div>
                  <div style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>
                    {wallet
                      ? `${wallet.account.address.slice(0, 6)}...${wallet.account.address.slice(-6)}`
                      : t('notConnected')}
                  </div>
                </div>
                <button
                  className="btn-deposit"
                  style={{ padding: '8px 12px', fontSize: 12 }}
                  onClick={() => (wallet ? tonConnectUI.disconnect() : tonConnectUI.openModal())}
                >
                  <Wallet size={14} />
                  <span>{wallet ? t('disconnect') : t('connectWallet')}</span>
                </button>
              </div>
            </div>

            {!tonIntent ? (
              <>
                <div className="col">
                  <label className="small-label">{t('amountTon')}</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.05"
                    className="input-field"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Enter TON amount"
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                    {QUICK_TON.map((q) => (
                      <button
                        key={q}
                        className="btn-secondary"
                        style={{
                          padding: '8px 6px',
                          borderRadius: 10,
                          fontWeight: 800,
                          fontSize: 12,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 4,
                          borderColor: Number(amount) === q ? '#8b5cf6' : undefined,
                        }}
                        onClick={() => setAmount(String(q))}
                      >
                        <TonIcon size={13} /> {q}
                      </button>
                    ))}
                  </div>
                </div>

                <button className="btn-primary" onClick={handleCreateTon} disabled={loading}>
                  <TonIcon size={18} />
                  <span>{loading ? '...' : wallet ? `Pay ${amount} TON` : `${t('deposit')} (${amount} TON)`}</span>
                </button>
              </>
            ) : (
              <div className="col" style={{ gap: 10 }}>
                <div className="panel" style={{ background: 'var(--bg-input)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="row-between">
                    <span className="small-label">Exact Amount</span>
                    <span className="row" style={{ fontWeight: 800 }}><TonIcon size={14} /> {tonIntent.amount} TON</span>
                  </div>
                  <div>
                    <div className="small-label">Recipient TON Address</div>
                    <div className="row-between" style={{ marginTop: 4, background: '#0c0d14', padding: '8px 10px', borderRadius: 10 }}>
                      <code style={{ fontSize: 11, wordBreak: 'break-all' }}>{tonIntent.walletAddress}</code>
                      <button onClick={() => copyText(tonIntent.walletAddress, 'Address')}>
                        <Copy size={14} />
                      </button>
                    </div>
                  </div>
                  <div>
                    <div className="small-label">Required Comment / Memo</div>
                    <div className="row-between" style={{ marginTop: 4, background: '#0c0d14', padding: '8px 10px', borderRadius: 10 }}>
                      <code style={{ fontSize: 13, fontWeight: 800, color: '#38bdf8' }}>{tonIntent.memo}</code>
                      <button onClick={() => copyText(tonIntent.memo, 'Memo')}>
                        <Copy size={14} />
                      </button>
                    </div>
                  </div>
                </div>

                <button className="btn-primary btn-blue" onClick={handleVerifyOnChain} disabled={loading}>
                  <CheckCircle2 size={17} />
                  <span>{loading ? '...' : t('checkTonPayment')}</span>
                </button>

                {config?.allowDevAuth && (
                  <button
                    className="btn-primary btn-green"
                    onClick={() => handleDevInstantConfirm(tonIntent.id, tonIntent.amount)}
                    disabled={loading}
                  >
                    <span>{t('instantTestConfirm')} (+{tonIntent.amount} TON)</span>
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          /* Telegram Stars (XTR) Payment Tab */
          <div className="col" style={{ gap: 10 }}>
            <label className="small-label">{t('amountStars')}</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
              {STARS_PACKAGES.map((pkg) => {
                const active = selectedStars === pkg.stars;
                return (
                  <button
                    key={pkg.stars}
                    className="panel col"
                    style={{
                      padding: 11,
                      gap: 4,
                      alignItems: 'center',
                      borderColor: active ? '#facc15' : undefined,
                      background: active ? 'rgba(250, 204, 21, 0.14)' : 'var(--bg-input)',
                    }}
                    onClick={() => {
                      setSelectedStars(pkg.stars);
                      setStarsIntent(null);
                    }}
                  >
                    <div className="row" style={{ fontWeight: 900, fontSize: 15, color: '#fde047' }}>
                      <Star size={14} fill="#facc15" color="#facc15" /> {pkg.stars}
                    </div>
                    <div className="row" style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8' }}>
                      <TonIcon size={12} /> +{pkg.ton} TON
                    </div>
                  </button>
                );
              })}
            </div>

            {!starsIntent ? (
              <button className="btn-primary btn-gold" style={{ color: '#1c1917' }} onClick={handleCreateStars} disabled={loading}>
                <Star size={17} fill="#1c1917" />
                <span>{loading ? '...' : `${t('payViaStars')} (${selectedStars} Stars)`}</span>
              </button>
            ) : (
              <div className="col" style={{ gap: 8 }}>
                <div className="panel muted" style={{ fontSize: 12, textAlign: 'center' }}>
                  {starsIntent.invoiceUrl
                    ? 'Telegram Stars invoice created! Complete payment in Telegram.'
                    : 'Connect BOT_TOKEN to open live Telegram Stars checkout, or confirm in Test Mode below:'}
                </div>
                {config?.allowDevAuth && (
                  <button
                    className="btn-primary btn-green"
                    onClick={() => handleDevInstantConfirm(starsIntent.id, starsIntent.tonAmount)}
                    disabled={loading}
                  >
                    <span>{t('instantTestConfirm')} (+{starsIntent.tonAmount} TON)</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="panel" style={{ padding: 10, background: 'rgba(124, 58, 237, 0.1)', borderColor: 'rgba(124, 58, 237, 0.3)' }}>
          <div className="row-between">
            <div style={{ fontSize: 12 }}>
              <strong>Deposit Telegram NFT Gifts?</strong>
              <div className="muted">Send directly to @{config?.giftRelayerUsername || 'giftbackpack'}</div>
            </div>
            <a
              href={`https://t.me/${config?.giftRelayerUsername || 'giftbackpack'}`}
              target="_blank"
              rel="noreferrer"
              className="pill-stat"
              style={{ color: '#c4b5fd', textDecoration: 'none' }}
            >
              Open <ExternalLink size={12} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
