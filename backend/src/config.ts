import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  publicAppUrl: process.env.PUBLIC_APP_URL || 'http://localhost:5173',
  botToken: process.env.BOT_TOKEN || '',
  botUsername: process.env.BOT_USERNAME || 'epic_gift_bot',
  channelUsername: process.env.CHANNEL_USERNAME || 'epic_gift_official',
  supportUsername: process.env.SUPPORT_USERNAME || 'epic_gift_support',
  giftRelayerUsername: process.env.GIFT_RELAYER_USERNAME || 'giftbackpack',
  adminTelegramIds: (process.env.ADMIN_TELEGRAM_IDS || '100001')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean),
  allowDevAuth: (process.env.ALLOW_DEV_AUTH || 'true').toLowerCase() === 'true',
  tonWalletAddress:
    process.env.TON_WALLET_ADDRESS || 'UQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJKZ',
  toncenterApiKey: process.env.TONCENTER_API_KEY || '',
  toncenterBaseUrl: process.env.TONCENTER_BASE_URL || 'https://toncenter.com/api/v2',
  tonNetwork: process.env.TON_NETWORK || 'mainnet',
  userbotApiSecret: process.env.USERBOT_API_SECRET || 'change-this-to-a-strong-random-secret',
  sqlitePath: path.resolve(__dirname, '..', process.env.SQLITE_PATH || './data/epic_gift.db'),
};
