import { useEffect, useState } from 'react';
import { useTonConnectUI, useTonWallet } from '@tonconnect/ui-react';
import { CheckCircle2, Copy, CreditCard, ExternalLink, Send, Star, Wallet, X } from 'lucide-react';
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

interface LiveRates {
  fragmentStarsPerTon: number;
  starsCommissionPct: number;
  effectiveStarsPerTon: number;
  tonUsd: number;
  usdUzs: number;
  tonUzs: number;
  uzsMarkupPct: number;
  effectiveTonUzs: number;
  uzsCardNumber: string;
  uzsCardHolder: string;
  cryptobotConfigured: boolean;
  source: string;
}

const QUICK_TON = [1, 5, 10, 25, 50, 100];
const STARS_AMOUNTS = [50, 100, 250, 500, 1000, 2500];

export function DepositModal({ config, onClose, onBalanceUpdate, onToast }: DepositModalProps) {
  const { t } = useI18n();
  const [tonConnectUI] = useTonConnectUI();
  const wallet = useTonWallet();

  const [method, setMethod] = useState<'ton' | 'stars' | 'cryptobot' | 'uzs'>('ton');
  const [rates, setRates] = useState<LiveRates | null>(null);
  const [amount, setAmount] = useState('5');
  const [selectedStars, setSelectedStars] = useState(100);
  const [cbAsset, setCbAsset] = useState<'TON' | 'USDT'>('TON');
  const [uzsNote, setUzsNote] = useState('');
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

  const [cbIntent, setCbIntent] = useState<{
    id: string;
    invoiceId: number;
    tonAmount: number;
    payAmount: string;
    asset: string;
    payUrl: string;
    miniAppUrl: string;
  } | null>(null);

  const [uzsIntent, setUzsIntent] = useState<{
    id: string;
    tonAmount: number;
    uzsAmount: number;
    code: string;
    cardNumber: string;
    cardHolder: string;
  } | null>(null);

  useEffect(() => {
    apiRequest<{ rates: LiveRates }>('/deposit/rates')
      .then((res) => setRates(res.rates))
      .catch(() => {});
  }, []);

  const effectiveStarsPerTon = rates?.effectiveStarsPerTon || 59.3;
  const calcStarsTon = (stars: number) => Math.max(0.01, Math.floor((stars / effectiveStarsPerTon) * 100) / 100);

  const numTon = Math.max(0, parseFloat(amount) || 0);
  const previewUzs = Math.round(numTon * (rates?.effectiveTonUzs || 9500));
  const previewUsdt = (numTon * (rates?.tonUsd || 0.76)).toFixed(2);

  const resetIntents = () => {
    setTonIntent(null);
    setStarsIntent(null);
    setCbIntent(null);
    setUzsIntent(null);
  };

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

  const handleCreateCryptoBot = async () => {
    const num = parseFloat(amount);
    if (!num || num < 0.1) {
      onToast('CryptoBot orqali eng kam miqdor 0.1 TON', 'error');
      return;
    }
    setLoading(true);
    try {
      const { intent } = await apiRequest('/deposit/cryptobot-intent', {
        method: 'POST',
        body: JSON.stringify({ amount: num, asset: cbAsset }),
      });
      setCbIntent(intent);
      const url = intent.miniAppUrl || intent.payUrl;
      const tgWebApp = (window as any).Telegram?.WebApp;
      if (url && typeof tgWebApp?.openTelegramLink === 'function' && url.startsWith('https://t.me/')) {
        tgWebApp.openTelegramLink(url);
      } else if (url) {
        window.open(url, '_blank');
      }
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCryptoBot = async () => {
    if (!cbIntent) return;
    setLoading(true);
    try {
      const res = await apiRequest(`/deposit/cryptobot/${cbIntent.id}/verify`, { method: 'POST' });
      if (res.verified) {
        playWin();
        onBalanceUpdate(res.balance);
        onToast(`+${cbIntent.tonAmount} TON hisobingizga qo‘shildi!`, 'success');
        onClose();
      } else {
        onToast(res.error || 'To‘lov hali tasdiqlanmadi', 'info');
      }
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUzs = async () => {
    const num = parseFloat(amount);
    if (!num || num < 0.5) {
      onToast('So‘mda eng kam to‘ldirish 0.5 TON', 'error');
      return;
    }
    setLoading(true);
    try {
      const { intent } = await apiRequest('/deposit/uzs-intent', {
        method: 'POST',
        body: JSON.stringify({ amount: num, note: uzsNote.trim() }),
      });
      setUzsIntent(intent);
      onToast(`Aynan ${intent.uzsAmount.toLocaleString('en-US')} so‘m o‘tkazing!`, 'info');
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckUzsStatus = async (silent = false) => {
    if (!uzsIntent) return;
    if (!silent) setLoading(true);
    try {
      const res = await apiRequest(`/deposit/${uzsIntent.id}/status`);
      if (res.confirmed) {
        playWin();
        onBalanceUpdate(res.balance);
        onToast(`+${uzsIntent.tonAmount} TON balansingizga qo‘shildi!`, 'success');
        onClose();
      } else if (res.status === 'rejected') {
        onToast('Depozit so‘rovi rad etildi', 'error');
        setUzsIntent(null);
      } else if (!silent) {
        onToast('To‘lov hali kutilmoqda. O‘tkazma qilgach 5–10 soniya kuting.', 'info');
      }
    } catch (err: any) {
      if (!silent) onToast(err.message, 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (!uzsIntent) return;
    const timer = window.setInterval(() => {
      void handleCheckUzsStatus(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [uzsIntent?.id]);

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
    onToast(`${label} nusxalandi`, 'success');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxHeight: '88vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <div className="row">
            {method === 'ton' ? (
              <TonIcon size={22} />
            ) : method === 'stars' ? (
              <Star size={22} color="#facc15" fill="#facc15" />
            ) : method === 'cryptobot' ? (
              <Send size={20} color="#38bdf8" />
            ) : (
              <CreditCard size={20} color="#4ade80" />
            )}
            <h2 style={{ fontSize: 18, fontWeight: 800 }}>{t('depositTitle')}</h2>
          </div>
          <button className="back-btn" onClick={onClose} aria-label="Close deposit modal">
            <X size={18} />
          </button>
        </div>

        {/* 4 Payment Methods Switcher: TON / Stars / CryptoBot / So'm (UZS) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5, background: 'var(--bg-input)', padding: 4, borderRadius: 12 }}>
          <button
            className={`seg-tab row ${method === 'ton' ? 'active' : ''}`}
            style={{ justifyContent: 'center', gap: 4, fontSize: 11, padding: '7px 4px' }}
            onClick={() => {
              setMethod('ton');
              resetIntents();
            }}
          >
            <TonIcon size={13} /> <span>TON</span>
          </button>
          <button
            className={`seg-tab row ${method === 'stars' ? 'active' : ''}`}
            style={{ justifyContent: 'center', gap: 4, fontSize: 11, padding: '7px 4px' }}
            onClick={() => {
              setMethod('stars');
              resetIntents();
            }}
          >
            <Star size={13} color="#facc15" fill="#facc15" /> <span>Stars</span>
          </button>
          <button
            className={`seg-tab row ${method === 'cryptobot' ? 'active' : ''}`}
            style={{ justifyContent: 'center', gap: 4, fontSize: 11, padding: '7px 4px' }}
            onClick={() => {
              setMethod('cryptobot');
              resetIntents();
            }}
          >
            <Send size={12} color="#38bdf8" /> <span>Crypto</span>
          </button>
          <button
            className={`seg-tab row ${method === 'uzs' ? 'active' : ''}`}
            style={{ justifyContent: 'center', gap: 4, fontSize: 11, padding: '7px 4px' }}
            onClick={() => {
              setMethod('uzs');
              resetIntents();
            }}
          >
            <CreditCard size={12} color="#4ade80" /> <span>So‘m</span>
          </button>
        </div>

        {/* 1. TON Wallet Tab */}
        {method === 'ton' && (
          <>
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
        )}

        {/* 2. Telegram Stars (XTR) Tab — Live Fragment Rate + 17% Commission */}
        {method === 'stars' && (
          <div className="col" style={{ gap: 10 }}>
            <div className="row-between">
              <label className="small-label">{t('amountStars')}</label>
              <span className="pill-stat" style={{ fontSize: 10, color: '#fde047' }}>
                1 TON = {effectiveStarsPerTon.toFixed(1)} Stars (+{rates?.starsCommissionPct ?? 17}%)
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
              {STARS_AMOUNTS.map((stars) => {
                const active = selectedStars === stars;
                const tonVal = calcStarsTon(stars);
                return (
                  <button
                    key={stars}
                    className="panel col"
                    style={{
                      padding: 11,
                      gap: 4,
                      alignItems: 'center',
                      borderColor: active ? '#facc15' : undefined,
                      background: active ? 'rgba(250, 204, 21, 0.14)' : 'var(--bg-input)',
                    }}
                    onClick={() => {
                      setSelectedStars(stars);
                      setStarsIntent(null);
                    }}
                  >
                    <div className="row" style={{ fontWeight: 900, fontSize: 15, color: '#fde047' }}>
                      <Star size={14} fill="#facc15" color="#facc15" /> {stars}
                    </div>
                    <div className="row" style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8' }}>
                      <TonIcon size={12} /> +{tonVal.toFixed(2)} TON
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="muted" style={{ fontSize: 11, textAlign: 'center' }}>
              Kurs Fragment.com dan jonli olinadi ({rates?.fragmentStarsPerTon?.toFixed(1) || '50.7'} Stars/TON + {rates?.starsCommissionPct ?? 17}% komissiya).
            </div>

            {!starsIntent ? (
              <button className="btn-primary btn-gold" style={{ color: '#1c1917' }} onClick={handleCreateStars} disabled={loading}>
                <Star size={17} fill="#1c1917" />
                <span>{loading ? '...' : `${t('payViaStars')} (${selectedStars} Stars → +${calcStarsTon(selectedStars).toFixed(2)} TON)`}</span>
              </button>
            ) : (
              <div className="col" style={{ gap: 8 }}>
                <div className="panel muted" style={{ fontSize: 12, textAlign: 'center' }}>
                  {starsIntent.invoiceUrl
                    ? 'Telegram Stars hisobi ochildi! Telegram’da to‘lovni tasdiqlang.'
                    : 'BOT_TOKEN ulanmagan.'}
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

        {/* 3. CryptoBot (@CryptoBot) Tab */}
        {method === 'cryptobot' && (
          <div className="col" style={{ gap: 10 }}>
            <div className="panel" style={{ padding: 10, background: 'var(--bg-input)' }}>
              <div className="row-between">
                <span style={{ fontWeight: 800, fontSize: 13 }}>@CryptoBot (Crypto Pay)</span>
                <span className="pill-stat" style={{ fontSize: 10, color: rates?.cryptobotConfigured ? '#4ade80' : '#fbbf24' }}>
                  {rates?.cryptobotConfigured ? 'Avto-tasdiqlash' : 'Token kiritilmagan'}
                </span>
              </div>
              <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                TON yoki USDT orqali @CryptoBot’dan bir zumda to‘ldiring.
              </div>
            </div>

            {!cbIntent ? (
              <>
                <div className="seg-tabs">
                  <button
                    className={`seg-tab ${cbAsset === 'TON' ? 'active' : ''}`}
                    onClick={() => setCbAsset('TON')}
                  >
                    TON bilan to‘lash
                  </button>
                  <button
                    className={`seg-tab ${cbAsset === 'USDT' ? 'active' : ''}`}
                    onClick={() => setCbAsset('USDT')}
                  >
                    USDT bilan (~${previewUsdt})
                  </button>
                </div>

                <div className="col">
                  <label className="small-label">Qancha TON kerak?</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.1"
                    className="input-field"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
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
                          borderColor: Number(amount) === q ? '#38bdf8' : undefined,
                        }}
                        onClick={() => setAmount(String(q))}
                      >
                        <TonIcon size={13} /> {q}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  className="btn-primary btn-blue"
                  onClick={handleCreateCryptoBot}
                  disabled={loading || !rates?.cryptobotConfigured}
                >
                  <Send size={16} />
                  <span>
                    {loading
                      ? 'Hisob yaratilmoqda...'
                      : cbAsset === 'USDT'
                        ? `@CryptoBot’da $${previewUsdt} USDT to‘lash`
                        : `@CryptoBot’da ${numTon} TON to‘lash`}
                  </span>
                </button>
              </>
            ) : (
              <div className="col" style={{ gap: 8 }}>
                <div className="panel" style={{ background: 'var(--bg-input)', fontSize: 12 }}>
                  <div className="row-between">
                    <span className="muted">To‘lov summasi</span>
                    <strong>{cbIntent.payAmount} {cbIntent.asset}</strong>
                  </div>
                  <div className="row-between" style={{ marginTop: 6 }}>
                    <span className="muted">Balansga tushadi</span>
                    <strong style={{ color: '#4ade80' }}>+{cbIntent.tonAmount} TON</strong>
                  </div>
                </div>
                <a
                  href={cbIntent.payUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-primary btn-blue"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={16} /> @CryptoBot’ni ochish
                </a>
                <button className="btn-primary btn-green" onClick={handleVerifyCryptoBot} disabled={loading}>
                  <CheckCircle2 size={16} /> {loading ? 'Tekshirilmoqda...' : 'To‘lovni tekshirish'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* 4. So'm (UZS — Uzcard / Humo) Tab */}
        {method === 'uzs' && (
          <div className="col" style={{ gap: 10 }}>
            <div className="panel" style={{ padding: 10, background: 'var(--bg-input)' }}>
              <div className="row-between">
                <span style={{ fontWeight: 800, fontSize: 13 }}>Uzcard / Humo (So‘m)</span>
                <span className="pill-stat" style={{ fontSize: 10, color: '#4ade80' }}>
                  1 TON ≈ {(rates?.effectiveTonUzs || 9500).toLocaleString('en-US')} so‘m
                </span>
              </div>
              {rates?.uzsCardNumber ? (
                <div style={{ marginTop: 8 }}>
                  <div className="small-label">Karta raqami {rates.uzsCardHolder ? `(${rates.uzsCardHolder})` : ''}</div>
                  <div className="row-between" style={{ marginTop: 4, background: '#0c0d14', padding: '8px 10px', borderRadius: 10 }}>
                    <code style={{ fontSize: 13, fontWeight: 800, color: '#4ade80' }}>{rates.uzsCardNumber}</code>
                    <button onClick={() => copyText(rates.uzsCardNumber, 'Karta raqami')}>
                      <Copy size={14} />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="muted" style={{ fontSize: 12, marginTop: 6, color: '#fbbf24' }}>
                  Admin hali karta raqamini kiritmagan (Admin Panel → Overview’dan kiriting).
                </div>
              )}
            </div>

            {!uzsIntent ? (
              <>
                <div className="col">
                  <div className="row-between">
                    <label className="small-label">Miqdor (TON)</label>
                    <span style={{ fontSize: 12, fontWeight: 800, color: '#4ade80' }}>
                      = {previewUzs.toLocaleString('en-US')} so‘m
                    </span>
                  </div>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    className="input-field"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                    {[1, 3, 5, 10, 25, 50].map((q) => (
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
                          borderColor: Number(amount) === q ? '#4ade80' : undefined,
                        }}
                        onClick={() => setAmount(String(q))}
                      >
                        <TonIcon size={13} /> {q}
                      </button>
                    ))}
                  </div>
                </div>

                <input
                  className="input-field"
                  value={uzsNote}
                  onChange={(e) => setUzsNote(e.target.value)}
                  placeholder="Karta oxirgi 4 raqami yoki ismingiz (tekshirish uchun)"
                />

                <button
                  className="btn-primary btn-green"
                  onClick={handleCreateUzs}
                  disabled={loading || !rates?.uzsCardNumber}
                >
                  <CreditCard size={16} />
                  <span>
                    {loading
                      ? 'Hisob yaratilmoqda...'
                      : `Aniq summani olish (~${previewUzs.toLocaleString('en-US')} so‘m)`}
                  </span>
                </button>
              </>
            ) : (
              <div className="panel col" style={{ gap: 10, background: 'rgba(34, 197, 94, 0.1)', borderColor: 'rgba(34, 197, 94, 0.4)' }}>
                <div className="row-between">
                  <div className="row" style={{ gap: 6, color: '#4ade80', fontWeight: 900, fontSize: 13 }}>
                    <CheckCircle2 size={17} /> Buyurtma: {uzsIntent.code}
                  </div>
                  <span className="pill-stat" style={{ fontSize: 11, color: '#38bdf8' }}>
                    +{uzsIntent.tonAmount} TON
                  </span>
                </div>

                <div>
                  <div className="small-label">Aynan shu aniq summani o‘tkazing:</div>
                  <div className="row-between" style={{ marginTop: 4, background: '#0c0d14', padding: '10px 12px', borderRadius: 10 }}>
                    <code style={{ fontSize: 16, fontWeight: 900, color: '#fde047' }}>
                      {uzsIntent.uzsAmount.toLocaleString('en-US')} so‘m
                    </code>
                    <button onClick={() => copyText(String(uzsIntent.uzsAmount), 'Aniq summa')}>
                      <Copy size={15} />
                    </button>
                  </div>
                </div>

                <div className="muted" style={{ fontSize: 11, lineHeight: 1.45 }}>
                  Yuqoridagi kartaga aynan <b>{uzsIntent.uzsAmount.toLocaleString('en-US')} so‘m</b> o‘tkazing — <b>CardXabar</b> orqali to‘lov tushishi bilan balansingiz <b>avtomatik</b> to‘ldiriladi!
                </div>

                <button className="btn-primary btn-green" onClick={() => handleCheckUzsStatus(false)} disabled={loading}>
                  <CheckCircle2 size={16} /> {loading ? 'Tekshirilmoqda...' : 'To‘lovni tekshirish'}
                </button>
              </div>
            )}
          </div>
        )}

        <div className="panel" style={{ padding: 10, background: 'rgba(124, 58, 237, 0.1)', borderColor: 'rgba(124, 58, 237, 0.3)' }}>
          <div className="row-between">
            <div style={{ fontSize: 12 }}>
              <strong>Deposit Telegram NFT Gifts?</strong>
              <div className="muted">Send directly to @{config?.giftRelayerUsername || 'EpickV2'}</div>
            </div>
            <a
              href={`https://t.me/${config?.giftRelayerUsername || 'EpickV2'}`}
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
