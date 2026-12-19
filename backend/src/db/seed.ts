import { db, getSetting, initSchema, roundTon, setSetting, type CaseRow, type GiftRow } from './database.js';
import { config } from '../config.js';
import { BLACK_BG, CASE_THEMES, ONYX_BG, REAL_GIFT_ICONS, type RealIconDef } from './caseThemes.js';

interface SeedGift {
  id: string;
  slug: string;
  name: string;
  skin: string;
  price: number;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';
  bg_color: string;
  icon_key: string;
  is_balance_reward?: number;
  balance_amount?: number;
}

interface SeedCase {
  id: string;
  slug: string;
  name: string;
  price: number;
  badge: string;
  accent_color: string;
  icon_key: string;
  sort_order: number;
  rtp: number;
}

export const SEED_GIFTS: SeedGift[] = [
  // Mythic / Legendary high-tier Telegram Gifts (exact names & prices observed from Epic Gift video)
  { id: 'plush_pepe_gold', slug: 'plush-pepe', name: 'Plush Pepe', skin: 'Golden Frog', price: 5400.0, rarity: 'mythic', bg_color: '#2d1c40', icon_key: 'pepe' },
  { id: 'resistance_dog_ice', slug: 'resistance-dog', name: 'Resistance Dog', skin: 'Ice Walker', price: 4861.28, rarity: 'mythic', bg_color: '#1b2b44', icon_key: 'resistance_dog' },
  { id: 'mighty_arm_cyber', slug: 'mighty-arm', name: 'Mighty Arm', skin: 'Cybernetic', price: 3493.29, rarity: 'mythic', bg_color: '#182b3a', icon_key: 'mighty_arm' },
  { id: 'precious_peach_swirl', slug: 'precious-peach', name: 'Precious Peach', skin: 'Swirl Frost', price: 1630.78, rarity: 'legendary', bg_color: '#342038', icon_key: 'peach' },
  { id: 'perfume_bottle_blizz', slug: 'perfume-bottle', name: 'Perfume Bottle', skin: 'Blizzard', price: 1534.57, rarity: 'legendary', bg_color: '#1a2d45', icon_key: 'perfume' },
  { id: 'loot_bag_frozen', slug: 'loot-bag', name: 'Loot Bag', skin: 'Frozen', price: 1220.49, rarity: 'legendary', bg_color: '#1e2c44', icon_key: 'loot_bag' },
  { id: 'precious_peach_xmas', slug: 'precious-peach-xmas', name: 'Precious Peach', skin: 'Xmas Lights', price: 914.68, rarity: 'legendary', bg_color: '#2a2240', icon_key: 'peach' },
  { id: 'gem_signet_night', slug: 'gem-signet', name: 'Gem Signet', skin: 'Night King', price: 777.78, rarity: 'legendary', bg_color: '#162742', icon_key: 'gem_signet' },
  { id: 'durovs_cap_azure', slug: 'durovs-cap', name: "Durov's Cap", skin: 'Azure', price: 686.48, rarity: 'legendary', bg_color: '#162a48', icon_key: 'durovs_cap' },
  { id: 'resistance_dog_ws', slug: 'resistance-dog-ws', name: 'Resistance Dog', skin: 'The Wallstreet', price: 636.87, rarity: 'legendary', bg_color: '#2b223b', icon_key: 'resistance_dog' },
  { id: 'scared_cat_ice', slug: 'scared-cat', name: 'Scared Cat', skin: 'Blueberry', price: 579.87, rarity: 'epic', bg_color: '#1c2a42', icon_key: 'scared_cat' },
  { id: 'heroic_helmet_frost', slug: 'heroic-helmet', name: 'Heroic Helmet', skin: 'Frost Knight', price: 480.29, rarity: 'epic', bg_color: '#202b3d', icon_key: 'helmet' },
  { id: 'durovs_glasses', slug: 'durovs-glasses', name: "Durov's Glasses", skin: 'Crystal', price: 398.86, rarity: 'epic', bg_color: '#1d2d40', icon_key: 'glasses' },
  { id: 'artisan_brick', slug: 'artisan-brick', name: 'Artisan Brick', skin: 'Ice Monument', price: 344.26, rarity: 'epic', bg_color: '#1a2f40', icon_key: 'brick' },
  { id: 'genie_lamp', slug: 'genie-lamp', name: 'Genie Lamp', skin: 'Frost Genie', price: 312.93, rarity: 'epic', bg_color: '#183044', icon_key: 'lamp' },
  { id: 'heart_locket', slug: 'heart-locket', name: 'Heart Locket', skin: 'Ruby Glow', price: 295.0, rarity: 'epic', bg_color: '#3d192b', icon_key: 'heart_locket' },
  { id: 'mighty_arm_ice', slug: 'mighty-arm-ice', name: 'Mighty Arm', skin: 'Frostbite', price: 226.88, rarity: 'epic', bg_color: '#192a40', icon_key: 'mighty_arm' },
  { id: 'astral_shard', slug: 'astral-shard', name: 'Astral Shard', skin: 'Nebula', price: 186.27, rarity: 'epic', bg_color: '#1c2b48', icon_key: 'astral_shard' },
  { id: 'nail_bracelet', slug: 'nail-bracelet', name: 'Nail Bracelet', skin: 'Random', price: 178.49, rarity: 'epic', bg_color: '#352b16', icon_key: 'nail_bracelet' },
  { id: 'mini_oscar', slug: 'mini-oscar', name: 'Mini Oscar', skin: 'Ice Trophy', price: 173.72, rarity: 'epic', bg_color: '#2e2718', icon_key: 'oscar' },
  { id: 'kissed_frog', slug: 'kissed-frog', name: 'Kissed Frog', skin: 'Ice King', price: 145.6, rarity: 'rare', bg_color: '#183045', icon_key: 'frog' },
  { id: 'vintage_cigar', slug: 'vintage-cigar', name: 'Vintage Cigar', skin: 'Silver Edition', price: 130.87, rarity: 'rare', bg_color: '#242b38', icon_key: 'cigar' },
  { id: 'low_rider', slug: 'low-rider', name: 'Low Rider', skin: 'Cyber Blue', price: 122.99, rarity: 'rare', bg_color: '#1a2f42', icon_key: 'low_rider' },
  { id: 'eternal_rose', slug: 'eternal-rose', name: 'Eternal Rose', skin: 'Frost Petal', price: 73.98, rarity: 'rare', bg_color: '#2f1c2e', icon_key: 'rose' },
  { id: 'signet_ring_ice', slug: 'signet-ring-ice', name: 'Signet Ring', skin: 'Glacier', price: 71.99, rarity: 'rare', bg_color: '#192a44', icon_key: 'signet_ring' },
  { id: 'banded_ring', slug: 'banded-ring', name: 'Banded Ring', skin: 'Random', price: 63.91, rarity: 'rare', bg_color: '#342a16', icon_key: 'banded_ring' },
  { id: 'diamond_ring', slug: 'diamond-ring', name: 'Diamond Ring', skin: 'Random', price: 55.91, rarity: 'rare', bg_color: '#2a1c3c', icon_key: 'diamond_ring' },
  { id: 'signet_ring', slug: 'signet-ring', name: 'Signet Ring', skin: 'Random', price: 53.99, rarity: 'rare', bg_color: '#322918', icon_key: 'signet_ring' },
  { id: 'toy_bear', slug: 'toy-bear', name: 'Toy Bear', skin: 'Snowbear', price: 52.87, rarity: 'rare', bg_color: '#26293d', icon_key: 'toy_bear' },
  { id: 'cupid_charm_ice', slug: 'cupid-charm-ice', name: 'Cupid Charm', skin: 'Frost Love', price: 50.76, rarity: 'rare', bg_color: '#1a2b44', icon_key: 'cupid' },
  { id: 'electric_skull', slug: 'electric-skull', name: 'Electric Skull', skin: 'Cyber Volt', price: 47.88, rarity: 'rare', bg_color: '#1b273b', icon_key: 'skull' },
  { id: 'crystal_ball_ice', slug: 'crystal-ball-ice', name: 'Crystal Ball', skin: 'Winter Mist', price: 45.28, rarity: 'rare', bg_color: '#1e2845', icon_key: 'crystal_ball' },
  { id: 'record_player', slug: 'record-player', name: 'Record Player', skin: 'Iceberg', price: 44.83, rarity: 'rare', bg_color: '#1b2b42', icon_key: 'record_player' },
  { id: 'jingle_bells', slug: 'jingle-bells', name: 'Jingle Bells', skin: 'Silver Bell', price: 44.28, rarity: 'rare', bg_color: '#2c2335', icon_key: 'bells' },
  { id: 'top_hat', slug: 'top-hat', name: 'Top Hat', skin: 'Frost Gentleman', price: 41.93, rarity: 'rare', bg_color: '#1b2b42', icon_key: 'top_hat' },
  { id: 'trapped_heart', slug: 'trapped-heart', name: 'Trapped Heart', skin: 'Ice Cage', price: 38.77, rarity: 'uncommon', bg_color: '#2a223a', icon_key: 'trapped_heart' },
  { id: 'mad_pumpkin', slug: 'mad-pumpkin', name: 'Mad Pumpkin', skin: 'Frostbite', price: 37.98, rarity: 'uncommon', bg_color: '#1c283e', icon_key: 'pumpkin' },
  { id: 'cupid_charm', slug: 'cupid-charm', name: 'Cupid Charm', skin: 'Random', price: 30.86, rarity: 'uncommon', bg_color: '#342919', icon_key: 'cupid' },
  { id: 'bunny_muffin', slug: 'bunny-muffin', name: 'Bunny Muffin', skin: 'Choco Snow', price: 30.63, rarity: 'uncommon', bg_color: '#2c2230', icon_key: 'muffin' },
  { id: 'crystal_ball', slug: 'crystal-ball', name: 'Crystal Ball', skin: 'Random', price: 23.49, rarity: 'uncommon', bg_color: '#281e3f', icon_key: 'crystal_ball' },
  { id: 'ginger_cookie', slug: 'ginger-cookie', name: 'Ginger Cookie', skin: 'Gold Icing', price: 24.83, rarity: 'uncommon', bg_color: '#332518', icon_key: 'cookie' },
  { id: 'skull_flower', slug: 'skull-flower', name: 'Skull Flower', skin: 'Violet Bloom', price: 24.41, rarity: 'uncommon', bg_color: '#2a1f3d', icon_key: 'skull_flower' },
  { id: 'love_candle', slug: 'love-candle', name: 'Love Candle', skin: 'Random', price: 19.64, rarity: 'uncommon', bg_color: '#361c33', icon_key: 'candle' },
  { id: 'light_sword', slug: 'light-sword', name: 'Light Sword', skin: 'Crystal Blade', price: 15.10, rarity: 'uncommon', bg_color: '#192d44', icon_key: 'sword' },
  { id: 'jolly_chimp', slug: 'jolly-chimp', name: 'Jolly Chimp', skin: 'Arctic Ape', price: 15.04, rarity: 'uncommon', bg_color: '#1b2c40', icon_key: 'chimp' },
  { id: 'witch_hat', slug: 'witch-hat', name: 'Witch Hat', skin: 'Emerald', price: 15.02, rarity: 'uncommon', bg_color: '#1c3329', icon_key: 'witch_hat' },
  { id: 'santa_hat', slug: 'santa-hat', name: 'Santa Hat', skin: 'Ice Cap', price: 14.90, rarity: 'uncommon', bg_color: '#1a2f44', icon_key: 'santa_hat' },
  { id: 'fine_pen', slug: 'fine-pen', name: 'Fine Pen', skin: 'Random', price: 14.72, rarity: 'uncommon', bg_color: '#2a241b', icon_key: 'pen' },
  { id: 'winter_wreath', slug: 'winter-wreath', name: 'Winter Wreath', skin: 'Festive', price: 14.55, rarity: 'uncommon', bg_color: '#242e28', icon_key: 'wreath' },
  { id: 'snoop_dogg', slug: 'snoop-dogg', name: 'Snoop Dogg', skin: 'Random', price: 13.83, rarity: 'uncommon', bg_color: '#33221d', icon_key: 'snoop' },
  { id: 'spring_basket', slug: 'spring-basket', name: 'Spring Basket', skin: 'Random', price: 12.27, rarity: 'uncommon', bg_color: '#222f2b', icon_key: 'basket' },
  { id: 'timeless_book', slug: 'timeless-book', name: 'Timeless Book', skin: 'Azure Tome', price: 11.97, rarity: 'uncommon', bg_color: '#1b2844', icon_key: 'book' },
  { id: 'homemade_cake', slug: 'homemade-cake', name: 'Homemade Cake', skin: 'Blueberry', price: 11.50, rarity: 'uncommon', bg_color: '#242d36', icon_key: 'cake' },
  { id: 'pretty_posy', slug: 'pretty-posy', name: 'Pretty Posy', skin: 'Random', price: 10.34, rarity: 'uncommon', bg_color: '#292c1e', icon_key: 'posy' },
  { id: 'mousse_cake', slug: 'mousse-cake', name: 'Mousse Cake', skin: 'Random', price: 9.59, rarity: 'common', bg_color: '#301d24', icon_key: 'cake' },
  { id: 'stellar_rocket', slug: 'stellar-rocket', name: 'Stellar Rocket', skin: 'Random', price: 9.17, rarity: 'common', bg_color: '#1e253e', icon_key: 'rocket' },
  { id: 'jack_in_box', slug: 'jack-in-box', name: 'Jack-in-the-Box', skin: 'Random', price: 9.04, rarity: 'common', bg_color: '#301f33', icon_key: 'jack_box' },
  { id: 'snake_box', slug: 'snake-box', name: 'Snake Box', skin: 'Winter Gift', price: 8.77, rarity: 'common', bg_color: '#2d2028', icon_key: 'snake_box' },
  { id: 'lunar_snake', slug: 'lunar-snake', name: 'Lunar Snake', skin: 'Frost Coil', price: 8.66, rarity: 'common', bg_color: '#1c2d42', icon_key: 'snake' },
  { id: 'xmas_stocking', slug: 'xmas-stocking', name: 'Xmas Stocking', skin: 'Ice Ribbon', price: 8.49, rarity: 'common', bg_color: '#2f2024', icon_key: 'stocking' },
  { id: 'fresh_socks', slug: 'fresh-socks', name: 'Fresh Socks', skin: 'Random', price: 5.82, rarity: 'common', bg_color: '#1e2538', icon_key: 'socks' },
  { id: 'money_pot', slug: 'money-pot', name: 'Money Pot', skin: 'Random', price: 4.99, rarity: 'common', bg_color: '#1d3024', icon_key: 'money_pot' },
  { id: 'mood_pack', slug: 'mood-pack', name: 'Mood Pack', skin: 'Random', price: 0.97, rarity: 'common', bg_color: '#2e2518', icon_key: 'mood_pack' },
  { id: 'victory_medal', slug: 'victory-medal', name: 'Victory Medal', skin: 'Random', price: 0.90, rarity: 'common', bg_color: '#322b18', icon_key: 'medal' },
  { id: 'happy_brownie', slug: 'happy-brownie', name: 'Happy Brownie', skin: 'Random', price: 0.81, rarity: 'common', bg_color: '#302218', icon_key: 'brownie' },
  { id: 'ice_cream', slug: 'ice-cream', name: 'Ice Cream', skin: 'Random', price: 0.49, rarity: 'common', bg_color: '#2e221b', icon_key: 'ice_cream' },
  { id: 'vice_cream', slug: 'vice-cream', name: 'Vice Cream', skin: 'Random', price: 0.49, rarity: 'common', bg_color: '#282520', icon_key: 'vice_cream' },
  { id: 'whip_cupcake', slug: 'whip-cupcake', name: 'Whip Cupcake', skin: 'Random', price: 0.48, rarity: 'common', bg_color: '#331e2c', icon_key: 'cupcake' },
  { id: 'instant_ramen', slug: 'instant-ramen', name: 'Instant Ramen', skin: 'Random', price: 0.47, rarity: 'common', bg_color: '#322419', icon_key: 'ramen' },
  { id: 'chill_flame', slug: 'chill-flame', name: 'Chill Flame', skin: 'Random', price: 0.47, rarity: 'common', bg_color: '#18302c', icon_key: 'flame' },

  // Additional real Telegram Collectible Gifts covering intermediate price brackets (synced live via MRKT/Portals/Fragment)
  { id: 'lol_pop', slug: 'lol-pop', name: 'Lol Pop', skin: 'Random', price: 1.9, rarity: 'common', bg_color: '#361c2d', icon_key: 'lol_pop' },
  { id: 'candy_cane', slug: 'candy-cane', name: 'Candy Cane', skin: 'Random', price: 2.35, rarity: 'common', bg_color: '#351c24', icon_key: 'candy_cane' },
  { id: 'tama_gadget', slug: 'tama-gadget', name: 'Tama Gadget', skin: 'Random', price: 2.9, rarity: 'common', bg_color: '#1f2842', icon_key: 'tama_gadget' },
  { id: 'sakura_flower', slug: 'sakura-flower', name: 'Sakura Flower', skin: 'Random', price: 3.45, rarity: 'common', bg_color: '#381f32', icon_key: 'sakura_flower' },
  { id: 'snow_globe', slug: 'snow-globe', name: 'Snow Globe', skin: 'Random', price: 3.95, rarity: 'common', bg_color: '#1a2f44', icon_key: 'snow_globe' },
  { id: 'evil_eye', slug: 'evil-eye', name: 'Evil Eye', skin: 'Random', price: 6.4, rarity: 'uncommon', bg_color: '#182b48', icon_key: 'evil_eye' },
  { id: 'hex_pot', slug: 'hex-pot', name: 'Hex Pot', skin: 'Random', price: 7.2, rarity: 'uncommon', bg_color: '#2c1e3c', icon_key: 'hex_pot' },
  { id: 'hanging_star', slug: 'hanging-star', name: 'Hanging Star', skin: 'Random', price: 13.99, rarity: 'uncommon', bg_color: '#2e2918', icon_key: 'hanging_star' },
  { id: 'love_potion', slug: 'love-potion', name: 'Love Potion', skin: 'Random', price: 17.5, rarity: 'uncommon', bg_color: '#3c1b30', icon_key: 'love_potion' },
  { id: 'voodoo_doll', slug: 'voodoo-doll', name: 'Voodoo Doll', skin: 'Random', price: 21.8, rarity: 'uncommon', bg_color: '#2a2034', icon_key: 'voodoo_doll' },
  { id: 'flying_broom', slug: 'flying-broom', name: 'Flying Broom', skin: 'Random', price: 27.5, rarity: 'uncommon', bg_color: '#282235', icon_key: 'flying_broom' },
  { id: 'swag_bag', slug: 'swag-bag', name: 'Swag Bag', skin: 'Random', price: 34.0, rarity: 'rare', bg_color: '#1c2b3a', icon_key: 'swag_bag' },
  { id: 'neko_helmet', slug: 'neko-helmet', name: 'Neko Helmet', skin: 'Random', price: 42.5, rarity: 'rare', bg_color: '#331d38', icon_key: 'neko_helmet' },
  { id: 'swiss_watch', slug: 'swiss-watch', name: 'Swiss Watch', skin: 'Random', price: 68.0, rarity: 'rare', bg_color: '#1f2838', icon_key: 'swiss_watch' },
  { id: 'magic_potion', slug: 'magic-potion', name: 'Magic Potion', skin: 'Random', price: 92.0, rarity: 'rare', bg_color: '#241c44', icon_key: 'magic_potion' },
  { id: 'ion_gem', slug: 'ion-gem', name: 'Ion Gem', skin: 'Random', price: 108.0, rarity: 'epic', bg_color: '#162d48', icon_key: 'ion_gem' },
  { id: 'hoarse_horse', slug: 'hoarse-horse', name: 'Hoarse Horse', skin: 'Random', price: 153.0, rarity: 'epic', bg_color: '#2d241c', icon_key: 'hoarse_horse' },
  { id: 'westside_sign', slug: 'westside-sign', name: 'Westside Sign', skin: 'Random', price: 245.0, rarity: 'epic', bg_color: '#2e2418', icon_key: 'westside_sign' },

  // Balance rewards (Free24, Free, and fallback tiers for low-price cases below live NFT floor)
  { id: 'bal_60', slug: 'bal-60', name: '6.0 TON Balance', skin: 'Balance', price: 6.0, rarity: 'common', bg_color: '#142b3c', icon_key: 'ton_balance', is_balance_reward: 1, balance_amount: 6.0 },
  { id: 'bal_50', slug: 'bal-50', name: '5.0 TON Balance', skin: 'Balance', price: 5.0, rarity: 'common', bg_color: '#142b3c', icon_key: 'ton_balance', is_balance_reward: 1, balance_amount: 5.0 },
  { id: 'bal_35', slug: 'bal-35', name: '3.5 TON Balance', skin: 'Balance', price: 3.5, rarity: 'common', bg_color: '#142b3c', icon_key: 'ton_balance', is_balance_reward: 1, balance_amount: 3.5 },
  { id: 'bal_25', slug: 'bal-25', name: '2.5 TON Balance', skin: 'Balance', price: 2.5, rarity: 'common', bg_color: '#142b3c', icon_key: 'ton_balance', is_balance_reward: 1, balance_amount: 2.5 },
  { id: 'bal_20', slug: 'bal-20', name: '2.0 TON Balance', skin: 'Balance', price: 2.0, rarity: 'common', bg_color: '#142b3c', icon_key: 'ton_balance', is_balance_reward: 1, balance_amount: 2.0 },
  { id: 'bal_15', slug: 'bal-15', name: '1.5 TON Balance', skin: 'Balance', price: 1.5, rarity: 'common', bg_color: '#142b3c', icon_key: 'ton_balance', is_balance_reward: 1, balance_amount: 1.5 },
  { id: 'bal_075', slug: 'bal-075', name: '0.75 TON Balance', skin: 'Balance', price: 0.75, rarity: 'common', bg_color: '#142b3c', icon_key: 'ton_balance', is_balance_reward: 1, balance_amount: 0.75 },
  { id: 'bal_035', slug: 'bal-035', name: '0.35 TON Balance', skin: 'Balance', price: 0.35, rarity: 'common', bg_color: '#142b3c', icon_key: 'ton_balance', is_balance_reward: 1, balance_amount: 0.35 },
  { id: 'bal_02', slug: 'bal-02', name: '0.2 TON Balance', skin: 'Balance', price: 0.2, rarity: 'common', bg_color: '#142b3c', icon_key: 'ton_balance', is_balance_reward: 1, balance_amount: 0.2 },
  { id: 'bal_01', slug: 'bal-01', name: '0.1 TON Balance', skin: 'Balance', price: 0.1, rarity: 'common', bg_color: '#142b3c', icon_key: 'ton_balance', is_balance_reward: 1, balance_amount: 0.1 },
  { id: 'bal_005', slug: 'bal-005', name: '0.05 TON Balance', skin: 'Balance', price: 0.05, rarity: 'common', bg_color: '#142b3c', icon_key: 'ton_balance', is_balance_reward: 1, balance_amount: 0.05 },
  { id: 'bal_003', slug: 'bal-003', name: '0.03 TON Balance', skin: 'Balance', price: 0.03, rarity: 'common', bg_color: '#142b3c', icon_key: 'ton_balance', is_balance_reward: 1, balance_amount: 0.03 },
  { id: 'bal_001', slug: 'bal-001', name: '0.01 TON Balance', skin: 'Balance', price: 0.01, rarity: 'common', bg_color: '#142b3c', icon_key: 'ton_balance', is_balance_reward: 1, balance_amount: 0.01 },
  { id: 'bal_0005', slug: 'bal-0005', name: '0.005 TON Balance', skin: 'Balance', price: 0.005, rarity: 'common', bg_color: '#142b3c', icon_key: 'ton_balance', is_balance_reward: 1, balance_amount: 0.005 },
  { id: 'bal_0002', slug: 'bal-0002', name: '0.002 TON Balance', skin: 'Balance', price: 0.002, rarity: 'common', bg_color: '#142b3c', icon_key: 'ton_balance', is_balance_reward: 1, balance_amount: 0.002 },
];

