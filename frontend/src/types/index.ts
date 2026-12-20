export interface UserProfile {
  id: number;
  telegramId: string;
  username: string;
  firstName: string;
  photoUrl: string;
  balance: number;
  points: number;
  pvpPoints: number;
  referralEarnings: number;
  invitedCount: number;
  free24LastClaim: number;
  free24NextClaimAt: number;
  freeBoxUnlocked: number;
  isAdmin: boolean;
  tonWallet: string;
}

export interface AppConfig {
  botUsername: string;
  channelUsername: string;
  supportUsername: string;
  giftRelayerUsername: string;
  tonWalletAddress: string;
  allowDevAuth: boolean;
  sellBackPct: number;
  referralCommissionPct: number;
}

export interface GiftItem {
  id: string;
  slug: string;
  name: string;
  skin: string;
  price: number;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic' | string;
  bg_color: string;
  icon_key: string;
  is_balance_reward: number;
  balance_amount: number;
}

export interface CaseDef {
  id: string;
  slug: string;
  name: string;
  price: number;
  badge: string;
  accent_color: string;
  icon_key: string;
  sort_order: number;
  rtp: number;
  enabled: number;
}

export interface InventoryItem {
  id: string;
  gift_id: string;
  status: string;
  source: string;
  tg_gift_msg_id: string;
  created_at: number;
  slug: string;
  name: string;
  skin: string;
  price: number;
  rarity: string;
  bg_color: string;
  icon_key: string;
}

export interface LiveDrop {
  id: number;
  username: string;
  gift: GiftItem;
  caseId: string;
  source: string;
  price: number;
  createdAt: number;
}

export interface RocketPlayerBet {
  id: string;
  userId: number | null;
  username: string;
  avatarColor: string;
  amount: number;
  autoCashout: number | null;
  cashedOutAt: number | null;
  payout: number;
  isBot?: boolean;
}

export interface RocketState {
  roundId: number;
  phase: 'countdown' | 'flying' | 'crashed';
  countdown: number;
  multiplier: number;
  crashPoint: number | null;
  history: number[];
  players: RocketPlayerBet[];
  rocketSkin: 'green' | 'gold' | 'red';
  rocketModel?: {
    id: string;
    name: string;
    imageUrl: string;
    glow: string;
  };
}

export interface PvpParticipant {
  id: string;
  userId: number | null;
  username: string;
  avatarColor: string;
  amount: number;
  chance: number;
  giftNames: string[];
  giftIconKey?: string;
  isBot?: boolean;
}

export interface PvpState {
  roundId: number;
  phase: 'waiting' | 'countdown' | 'spinning' | 'result';
  countdown: number;
  totalPot: number;
  participants: PvpParticipant[];
  rouletteTape: Array<{ username: string; avatarColor: string; chance: number }>;
  winIndex: number;
  winnerParticipantId?: string | null;
  winner: {
    username: string;
    avatarColor: string;
    chance: number;
    payout: number;
    roundId: number;
  } | null;
  lastGame: { username: string; payout: number; chance: number };
  topOfDay: { username: string; payout: number; chance: number };
}

export interface TvtPlayer {
  id: string;
  userId: number | null;
  username: string;
  team: 'ice' | 'fire';
  amount: number;
  teamSharePct: number;
  profit: number;
  giftName?: string;
  giftIconKey?: string;
  giftIcons?: string[];
  isBot?: boolean;
}

export interface TvtState {
  roundId: number;
  phase: 'countdown' | 'battling' | 'result';
  countdown: number;
  nextRoundIn?: number;
  commissionPct?: number;
  iceTotal: number;
  fireTotal: number;
  iceChance: number;
  fireChance: number;
  players: TvtPlayer[];
  winningTeam: 'ice' | 'fire' | null;
  stoneLandingPct: number | null;
  lastJoinBanner?: {
    username: string;
    team: 'ice' | 'fire';
    amount: number;
    isBot: boolean;
    isGift: boolean;
  } | null;
  payouts: TvtPlayer[];
}

export interface RacerState {
  id: string;
  name: string;
  odds: number;
  iconKey: string;
  color: string;
  progress: number;
  totalBet: number;
  betCount: number;
}

export interface RaceState {
  roundId: number;
  phase: 'betting' | 'racing' | 'finished';
  countdown: number;
  racers: RacerState[];
  totalPot: number;
  winnerId: string | null;
  winners: Array<{ id: string; username: string; racerId: string; amount: number; payout: number }>;
}

export interface ArenaBetChip {
  id: string;
  amount: number;
  giftName?: string;
  giftIconKey?: string;
}

export interface ArenaPlayer {
  id: string;
  userId: number | null;
  username: string;
  photoUrl: string;
  color: string;
  amount: number;
  chance: number;
  isBot: boolean;
  chips: ArenaBetChip[];
}

export interface ArenaRoomState {
  roomId: '1' | '2';
  label: string;
  minBet: number;
  maxBet: number;
  roundId: number;
  phase: 'waiting' | 'countdown' | 'live' | 'result';
  countdown: number;
  totalPot: number;
  commissionPct: number;
  commitHash: string;
  revealedSeed: string | null;
  players: ArenaPlayer[];
  winnerId: string | null;
  winner: {
    id: string;
    username: string;
    photoUrl: string;
    color: string;
    stake: number;
    payout: number;
    multiplier: number;
    chance: number;
    giftIconKey?: string;
    roundId: number;
  } | null;
  lastGame: { username: string; payout: number; multiplier: number } | null;
  topGame: { username: string; payout: number; multiplier: number } | null;
}

export interface ArenaMultiState {
  rooms: Record<'1' | '2', ArenaRoomState>;
  onlineCount: number;
}

export type Route =
  | { name: 'home' }
  | { name: 'case'; caseId: string }
  | { name: 'rocket' }
  | { name: 'pvp-hub' }
  | { name: 'pvp-game' }
  | { name: 'tvt-game' }
  | { name: 'arena-game' }
  | { name: 'play-hub' }
  | { name: 'upgrade' }
  | { name: 'race' }
  | { name: 'mines' }
  | { name: 'spins' }
  | { name: 'plinko' }
  | { name: 'dice' }
  | { name: 'crafts' }
  | { name: 'escape' }
  | { name: 'backpack' }
  | { name: 'invite' }
  | { name: 'leaderboard' }
  | { name: 'earn' }
  | { name: 'admin' };
