import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { Pool } from 'pg';
import type Database from 'better-sqlite3';
import { config } from '../config.js';

let pool: Pool | null = null;
let dbRef: Database.Database | null = null;
let backupTimer: NodeJS.Timeout | null = null;
let backingUp = false;

let status = {
  configured: false,
  lastRestoreAt: 0,
  lastBackupAt: 0,
  lastSizeKb: 0,
  lastError: '',
};

function getPool(): Pool | null {
  const url = (process.env.DATABASE_URL || '').trim();
  if (!url) {
    status.configured = false;
    return null;
  }
  status.configured = true;
  if (!pool) {
    const isLocal = /localhost|127\.0\.0\.1/.test(url);
    pool = new Pool({
      connectionString: url,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
      max: 2,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
  }
  return pool;
}

async function ensureSnapshotTable(p: Pool): Promise<void> {
  await p.query(`
    CREATE TABLE IF NOT EXISTS epic_sqlite_snapshots (
      id INTEGER PRIMARY KEY,
      payload BYTEA NOT NULL,
      updated_at BIGINT NOT NULL
    )
  `);
}

/**
 * Restores the latest compressed SQLite database snapshot from PostgreSQL
 * BEFORE better-sqlite3 opens the file, so balances, gifts, users, and settings
 * survive Render Free restarts and redeploys permanently.
 */
export async function restoreSqliteFromCloud(): Promise<boolean> {
  const p = getPool();
  if (!p) return false;

  try {
    await ensureSnapshotTable(p);
    const res = await p.query('SELECT payload, updated_at FROM epic_sqlite_snapshots WHERE id = 1');
    if (res.rows.length === 0 || !res.rows[0].payload) {
      console.log('[CloudDB] PostgreSQL connected — no existing snapshot yet (will create on first backup).');
      return false;
    }

    const compressed: Buffer = res.rows[0].payload;
    const rawDb = zlib.gunzipSync(compressed);
    const dir = path.dirname(config.sqlitePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    // Remove any stale WAL/SHM sidecars before restoring clean snapshot
    for (const suffix of ['-wal', '-shm']) {
      const sidecar = `${config.sqlitePath}${suffix}`;
      if (fs.existsSync(sidecar)) fs.unlinkSync(sidecar);
    }

    fs.writeFileSync(config.sqlitePath, rawDb);
    status.lastRestoreAt = Date.now();
    status.lastSizeKb = Math.round(compressed.length / 1024);
    status.lastError = '';
    console.log(
      `[CloudDB] Restored persistent database from PostgreSQL (${status.lastSizeKb} KB gzipped, saved at ${new Date(
        Number(res.rows[0].updated_at)
      ).toISOString()})`
    );
    return true;
  } catch (err: any) {
    status.lastError = err?.message || 'Restore failed';
    console.error('[CloudDB] Failed to restore from PostgreSQL:', status.lastError);
    return false;
  }
}

export async function flushCloudBackup(): Promise<{ ok: boolean; sizeKb?: number; error?: string }> {
  const p = getPool();
  if (!p || !dbRef) {
    return { ok: false, error: 'DATABASE_URL sozlanmagan' };
  }
  if (backingUp) {
    return { ok: true, sizeKb: status.lastSizeKb };
  }
  backingUp = true;
  const tmpFile = `${config.sqlitePath}.cloudbak`;
  try {
    await ensureSnapshotTable(p);
    await dbRef.backup(tmpFile);
    const raw = fs.readFileSync(tmpFile);
    const gz = zlib.gzipSync(raw, { level: 6 });
    const now = Date.now();
    await p.query(
      `
      INSERT INTO epic_sqlite_snapshots (id, payload, updated_at)
      VALUES (1, $1, $2)
      ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at
    `,
      [gz, now]
    );
    status.lastBackupAt = now;
    status.lastSizeKb = Math.round(gz.length / 1024);
    status.lastError = '';
    return { ok: true, sizeKb: status.lastSizeKb };
  } catch (err: any) {
    status.lastError = err?.message || 'Backup failed';
    console.error('[CloudDB] Backup failed:', status.lastError);
    return { ok: false, error: status.lastError };
  } finally {
    backingUp = false;
    if (fs.existsSync(tmpFile)) {
      try {
        fs.unlinkSync(tmpFile);
      } catch {
        // ignore
      }
    }
  }
}

export function startCloudBackupLoop(db: Database.Database): void {
  dbRef = db;
  if (!getPool()) return;

  // Initial backup shortly after boot
  setTimeout(() => {
    void flushCloudBackup();
  }, 8000);

  if (backupTimer) clearInterval(backupTimer);
  // Sync snapshot every 20 seconds so Render Free restarts never lose balances or gifts
  backupTimer = setInterval(() => {
    void flushCloudBackup();
  }, 20000);
}

export function getCloudDbStatus() {
  getPool();
  return { ...status };
}