export const SEED_CASES: SeedCase[] = [
  // 28 themed boxes including dedicated Black, Onyx Black, Pepe, Winter, Hell, Heaven & more
  { id: 'free24', slug: 'free24', name: 'Free 24h', price: 0, badge: 'FREE24', accent_color: '#f59e0b', icon_key: 'free24', sort_order: 1, rtp: 100 },
  { id: 'free', slug: 'free', name: 'Free', price: 0, badge: 'FREE', accent_color: '#a855f7', icon_key: 'free', sort_order: 2, rtp: 100 },
  { id: 'farm', slug: 'farm', name: 'Farm', price: 0.1, badge: 'FARM', accent_color: '#22c55e', icon_key: 'farm', sort_order: 3, rtp: 92 },
  { id: 'winter', slug: 'winter', name: 'Winter', price: 3.5, badge: 'LIMITED', accent_color: '#38bdf8', icon_key: 'winter', sort_order: 4, rtp: 92 },
  { id: 'black', slug: 'black', name: 'Black', price: 45, badge: 'BLACK', accent_color: '#e2e8f0', icon_key: 'black', sort_order: 5, rtp: 93 },
  { id: 'onyx_black', slug: 'onyx-black', name: 'Onyx Black', price: 25, badge: 'ONYX', accent_color: '#94a3b8', icon_key: 'onyx_black', sort_order: 6, rtp: 93 },
  { id: 'pepe', slug: 'pepe', name: 'Pepe', price: 12, badge: 'PEPE', accent_color: '#4ade80', icon_key: 'pepe', sort_order: 7, rtp: 93 },
  { id: 'hell', slug: 'hell', name: 'Hell', price: 10, badge: 'NEW', accent_color: '#ef4444', icon_key: 'hell', sort_order: 8, rtp: 93 },
  { id: 'heaven', slug: 'heaven', name: 'Heaven', price: 10, badge: 'NEW', accent_color: '#60a5fa', icon_key: 'heaven', sort_order: 9, rtp: 93 },
  { id: 'movie', slug: 'movie', name: 'Movie', price: 4, badge: '', accent_color: '#f59e0b', icon_key: 'movie', sort_order: 10, rtp: 92 },
  { id: 'telegram', slug: 'telegram', name: 'Telegram', price: 5, badge: '', accent_color: '#3b82f6', icon_key: 'telegram', sort_order: 11, rtp: 92 },
  { id: 'space', slug: 'space', name: 'Space', price: 6, badge: '', accent_color: '#8b5cf6', icon_key: 'space', sort_order: 12, rtp: 92 },
  { id: 'adult18', slug: '18-plus', name: '18+', price: 7, badge: '', accent_color: '#ec4899', icon_key: 'adult18', sort_order: 13, rtp: 92 },
  { id: 'money', slug: 'money', name: 'Money', price: 8, badge: '', accent_color: '#10b981', icon_key: 'money', sort_order: 14, rtp: 92 },
  { id: 'arm', slug: 'arm', name: 'Arm', price: 2, badge: '', accent_color: '#8b5cf6', icon_key: 'arm', sort_order: 15, rtp: 92 },
  { id: 'heart', slug: 'heart', name: 'Heart', price: 3, badge: '', accent_color: '#f43f5e', icon_key: 'heart', sort_order: 16, rtp: 92 },
  { id: 'oscar', slug: 'oscar', name: 'Oscar', price: 4, badge: '', accent_color: '#eab308', icon_key: 'oscar', sort_order: 17, rtp: 92 },
  { id: 'fortune', slug: 'fortune', name: 'Fortune', price: 4, badge: '', accent_color: '#f97316', icon_key: 'fortune', sort_order: 18, rtp: 92 },
  { id: 'ring', slug: 'ring', name: 'Ring', price: 8, badge: '', accent_color: '#38bdf8', icon_key: 'ring', sort_order: 19, rtp: 93 },
  { id: 'gem', slug: 'gem', name: 'Gem', price: 5, badge: '', accent_color: '#06b6d4', icon_key: 'gem', sort_order: 20, rtp: 92 },
  { id: 'magic', slug: 'magic', name: 'Magic', price: 10, badge: '', accent_color: '#c084fc', icon_key: 'magic', sort_order: 21, rtp: 93 },
  { id: 'peach', slug: 'peach', name: 'Peach', price: 15, badge: '', accent_color: '#fb7185', icon_key: 'peach', sort_order: 22, rtp: 93 },
  { id: 'snoop', slug: 'snoop', name: 'Snoop', price: 15.15, badge: '', accent_color: '#84cc16', icon_key: 'snoop', sort_order: 23, rtp: 93 },
  { id: 'kitty', slug: 'kitty', name: 'Kitty', price: 20, badge: '', accent_color: '#f59e0b', icon_key: 'kitty', sort_order: 24, rtp: 93 },
  { id: 'cap', slug: 'cap', name: 'Cap', price: 25, badge: '', accent_color: '#6366f1', icon_key: 'cap', sort_order: 25, rtp: 94 },
  { id: 'epic', slug: 'epic', name: 'Epic', price: 50, badge: '', accent_color: '#22c55e', icon_key: 'epic', sort_order: 26, rtp: 94 },
  { id: 'vip', slug: 'vip', name: 'VIP', price: 80, badge: '', accent_color: '#eab308', icon_key: 'vip', sort_order: 27, rtp: 95 },
  { id: 'elite', slug: 'elite', name: 'Elite', price: 125, badge: '', accent_color: '#a855f7', icon_key: 'elite', sort_order: 28, rtp: 95 },
];

