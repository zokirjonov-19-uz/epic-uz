import { useEffect, useState } from 'react';
import { Copy, Share2, Users } from 'lucide-react';
import { apiRequest } from '../api/client';
import { TonIcon } from '../components/TonIcon';

export function InvitePage({ onToast }: { onToast: (msg: string, type?: 'success' | 'error' | 'info') => void }) {
  const [data, setData] = useState<{
    inviteLink: string;
    commissionPct: number;
    totalInvited: number;
    totalEarnings: number;
    referrals: any[];
  } | null>(null);

  useEffect(() => {
    apiRequest('/invite').then(setData).catch((e) => onToast(e.message, 'error'));
  }, []);

  const copyLink = () => {
    if (!data) return;
    navigator.clipboard?.writeText(data.inviteLink);
    onToast('Invite link copied!', 'success');
  };

  const shareTelegram = () => {
    if (!data) return;
    const url = `https://t.me/share/url?url=${encodeURIComponent(data.inviteLink)}&text=${encodeURIComponent(
      'Join Epic Gift — Open NFT Gift Boxes, play Rocket, PvP & win Telegram Gifts!'
    )}`;
    window.open(url, '_blank');
  };

  return (
    <div className="col" style={{ gap: 12 }}>
      <div
        className="panel col"
        style={{
          background: 'linear-gradient(135deg, rgba(124,58,237,0.3), rgba(37,99,235,0.22))',
          textAlign: 'center',
          alignItems: 'center',
          gap: 10,
          padding: 20,
        }}
      >
        <div
          style={{
            width: 58,
            height: 58,
            borderRadius: 18,
            background: 'rgba(139, 92, 246, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Users size={30} color="#c4b5fd" />
        </div>
        <h1 style={{ fontSize: 21, fontWeight: 900 }}>Invite Friends & Earn {data?.commissionPct ?? 10}%</h1>
        <p className="muted">
          Receive <strong>{data?.commissionPct ?? 10}% in TON</strong> automatically whenever your invited friends deposit TON!
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%', marginTop: 4 }}>
          <div className="panel" style={{ background: 'rgba(10,11,18,0.65)', padding: 12 }}>
            <div className="small-label">Friends Invited</div>
            <div style={{ fontSize: 22, fontWeight: 900, marginTop: 2 }}>{data?.totalInvited ?? 0}</div>
          </div>
          <div className="panel" style={{ background: 'rgba(10,11,18,0.65)', padding: 12 }}>
            <div className="small-label">Earned</div>
            <div className="row" style={{ justifyContent: 'center', fontSize: 22, fontWeight: 900, marginTop: 2 }}>
              <TonIcon size={18} />
              <span>{(data?.totalEarnings ?? 0).toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="panel col" style={{ gap: 10 }}>
        <span className="small-label">Your Referral Link</span>
        <div className="row-between" style={{ background: 'var(--bg-input)', padding: '10px 12px', borderRadius: 12, border: '1px solid var(--border)' }}>
          <span style={{ fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {data?.inviteLink || 'Loading...'}
          </span>
          <button onClick={copyLink} aria-label="Copy invite link">
            <Copy size={16} color="#a78bfa" />
          </button>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn-primary" onClick={shareTelegram}>
            <Share2 size={16} /> Share in Telegram
          </button>
          <button className="btn-primary btn-secondary" style={{ width: 'auto' }} onClick={copyLink}>
            Copy
          </button>
        </div>
      </div>

      <div className="panel col" style={{ gap: 8 }}>
        <h2 style={{ fontSize: 15, fontWeight: 800 }}>Invited Friends ({data?.referrals.length || 0})</h2>
        {!data || data.referrals.length === 0 ? (
          <div className="muted" style={{ textAlign: 'center', padding: 18 }}>
            No invited friends yet. Share your link to start earning passive TON!
          </div>
        ) : (
          data.referrals.map((r) => (
            <div key={r.id} className="row-between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <div>
                <div style={{ fontWeight: 700 }}>@{r.username}</div>
                <div className="muted">{r.points} pts</div>
              </div>
              <div className="row" style={{ fontWeight: 800 }}>
                <TonIcon size={14} /> {Number(r.total_deposited || 0).toFixed(2)}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
