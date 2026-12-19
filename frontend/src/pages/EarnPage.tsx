import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Gift, Sparkles, Ticket } from 'lucide-react';
import { apiRequest, triggerHaptic } from '../api/client';
import { TonIcon } from '../components/TonIcon';

interface EarnPageProps {
  onBalanceUpdate: (bal: number) => void;
  onRefreshUser: () => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function EarnPage({ onBalanceUpdate, onRefreshUser, onToast }: EarnPageProps) {
  const [tasks, setTasks] = useState<any[]>([]);
  const [promo, setPromo] = useState('');
  const [busy, setBusy] = useState(false);

  const loadTasks = () => {
    apiRequest('/earn').then((res) => setTasks(res.tasks || [])).catch(() => {});
  };

  useEffect(loadTasks, []);

  const handleRedeemPromo = async () => {
    if (!promo.trim() || busy) return;
    setBusy(true);
    try {
      const res = await apiRequest('/earn/promocode', {
        method: 'POST',
        body: JSON.stringify({ code: promo.trim() }),
      });
      onBalanceUpdate(res.balance);
      onRefreshUser();
      triggerHaptic('heavy');
      onToast(res.message, 'success');
      setPromo('');
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleClaimTask = async (task: any) => {
    if (task.target_url) {
      window.open(task.target_url, '_blank');
    }
    try {
      const res = await apiRequest(`/earn/tasks/${task.id}/claim`, { method: 'POST' });
      onBalanceUpdate(res.balance);
      onRefreshUser();
      triggerHaptic('medium');
      onToast(`Claimed +${res.rewardTon} TON & +${res.rewardPoints} pts!`, 'success');
      loadTasks();
    } catch (err: any) {
      onToast(err.message, 'error');
    }
  };

  return (
    <div className="col" style={{ gap: 12 }}>
      {/* Promocode Card */}
      <div
        className="panel col"
        style={{
          background: 'linear-gradient(135deg, rgba(168,85,247,0.26), #161824)',
          gap: 10,
        }}
      >
        <div className="row">
          <Ticket size={20} color="#e879f9" />
          <h1 style={{ fontSize: 18, fontWeight: 900 }}>Activate Promocode</h1>
        </div>
        <p className="muted">
          Enter a promo code from our official channel to unlock free TON or Free Boxes (try <strong>EPIC2026</strong> or <strong>FREEBOX</strong>).
        </p>
        <div className="row" style={{ gap: 8 }}>
          <input
            className="input-field"
            value={promo}
            onChange={(e) => setPromo(e.target.value.toUpperCase())}
            placeholder="ENTER CODE..."
            style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}
          />
          <button
            className="btn-primary"
            style={{ width: 'auto', padding: '11px 18px', flexShrink: 0 }}
            onClick={handleRedeemPromo}
            disabled={busy}
          >
            Apply
          </button>
        </div>
      </div>

      {/* Tasks List */}
      <div className="row" style={{ marginTop: 4 }}>
        <Sparkles size={16} color="#fbbf24" />
        <h2 style={{ fontSize: 16, fontWeight: 800 }}>Tasks & Rewards</h2>
      </div>

      <div className="col" style={{ gap: 8 }}>
        {tasks.map((t) => (
          <div key={t.id} className="panel row-between" style={{ gap: 10 }}>
            <div className="col" style={{ gap: 4, flex: 1 }}>
              <div style={{ fontWeight: 800, fontSize: 14 }}>{t.title}</div>
              <div className="muted">{t.description}</div>
              <div className="row" style={{ gap: 8, marginTop: 2 }}>
                <span className="pill-stat" style={{ color: '#38bdf8' }}>
                  <TonIcon size={12} /> +{t.reward_ton}
                </span>
                <span className="pill-stat" style={{ color: '#fbbf24' }}>
                  +{t.reward_points} pts
                </span>
                {t.target_count > 1 && (
                  <span className="small-label">
                    {t.progress}/{t.target_count}
                  </span>
                )}
              </div>
            </div>

            {t.completed ? (
              <span className="pill-stat" style={{ color: '#4ade80' }}>
                <CheckCircle2 size={15} /> Done
              </span>
            ) : (
              <button
                className={`btn-deposit ${!t.canClaim ? 'btn-secondary' : ''}`}
                style={{ padding: '9px 14px', flexShrink: 0 }}
                onClick={() => handleClaimTask(t)}
              >
                {t.target_url ? (
                  <>
                    Go <ExternalLink size={12} />
                  </>
                ) : (
                  <>
                    <Gift size={13} /> Claim
                  </>
                )}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