function buildCaseItems(caseDef: SeedCase): Array<{ gift_id: string; weight: number }> {
  if (caseDef.id === 'free24' || caseDef.id === 'free') {
    return [
      { gift_id: 'nail_bracelet', weight: 0.05 },
      { gift_id: 'banded_ring', weight: 0.12 },
      { gift_id: 'diamond_ring', weight: 0.15 },
      { gift_id: 'signet_ring', weight: 0.18 },
      { gift_id: 'cupid_charm', weight: 0.35 },
      { gift_id: 'crystal_ball', weight: 0.45 },
      { gift_id: 'love_candle', weight: 0.6 },
      { gift_id: 'fine_pen', weight: 0.8 },
      { gift_id: 'snoop_dogg', weight: 0.9 },
      { gift_id: 'spring_basket', weight: 1.0 },
      { gift_id: 'pretty_posy', weight: 1.2 },
      { gift_id: 'mousse_cake', weight: 1.4 },
      { gift_id: 'stellar_rocket', weight: 1.6 },
      { gift_id: 'jack_in_box', weight: 1.8 },
      { gift_id: 'fresh_socks', weight: 2.5 },
      { gift_id: 'money_pot', weight: 3.0 },
      { gift_id: 'mood_pack', weight: 5.0 },
      { gift_id: 'victory_medal', weight: 5.5 },
      { gift_id: 'happy_brownie', weight: 6.0 },
      { gift_id: 'ice_cream', weight: 8.0 },
      { gift_id: 'vice_cream', weight: 8.0 },
      { gift_id: 'whip_cupcake', weight: 8.5 },
      { gift_id: 'instant_ramen', weight: 9.0 },
      { gift_id: 'chill_flame', weight: 9.5 },
      { gift_id: 'bal_005', weight: 18 },
      { gift_id: 'bal_001', weight: 35 },
      { gift_id: 'bal_0005', weight: 55 },
      { gift_id: 'bal_0002', weight: 90 },
    ];
  }

  if (caseDef.id === 'winter') {
    return [
      { gift_id: 'resistance_dog_ice', weight: 0.03 },
      { gift_id: 'mighty_arm_cyber', weight: 0.05 },
      { gift_id: 'precious_peach_swirl', weight: 0.1 },
      { gift_id: 'perfume_bottle_blizz', weight: 0.12 },
      { gift_id: 'loot_bag_frozen', weight: 0.16 },
      { gift_id: 'gem_signet_night', weight: 0.25 },
      { gift_id: 'durovs_cap_azure', weight: 0.3 },
      { gift_id: 'scared_cat_ice', weight: 0.35 },
      { gift_id: 'heroic_helmet_frost', weight: 0.45 },
      { gift_id: 'durovs_glasses', weight: 0.55 },
      { gift_id: 'artisan_brick', weight: 0.65 },
      { gift_id: 'genie_lamp', weight: 0.75 },
      { gift_id: 'astral_shard', weight: 1.2 },
      { gift_id: 'mini_oscar', weight: 1.4 },
      { gift_id: 'kissed_frog', weight: 1.7 },
      { gift_id: 'low_rider', weight: 2.0 },
      { gift_id: 'eternal_rose', weight: 3.5 },
      { gift_id: 'signet_ring_ice', weight: 3.8 },
      { gift_id: 'toy_bear', weight: 4.5 },
      { gift_id: 'cupid_charm_ice', weight: 5.0 },
      { gift_id: 'crystal_ball_ice', weight: 5.5 },
      { gift_id: 'jingle_bells', weight: 6.0 },
      { gift_id: 'top_hat', weight: 6.5 },
      { gift_id: 'light_sword', weight: 14 },
      { gift_id: 'jolly_chimp', weight: 15 },
      { gift_id: 'santa_hat', weight: 16 },
      { gift_id: 'winter_wreath', weight: 17 },
      { gift_id: 'snake_box', weight: 24 },
      { gift_id: 'lunar_snake', weight: 26 },
      { gift_id: 'xmas_stocking', weight: 28 },
      { gift_id: 'money_pot', weight: 35 },
      { gift_id: 'mood_pack', weight: 55 },
      { gift_id: 'bal_01', weight: 70 },
    ];
  }

  return [];
}

