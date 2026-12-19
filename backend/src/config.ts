import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const publicAppUrl =
  process.env.PUBLIC_APP_URL ||
  process.env.RENDER_EXTERNAL_URL ||
  (nodeEnv === 'production' ? '' : 'http://localhost:5173');

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv,
  frontendUrl: process.env.FRONTEND_URL || publicAppUrl || 'http://localhost:5173',
  publicAppUrl,
  botToken: process.env.BOT_TOKEN || '',
  botUsername: process.env.BOT_USERNAME || 'uz_epic_bot',
  channelUsername: process.env.CHANNEL_USERNAME || 'EpickV2_uz',
  supportUsername: process.env.SUPPORT_USERNAME || 'zokirjonov19',
  giftRelayerUsername: process.env.GIFT_RELAYER_USERNAME || 'EpickV2',
  adminTelegramIds: (process.env.ADMIN_TELEGRAM_IDS || '7559431670,100001')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean),
  allowDevAuth:
    process.env.ALLOW_DEV_AUTH !== undefined
      ? process.env.ALLOW_DEV_AUTH.toLowerCase() === 'true'
      : nodeEnv !== 'production',
  tonWalletAddress:
    process.env.TON_WALLET_ADDRESS || 'UQCWEbw1FhGgKM8C4CpIq31zMVP2XF2coT6P9iZ0mTLsdUsf',
  toncenterApiKey: process.env.TONCENTER_API_KEY || '',
  toncenterBaseUrl: process.env.TONCENTER_BASE_URL || 'https://toncenter.com/api/v2',
  tonNetwork: process.env.TON_NETWORK || 'mainnet',
  userbotApiSecret: process.env.USERBOT_API_SECRET || 'change-this-to-a-strong-random-secret',
  sqlitePath: path.isAbsolute(process.env.SQLITE_PATH || '')
    ? process.env.SQLITE_PATH!
    : path.resolve(__dirname, '..', process.env.SQLITE_PATH || './data/epic_gift.db'),
};
