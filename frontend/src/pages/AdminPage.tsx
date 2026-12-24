import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Flame,
  Gift,
  KeyRound,
  Plus,
  RefreshCw,
  Save,
  Send,
  Shield,
  Snowflake,
  Star,
  Swords,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { TonIcon } from '../components/TonIcon';
import { formatPoints, formatTon } from '../utils/formatNumber';

export function AdminPage({ onToast, onRefreshUser }: { onToast: (msg: string, type?: 'success' | 'error' | 'info') => void; onRefreshUser: () => void }) {
  const [tab, setTab] = useState<'overview' | 'deposits' | 'users' | 'cases' | 'withdrawals' | 'promos' | 'userbot'>('overview');
  const [stats, setStats] = useState<any>(null);
  const [deposits, setDeposits] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [cases, setCases] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [promos, setPromos] = useState<any[]>([]);
  const [userbotStatus, setUserbotStatus] = useState<any>(null);
  const [ubTarget, setUbTarget] = useState<'relayer' | 'cardxabar'>('cardxabar');
  const [ubPhone, setUbPhone] = useState('+998');
  const [ubCode, setUbCode] = useState('');
  const [ubPassword, setUbPassword] = useState('');
  const [ubStep, setUbStep] = useState<'phone' | 'code' | 'done'>('phone');
  const [ubNeedsPassword, setUbNeedsPassword] = useState(false);
  const [ubBusy, setUbBusy] = useState(false);
  const [ubSessionString, setUbSessionString] = useState('');
  const [ubAccountInfo, setUbAccountInfo] = useState('');
  const [tvtBotEnabled, setTvtBotEnabled] = useState(true);
  const [tvtBotMin, setTvtBotMin] = useState('0.5');
  const [tvtBotMax, setTvtBotMax] = useState('15');
  const [tvtCommissionPct, setTvtCommissionPct] = useState('5');
  const [pvpBotEnabled, setPvpBotEnabled] = useState(true);
  const [pvpBotMin, setPvpBotMin] = useState('0.5');
  const [pvpBotMax, setPvpBotMax] = useState('10');
  const [pvpCommissionPct, setPvpCommissionPct] = useState('5');
  const [starsCommissionPct, setStarsCommissionPct] = useState('17');
  const [uzsCommissionPct, setUzsCommissionPct] = useState('3');
  const [uzsCardNumber, setUzsCardNumber] = useState('');
  const [uzsCardHolder, setUzsCardHolder] = useState('');
  const [livePriceSyncEnabled, setLivePriceSyncEnabled] = useState(true);
  const [savingBots, setSavingBots] = useState(false);
  const [savingPayments, setSavingPayments] = useState(false);
  const [syncingPrices, setSyncingPrices] = useState(false);
  const [backingUpDb, setBackingUpDb] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newType, setNewType] = useState<'balance' | 'free_box'>('balance');
  const [newVal, setNewVal] = useState('2.5');
  const [newMax, setNewMax] = useState('100');

  const loadAll = () => {
    apiRequest('/admin/stats')
      .then((s) => {
        setStats(s);
        if (s?.settings) {
          setTvtBotEnabled(Boolean(s.settings.tvtBotEnabled));
          setTvtBotMin(String(s.settings.tvtBotMin ?? '0.5'));
          setTvtBotMax(String(s.settings.tvtBotMax ?? '15'));
          setTvtCommissionPct(String(s.settings.tvtCommissionPct ?? '5'));
          setPvpBotEnabled(Boolean(s.settings.pvpBotEnabled));
          setPvpBotMin(String(s.settings.pvpBotMin ?? '0.5'));
          setPvpBotMax(String(s.settings.pvpBotMax ?? '10'));
          setPvpCommissionPct(String(s.settings.pvpCommissionPct ?? '5'));
          setStarsCommissionPct(String(s.settings.starsCommissionPct ?? '17'));
          setUzsCommissionPct(String(s.settings.uzsCommissionPct ?? '3'));
          setUzsCardNumber(String(s.settings.uzsCardNumber ?? ''));
          setUzsCardHolder(String(s.settings.uzsCardHolder ?? ''));
          setLivePriceSyncEnabled(Boolean(s.settings.livePriceSyncEnabled));
        }
      })
      .catch((e) => onToast(e.message, 'error'));
    apiRequest('/admin/deposits').then((r) => setDeposits(r.deposits || [])).catch(() => {});
    apiRequest(`/admin/users?q=${encodeURIComponent(searchQ)}`).then((r) => setUsers(r.users || [])).catch(() => {});
    apiRequest('/admin/cases').then((r) => setCases(r.cases || [])).catch(() => {});
    apiRequest('/admin/withdrawals').then((r) => setWithdrawals(r.withdrawals || [])).catch(() => {});
    apiRequest('/admin/promocodes').then((r) => setPromos(r.promocodes || [])).catch(() => {});
    apiRequest('/admin/userbot/status').then(setUserbotStatus).catch(() => {});
  };

  useEffect(loadAll, [tab]);

  const saveBotAndPriceSettings = async () => {
    setSavingBots(true);
    try {
      await apiRequest('/admin/settings', {
        method: 'POST',
        body: JSON.stringify({
          tvtBotEnabled,
          tvtBotMin: parseFloat(tvtBotMin) || 0.5,
          tvtBotMax: parseFloat(tvtBotMax) || 15,
          tvtCommissionPct: parseFloat(tvtCommissionPct) ?? 5,
          pvpBotEnabled,
          pvpBotMin: parseFloat(pvpBotMin) || 0.5,
          pvpBotMax: parseFloat(pvpBotMax) || 10,
          pvpCommissionPct: parseFloat(pvpCommissionPct) ?? 5,
          livePriceSyncEnabled,
        }),
      });
      onToast('Bot va komissiya sozlamalari saqlandi!', 'success');
      loadAll();
    } catch (e: any) {
      onToast(e.message || 'Saqlashda xato', 'error');
    } finally {
      setSavingBots(false);
    }
  };

  const savePaymentSettings = async () => {
    setSavingPayments(true);
    try {
      await apiRequest('/admin/settings', {
        method: 'POST',
        body: JSON.stringify({
          starsCommissionPct: parseFloat(starsCommissionPct) ?? 17,
          uzsCommissionPct: parseFloat(uzsCommissionPct) ?? 3,
          uzsCardNumber,
          uzsCardHolder,
        }),
      });
      await apiRequest('/admin/rates/sync', { method: 'POST' }).catch(() => {});
      onToast('To‘lov sozlamalari va Fragment kursi yangilandi!', 'success');
      loadAll();
    } catch (e: any) {
      onToast(e.message || 'Saqlashda xato', 'error');
    } finally {
      setSavingPayments(false);
    }
  };

  const resolveDeposit = async (id: string, action: 'approve' | 'reject') => {
    try {
      await apiRequest(`/admin/deposits/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      onToast(action === 'approve' ? 'Depozit tasdiqlandi va balans qo‘shildi!' : 'Depozit rad etildi', 'success');
      loadAll();
      onRefreshUser();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  };

  const triggerCloudBackup = async () => {
    setBackingUpDb(true);
    try {
      const res = await apiRequest('/admin/db/backup', { method: 'POST' });
      onToast(`Baza PostgreSQL ga saqlandi (${res.sizeKb} KB)!`, 'success');
      loadAll();
    } catch (e: any) {
      onToast(e.message || 'Backup xatosi', 'error');
    } finally {
      setBackingUpDb(false);
    }
  };

  const triggerLivePriceSync = async () => {
    setSyncingPrices(true);
    try {
      const res = await apiRequest('/admin/prices/sync', { method: 'POST' });
      onToast(`Jonli narxlar yangilandi (${res.updatedCount} ta gift)!`, 'success');
      loadAll();
    } catch (e: any) {
      onToast(e.message || 'Narxlarni yangilashda xato', 'error');
    } finally {
      setSyncingPrices(false);
    }
  };

  const selectUbTarget = (next: 'relayer' | 'cardxabar') => {
    setUbTarget(next);
    setUbStep('phone');
    setUbCode('');
    setUbPassword('');
    setUbNeedsPassword(false);
    setUbSessionString('');
    setUbPhone(next === 'relayer' ? '+2348104792386' : '+998');
  };

  const sendUserbotCode = async () => {
    if (!ubPhone.trim()) return;
    setUbBusy(true);
    try {
      const res = await apiRequest('/admin/userbot/send-code', {
        method: 'POST',
        body: JSON.stringify({ phone: ubPhone.trim(), target: ubTarget }),
      });
      setUbStep('code');
      setUbNeedsPassword(false);
      onToast(res.message || 'Kod yuborildi!', 'success');
    } catch (e: any) {
      onToast(e.message || 'Kod yuborishda xato', 'error');
    } finally {
      setUbBusy(false);
    }
  };

  const verifyUserbotCode = async () => {
    if (!ubCode.trim() && !ubPassword.trim()) return;
    setUbBusy(true);
    try {
      const res = await apiRequest('/admin/userbot/verify-code', {
        method: 'POST',
        body: JSON.stringify({ code: ubCode.trim(), password: ubPassword, target: ubTarget }),
      });
      setUbSessionString(res.sessionString || '');
      setUbAccountInfo(`${res.username ? '@' + res.username : ubTarget === 'cardxabar' ? 'CardXabar' : 'Userbot'} (ID: ${res.userId})`);
      setUbStep('done');
      onToast(
        ubTarget === 'cardxabar' ? 'CardXabar Read-Only sessiya ulandi!' : 'Userbot muvaffaqiyatli ulandi!',
        'success'
      );
      loadAll();
    } catch (e: any) {
      if (String(e.message || '').toLowerCase().includes('2fa') || String(e.message || '').toLowerCase().includes('parol')) {
        setUbNeedsPassword(true);
      }
      onToast(e.message || 'Tasdiqlashda xato', 'error');
    } finally {
      setUbBusy(false);
    }
  };

  const copySessionString = async () => {
    if (!ubSessionString) return;
    const envName = ubTarget === 'cardxabar' ? 'CARDXABAR_SESSION_STRING' : 'TG_SESSION_STRING';
    try {
      await navigator.clipboard.writeText(ubSessionString);
      onToast(`${envName} nusxalandi!`, 'success');
    } catch {
      const el = document.getElementById('ub-session-box') as HTMLTextAreaElement | null;
      if (el) {
        el.focus();
        el.select();
        document.execCommand('copy');
        onToast(`${envName} nusxalandi!`, 'success');
      }
    }
  };

  const adjustBal = async (userId: number, delta: number) => {
    try {
      await apiRequest(`/admin/users/${userId}/balance`, {
        method: 'POST',
        body: JSON.stringify({ delta }),
      });
      onToast(`Balance adjusted by ${delta > 0 ? '+' : ''}${delta} TON`, 'success');
      loadAll();
      onRefreshUser();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  };

  const grantSampleGift = async (userId: number) => {
    try {
      await apiRequest(`/admin/users/${userId}/grant-gift`, {
        method: 'POST',
        body: JSON.stringify({ giftId: 'diamond_ring' }),
      });
      onToast('Granted Diamond Ring to user Backpack!', 'success');
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  };

  const updateCase = async (id: string, patch: any) => {
    try {
      await apiRequest(`/admin/cases/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onToast('Case updated!', 'success');
      loadAll();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  };

  const resolveWithdrawal = async (id: string, action: 'approve' | 'reject') => {
    try {
      await apiRequest(`/admin/withdrawals/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      onToast(`Withdrawal ${action}d!`, 'success');
      loadAll();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  };

  const createPromo = async () => {
    if (!newCode.trim()) return;
    try {
      await apiRequest('/admin/promocodes', {
        method: 'POST',
        body: JSON.stringify({ code: newCode, rewardType: newType, rewardValue: newVal, maxUses: Number(newMax) }),
      });
      setNewCode('');
      onToast('Promocode created!', 'success');
      loadAll();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  };

  const deletePromo = async (code: string) => {
    await apiRequest(`/admin/promocodes/${code}`, { method: 'DELETE' });
    onToast('Promocode deleted', 'info');
    loadAll();
  };

  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="row">
        <Shield size={20} color="#fbbf24" />
        <h1 style={{ fontSize: 19, fontWeight: 900 }}>Admin Panel</h1>
      </div>

      <div className="seg-tabs" style={{ overflowX: 'auto' }}>
        {(['overview', 'deposits', 'users', 'cases', 'withdrawals', 'promos', 'userbot'] as const).map((t) => (
          <button
            key={t}
            className={`seg-tab ${tab === t ? 'active' : ''}`}
            style={{ textTransform: 'capitalize', fontSize: 11, padding: '7px 6px' }}
            onClick={() => setTab(t)}
          >
            {t === 'deposits' && (stats?.pendingDeposits || 0) > 0 ? `Deposits (${stats.pendingDeposits})` : t}
          </button>
        ))}
      </div>

      {tab === 'overview' && stats && (
        <div className="col" style={{ gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div className="panel" style={{ minWidth: 0 }}>
              <div className="small-label">Total Users</div>
              <div style={{ fontSize: 22, fontWeight: 900, marginTop: 4 }}>{formatPoints(stats.totalUsers)}</div>
            </div>
            <div className="panel" style={{ minWidth: 0 }}>
              <div className="small-label">Confirmed Deposits</div>
              <div className="row" style={{ fontSize: 20, fontWeight: 900, marginTop: 4 }}>
                <TonIcon size={16} /> {formatTon(stats.totalDeposits)}
              </div>
            </div>
            <div className="panel" style={{ minWidth: 0 }}>
              <div className="small-label">Total Wagered</div>
              <div className="row" style={{ fontSize: 20, fontWeight: 900, marginTop: 4 }}>
                <TonIcon size={16} /> {formatTon(stats.totalWagered)}
              </div>
            </div>
            <div className="panel" style={{ minWidth: 0 }}>
              <div className="small-label">House Profit</div>
              <div className="row" style={{ fontSize: 20, fontWeight: 900, marginTop: 4, color: stats.houseProfit >= 0 ? '#4ade80' : '#f87171' }}>
                <TonIcon size={16} /> {formatTon(stats.houseProfit)}
              </div>
            </div>
            <div className="panel" style={{ minWidth: 0 }}>
              <div className="small-label">Bot Komissiya Balansi</div>
              <div className="row" style={{ fontSize: 20, fontWeight: 900, marginTop: 4, color: '#38bdf8' }}>
                <TonIcon size={16} /> {formatTon(stats.botCommissionBalance ?? 0)}
              </div>
            </div>
            <div className="panel" style={{ minWidth: 0 }}>
              <div className="small-label">Pending Withdrawals</div>
              <div style={{ fontSize: 20, fontWeight: 900, marginTop: 4, color: '#fbbf24' }}>{formatPoints(stats.pendingWithdrawals)}</div>
            </div>
          </div>

          {/* Ice & Fire Bots + PvP Epic Bot Settings */}
          <div className="panel col" style={{ gap: 10 }}>
            <div className="row" style={{ gap: 8 }}>
              <Bot size={17} color="#a855f7" />
              <span style={{ fontWeight: 800 }}>PvP &amp; Ice/Fire Bot va Komissiya</span>
            </div>

            {/* Ice Bot & Fire Bot */}
            <div className="col" style={{ gap: 6, padding: 10, borderRadius: 12, background: 'rgba(255,255,255,0.03)' }}>
              <div className="row-between">
                <div className="row" style={{ gap: 6, fontSize: 13, fontWeight: 800 }}>
                  <Snowflake size={14} color="#38bdf8" />
                  <Flame size={14} color="#fb923c" />
                  <span>Ice &amp; Fire BOT (TvT)</span>
                </div>
                <button
                  className="pill-stat"
                  style={{ color: tvtBotEnabled ? '#4ade80' : '#f87171' }}
                  onClick={() => setTvtBotEnabled((v) => !v)}
                >
                  {tvtBotEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                <div>
                  <div className="small-label" style={{ marginBottom: 4 }}>Min (TON)</div>
                  <input
                    type="number"
                    step="0.1"
                    className="input-field"
                    value={tvtBotMin}
                    onChange={(e) => setTvtBotMin(e.target.value)}
                  />
                </div>
                <div>
                  <div className="small-label" style={{ marginBottom: 4 }}>Max (TON)</div>
                  <input
                    type="number"
                    step="0.5"
                    className="input-field"
                    value={tvtBotMax}
                    onChange={(e) => setTvtBotMax(e.target.value)}
                  />
                </div>
                <div>
                  <div className="small-label" style={{ marginBottom: 4 }}>Komissiya %</div>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="25"
                    className="input-field"
                    value={tvtCommissionPct}
                    onChange={(e) => setTvtCommissionPct(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* Epic Bot (PvP Wheel) */}
            <div className="col" style={{ gap: 6, padding: 10, borderRadius: 12, background: 'rgba(255,255,255,0.03)' }}>
              <div className="row-between">
                <div className="row" style={{ gap: 6, fontSize: 13, fontWeight: 800 }}>
                  <Swords size={14} color="#fbbf24" />
                  <span>Epic Bot (PvP Baraban)</span>
                </div>
                <button
                  className="pill-stat"
                  style={{ color: pvpBotEnabled ? '#4ade80' : '#f87171' }}
                  onClick={() => setPvpBotEnabled((v) => !v)}
                >
                  {pvpBotEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                <div>
                  <div className="small-label" style={{ marginBottom: 4 }}>Min (TON)</div>
                  <input
                    type="number"
                    step="0.1"
                    className="input-field"
                    value={pvpBotMin}
                    onChange={(e) => setPvpBotMin(e.target.value)}
                  />
                </div>
                <div>
                  <div className="small-label" style={{ marginBottom: 4 }}>Max (TON)</div>
                  <input
                    type="number"
                    step="0.5"
                    className="input-field"
                    value={pvpBotMax}
                    onChange={(e) => setPvpBotMax(e.target.value)}
                  />
                </div>
                <div>
                  <div className="small-label" style={{ marginBottom: 4 }}>Komissiya %</div>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="25"
                    className="input-field"
                    value={pvpCommissionPct}
                    onChange={(e) => setPvpCommissionPct(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <button className="btn-primary" disabled={savingBots} onClick={saveBotAndPriceSettings}>
              <Save size={15} /> {savingBots ? 'Saqlanmoqda...' : 'Sozlamalarni saqlash'}
            </button>
          </div>

          {/* Cloud Database (PostgreSQL) Persistence Card */}
          <div className="panel col" style={{ gap: 8 }}>
            <div className="row-between">
              <div className="row" style={{ gap: 8 }}>
                <Shield size={16} color={stats.cloudDb?.configured ? '#4ade80' : '#fbbf24'} />
                <span style={{ fontWeight: 800 }}>Doimiy Baza (Cloud PostgreSQL)</span>
              </div>
              <span
                className="pill-stat"
                style={{ color: stats.cloudDb?.configured ? '#4ade80' : '#fbbf24' }}
              >
                {stats.cloudDb?.configured ? 'Ulangan' : 'DATABASE_URL yo‘q'}
              </span>
            </div>
            <div className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
              {stats.cloudDb?.configured ? (
                <>
                  Balans va giftlar har 20 soniyada PostgreSQL’ga saqlanadi (Render Free’da o‘chib ketmaydi).
                  {stats.cloudDb.lastBackupAt > 0 && (
                    <> • Oxirgi backup: <b>{new Date(stats.cloudDb.lastBackupAt).toLocaleTimeString()}</b> ({stats.cloudDb.lastSizeKb} KB)</>
                  )}
                </>
              ) : (
                <>
                  Render Free’da balans va giftlar o‘chib ketmasligi uchun bepul <b>Neon.tech</b> PostgreSQL ochib, <b>DATABASE_URL</b> ni Render Environment’ga qo‘shing.
                </>
              )}
            </div>
            {stats.cloudDb?.configured && (
              <button className="btn-primary" disabled={backingUpDb} onClick={triggerCloudBackup}>
                <Save size={15} /> {backingUpDb ? 'Saqlanmoqda...' : 'Bazani hozir saqlash'}
              </button>
            )}
          </div>

          {/* Live Gift Price Sync (MRKT / Portals / Getgems / Fragment) */}
          <div className="panel col" style={{ gap: 8 }}>
            <div className="row-between">
              <div className="row" style={{ gap: 8 }}>
                <RefreshCw size={16} color="#38bdf8" />
                <span style={{ fontWeight: 800 }}>Jonli Gift Narxlari (MRKT / Portals)</span>
              </div>
              <button
                className="pill-stat"
                style={{ color: livePriceSyncEnabled ? '#4ade80' : '#f87171' }}
                onClick={async () => {
                  const next = !livePriceSyncEnabled;
                  setLivePriceSyncEnabled(next);
                  await apiRequest('/admin/settings', {
                    method: 'POST',
                    body: JSON.stringify({ livePriceSyncEnabled: next }),
                  }).catch(() => {});
                }}
              >
                {livePriceSyncEnabled ? 'AUTO ON' : 'AUTO OFF'}
              </button>
            </div>
            <div className="muted" style={{ fontSize: 12 }}>
              Oxirgi yangilanish:{' '}
              <b>
                {stats.priceSync?.lastSyncAt
                  ? new Date(stats.priceSync.lastSyncAt).toLocaleTimeString()
                  : 'Kutilmoqda...'}
              </b>
              {stats.priceSync?.sources && Object.keys(stats.priceSync.sources).length > 0 && (
                <span>
                  {' • '}
                  {Object.entries(stats.priceSync.sources)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(', ')}
                </span>
              )}
            </div>
            <button className="btn-primary btn-green" disabled={syncingPrices} onClick={triggerLivePriceSync}>
              <RefreshCw size={15} /> {syncingPrices ? 'Yangilanmoqda...' : 'Narxlarni hozir yangilash'}
            </button>
          </div>

          {/* Payment Settings: Fragment Stars (+17%), UZS Card, CryptoBot */}
          <div className="panel col" style={{ gap: 10 }}>
            <div className="row-between">
              <div className="row" style={{ gap: 8 }}>
                <CreditCard size={16} color="#4ade80" />
                <span style={{ fontWeight: 800 }}>To‘lovlar: Stars (Fragment), So‘m &amp; CryptoBot</span>
              </div>
              <span
                className="pill-stat"
                style={{ color: stats.paymentRates?.cryptobotConfigured ? '#4ade80' : '#fbbf24', fontSize: 10 }}
              >
                CryptoBot: {stats.paymentRates?.cryptobotConfigured ? 'ON' : 'Token yo‘q'}
              </span>
            </div>

            {stats.paymentRates && (
              <div className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
                <Star size={12} color="#facc15" style={{ verticalAlign: 'middle' }} /> Fragment jonli:{' '}
                <b>1 TON = {stats.paymentRates.fragmentStarsPerTon} Stars</b> &rarr; komissiya bilan{' '}
                <b>{stats.paymentRates.effectiveStarsPerTon} Stars</b> • 1 TON &asymp;{' '}
                <b>{Number(stats.paymentRates.effectiveTonUzs).toLocaleString('en-US')} so‘m</b>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <div className="small-label" style={{ marginBottom: 4 }}>Stars komissiya (%)</div>
                <input
                  type="number"
                  step="1"
                  min="0"
                  max="50"
                  className="input-field"
                  value={starsCommissionPct}
                  onChange={(e) => setStarsCommissionPct(e.target.value)}
                />
              </div>
              <div>
                <div className="small-label" style={{ marginBottom: 4 }}>So‘m ustama (%)</div>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="30"
                  className="input-field"
                  value={uzsCommissionPct}
                  onChange={(e) => setUzsCommissionPct(e.target.value)}
                />
              </div>
            </div>

            <div className="col" style={{ gap: 6 }}>
              <div>
                <div className="small-label" style={{ marginBottom: 4 }}>Uzcard / Humo karta raqami (So‘m depozit uchun)</div>
                <input
                  className="input-field"
                  value={uzsCardNumber}
                  onChange={(e) => setUzsCardNumber(e.target.value)}
                  placeholder="8600 0000 0000 0000"
                />
              </div>
              <div>
                <div className="small-label" style={{ marginBottom: 4 }}>Karta egasi F.I.Sh</div>
                <input
                  className="input-field"
                  value={uzsCardHolder}
                  onChange={(e) => setUzsCardHolder(e.target.value)}
                  placeholder="Masalan: Zokirjonov A."
                />
              </div>
            </div>

            <button className="btn-primary" disabled={savingPayments} onClick={savePaymentSettings}>
              <Save size={15} /> {savingPayments ? 'Saqlanmoqda...' : 'To‘lov sozlamalarini saqlash'}
            </button>
          </div>
        </div>
      )}

      {tab === 'deposits' && (
        <div className="col" style={{ gap: 8 }}>
          {deposits.length === 0 ? (
            <div className="panel muted" style={{ textAlign: 'center', padding: 24 }}>Hozircha depozitlar yo‘q.</div>
          ) : (
            deposits.map((d) => (
              <div key={d.id} className="panel col" style={{ gap: 8 }}>
                <div className="row-between">
                  <div>
                    <div style={{ fontWeight: 800 }}>
                      @{d.username} <span className="muted">(#{d.telegram_id})</span>
                    </div>
                    <div className="row" style={{ gap: 6, fontSize: 12, marginTop: 2 }}>
                      <span className="pill-stat" style={{ fontSize: 10 }}>{d.currency}</span>
                      <span style={{ fontWeight: 900, color: '#38bdf8' }}>+{d.amount} TON</span>
                      <span className="muted">{d.memo}</span>
                    </div>
                    {d.wallet_address && d.currency === 'UZS' && (
                      <div style={{ fontSize: 12, color: '#4ade80', marginTop: 4, fontWeight: 700 }}>
                        {d.wallet_address}
                      </div>
                    )}
                  </div>
                  <span
                    className="pill-stat"
                    style={{
                      color: d.status === 'confirmed' ? '#4ade80' : d.status === 'rejected' ? '#f87171' : '#fbbf24',
                    }}
                  >
                    {d.status}
                  </span>
                </div>
                {d.status === 'pending' && (
                  <div className="row" style={{ gap: 8 }}>
                    <button className="btn-primary btn-green" style={{ padding: 9, fontSize: 12 }} onClick={() => resolveDeposit(d.id, 'approve')}>
                      <Check size={14} /> Tasdiqlash (+{d.amount} TON)
                    </button>
                    <button className="btn-primary btn-red" style={{ padding: 9, fontSize: 12 }} onClick={() => resolveDeposit(d.id, 'reject')}>
                      <X size={14} /> Rad etish
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'users' && (
        <div className="col" style={{ gap: 8 }}>
          <div className="row" style={{ gap: 6 }}>
            <input
              className="input-field"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search username or Telegram ID..."
            />
            <button className="btn-deposit" onClick={loadAll}>
              <Users size={14} /> Search
            </button>
          </div>
          {users.map((u) => (
            <div key={u.id} className="panel col" style={{ gap: 8, padding: 12 }}>
              <div className="row-between">
                <div>
                  <div style={{ fontWeight: 800 }}>@{u.username} <span className="muted">(#{u.telegram_id})</span></div>
                  <div className="muted">{formatPoints(u.points)} pts • PvP: {formatPoints(u.pvp_points)}</div>
                </div>
                <div className="row" style={{ fontWeight: 900 }}>
                  <TonIcon size={14} /> {formatTon(u.balance)}
                </div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn-secondary" style={{ flex: 1, padding: '7px 6px', borderRadius: 8, fontSize: 11, fontWeight: 700 }} onClick={() => adjustBal(u.id, 10)}>
                  +10 TON
                </button>
                <button className="btn-secondary" style={{ flex: 1, padding: '7px 6px', borderRadius: 8, fontSize: 11, fontWeight: 700 }} onClick={() => adjustBal(u.id, 100)}>
                  +100 TON
                </button>
                <button className="btn-secondary" style={{ flex: 1, padding: '7px 6px', borderRadius: 8, fontSize: 11, fontWeight: 700, color: '#c4b5fd' }} onClick={() => grantSampleGift(u.id)}>
                  <Gift size={11} /> +Gift
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'cases' && (
        <div className="col" style={{ gap: 8 }}>
          {cases.map((c) => (
            <div key={c.id} className="panel row-between" style={{ padding: '10px 12px' }}>
              <div>
                <div style={{ fontWeight: 800 }}>{c.name}</div>
                <div className="muted">Price: {c.price} TON • RTP: {c.rtp}%</div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button
                  className="btn-secondary"
                  style={{ padding: '6px 8px', borderRadius: 8, fontSize: 11, fontWeight: 700 }}
                  onClick={() => updateCase(c.id, { rtp: Math.max(50, c.rtp - 5) })}
                >
                  RTP -5%
                </button>
                <button
                  className="btn-secondary"
                  style={{ padding: '6px 8px', borderRadius: 8, fontSize: 11, fontWeight: 700 }}
                  onClick={() => updateCase(c.id, { rtp: Math.min(120, c.rtp + 5) })}
                >
                  RTP +5%
                </button>
                <button
                  className="pill-stat"
                  style={{ color: c.enabled ? '#4ade80' : '#f87171' }}
                  onClick={() => updateCase(c.id, { enabled: !c.enabled })}
                >
                  {c.enabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'withdrawals' && (
        <div className="col" style={{ gap: 8 }}>
          {withdrawals.length === 0 ? (
            <div className="panel muted" style={{ textAlign: 'center', padding: 24 }}>No withdrawal requests yet.</div>
          ) : (
            withdrawals.map((w) => (
              <div key={w.id} className="panel col" style={{ gap: 8 }}>
                <div className="row-between">
                  <div>
                    <div style={{ fontWeight: 800 }}>{w.gift_name} ({w.gift_price} TON)</div>
                    <div className="muted">To: @{w.target_username || w.target_telegram_id}</div>
                  </div>
                  <span className="pill-stat">{w.status}</span>
                </div>
                {w.status === 'pending' && (
                  <div className="row" style={{ gap: 8 }}>
                    <button className="btn-primary btn-green" style={{ padding: 9, fontSize: 12 }} onClick={() => resolveWithdrawal(w.id, 'approve')}>
                      <Check size={14} /> Approve / Sent
                    </button>
                    <button className="btn-primary btn-red" style={{ padding: 9, fontSize: 12 }} onClick={() => resolveWithdrawal(w.id, 'reject')}>
                      <X size={14} /> Reject &amp; Refund
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'promos' && (
        <div className="col" style={{ gap: 10 }}>
          <div className="panel col" style={{ gap: 8 }}>
            <div style={{ fontWeight: 800 }}>Create Promocode</div>
            <input className="input-field" value={newCode} onChange={(e) => setNewCode(e.target.value.toUpperCase())} placeholder="CODE (e.g. BONUS5)" />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
              <select className="input-field" value={newType} onChange={(e) => setNewType(e.target.value as any)}>
                <option value="balance" style={{ background: '#12141e' }}>TON</option>
                <option value="free_box" style={{ background: '#12141e' }}>Free Box</option>
              </select>
              <input className="input-field" value={newVal} onChange={(e) => setNewVal(e.target.value)} placeholder="Value" />
              <input className="input-field" value={newMax} onChange={(e) => setNewMax(e.target.value)} placeholder="Max uses" />
            </div>
            <button className="btn-primary" onClick={createPromo}>
              <Plus size={16} /> Create Code
            </button>
          </div>

          {promos.map((p) => (
            <div key={p.code} className="panel row-between" style={{ padding: '10px 12px' }}>
              <div>
                <div style={{ fontWeight: 900, color: '#e879f9' }}>{p.code}</div>
                <div className="muted">
                  {p.reward_type}: {p.reward_value} • Used {p.used_count}/{p.max_uses}
                </div>
              </div>
              <button className="back-btn" onClick={() => deletePromo(p.code)}>
                <Trash2 size={15} color="#f87171" />
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'userbot' && (
        <div className="col" style={{ gap: 10 }}>
          <div className="panel col" style={{ gap: 8 }}>
            <div className="row-between">
              <div className="row" style={{ gap: 8 }}>
                <Bot size={18} color="#38bdf8" />
                <span style={{ fontWeight: 800 }}>@{userbotStatus?.relayerUsername || 'EpickV2'} Userbot</span>
              </div>
              <span
                className="pill-stat"
                style={{
                  color: userbotStatus?.active ? '#4ade80' : '#fbbf24',
                  gap: 4,
                }}
              >
                {userbotStatus?.active ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                {userbotStatus?.active ? 'Faol' : 'Ulanmagan'}
              </span>
            </div>

            <div className="col" style={{ gap: 5, fontSize: 12 }}>
              <div className="row-between">
                <span className="muted">TG_API_ID / TG_API_HASH</span>
                <span style={{ fontWeight: 700, color: userbotStatus?.apiConfigured ? '#4ade80' : '#f87171' }}>
                  {userbotStatus?.apiConfigured ? 'Kiritilgan' : 'Kiritilmagan'}
                </span>
              </div>
              <div className="row-between">
                <span className="muted">TG_SESSION_STRING (Render Env)</span>
                <span style={{ fontWeight: 700, color: userbotStatus?.hasSessionString ? '#4ade80' : '#fbbf24' }}>
                  {userbotStatus?.hasSessionString ? 'Saqlangan' : 'Saqlanmagan'}
                </span>
              </div>
            </div>
          </div>

          <div className="panel col" style={{ gap: 8 }}>
            <div className="row-between">
              <div className="row" style={{ gap: 8 }}>
                <CreditCard size={18} color="#4ade80" />
                <span style={{ fontWeight: 800 }}>CardXabar Read-Only (UZS)</span>
              </div>
              <span
                className="pill-stat"
                style={{
                  color: userbotStatus?.cardxabar?.active ? '#4ade80' : '#fbbf24',
                  gap: 4,
                }}
              >
                {userbotStatus?.cardxabar?.active ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                {userbotStatus?.cardxabar?.active ? 'Faol (24/7)' : 'Ulanmagan'}
              </span>
            </div>

            <div className="col" style={{ gap: 5, fontSize: 12 }}>
              <div className="row-between">
                <span className="muted">CARDXABAR_SESSION_STRING (Render Env)</span>
                <span style={{ fontWeight: 700, color: userbotStatus?.cardxabar?.hasSessionString ? '#4ade80' : '#fbbf24' }}>
                  {userbotStatus?.cardxabar?.hasSessionString ? 'Saqlangan' : 'Saqlanmagan'}
                </span>
              </div>
              <div className="muted" style={{ fontSize: 11, lineHeight: 1.4 }}>
                Faqat <b>@CardXabarBot</b> va <b>@HUMOcardbot</b> xabarlarini o‘qiydi. Hech kimga yozmaydi va boshqa chatlarga tegmaydi.
              </div>
            </div>
          </div>

          <div className="panel col" style={{ gap: 10 }}>
            <div className="row" style={{ gap: 8 }}>
              <KeyRound size={16} color="#a855f7" />
              <div style={{ fontWeight: 800 }}>Session olish (Login)</div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button
                className="btn-primary"
                style={{
                  background: ubTarget === 'cardxabar' ? 'linear-gradient(135deg, #22c55e, #16a34a)' : 'rgba(255,255,255,0.06)',
                  fontSize: 12,
                  padding: '8px 6px',
                }}
                onClick={() => selectUbTarget('cardxabar')}
              >
                <CreditCard size={14} /> CardXabar (UZS)
              </button>
              <button
                className="btn-primary"
                style={{
                  background: ubTarget === 'relayer' ? 'linear-gradient(135deg, #7c3aed, #a855f7)' : 'rgba(255,255,255,0.06)',
                  fontSize: 12,
                  padding: '8px 6px',
                }}
                onClick={() => selectUbTarget('relayer')}
              >
                <Bot size={14} /> @EpickV2 Relayer
              </button>
            </div>

            {ubStep === 'phone' && (
              <>
                <div className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
                  {ubTarget === 'cardxabar' ? (
                    <>
                      <b>@CardXabarBot</b> ulangan Telegram raqamingizni kiriting. Olingan <b>CARDXABAR_SESSION_STRING</b> ni Render Environment'ga saqlaganingizdan so‘ng UZS to‘lovlar 24/7 avtomatik tasdiqlanadi.
                    </>
                  ) : (
                    <>
                      <b>@EpickV2</b> akkauntiga kirib, <b>TG_SESSION_STRING</b> kodini olishingiz mumkin.
                    </>
                  )}
                </div>
                <input
                  className="input-field"
                  value={ubPhone}
                  onChange={(e) => setUbPhone(e.target.value)}
                  placeholder={ubTarget === 'cardxabar' ? '+998901234567' : '+2348104792386'}
                />
                <button
                  className="btn-primary"
                  disabled={ubBusy || !userbotStatus?.apiConfigured}
                  onClick={sendUserbotCode}
                >
                  <Send size={15} /> {ubBusy ? 'Yuborilmoqda...' : 'Telegram kodi yuborish'}
                </button>
              </>
            )}

            {ubStep === 'code' && (
              <>
                <div className="muted" style={{ fontSize: 12 }}>
                  <b>{ubPhone}</b> raqamiga kelgan Telegram kodini kiriting:
                </div>
                <input
                  className="input-field"
                  value={ubCode}
                  onChange={(e) => setUbCode(e.target.value)}
                  placeholder="Masalan: 12345"
                  inputMode="numeric"
                />
                {ubNeedsPassword && (
                  <input
                    className="input-field"
                    type="password"
                    value={ubPassword}
                    onChange={(e) => setUbPassword(e.target.value)}
                    placeholder="2FA bulutli parol"
                  />
                )}
                <div className="row" style={{ gap: 8 }}>
                  <button className="btn-primary btn-green" disabled={ubBusy} onClick={verifyUserbotCode}>
                    <Check size={15} /> {ubBusy ? 'Tekshirilmoqda...' : 'Tasdiqlash'}
                  </button>
                  <button
                    className="btn-primary"
                    style={{ background: 'rgba(255,255,255,0.08)', maxWidth: 110 }}
                    disabled={ubBusy}
                    onClick={() => setUbStep('phone')}
                  >
                    Orqaga
                  </button>
                </div>
              </>
            )}

            {ubStep === 'done' && (
              <>
                <div className="row" style={{ gap: 6, color: '#4ade80', fontWeight: 800, fontSize: 13 }}>
                  <CheckCircle2 size={16} /> Ulandi: {ubAccountInfo}
                </div>
                <div className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
                  Hozirning o‘zida 5–10 soniyada ishga tushadi. Server qayta yuklanganda o‘chib ketmasligi uchun quyidagi kodni nusxalab Render &rarr; <b>Environment</b> &rarr;{' '}
                  <b>{ubTarget === 'cardxabar' ? 'CARDXABAR_SESSION_STRING' : 'TG_SESSION_STRING'}</b> ga qo‘shib saqlang:
                </div>
                <textarea
                  id="ub-session-box"
                  readOnly
                  rows={4}
                  className="input-field"
                  style={{ fontFamily: 'monospace', fontSize: 11, wordBreak: 'break-all' }}
                  value={ubSessionString}
                />
                <div className="row" style={{ gap: 8 }}>
                  <button className="btn-primary" onClick={copySessionString}>
                    <Copy size={15} /> {ubTarget === 'cardxabar' ? 'CARDXABAR_SESSION_STRING' : 'TG_SESSION_STRING'} nusxalash
                  </button>
                  <button
                    className="btn-primary"
                    style={{ background: 'rgba(255,255,255,0.08)', maxWidth: 110 }}
                    onClick={() => {
                      setUbStep('phone');
                      setUbCode('');
                      setUbPassword('');
                    }}
                  >
                    Qayta
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