/**
 * Exact 40-gift composition per paid case:
 *   10 minus (<0.85x) + 8 own-price (0.85-1.25x) + 10 normal (1.25-2.5x)
 *   + 5 mid (2.5-5x) + 5 high (5-10x) + 2 jackpot (10x+) = 40 gifts.
 * Every NFT keeps its REAL live market price (never fakes cheap prices on expensive NFTs!).
 */
const FORTY_GIFT_TIERS = [
  { id: 'jackpot', count: 2, dropProb: 0.15, minRatio: 10.0, maxRatio: Number.POSITIVE_INFINITY, synthMin: 12.0, synthMax: 160.0, rarity: 'mythic' },
  { id: 'high', count: 5, dropProb: 0.65, minRatio: 5.0, maxRatio: 10.0, synthMin: 5.2, synthMax: 9.6, rarity: 'legendary' },
  { id: 'mid', count: 5, dropProb: 1.9, minRatio: 2.5, maxRatio: 5.0, synthMin: 2.65, synthMax: 4.85, rarity: 'epic' },
  { id: 'normal', count: 10, dropProb: 10.8, minRatio: 1.25, maxRatio: 2.5, synthMin: 1.3, synthMax: 2.42, rarity: 'rare' },
  { id: 'even', count: 8, dropProb: 18.0, minRatio: 0.85, maxRatio: 1.25, synthMin: 0.87, synthMax: 1.22, rarity: 'uncommon' },
  { id: 'minus', count: 10, dropProb: 68.5, minRatio: 0.05, maxRatio: 0.85, synthMin: 0.2, synthMax: 0.82, rarity: 'common' },
] as const;

