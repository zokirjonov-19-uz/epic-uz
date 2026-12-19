import { GiftArtwork } from './GiftArtwork';
import type { LiveDrop } from '../types';

const RARITY_BG: Record<string, string> = {
  mythic: 'linear-gradient(145deg, #9f1239, #4c0519)',
  legendary: 'linear-gradient(145deg, #d97706, #78350f)',
  epic: 'linear-gradient(145deg, #7e22ce, #3b0764)',
  rare: 'linear-gradient(145deg, #0284c7, #0c4a6e)',
  uncommon: 'linear-gradient(145deg, #16a34a, #14532d)',
  common: 'linear-gradient(145deg, #334155, #1e293b)',
};

export function LiveDrops({
  drops,
  onSelectDrop,
}: {
  drops: LiveDrop[];
  onSelectDrop?: (drop: LiveDrop) => void;
}) {
  return (
    <div className="live-drops-bar" aria-label="Live gift drops">
      <div className="live-badge-vertical">
        <span className="live-dot" />
        <span className="live-text-v">Live</span>
      </div>
      <div className="live-drops-scroll">
        {drops.map((d) => (
          <button
            key={`${d.id}-${d.createdAt}`}
            className="live-drop-tile"
            style={{ background: RARITY_BG[d.gift.rarity] || RARITY_BG.common }}
            title={`${d.username} won ${d.gift.name} (${d.price} TON)`}
            onClick={() => onSelectDrop?.(d)}
          >
            <GiftArtwork iconKey={d.gift.icon_key} size={34} />
          </button>
        ))}
      </div>
    </div>
  );
}
