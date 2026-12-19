import { Box, Gift, Send, X } from 'lucide-react';
import { GiftArtwork } from './GiftArtwork';
import { TonIcon } from './TonIcon';
import type { InventoryItem } from '../types';

interface GiftSelectModalProps {
  title: string;
  items: InventoryItem[];
  selectedIds: string[];
  maxSelect?: number;
  relayerUsername: string;
  onToggle: (id: string) => void;
  onClose: () => void;
  onOpenBoxes: () => void;
}

export function GiftSelectModal({
  title,
  items,
  selectedIds,
  maxSelect = 6,
  relayerUsername,
  onToggle,
  onClose,
  onOpenBoxes,
}: GiftSelectModalProps) {
  const available = items.filter((i) => i.status === 'available');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h3 style={{ fontSize: 16, fontWeight: 800 }}>{title}</h3>
          <button className="back-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {available.length === 0 ? (
          <div className="col" style={{ alignItems: 'center', padding: '20px 8px', textAlign: 'center', gap: 12 }}>
            <div
              style={{
                width: 66,
                height: 66,
                borderRadius: 18,
                background: 'rgba(124, 58, 237, 0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#4ade80',
              }}
            >
              <Gift size={34} />
            </div>
            <div>
              <h4 style={{ fontSize: 18, fontWeight: 800 }}>No Gifts Available</h4>
              <p className="muted" style={{ marginTop: 4 }}>
                Send gifts to <strong style={{ color: '#c084fc' }}>@{relayerUsername}</strong> to use them here
              </p>
            </div>
            <a
              href={`https://t.me/${relayerUsername}`}
              target="_blank"
              rel="noreferrer"
              className="btn-primary"
              style={{ textDecoration: 'none' }}
            >
              <Send size={16} /> Send Gifts
            </a>
            <div className="muted">OR</div>
            <button
              className="btn-primary btn-secondary"
              onClick={() => {
                onClose();
                onOpenBoxes();
              }}
            >
              <Box size={16} /> Open Boxes
            </button>
          </div>
        ) : (
          <>
            <div className="muted">
              Selected {selectedIds.length} / {maxSelect}
            </div>
            <div className="gift-grid" style={{ maxHeight: 340, overflowY: 'auto' }}>
              {available.map((item) => {
                const isSelected = selectedIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    className={`gift-card rarity-${item.rarity} ${isSelected ? 'selected' : ''}`}
                    style={{ background: item.bg_color }}
                    onClick={() => {
                      if (!isSelected && selectedIds.length >= maxSelect) return;
                      onToggle(item.id);
                    }}
                  >
                    <span className="gift-price-tag">
                      <TonIcon size={12} /> {item.price}
                    </span>
                    <GiftArtwork iconKey={item.icon_key} size={52} />
                    <span className="gift-name">{item.name}</span>
                    <span className="gift-skin-pill">{item.skin}</span>
                  </button>
                );
              })}
            </div>
            <button className="btn-primary" onClick={onClose}>
              Done ({selectedIds.length} selected)
            </button>
          </>
        )}
      </div>
    </div>
  );
}
