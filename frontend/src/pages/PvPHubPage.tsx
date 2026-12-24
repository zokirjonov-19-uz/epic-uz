import { useEffect, useState } from 'react';
import { ChevronRight, Flame, Plus, Shield, Snowflake, Sparkles, Swords, Users } from 'lucide-react';
import { apiRequest } from '../api/client';
import { getSocket } from '../api/socket';
import { ArenaCardVisual } from '../components/AnimatedGameVisuals';
import { GiftArtwork } from '../components/GiftArtwork';
import { TonIcon } from '../components/TonIcon';
import { formatPoints, formatTon } from '../utils/formatNumber';
import type { ArenaMultiState, PvpState, Route, TvtState } from '../types';

export function PvPHubPage({ onNavigate }: { onNavigate: (r: Route) => void }) {
  const [arena, setArena] = useState<ArenaMultiState | null>(null);
  const [pvp, setPvp] = useState<PvpState | null>(null);
  const [tvt, setTvt] = useState<TvtState | null>(null);
  const [lb, setLb] = useState<any>(null);

  useEffect(() => {
    apiRequest<ArenaMultiState>('/games/arena/state').then(setArena).catch(() => {});
    apiRequest<PvpState>('/games/pvp/state').then(setPvp).catch(() => {});
    apiRequest<TvtState>('/games/tvt/state').then(setTvt).catch(() => {});
    apiRequest('/leaderboard?type=pvp').then(setLb).catch(() => {});

    const socket = getSocket();
    const onArena = (s: ArenaMultiState) => setArena(s);
    const onPvp = (s: PvpState) => setPvp(s);
    const onTvt = (s: TvtState) => setTvt(s);
    socket.on('arena:state', onArena);
    socket.on('pvp:state', onPvp);
    socket.on('tvt:state', onTvt);
    return () => {
      socket.off('arena:state', onArena);
      socket.off('pvp:state', onPvp);
      socket.off('tvt:state', onTvt);
    };
  }, []);

  const arenaRoom = arena?.rooms?.['1'];
  const arenaTotalPot = (arena?.rooms?.['1']?.totalPot ?? 0) + (arena?.rooms?.['2']?.totalPot ?? 0);
  const slots = Array.from({ length: 6 }, (_, i) => pvp?.participants[i] || null);
  const iceSplitPct = Math.max(16, Math.min(84, tvt?.iceChance ?? 50));
  const fireCount = tvt?.players.filter((p) => p.team === 'fire').length || 0;
  const iceCount = tvt?.players.filter((p) => p.team === 'ice').length || 0;

  return (
    <div className="col" style={{ gap: 12 }}>
      {/* NEW: Rich Vector Arena Card in PvP Hub */}
      <div
        id="pvphub-arena-card"
        className="pvphub-arena-card"
        onClick={() => onNavigate({ name: 'arena-game' })}
      >
        {/* Subtle decorative vector diagonal streaks in background */}
        <svg className="pvphub-arena-bg-svg" viewBox="0 0 360 140" preserveAspectRatio="none">
          <polygon points="0,0 190,0 130,140 0,140" fill="rgba(234,179,8,0.12)" />
          <polygon points="190,0 360,0 360,140 130,140" fill="rgba(236,72,153,0.16)" />
          <polygon points="240,0 360,0 360,90" fill="rgba(56,189,248,0.18)" />
        </svg>

        <div className="pvphub-arena-body">
          <div className="col" style={{ justifyContent: 'space-between', flex: 1, gap: 10 }}>
            <div>
              <div className="row" style={{ gap: 6 }}>
                <Swords size={18} color="#facc15" />
                <strong style={{ fontSize: 20, fontWeight: 900 }}>Arena</strong>
                <span className="epic-new-pill">
                  <Sparkles size={10} color="#16a34a" /> NEW
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.8)', marginTop: 2 }}>
                Rooms #1 &amp; #2 • Territory PvP
              </div>
              <div style={{ fontSize: 11, fontWeight: 800, marginTop: 5, color: arenaRoom?.phase === 'live' ? '#4ade80' : '#93c5fd' }}>
                {arenaRoom?.phase === 'live'
                  ? '● LIVE NOW'
                  : arenaRoom?.phase === 'countdown'
                    ? `Starts in ${arenaRoom.countdown}s`
                    : 'Open • 2 rooms active'}
              </div>
            </div>

            <div className="row" style={{ gap: 8, alignItems: 'center' }}>
              <div className="row" style={{ gap: 5 }}>
                <TonIcon size={16} />
                <span style={{ fontSize: 20, fontWeight: 900 }}>{formatTon(arenaTotalPot)}</span>
              </div>
              <span className="pvphub-join-white" style={{ padding: '6px 12px' }}>
                Join <ChevronRight size={14} />
              </span>
            </div>
          </div>

          <ArenaCardVisual />
        </div>
      </div>

      {/* 1:1 PvP Gold Card with 6 Dashed Slots matching Telegram Screenshot */}
      <div
        className="pvphub-pvp-card"
        onClick={() => onNavigate({ name: 'pvp-game' })}
      >
        <div className="row-between">
          <div>
            <div className="row" style={{ gap: 6 }}>
              <Swords size={18} color="#1c1917" />
              <strong style={{ fontSize: 19, color: '#1c1917', fontWeight: 900 }}>PvP</strong>
            </div>
            <div style={{ fontSize: 12, color: 'rgba(28,25,23,0.72)', fontWeight: 600 }}>
              Winner takes all
            </div>
          </div>
          <span style={{ fontSize: 12, fontWeight: 800, color: '#1c1917' }}>
            {pvp?.phase === 'countdown'
              ? `Starts in ${pvp.countdown}s`
              : pvp?.phase === 'spinning'
                ? 'Spinning LIVE'
                : '1 more to start'}
          </span>
        </div>

        {/* 6 Player Slots Row */}
        <div className="pvphub-slots-row">
          {slots.map((p, idx) =>
            p ? (
              <div key={p.id} className="pvphub-slot-filled" style={{ borderColor: p.avatarColor }}>
                <div className="pvphub-slot-avatar" style={{ borderColor: p.avatarColor }}>
                  {p.username[0]?.toUpperCase()}
                </div>
                <span className="pvphub-slot-name">{p.username}</span>
                <span className="pvphub-slot-pct">{p.chance}%</span>
              </div>
            ) : (
              <div key={idx} className="pvphub-slot-empty">
                <Plus size={16} color="rgba(28,25,23,0.55)" />
              </div>
            )
          )}
        </div>

        <div className="row-between" style={{ marginTop: 4 }}>
          <div className="row" style={{ gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(28,25,23,0.75)' }}>Total pot</span>
            <TonIcon size={17} />
            <span style={{ fontSize: 20, fontWeight: 900, color: '#1c1917' }}>
              {formatTon(pvp?.totalPot ?? 0)}
            </span>
          </div>
          <span className="pvphub-join-dark">
            Join <ChevronRight size={15} />
          </span>
        </div>
      </div>

      {/* 1:1 TvT Zigzag Ice vs Fire Card matching Telegram Screenshot */}
      <div
        className="pvphub-tvt-card"
        onClick={() => onNavigate({ name: 'tvt-game' })}
      >
        {/* Animated Ice & Fire background split with jagged zigzag divider */}
        <div className="tvt-card-bg">
          <div className="tvt-bg-ice" style={{ width: `${iceSplitPct}%` }}>
            <svg className="tvt-ice-spikes" viewBox="0 0 120 80" preserveAspectRatio="none">
              <polygon points="0,80 18,32 34,80" fill="rgba(186,230,253,0.35)" />
              <polygon points="24,80 46,20 68,80" fill="rgba(125,211,252,0.45)" />
              <polygon points="56,80 78,42 102,80" fill="rgba(224,242,254,0.28)" />
            </svg>
          </div>
          <div className="tvt-bg-fire" style={{ width: `${100 - iceSplitPct}%` }}>
            <svg className="tvt-fire-flames" viewBox="0 0 180 80" preserveAspectRatio="none">
              <path d="M10 80 Q24 38 38 80 M52 80 Q74 22 96 80 M112 80 Q138 14 162 80 M148 80 Q168 35 180 80" fill="rgba(253,186,116,0.3)" />
            </svg>
          </div>
          {/* Jagged Zigzag Lightning Seam */}
          <svg
            className="tvt-zigzag-seam"
            style={{ left: `calc(${iceSplitPct}% - 12px)` }}
            viewBox="0 0 24 160"
            preserveAspectRatio="none"
          >
            <polyline
              points="14,0 6,20 18,40 6,60 18,80 6,100 18,120 6,140 14,160"
              fill="none"
              stroke="#e0f2fe"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="pvphub-tvt-content">
          <div className="row-between">
            <div>
              <div className="row" style={{ gap: 6 }}>
                <Shield size={17} color="#7dd3fc" />
                <strong style={{ fontSize: 19, fontWeight: 900 }}>TvT</strong>
              </div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.78)' }}>
                Winning team splits the pot
              </div>
            </div>
            <span style={{ fontSize: 12, fontWeight: 800 }}>
              {tvt?.phase === 'countdown' ? `Starts in ${tvt.countdown}s` : 'Battle Live'}
            </span>
          </div>

          <div className="row-between" style={{ marginTop: 8 }}>
            <div>
              <div className="row" style={{ gap: 5, fontSize: 12, fontWeight: 700 }}>
                <Snowflake size={14} color="#7dd3fc" />
                <span>Ice</span>
                <span className="tvt-mini-cnt"><Users size={11} /> {iceCount}</span>
              </div>
              <div className="row" style={{ fontSize: 22, fontWeight: 900, marginTop: 2 }}>
                <TonIcon size={17} /> {formatTon(tvt?.iceTotal ?? 0)}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="row" style={{ justifyContent: 'flex-end', gap: 5, fontSize: 12, fontWeight: 700 }}>
                <span className="tvt-mini-cnt"><Users size={11} /> {fireCount}</span>
                <span>Fire</span>
                <Flame size={14} color="#fdba74" />
              </div>
              <div className="row" style={{ justifyContent: 'flex-end', fontSize: 22, fontWeight: 900, marginTop: 2 }}>
                {formatTon(tvt?.fireTotal ?? 0)} <TonIcon size={17} />
              </div>
            </div>
          </div>

          <div className="row-between" style={{ marginTop: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 800, opacity: 0.9 }}>
              {tvt?.iceChance ?? 50}% vs {tvt?.fireChance ?? 50}%
            </span>
            <span className="pvphub-join-white">
              Join <ChevronRight size={15} />
            </span>
          </div>
        </div>
      </div>

      {/* 1:1 PvP Leaderboard with 2nd / 1st (elevated) / 3rd Podium matching Telegram Screenshot */}
      <div className="panel col" style={{ gap: 12, background: '#141520' }}>
        <div className="row-between">
          <div className="row" style={{ gap: 8 }}>
            <span className="pvp-lb-icon">
              <Swords size={16} color="#1c1917" />
            </span>
            <h2 style={{ fontSize: 16, fontWeight: 800 }}>PvP leaderboard</h2>
          </div>
          <button
            className="pvp-lb-ends-pill"
            onClick={() => onNavigate({ name: 'leaderboard' })}
          >
            Ends in 5d 23h
          </button>
        </div>

        {/* Olympic Podium: 2nd | 1st (taller gold) | 3rd */}
        <div className="pvp-podium">
          <div className="podium-card podium-2nd">
            <span className="podium-rank">2nd</span>
            <GiftArtwork iconKey="resistance_dog" size={56} animated />
            <span className="podium-name">Resistance Dog</span>
          </div>
          <div className="podium-card podium-1st">
            <span className="podium-rank rank-gold">1st</span>
            <GiftArtwork iconKey="heart_locket" size={64} animated />
            <span className="podium-name">Heart Locket</span>
          </div>
          <div className="podium-card podium-3rd">
            <span className="podium-rank">3rd</span>
            <GiftArtwork iconKey="scared_cat" size={56} animated />
            <span className="podium-name">Scared Cat</span>
          </div>
        </div>

        {/* Current User Highlighted Bar */}
        {lb?.me && (
          <div className="pvp-lb-me-row">
            <div className="row" style={{ gap: 10 }}>
              <span className="pvp-lb-rank-dot">#{lb.me.rank}</span>
              <div>
                <div className="row" style={{ gap: 6 }}>
                  <span style={{ fontWeight: 800 }}>{lb.me.username}</span>
                  <span className="you-badge">You</span>
                </div>
                <span className="small-label" style={{ color: '#fbbf24' }}>
                  {lb.me.score > 0 ? 'Ranked' : 'Unranked'}
                </span>
              </div>
            </div>
            <span className="pvp-lb-score-pill">
              <Swords size={12} color="#fbbf24" /> {formatPoints(lb.me.score)}
            </span>
          </div>
        )}

        {lb?.players?.slice(0, 5).map((p: any) => (
          <div key={p.id} className="row-between" style={{ padding: '7px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.03)' }}>
            <div className="row">
              <span className="pill-stat">#{p.rank}</span>
              <span style={{ fontWeight: 700, fontSize: 13 }}>{p.username}</span>
            </div>
            <span style={{ fontWeight: 800, color: '#fbbf24', fontSize: 13 }}>
              {formatPoints(p.score)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