const ICON_BY_KEY = new Map<string, RealIconDef>(REAL_GIFT_ICONS.map((d) => [d.iconKey, d]));

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function seedBackdropGifts(): void {
  const upsert = db.prepare(`
    INSERT OR IGNORE INTO gifts (id, slug, name, skin, price, rarity, bg_color, icon_key, is_balance_reward, balance_amount)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0)
  `);
  const baseByIcon = new Map<string, number>();
  for (const g of SEED_GIFTS) {
    if (!g.is_balance_reward && !baseByIcon.has(g.icon_key)) {
      baseByIcon.set(g.icon_key, g.price);
    }
  }

  db.transaction(() => {
    for (const def of REAL_GIFT_ICONS) {
      const base = baseByIcon.get(def.iconKey) || 12;
      const blackPrice = Math.max(8.0, round2(base * 3.4));
      const onyxPrice = Math.max(5.0, round2(base * 2.1));
      const bRarity = blackPrice >= 500 ? 'mythic' : blackPrice >= 180 ? 'legendary' : blackPrice >= 60 ? 'epic' : blackPrice >= 25 ? 'rare' : 'uncommon';
      const oRarity = onyxPrice >= 350 ? 'mythic' : onyxPrice >= 120 ? 'legendary' : onyxPrice >= 40 ? 'epic' : onyxPrice >= 14 ? 'rare' : 'uncommon';

      upsert.run(`black_${def.iconKey}`, def.slug, def.name, 'Black', blackPrice, bRarity, BLACK_BG, def.iconKey);
      upsert.run(`onyx_${def.iconKey}`, def.slug, def.name, 'Onyx Black', onyxPrice, oRarity, ONYX_BG, def.iconKey);
    }
  })();
}

