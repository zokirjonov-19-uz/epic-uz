import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from './api/client';
import { getSocket } from './api/socket';
import { BottomNav } from './components/BottomNav';
import { DepositModal } from './components/DepositModal';
import { Header } from './components/Header';
import { LiveDrops } from './components/LiveDrops';
import { AdminPage } from './pages/AdminPage';
import { ArenaGamePage } from './pages/ArenaGamePage';
import { BackpackPage } from './pages/BackpackPage';
import { CaseOpenPage } from './pages/CaseOpenPage';
import { CraftsPage } from './pages/CraftsPage';
import { DicePage } from './pages/DicePage';
import { EarnPage } from './pages/EarnPage';
import { EscapePage } from './pages/EscapePage';
import { HomePage } from './pages/HomePage';
import { InvitePage } from './pages/InvitePage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { MinesPage } from './pages/MinesPage';
import { PlayHubPage } from './pages/PlayHubPage';
import { PlinkoPage } from './pages/PlinkoPage';
import { PvPGamePage } from './pages/PvPGamePage';
import { PvPHubPage } from './pages/PvPHubPage';
import { RacePage } from './pages/RacePage';
import { RocketPage } from './pages/RocketPage';
import { SpinsPage } from './pages/SpinsPage';
import { TvTGamePage } from './pages/TvTGamePage';
import { UpgradePage } from './pages/UpgradePage';
import type { AppConfig, CaseDef, LiveDrop, Route, UserProfile } from './types';

