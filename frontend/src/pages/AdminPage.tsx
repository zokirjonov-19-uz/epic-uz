import { useEffect, useState } from 'react';
import { Check, Gift, Plus, Shield, Trash2, Users, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { TonIcon } from '../components/TonIcon';

export function AdminPage({ onToast, onRefreshUser }: { onToast: (msg: string, type?: 'success' | 'error' | 'info') => void; onRefreshUser: () => void }) {
  const [tab, setTab] = useState<'overview' | 'users' | 'cases' | 'withdrawals' | 'promos'>('overview');
  const [stats, setStats] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [cases, setCases] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [promos, setPromos] = useState<any[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newType, setNewType] = useState<'balance' | 'free_box'>('balance');
  const [newVal, setNewVal] = useState('2.5');
  const [newMax, setNewMax] = useState('100');

  const loadAll = () => {
    apiRequest('/admin/stats').then(setStats).catch((e) => onToast(e.message, 'error'));
    apiRequest(`/admin/users?q=${encodeURIComponent(searchQ)}`).then((r) => setUsers(r.users || [])).catch(() => {});
    apiRequest('/admin/cases').then((r) => setCases(r.cases || [])).catch(() => {});
    apiRequest('/admin/withdrawals').then((r) => setWithdrawals(r.withdrawals || [])).catch(() => {});
    apiRequest('/admin/promocodes').then((r) => setPromos(r.promocodes || [])).catch(() => {});
  };

  useEffect(loadAll, [tab]);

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
        {(['overview', 'users', 'cases', 'withdrawals', 'promos'] as const).map((t) => (
          <button
            key={t}
            className={`seg-tab ${tab === t ? 'active' : ''}`}
            style={{ textTransform: 'capitalize', fontSize: 11, padding: '7px 6px' }}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'overview' && stats && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div className="panel">
            <div className="small-label">Total Users</div>
            <div style={{ fontSize: 22, fontWeight: 900, marginTop: 4 }}>{stats.totalUsers}</div>
          </div>
          <div className="panel">
            <div className="small-label">Confirmed Deposits</div>
            <div className="row" style={{ fontSize: 20, fontWeight: 900, marginTop: 4 }}>
              <TonIcon size={16} /> {stats.totalDeposits}
            </div>
          </div>
          <div className="panel">
            <div className="small-label">Total Wagered</div>
            <div className="row" style={{ fontSize: 20, fontWeight: 900, marginTop: 4 }}>
              <TonIcon size={16} /> {stats.totalWagered}
            </div>
          </div>
          <div className="panel">
            <div className="small-label">House Profit</div>
            <div className="row" style={{ fontSize: 20, fontWeight: 900, marginTop: 4, color: stats.houseProfit >= 0 ? '#4ade80' : '#f87171' }}>
              <TonIcon size={16} /> {stats.houseProfit}
            </div>
          </div>
          <div className="panel">
            <div className="small-label">Total Games Played</div>
            <div style={{ fontSize: 20, fontWeight: 900, marginTop: 4 }}>{stats.totalGames}</div>
          </div>
          <div className="panel">
            <div className="small-label">Pending Withdrawals</div>
            <div style={{ fontSize: 20, fontWeight: 900, marginTop: 4, color: '#fbbf24' }}>{stats.pendingWithdrawals}</div>
          </div>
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
                  <div className="muted">{u.points} pts • PvP: {u.pvp_points}</div>
                </div>
                <div className="row" style={{ fontWeight: 900 }}>
                  <TonIcon size={14} /> {Number(u.balance).toFixed(2)}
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
    </div>
  );
}