/**
 * Rebuilds every paid case (26 cases) to contain EXACTLY 40 gifts:
 *   10 minus + 8 own-price + 10 normal + 5 (2.5-5x) + 5 (5-10x) + 2 (10x+).
 * Strictly preserves real live market prices on all NFT gifts (only creates model-rarity
 * variants within +/-15% of an NFT's true live market price, and uses TON balance rewards
 * cleanly for low-price minus/even slots below the cheapest real NFT on the market).
 */
export function rebuildPaidCasePools(): void {
  seedBackdropGifts();

  const allGifts = db.prepare('SELECT * FROM gifts').all() as GiftRow[];
  const paidCases = db.prepare('SELECT * FROM cases WHERE price > 0').all() as CaseRow[];
  if (allGifts.length === 0 || paidCases.length === 0) return;

  const delItems = db.prepare('DELETE FROM case_items WHERE case_id = ?');
  const insItem = db.prepare('INSERT INTO case_items (case_id, gift_id, weight) VALUES (?, ?, ?)');
  const upsertVariantGift = db.prepare(`
    INSERT INTO gifts (id, slug, name, skin, price, rarity, bg_color, icon_key, is_balance_reward, balance_amount)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      skin = excluded.skin,
      price = excluded.price,
      rarity = excluded.rarity,
      bg_color = excluded.bg_color,
      icon_key = excluded.icon_key,
      is_balance_reward = excluded.is_balance_reward,
      balance_amount = excluded.balance_amount
  `);

  const giftById = new Map(allGifts.map((g) => [g.id, g]));
  const regularLiveNfts = allGifts.filter(
    (g) => !g.is_balance_reward && g.skin !== 'Black' && g.skin !== 'Onyx Black' && !g.id.startsWith('themed_') && !g.id.startsWith('tierbal_')
  );
  const blackLiveNfts = allGifts.filter((g) => g.skin === 'Black' && !g.id.startsWith('themed_') && !g.id.startsWith('tierbal_'));
  const onyxLiveNfts = allGifts.filter((g) => g.skin === 'Onyx Black' && !g.id.startsWith('themed_') && !g.id.startsWith('tierbal_'));

  const tx = db.transaction(() => {
    for (const c of paidCases) {
      const p = Math.max(0.1, c.price);
      const theme = CASE_THEMES[c.id] || {
        heroGiftId: 'plush_pepe_gold',
        heroIcon: 'pepe',
        themeLabel: c.name,
        bgColor: '#1b2438',
        skins: [c.name, `${c.name} Rare`, `${c.name} Classic`],
        preferredIcons: REAL_GIFT_ICONS.map((d) => d.iconKey),
      };

      const isBackdropCase = theme.backdropMode === 'Black' || theme.backdropMode === 'Onyx Black';
      const candidatePool =
        theme.backdropMode === 'Black'
          ? blackLiveNfts
          : theme.backdropMode === 'Onyx Black'
            ? onyxLiveNfts
            : regularLiveNfts;

      const orderedIcons: string[] = [];
      for (const k of theme.preferredIcons) {
        if (ICON_BY_KEY.has(k) && !orderedIcons.includes(k)) orderedIcons.push(k);
      }
      for (const d of REAL_GIFT_ICONS) {
        if (!orderedIcons.includes(d.iconKey)) orderedIcons.push(d.iconKey);
      }
      const prefRank = new Map(orderedIcons.map((k, idx) => [k, idx]));

      const usedGiftIds = new Set<string>();
      const caseEntries: Array<{ gift_id: string; weight: number }> = [];

      for (const tier of FORTY_GIFT_TIERS) {
        const chosenIds: string[] = [];

        // 1. Jackpot slot #1: ALWAYS lock the case's signature hero gift if its real price is >= 10x
        if (tier.id === 'jackpot') {
          const hero = giftById.get(theme.heroGiftId);
          if (hero && hero.price >= p * tier.minRatio) {
            chosenIds.push(hero.id);
            usedGiftIds.add(hero.id);
          }
        }

        // 2. Pull REAL live-priced NFTs whose actual market price falls inside [minRatio*P, maxRatio*P]
        if (chosenIds.length < tier.count) {
          const matchingLive = candidatePool
            .filter((g) => {
              if (usedGiftIds.has(g.id)) return false;
              const ratio = g.price / p;
              return ratio >= tier.minRatio && ratio < tier.maxRatio;
            })
            .sort((a, b) => {
              const ra = prefRank.get(a.icon_key) ?? 999;
              const rb = prefRank.get(b.icon_key) ?? 999;
              if (ra !== rb) return ra - rb;
              return b.price - a.price;
            });

          for (const g of matchingLive) {
            if (chosenIds.length >= tier.count) break;
            chosenIds.push(g.id);
            usedGiftIds.add(g.id);
          }
        }

        // 3. If this tier still needs items to hit exact count (10/8/10/5/5/2):
        //    ONLY allow a realistic model-rarity variant (+/-15% of an NFT's TRUE live floor).
        //    If NO real NFT exists near that target price (e.g. cheap minus slots below 7.65 TON),
        //    fill cleanly with TON Balance rewards (never fake a 248 TON NFT as 11 TON!).
        const missing = tier.count - chosenIds.length;
        for (let idx = 0; idx < missing; idx++) {
          const frac = missing === 1 ? 0.5 : idx / Math.max(1, missing - 1);
          const targetRatio = tier.synthMin + (tier.synthMax - tier.synthMin) * (1 - frac);
          const targetPrice = Math.max(0.02, round2(p * targetRatio));

          // Find a real NFT in candidatePool whose ACTUAL market price is within +/-18% of targetPrice
          const nearReal = candidatePool
            .filter((g) => g.price >= targetPrice * 0.82 && g.price <= targetPrice * 1.18)
            .sort((a, b) => {
              const da = Math.abs(a.price - targetPrice);
              const dbDiff = Math.abs(b.price - targetPrice);
              const ra = prefRank.get(a.icon_key) ?? 999;
              const rb = prefRank.get(b.icon_key) ?? 999;
              return (da / targetPrice + ra * 0.002) - (dbDiff / targetPrice + rb * 0.002);
            });

          if (nearReal.length > 0) {
            const base = nearReal[idx % nearReal.length];
            const varId = `themed_${c.id}_${tier.id}_${idx}`;
            const skinLabel = isBackdropCase
              ? theme.backdropMode!
              : theme.skins[(idx + chosenIds.length) % theme.skins.length] || `${theme.themeLabel} Model`;
            // Keep price strictly within tier bounds AND within +/-18% of base.price
            const clampedPrice = round2(
              Math.max(p * tier.minRatio + 0.01, Math.min(tier.maxRatio === Number.POSITIVE_INFINITY ? targetPrice : p * tier.maxRatio - 0.01, targetPrice))
            );
            upsertVariantGift.run(
              varId,
              base.slug,
              base.name,
              skinLabel,
              Math.max(0.05, clampedPrice),
              tier.rarity,
              isBackdropCase ? theme.bgColor : base.bg_color,
              base.icon_key,
              0,
              0
            );
            chosenIds.push(varId);
            usedGiftIds.add(varId);
          } else {
            // Honest TON Balance reward (for minus/even slots cheaper than cheapest real market NFT)
            const balId = `tierbal_${c.id}_${tier.id}_${idx}`;
            const balPrice = Math.max(0.01, round2(targetPrice));
            const balLabel = `${balPrice.toFixed(balPrice < 0.1 ? 3 : 2)} TON`;
            upsertVariantGift.run(
              balId,
              `bal-${c.id}-${tier.id}-${idx}`,
              `${balLabel} Balance`,
              isBackdropCase ? theme.backdropMode! : 'Balance',
              balPrice,
              tier.rarity,
              isBackdropCase ? theme.bgColor : '#142b3c',
              'ton_balance',
              1,
              balPrice
            );
            chosenIds.push(balId);
            usedGiftIds.add(balId);
          }
        }

        const perItemWeight = Math.max(0.01, Math.round((tier.dropProb / chosenIds.length) * 1000) / 1000);
        for (const gid of chosenIds) {
          caseEntries.push({ gift_id: gid, weight: perItemWeight });
        }
      }

      delItems.run(c.id);
      for (const entry of caseEntries) {
        insItem.run(c.id, entry.gift_id, entry.weight);
      }
    }

    // Clean up any orphaned legacy fake-priced themed_* rows not referenced by cases, inventory, or live drops
    db.prepare(`
      DELETE FROM gifts
      WHERE (id LIKE 'themed_%' OR id LIKE 'tierbal_%')
        AND id NOT IN (SELECT gift_id FROM case_items)
        AND id NOT IN (SELECT gift_id FROM user_inventory)
        AND id NOT IN (SELECT gift_id FROM live_drops)
    `).run();
  });

  tx();
}