export function App() {
  const [route, setRoute] = useState<Route>({ name: 'home' });
  const [history, setHistory] = useState<Route[]>([]);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [cases, setCases] = useState<CaseDef[]>([]);
  const [liveDrops, setLiveDrops] = useState<LiveDrop[]>([]);
  const [showDeposit, setShowDeposit] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = useCallback((msg: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ msg, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadMe = useCallback(() => {
    apiRequest('/me')
      .then((res) => {
        setUser(res.user);
        setConfig(res.config);
      })
      .catch((e) => showToast(e.message, 'error'));
  }, [showToast]);

  useEffect(() => {
    try {
      window.Telegram?.WebApp?.ready();
      window.Telegram?.WebApp?.expand();
      window.Telegram?.WebApp?.setHeaderColor?.('#0e0f17');
      window.Telegram?.WebApp?.setBackgroundColor?.('#090a0f');
    } catch {
      // Running in standalone browser
    }

    loadMe();
    apiRequest('/cases').then((res) => setCases(res.cases || [])).catch(() => {});
    apiRequest('/live-drops').then((res) => setLiveDrops(res.drops || [])).catch(() => {});

    const socket = getSocket();
    const onInitDrops = (drops: LiveDrop[]) => setLiveDrops(drops);
    const onNewDrop = (drop: LiveDrop) => {
      setLiveDrops((prev) => [drop, ...prev].slice(0, 25));
    };
    socket.on('live:drops_init', onInitDrops);
    socket.on('live:drop', onNewDrop);

    return () => {
      socket.off('live:drops_init', onInitDrops);
      socket.off('live:drop', onNewDrop);
    };
  }, [loadMe]);

  // Listen for live balance pushes from multiplayer rounds (Rocket/PvP/TvT/Race)
  useEffect(() => {
    if (!user?.id) return;
    const socket = getSocket();
    const event = `user:balance:${user.id}`;
    const onBal = (payload: { balance: number }) => {
      setUser((prev) => (prev ? { ...prev, balance: payload.balance } : prev));
    };
    socket.on(event, onBal);
    return () => {
      socket.off(event, onBal);
    };
  }, [user?.id]);

  const navigate = (next: Route) => {
    setHistory((prev) => [...prev.slice(-15), route]);
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const goBack = () => {
    if (history.length > 0) {
      const prev = history[history.length - 1];
      setHistory((h) => h.slice(0, -1));
      setRoute(prev);
    } else {
      setRoute({ name: 'home' });
    }
  };

  const updateBalance = useCallback((balance: number) => {
    setUser((prev) => (prev ? { ...prev, balance } : prev));
  }, []);

  const showLiveDropsStrip = ['home', 'play-hub'].includes(route.name);

  return (
    <div className="app-outer">
      <div className="app-shell">
        <Header
          user={user}
          route={route}
          onBack={goBack}
          onOpenDeposit={() => setShowDeposit(true)}
          onOpenAdmin={() => navigate({ name: 'admin' })}
        />

        {toast && <div className={`toast-banner toast-${toast.type}`}>{toast.msg}</div>}

        <main className="app-main">
          {showLiveDropsStrip && liveDrops.length > 0 && (
            <LiveDrops
              drops={liveDrops}
              onSelectDrop={(d) =>
                showToast(`@${d.username} won ${d.gift.name} (${d.price} TON)`, 'info')
              }
            />
          )}

          {route.name === 'home' && <HomePage cases={cases} onNavigate={navigate} />}

          {route.name === 'case' && (
            <CaseOpenPage
              caseId={route.caseId}
              user={user}
              onBalanceUpdate={updateBalance}
              onRefreshUser={loadMe}
              onOpenDeposit={() => setShowDeposit(true)}
              onToast={showToast}
            />
          )}

          {route.name === 'rocket' && (
            <RocketPage user={user} onBalanceUpdate={updateBalance} onToast={showToast} />
          )}

          {route.name === 'pvp-hub' && <PvPHubPage onNavigate={navigate} />}

          {route.name === 'pvp-game' && (
            <PvPGamePage
              config={config}
              onBalanceUpdate={updateBalance}
              onNavigate={navigate}
              onToast={showToast}
            />
          )}

          {route.name === 'tvt-game' && (
            <TvTGamePage
              config={config}
              onBalanceUpdate={updateBalance}
              onNavigate={navigate}
              onToast={showToast}
            />
          )}

          {route.name === 'arena-game' && (
            <ArenaGamePage
              user={user}
              config={config}
              onBalanceUpdate={updateBalance}
              onNavigate={navigate}
              onToast={showToast}
            />
          )}

          {route.name === 'play-hub' && <PlayHubPage onNavigate={navigate} />}

          {route.name === 'upgrade' && (
            <UpgradePage
              config={config}
              onBalanceUpdate={updateBalance}
              onNavigate={navigate}
              onToast={showToast}
            />
          )}

          {route.name === 'race' && <RacePage onBalanceUpdate={updateBalance} onToast={showToast} />}

          {route.name === 'mines' && <MinesPage onBalanceUpdate={updateBalance} onToast={showToast} />}

          {route.name === 'spins' && <SpinsPage onBalanceUpdate={updateBalance} onToast={showToast} />}

          {route.name === 'plinko' && <PlinkoPage onBalanceUpdate={updateBalance} onToast={showToast} />}

          {route.name === 'dice' && <DicePage onBalanceUpdate={updateBalance} onToast={showToast} />}

          {route.name === 'crafts' && (
            <CraftsPage config={config} onNavigate={navigate} onToast={showToast} />
          )}

          {route.name === 'escape' && (
            <EscapePage user={user} onBalanceUpdate={updateBalance} onToast={showToast} />
          )}

          {route.name === 'backpack' && (
            <BackpackPage onBalanceUpdate={updateBalance} onNavigate={navigate} onToast={showToast} />
          )}

          {route.name === 'invite' && <InvitePage onToast={showToast} />}

          {route.name === 'leaderboard' && <LeaderboardPage />}

          {route.name === 'earn' && (
            <EarnPage onBalanceUpdate={updateBalance} onRefreshUser={loadMe} onToast={showToast} />
          )}

          {route.name === 'admin' && <AdminPage onToast={showToast} onRefreshUser={loadMe} />}
        </main>

        <BottomNav route={route} onNavigate={navigate} />

        {showDeposit && (
          <DepositModal
            config={config}
            onClose={() => setShowDeposit(false)}
            onBalanceUpdate={updateBalance}
            onToast={showToast}
          />
        )}
      </div>
    </div>
  );
}

export default App;
