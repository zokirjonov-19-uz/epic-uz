import { useState } from 'react';
import { ArrowLeft, Globe, Shield, Volume2, VolumeX, Wallet } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { formatTon } from '../utils/formatNumber';
import { isSoundEnabled, playClick, toggleSoundEnabled } from '../utils/sound';
import { TonIcon } from './TonIcon';
import type { Route, UserProfile } from '../types';

interface HeaderProps {
  user: UserProfile | null;
  route: Route;
  onBack: () => void;
  onOpenDeposit: () => void;
  onOpenAdmin: () => void;
}

export function Header({ user, route, onBack, onOpenDeposit, onOpenAdmin }: HeaderProps) {
  const { lang, cycleLang, t } = useI18n();
  const [soundOn, setSoundOn] = useState(isSoundEnabled);
  const showBack = !['home', 'backpack', 'invite', 'leaderboard', 'earn'].includes(route.name);

  return (
    <header className="top-header">
      <div className="header-left">
        {showBack ? (
          <button
            className="back-btn"
            onClick={() => {
              playClick();
              onBack();
            }}
            aria-label="Go back"
          >
            <ArrowLeft size={18} />
          </button>
        ) : (
          <div className="user-avatar">
            {user?.photoUrl ? (
              <img src={user.photoUrl} alt={user.username} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              (user?.firstName?.[0] || 'E').toUpperCase()
            )}
          </div>
        )}
        <div className="balance-block">
          <span className="balance-label">{t('yourBalance')}</span>
          <div className="balance-value" title={user ? `${user.balance.toFixed(3)} TON` : '0 TON'}>
            <TonIcon size={17} />
            <span>{user ? formatTon(user.balance, 3) : '0.000'}</span>
          </div>
        </div>
      </div>

      <div className="header-actions" style={{ gap: 6 }}>
        {/* Language Switcher Pill: UZ / RU / EN */}
        <button
          className="back-btn"
          style={{ width: 'auto', padding: '0 8px', gap: 4, fontSize: 11, fontWeight: 800 }}
          onClick={() => {
            playClick();
            cycleLang();
          }}
          title="Switch language (UZ / RU / EN)"
          aria-label="Switch language"
        >
          <Globe size={13} color="#a78bfa" />
          <span>{lang.toUpperCase()}</span>
        </button>

        {/* Sound Toggle */}
        <button
          className="back-btn"
          style={{ width: 32, height: 32 }}
          onClick={() => setSoundOn(toggleSoundEnabled())}
          title={soundOn ? t('soundOn') : t('soundOff')}
          aria-label="Toggle sound"
        >
          {soundOn ? <Volume2 size={15} color="#4ade80" /> : <VolumeX size={15} color="#64748b" />}
        </button>

        {user?.isAdmin && (
          <button
            className="btn-admin-chip"
            style={{ width: 32, height: 32 }}
            onClick={() => {
              playClick();
              onOpenAdmin();
            }}
            title="Admin Panel"
            aria-label="Admin Panel"
          >
            <Shield size={15} />
          </button>
        )}

        <button
          className="btn-deposit"
          style={{ padding: '8px 11px', fontSize: 12 }}
          onClick={() => {
            playClick();
            onOpenDeposit();
          }}
          id="btn-header-deposit"
        >
          <Wallet size={14} />
          <span>{t('deposit')}</span>
        </button>
      </div>
    </header>
  );
}
