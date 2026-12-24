import { useEffect, useState } from 'react';
import { Crown, Trophy } from 'lucide-react';
import { apiRequest } from '../api/client';
import { GiftArtwork } from '../components/GiftArtwork';
import { formatPoints } from '../utils/formatNumber';

function formatEndsIn(endsAt: number, now: number): string {
  const s = Math.max(0, Math.floor((endsAt - now) / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${d}d ${h}h ${m}m ${sec}s`;
}

export function LeaderboardPage({ initialType = 'global' }: { initialType?: 'global' | 'pvp' }) {
  const [type, setType] = useState<'global' | 'pvp'>(initialType);
  const [data, setData] = useState<any>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    apiRequest(`/leaderboard?type=${type}`).then(setData).catch(() => {});
  }, [type]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="seg-tabs">
        <button className={`seg-tab ${type === 'global' ? 'active' : ''}`} onClick={() => setType('global')}>
          Global Leaderboard
        </button>
        <button className={`seg-tab ${type === 'pvp' ? 'active' : ''}`} onClick={() => setType('pvp')}>
          PvP Leaderboard
        </button>
      </div>

      {/* Hero Header Card matching video */}
      <div
        className="panel col"
        style={{
          background:
            type === 'pvp'
              ? 'linear-gradient(135deg, rgba(245,158,11,0.24), #161824)'
              : 'linear-gradient(135deg, rgba(124,58,237,0.28), #161824)',
          gap: 10,
        }}
      >
        <div className="row">
          <Trophy size={24} color={type === 'pvp' ? '#fbbf24' : '#a78bfa'} />
          <h1 style={{ fontSize: 20, fontWeight: 900 }}>
            {type === 'pvp' ? 'PvP Leaderboard' : 'Leaderboard'}
          </h1>
        </div>
        <div className="row-between">
          <div>
            <div className="small-label">Ends In</div>
            <div style={{ fontSize: 17, fontWeight: 800, color: '#fbbf24' }}>
              {data ? formatEndsIn(data.endsAt, now) : '...'}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="small-label">Prizes &amp; Winners</div>
            <div className="row" style={{ justifyContent: 'flex-end', fontSize: 17, fontWeight: 800 }}>
              <Trophy size={16} color="#fbbf24" />
              <span>{data?.prizesCount ?? 250}</span>
            </div>
          </div>
        </div>
        <div className="muted">Compete with others and win amazing NFT gift prizes!</div>

        {/* Top 3 Prize Gifts */}
        {data?.prizeGifts && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 4 }}>
            {data.prizeGifts.map((pg: any) => (
              <div
                key={pg.rank}
                className="panel col"
                style={{
                  alignItems: 'center',
                  padding: '10px 6px',
                  gap: 4,
                  background: 'rgba(10,11,18,0.6)',
                  borderColor: pg.rank === 1 ? 'rgba(250,204,21,0.5)' : undefined,
                }}
              >
                <span className="small-label" style={{ color: pg.rank === 1 ? '#facc15' : '#94a3b8' }}>
                  #{pg.rank}
                </span>
                <GiftArtwork iconKey={pg.icon_key} size={42} />
                <span style={{ fontSize: 11, fontWeight: 700, textAlign: 'center' }}>{pg.name}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Top Players List */}
      <div className="panel col" style={{ gap: 8 }}>
        <div className="row-between">
          <div className="row">
            <Crown size={16} color="#fbbf24" />
            <h2 style={{ fontSize: 15, fontWeight: 800 }}>Top Players</h2>
          </div>
          <div className="row" style={{ gap: 18 }}>
            <span className="small-label">Prize</span>
            <span className="small-label">Points</span>
          </div>
        </div>

        {!data ? (
          <div className="muted" style={{ textAlign: 'center', padding: 24 }}>Loading leaderboard...</div>
        ) : (
          <div className="col" style={{ gap: 6 }}>
            {data.players.map((p: any) => {
              const badgeBg =
                p.rank === 1
                  ? 'linear-gradient(135deg, #facc15, #b45309)'
                  : p.rank === 2
                    ? 'linear-gradient(135deg, #cbd5e1, #64748b)'
                    : p.rank === 3
                      ? 'linear-gradient(135deg, #fb923c, #9a3412)'
                      : 'rgba(255,255,255,0.06)';
              return (
                <div
                  key={p.id}
                  className="row-between"
                  style={{
                    padding: '9px 10px',
                    borderRadius: 12,
                    background: p.rank <= 3 ? 'rgba(250, 204, 21, 0.08)' : 'rgba(255,255,255,0.03)',
                    border: p.rank <= 3 ? '1px solid rgba(250, 204, 21, 0.25)' : '1px solid transparent',
                  }}
                >
                  <div className="row" style={{ gap: 10 }}>
                    <span
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 8,
                        background: badgeBg,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 12,
                        fontWeight: 900,
                      }}
                    >
                      {p.rank}
                    </span>
                    <span style={{ fontWeight: 700, fontSize: 13 }}>{p.username}</span>
                  </div>
                  <div className="row" style={{ gap: 14 }}>
                    <GiftArtwork iconKey={p.prizeIcon} size={26} />
                    <span style={{ fontWeight: 800, fontSize: 13, minWidth: 52, textAlign: 'right', color: '#fbbf24' }}>
                      {formatPoints(p.score)}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Current User Row */}
            {data.me && (
              <div
                className="row-between"
                style={{
                  marginTop: 6,
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'rgba(124, 58, 237, 0.22)',
                  border: '1px solid rgba(139, 92, 246, 0.5)',
                }}
              >
                <div className="row" style={{ gap: 10 }}>
                  <span className="pill-stat">#{data.me.rank}</span>
                  <span style={{ fontWeight: 800 }}>YOU ({data.me.username})</span>
                </div>
                <span style={{ fontWeight: 900, color: '#c4b5fd' }}>{formatPoints(data.me.score)} pts</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
