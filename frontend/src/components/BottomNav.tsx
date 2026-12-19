import { Backpack, Coins, Home, Trophy, Users } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { playClick } from '../utils/sound';
import type { Route } from '../types';

interface BottomNavProps {
  route: Route;
  onNavigate: (r: Route) => void;
}

export function BottomNav({ route, onNavigate }: BottomNavProps) {
  const { t } = useI18n();
  const active = route.name;

  const go = (r: Route) => {
    playClick();
    onNavigate(r);
  };

  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      <button
        id="nav-backpack"
        className={`nav-item ${active === 'backpack' ? 'active' : ''}`}
        onClick={() => go({ name: 'backpack' })}
      >
        <Backpack size={20} />
        <span>{t('backpack')}</span>
      </button>

      <button
        id="nav-invite"
        className={`nav-item ${active === 'invite' ? 'active' : ''}`}
        onClick={() => go({ name: 'invite' })}
      >
        <Users size={20} />
        <span>{t('invite')}</span>
      </button>

      <button
        id="nav-home"
        className="nav-home-btn"
        onClick={() => go({ name: 'home' })}
      >
        <Home size={20} />
        <span>{t('home')}</span>
      </button>

      <button
        id="nav-leaderboard"
        className={`nav-item ${active === 'leaderboard' ? 'active' : ''}`}
        onClick={() => go({ name: 'leaderboard' })}
      >
        <Trophy size={20} />
        <span>{t('leaderboard')}</span>
      </button>

      <button
        id="nav-earn"
        className={`nav-item ${active === 'earn' ? 'active' : ''}`}
        onClick={() => go({ name: 'earn' })}
      >
        <Coins size={20} />
        <span>{t('earn')}</span>
      </button>
    </nav>
  );
}