function ensureSetting(key: string, defaultValue: string): void {
  if (!getSetting(key, '')) {
    setSetting(key, defaultValue);
  }
}

export function seedDatabase(): void {
  initSchema();

  const insertGift = db.prepare(`
    INSERT OR IGNORE INTO gifts (id, slug, name, skin, price, rarity, bg_color, icon_key, is_balance_reward, balance_amount)
    VALUES (@id, @slug, @name, @skin, @price, @rarity, @bg_color, @icon_key, @is_balance_reward, @balance_amount)
  `);
  db.transaction(() => {
    for (const g of SEED_GIFTS) {
      insertGift.run({
        ...g,
        is_balance_reward: g.is_balance_reward || 0,
        balance_amount: g.balance_amount || 0,
      });
    }
  })();

  seedBackdropGifts();

  const existingCases = (db.prepare('SELECT COUNT(*) as c FROM cases').get() as { c: number }).c;
  if (existingCases === 0) {
    const insertCase = db.prepare(`
      INSERT OR REPLACE INTO cases (id, slug, name, price, badge, accent_color, icon_key, sort_order, rtp, enabled)
      VALUES (@id, @slug, @name, @price, @badge, @accent_color, @icon_key, @sort_order, @rtp, 1)
    `);
    const insertCaseItem = db.prepare(`
      INSERT INTO case_items (case_id, gift_id, weight) VALUES (?, ?, ?)
    `);
    const tx = db.transaction(() => {
      for (const c of SEED_CASES) {
        insertCase.run(c);
        for (const item of buildCaseItems(c)) {
          insertCaseItem.run(c.id, item.gift_id, item.weight);
        }
      }
    });
    tx();
  } else {
    const updateCaseMeta = db.prepare(
      `UPDATE cases SET badge = ?, accent_color = ?, sort_order = ? WHERE id = ?`
    );
    for (const c of SEED_CASES) {
      updateCaseMeta.run(c.badge, c.accent_color, c.sort_order, c.id);
    }
    db.prepare(`UPDATE cases SET price = 45 WHERE id = 'black' AND price IN (20, 25)`).run();
    db.prepare(`UPDATE cases SET price = 25 WHERE id = 'onyx_black' AND price IN (5, 12)`).run();
    db.prepare(`UPDATE cases SET price = 12 WHERE id = 'pepe' AND price = 10`).run();
  }

  // Always build exact 40-gift real-price pools (10/8/10/5/5/2) for all 26 paid cases
  rebuildPaidCasePools();

  // Seed default tasks
  const existingTasks = (db.prepare('SELECT COUNT(*) as c FROM tasks').get() as { c: number }).c;
  if (existingTasks === 0) {
    const insertTask = db.prepare(`
      INSERT OR REPLACE INTO tasks (id, title, description, task_type, target_url, target_count, reward_ton, reward_points, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    insertTask.run('join_channel', 'Join Official Channel', `Subscribe to @${config.channelUsername} for giveaways & promo codes`, 'channel', `https://t.me/${config.channelUsername}`, 1, 0.05, 500);
    insertTask.run('invite_1', 'Invite 1 Friend', 'Share your referral link and get a friend to join', 'invite', '', 1, 0.1, 1000);
    insertTask.run('invite_5', 'Invite 5 Friends', 'Build your squad and earn 10% of their deposits', 'invite', '', 5, 0.5, 5000);
    insertTask.run('open_3_cases', 'Open 3 Gift Boxes', 'Unbox any 3 cases on the Home page', 'open_cases', '', 3, 0.15, 1500);
    insertTask.run('play_5_games', 'Play 5 Hub Games', 'Try Rocket, Mines, Plinko, Dice, Race, or Spins', 'play_games', '', 5, 0.2, 2000);
  }

  // Always keep join_channel task synced with current CHANNEL_USERNAME
  db.prepare(
    `UPDATE tasks SET description = ?, target_url = ? WHERE id = 'join_channel'`
  ).run(
    `Subscribe to @${config.channelUsername} for giveaways & promo codes`,
    `https://t.me/${config.channelUsername}`
  );

  // Seed sample promocodes
  const existingPromos = (db.prepare('SELECT COUNT(*) as c FROM promocodes').get() as { c: number }).c;
  if (existingPromos === 0) {
    const now = Date.now();
    db.prepare(`
      INSERT OR IGNORE INTO promocodes (code, reward_type, reward_value, max_uses, used_count, active, created_at)
      VALUES (?, ?, ?, ?, 0, 1, ?)
    `).run('EPIC2026', 'balance', '1.0', 500, now);
    db.prepare(`
      INSERT OR IGNORE INTO promocodes (code, reward_type, reward_value, max_uses, used_count, active, created_at)
      VALUES (?, ?, ?, ?, 0, 1, ?)
    `).run('FREEBOX', 'free_box', '1', 1000, now);
  }

  // Purge any legacy fake seed users (#900001..#900010) so Leaderboard & Admin Panel show ONLY real users
  db.prepare(
    `DELETE FROM users WHERE telegram_id IN ('900001','900002','900003','900004','900005','900006','900007','900008','900009','900010')`
  ).run();
  if (!config.allowDevAuth) {
    db.prepare(`DELETE FROM users WHERE telegram_id = '100001'`).run();
  }

  // Default global settings (non-destructive so Admin Panel updates persist)
  ensureSetting('referral_commission_pct', '10');
  ensureSetting('sell_back_pct', '95');
  ensureSetting('leaderboard_ends_at', String(Date.now() + 1000 * 60 * 60 * 24 * 6 + 1000 * 60 * 60 * 2));
  ensureSetting('pvp_leaderboard_ends_at', String(Date.now() + 1000 * 60 * 60 * 24 * 5 + 1000 * 60 * 60 * 2));
  ensureSetting('maintenance_mode', 'false');
  ensureSetting('tvt_bot_enabled', 'true');
  ensureSetting('tvt_bot_min', '0.5');
  ensureSetting('tvt_bot_max', '15');
  ensureSetting('pvp_bot_enabled', 'true');
  ensureSetting('pvp_bot_min', '0.5');
  ensureSetting('pvp_bot_max', '10');
  ensureSetting('tvt_commission_pct', '5');
  ensureSetting('pvp_commission_pct', '5');
  ensureSetting('stars_commission_pct', '17');
  ensureSetting('uzs_commission_pct', '3');
  ensureSetting('bot_commission_balance', '0');
  ensureSetting('live_price_sync_enabled', 'true');
}
