import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config.js';
import { db, adjustUserBalance, getSetting, getUserById, roundTon } from '../db/database.js';

export interface PendingDeposit {
  id: string;
  userId: number;
  amount: number;
  memo: string;
  walletAddress: string;
  amountNano: string;
  status: string;
}

/**
 * Create a TON deposit intent with a unique memo comment for TonConnect transfer.
 */
export function createTonDepositIntent(userId: number, amount: number, userWallet = ''): PendingDeposit {
  const safeAmount = roundTon(Math.max(0.05, Math.min(10000, amount)));
  const id = uuidv4();
  const shortRand = crypto.randomBytes(4).toString('hex').toUpperCase();
  const memo = `EG-${userId}-${shortRand}`;
  const now = Date.now();

  db.prepare(`
    INSERT INTO deposits (id, user_id, amount, currency, memo, wallet_address, status, created_at)
    VALUES (?, ?, ?, 'TON', ?, ?, 'pending', ?)
  `).run(id, userId, safeAmount, memo, userWallet, now);

  if (userWallet) {
    db.prepare('UPDATE users SET ton_wallet = ? WHERE id = ?').run(userWallet, userId);
  }

  return {
    id,
    userId,
    amount: safeAmount,
    memo,
    walletAddress: config.tonWalletAddress,
    amountNano: String(Math.round(safeAmount * 1e9)),
    status: 'pending',
  };
}

/**
 * Credit a confirmed deposit and distribute referral commission.
 */
export function finalizeDeposit(depositId: string, txHash = ''): { deposit: any; user: any } {
  const tx = db.transaction(() => {
    const dep = db.prepare('SELECT * FROM deposits WHERE id = ?').get(depositId) as any;
    if (!dep) throw new Error('Deposit not found');
    if (dep.status === 'confirmed') {
      return { deposit: dep, user: getUserById(dep.user_id) };
    }

    db.prepare('UPDATE deposits SET status = ?, tx_hash = ?, confirmed_at = ? WHERE id = ?').run(
      'confirmed',
      txHash || `tx_${depositId.slice(0, 12)}`,
      Date.now(),
      depositId
    );

    const pointsEarned = Math.round(dep.amount * 100);
    const updatedUser = adjustUserBalance(dep.user_id, dep.amount, pointsEarned, 0);

    // Referral commission
    if (updatedUser.referred_by) {
      const pct = parseFloat(getSetting('referral_commission_pct', '10')) || 10;
      const bonus = roundTon((dep.amount * pct) / 100);
      if (bonus > 0) {
        db.prepare('UPDATE users SET balance = balance + ?, referral_earnings = referral_earnings + ? WHERE id = ?').run(
          bonus,
          bonus,
          updatedUser.referred_by
        );
      }
    }

    return {
      deposit: db.prepare('SELECT * FROM deposits WHERE id = ?').get(depositId),
      user: updatedUser,
    };
  });

  return tx();
}

/**
 * Verify a TON transaction on-chain via TonCenter API v2 using the unique memo comment.
 * Returns verified deposit if found on-chain, otherwise null.
 */
export async function verifyDepositOnChain(depositId: string): Promise<{ verified: boolean; txHash?: string; error?: string }> {
  const dep = db.prepare('SELECT * FROM deposits WHERE id = ?').get(depositId) as any;
  if (!dep) return { verified: false, error: 'Deposit not found' };
  if (dep.status === 'confirmed') return { verified: true, txHash: dep.tx_hash };

  if (!config.toncenterApiKey) {
    return {
      verified: false,
      error: 'TONCENTER_API_KEY not configured (use sandbox/test confirm in dev mode or set TONCENTER_API_KEY in .env)',
    };
  }

  try {
    const url = `${config.toncenterBaseUrl}/getTransactions?address=${encodeURIComponent(
      config.tonWalletAddress
    )}&limit=25`;
    const resp = await fetch(url, {
      headers: {
        'X-API-Key': config.toncenterApiKey,
      },
    });
    if (!resp.ok) {
      return { verified: false, error: `TonCenter HTTP ${resp.status}` };
    }
    const data = (await resp.json()) as any;
    const txs = data?.result || [];
    const expectedNano = Math.round(dep.amount * 1e9 * 0.99);

    for (const item of txs) {
      const inMsg = item?.in_msg;
      if (!inMsg) continue;
      const msgComment = String(inMsg.message || '').trim();
      const valueNano = parseInt(String(inMsg.value || '0'), 10);
      const txHash = item?.transaction_id?.hash || '';

      if (msgComment === dep.memo && valueNano >= expectedNano) {
        finalizeDeposit(depositId, txHash);
        return { verified: true, txHash };
      }
    }
    return { verified: false, error: 'Transaction not yet confirmed on TON blockchain' };
  } catch (err: any) {
    return { verified: false, error: err?.message || 'TonCenter request failed' };
  }
}
