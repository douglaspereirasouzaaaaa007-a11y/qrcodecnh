/**
 * PostgreSQL data store — persists permanently regardless of restarts or
 * container replacements. Uses the Replit-managed DATABASE_URL.
 */
import pg from "pg";
import type { CnhFieldKey } from "./cnh-fields";

const { Pool } = pg;

// Singleton pool — reused across all server function calls
let _pool: pg.Pool | null = null;
export function pool(): pg.Pool {
  if (!_pool) {
    _pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 10_000,
      statement_timeout: 120_000,
      idle_in_transaction_session_timeout: 300_000,
      max: 10,
    });
  }
  return _pool;
}

// ─── Types ────────────────────────────────────────────────────────────────────

export type Owner = {
  id: string;
  email: string;
  password_hash: string;
  created_at: string;
};

export type Session = {
  owner_id: string;
  expires_at: string; // ISO
};

export type CnhRecord = {
  id: string;
  public_code: string;
  foto_url: string | null;
  origem: string;
  created_at: string;
  updated_at: string;
} & Record<CnhFieldKey, string>;

export type ApiKey = {
  id: string;
  name: string;
  key_hash: string;
  key_prefix: string;
  revoked: boolean;
  last_used_at: string | null;
  created_at: string;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Map a DB row from cnh_records → flat CnhRecord (merges JSONB fields). */
function rowToRecord(row: Record<string, unknown>): CnhRecord {
  const { fields, ...rest } = row;
  return { ...rest, ...((fields as object) ?? {}) } as CnhRecord;
}

// ─── Owner ────────────────────────────────────────────────────────────────────

export async function getOwner(): Promise<Owner | null> {
  const res = await pool().query<Owner>("SELECT * FROM owners LIMIT 1");
  return res.rows[0] ?? null;
}

export async function createOwner(owner: Owner): Promise<void> {
  await pool().query(
    "INSERT INTO owners (id, email, password_hash, created_at) VALUES ($1, $2, $3, $4)",
    [owner.id, owner.email, owner.password_hash, owner.created_at],
  );
}

export type BackupRecords = {
  cnh: CnhRecord[];
  rg: RgRecord[];
  chn: ChnRecord[];
  crlv: CrlvRecord[];
};

export async function getAllRecordsForBackup(): Promise<BackupRecords> {
  const [cnh, rg, chn, crlv] = await Promise.all([
    listRecordsDB(),
    listRgRecords(),
    listChnRecords(),
    listCrlvRecords(),
  ]);
  return { cnh, rg, chn, crlv };
}

/**
 * Importa um backup de forma atômica. Registros já existentes com o mesmo ID e
 * código público são ignorados; colisões parciais abortam toda a transação.
 */
export async function importBackupRecords(source: BackupRecords | ((client: pg.PoolClient) => AsyncIterable<BackupRecords>)): Promise<{
  imported: number;
  skipped: number;
}> {
  const client = await pool().connect();
  let imported = 0;
  let skipped = 0;

  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(742501)");
    const batches = typeof source === "function" ? source(client) : [source];
    for await (const records of batches) {
    for (const record of records.cnh) {
      const existing = await client.query(
        "SELECT id, public_code FROM cnh_records WHERE id = $1 OR public_code = $2",
        [record.id, record.public_code],
      );
      if (existing.rows.length) {
        if (existing.rows.length === 1 &&
            existing.rows[0].id === record.id &&
            existing.rows[0].public_code === record.public_code) {
          skipped++;
          continue;
        }
        throw new Error("Conflito de código ou ID na coleção CNH.");
      }
      const { id, public_code, foto_url, origem, created_at, updated_at, ...fields } = record;
      await client.query(
        `INSERT INTO cnh_records (id, public_code, foto_url, origem, fields, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)`,
        [id, public_code, foto_url, origem, JSON.stringify(fields), created_at, updated_at],
      );
      imported++;
    }

    for (const record of records.rg) {
      const existing = await client.query(
        "SELECT id, public_code FROM rg_records WHERE id = $1 OR public_code = $2",
        [record.id, record.public_code],
      );
      if (existing.rows.length) {
        if (existing.rows.length === 1 &&
            existing.rows[0].id === record.id &&
            existing.rows[0].public_code === record.public_code) {
          skipped++;
          continue;
        }
        throw new Error("Conflito de código ou ID na coleção RG.");
      }
      const { id, public_code, digital_1_url, digital_2_url, origem, hash, created_at, updated_at, ...fields } = record;
      await client.query(
        `INSERT INTO rg_records (id, public_code, digital_1_url, digital_2_url, origem, fields, hash, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9)`,
        [id, public_code, digital_1_url, digital_2_url, origem, JSON.stringify(fields), hash, created_at, updated_at],
      );
      imported++;
    }

    for (const record of records.chn) {
      const existing = await client.query(
        "SELECT id, public_code FROM chn_records WHERE id = $1 OR public_code = $2",
        [record.id, record.public_code],
      );
      if (existing.rows.length) {
        if (existing.rows.length === 1 &&
            existing.rows[0].id === record.id &&
            existing.rows[0].public_code === record.public_code) {
          skipped++;
          continue;
        }
        throw new Error("Conflito de código ou ID na coleção CHN.");
      }
      const { id, public_code, foto_url, origem, hash, created_at, updated_at, ...fields } = record;
      await client.query(
        `INSERT INTO chn_records (id, public_code, foto_url, origem, fields, hash, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)`,
        [id, public_code, foto_url, origem, JSON.stringify(fields), hash, created_at, updated_at],
      );
      imported++;
    }

    for (const record of records.crlv) {
      const existing = await client.query(
        "SELECT id, public_code FROM crlv_records WHERE id = $1 OR public_code = $2",
        [record.id, record.public_code],
      );
      if (existing.rows.length) {
        if (existing.rows.length === 1 &&
            existing.rows[0].id === record.id &&
            existing.rows[0].public_code === record.public_code) {
          skipped++;
          continue;
        }
        throw new Error("Conflito de código ou ID na coleção CRLV.");
      }
      const { id, public_code, origem, hash, created_at, updated_at, ...fields } = record;
      await client.query(
        `INSERT INTO crlv_records (id, public_code, origem, fields, hash, created_at, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7)`,
        [id, public_code, origem, JSON.stringify(fields), hash, created_at, updated_at],
      );
      imported++;
    }

    }
    await client.query("COMMIT");
    return { imported, skipped };
  } catch (error) {
    await client.query("ROLLBACK");
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      throw new Error("Conflito de código ou ID durante a importação.");
    }
    throw error;
  } finally {
    client.release();
  }
}

// ─── Sessions ─────────────────────────────────────────────────────────────────

export async function getSession(id: string): Promise<Session | null> {
  const res = await pool().query<{ owner_id: string; expires_at: Date }>(
    "SELECT owner_id, expires_at FROM sessions WHERE id = $1",
    [id],
  );
  if (!res.rows[0]) return null;
  return {
    owner_id: res.rows[0].owner_id,
    expires_at: res.rows[0].expires_at.toISOString(),
  };
}

export async function createSession(id: string, session: Session): Promise<void> {
  await pool().query(
    "INSERT INTO sessions (id, owner_id, expires_at) VALUES ($1, $2, $3)",
    [id, session.owner_id, session.expires_at],
  );
}

export async function deleteSession(id: string): Promise<void> {
  await pool().query("DELETE FROM sessions WHERE id = $1", [id]);
}

export async function pruneSessionsDB(): Promise<void> {
  await pool().query("DELETE FROM sessions WHERE expires_at < NOW()");
}

// ─── CNH Records ──────────────────────────────────────────────────────────────

export async function listRecordsDB(): Promise<CnhRecord[]> {
  const res = await pool().query(
    "SELECT * FROM cnh_records ORDER BY created_at DESC",
  );
  return res.rows.map(rowToRecord);
}

export async function getRecordByCode(code: string): Promise<CnhRecord | null> {
  const res = await pool().query(
    "SELECT * FROM cnh_records WHERE public_code = $1",
    [code],
  );
  return res.rows[0] ? rowToRecord(res.rows[0]) : null;
}

export async function getRecordById(id: string): Promise<CnhRecord | null> {
  const res = await pool().query(
    "SELECT * FROM cnh_records WHERE id = $1",
    [id],
  );
  return res.rows[0] ? rowToRecord(res.rows[0]) : null;
}

export async function insertRecord(record: CnhRecord): Promise<void> {
  const { id, public_code, foto_url, origem, created_at, updated_at, ...fields } = record;
  await pool().query(
    `INSERT INTO cnh_records (id, public_code, foto_url, origem, fields, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)`,
    [id, public_code, foto_url, origem, JSON.stringify(fields), created_at, updated_at],
  );
}

export async function updateRecord(
  id: string,
  patch: Partial<CnhRecord> & { updated_at: string },
): Promise<CnhRecord | null> {
  const { updated_at, foto_url, ...fields } = patch;
  // Merge JSONB fields and update scalar columns
  const res = await pool().query(
    `UPDATE cnh_records
     SET foto_url   = $2,
         fields     = fields || $3::jsonb,
         updated_at = $4
     WHERE id = $1
     RETURNING *`,
    [id, foto_url ?? null, JSON.stringify(fields), updated_at],
  );
  return res.rows[0] ? rowToRecord(res.rows[0]) : null;
}

export async function deleteRecordDB(id: string): Promise<void> {
  await pool().query("DELETE FROM cnh_records WHERE id = $1", [id]);
}

// ─── API Keys ─────────────────────────────────────────────────────────────────

export async function listApiKeysDB(): Promise<ApiKey[]> {
  const res = await pool().query<ApiKey>(
    "SELECT * FROM api_keys ORDER BY created_at DESC",
  );
  return res.rows.map((r) => ({
    ...r,
    revoked: Boolean(r.revoked),
    last_used_at: r.last_used_at
      ? new Date(r.last_used_at as unknown as string).toISOString()
      : null,
    created_at: new Date(r.created_at).toISOString(),
  }));
}

export async function getApiKeyByHash(hash: string): Promise<ApiKey | null> {
  const res = await pool().query<ApiKey>(
    "SELECT * FROM api_keys WHERE key_hash = $1",
    [hash],
  );
  if (!res.rows[0]) return null;
  const r = res.rows[0];
  return {
    ...r,
    revoked: Boolean(r.revoked),
    last_used_at: r.last_used_at
      ? new Date(r.last_used_at as unknown as string).toISOString()
      : null,
    created_at: new Date(r.created_at).toISOString(),
  };
}

export async function insertApiKey(key: ApiKey): Promise<void> {
  await pool().query(
    `INSERT INTO api_keys (id, name, key_hash, key_prefix, revoked, last_used_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      key.id,
      key.name,
      key.key_hash,
      key.key_prefix,
      key.revoked,
      key.last_used_at,
      key.created_at,
    ],
  );
}

export async function updateApiKeyLastUsed(id: string): Promise<void> {
  await pool().query(
    "UPDATE api_keys SET last_used_at = NOW() WHERE id = $1",
    [id],
  );
}

export async function setApiKeyRevokedDB(id: string, revoked: boolean): Promise<void> {
  await pool().query(
    "UPDATE api_keys SET revoked = $2 WHERE id = $1",
    [id, revoked],
  );
}

export async function deleteApiKeyDB(id: string): Promise<void> {
  await pool().query("DELETE FROM api_keys WHERE id = $1", [id]);
}

// ─── RG Records ───────────────────────────────────────────────────────────────

import type { RgRecord } from "./rg-fields";
import type { ChnRecord } from "./chn-fields";
import type { CrlvRecord } from "./crlv-fields";

function rowToRg(row: Record<string, unknown>): RgRecord {
  const { fields, ...rest } = row;
  return { ...rest, ...((fields as object) ?? {}) } as RgRecord;
}

export async function listRgRecords(): Promise<RgRecord[]> {
  const res = await pool().query("SELECT * FROM rg_records ORDER BY created_at DESC");
  return res.rows.map(rowToRg);
}

export async function getRgByCode(code: string): Promise<RgRecord | null> {
  const res = await pool().query("SELECT * FROM rg_records WHERE public_code = $1", [code]);
  return res.rows[0] ? rowToRg(res.rows[0]) : null;
}

export async function getRgById(id: string): Promise<RgRecord | null> {
  const res = await pool().query("SELECT * FROM rg_records WHERE id = $1", [id]);
  return res.rows[0] ? rowToRg(res.rows[0]) : null;
}

export async function insertRg(record: RgRecord): Promise<void> {
  const { id, public_code, digital_1_url, digital_2_url, origem, hash, created_at, updated_at, ...fields } = record;
  await pool().query(
    `INSERT INTO rg_records (id, public_code, digital_1_url, digital_2_url, origem, fields, hash, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9)`,
    [id, public_code, digital_1_url, digital_2_url, origem, JSON.stringify(fields), hash, created_at, updated_at],
  );
}

export async function updateRg(id: string, patch: Partial<RgRecord> & { updated_at: string }): Promise<RgRecord | null> {
  const { updated_at, digital_1_url, digital_2_url, hash, ...fields } = patch;
  const res = await pool().query(
    `UPDATE rg_records SET digital_1_url=$2, digital_2_url=$3, fields=fields||$4::jsonb, hash=$5, updated_at=$6 WHERE id=$1 RETURNING *`,
    [id, digital_1_url ?? null, digital_2_url ?? null, JSON.stringify(fields), hash ?? null, updated_at],
  );
  return res.rows[0] ? rowToRg(res.rows[0]) : null;
}

export async function deleteRg(id: string): Promise<void> {
  await pool().query("DELETE FROM rg_records WHERE id = $1", [id]);
}

// ─── CHN Records ──────────────────────────────────────────────────────────────

function rowToChn(row: Record<string, unknown>): ChnRecord {
  const { fields, ...rest } = row;
  return { ...rest, ...((fields as object) ?? {}) } as ChnRecord;
}

export async function listChnRecords(): Promise<ChnRecord[]> {
  const res = await pool().query("SELECT * FROM chn_records ORDER BY created_at DESC");
  return res.rows.map(rowToChn);
}

export async function getChnByCode(code: string): Promise<ChnRecord | null> {
  const res = await pool().query("SELECT * FROM chn_records WHERE public_code = $1", [code]);
  return res.rows[0] ? rowToChn(res.rows[0]) : null;
}

export async function getChnById(id: string): Promise<ChnRecord | null> {
  const res = await pool().query("SELECT * FROM chn_records WHERE id = $1", [id]);
  return res.rows[0] ? rowToChn(res.rows[0]) : null;
}

export async function insertChn(record: ChnRecord): Promise<void> {
  const { id, public_code, foto_url, origem, hash, created_at, updated_at, ...fields } = record;
  await pool().query(
    `INSERT INTO chn_records (id, public_code, foto_url, origem, fields, hash, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)`,
    [id, public_code, foto_url, origem, JSON.stringify(fields), hash, created_at, updated_at],
  );
}

export async function updateChn(id: string, patch: Partial<ChnRecord> & { updated_at: string }): Promise<ChnRecord | null> {
  const { updated_at, foto_url, hash, ...fields } = patch;
  const res = await pool().query(
    `UPDATE chn_records SET foto_url=$2, fields=fields||$3::jsonb, hash=$4, updated_at=$5 WHERE id=$1 RETURNING *`,
    [id, foto_url ?? null, JSON.stringify(fields), hash ?? null, updated_at],
  );
  return res.rows[0] ? rowToChn(res.rows[0]) : null;
}

export async function deleteChn(id: string): Promise<void> {
  await pool().query("DELETE FROM chn_records WHERE id = $1", [id]);
}

// ─── CRLV Records ─────────────────────────────────────────────────────────────

function rowToCrlv(row: Record<string, unknown>): CrlvRecord {
  const { fields, ...rest } = row;
  return { ...rest, ...((fields as object) ?? {}) } as CrlvRecord;
}

export async function listCrlvRecords(): Promise<CrlvRecord[]> {
  const res = await pool().query("SELECT * FROM crlv_records ORDER BY created_at DESC");
  return res.rows.map(rowToCrlv);
}

export async function getCrlvByCode(code: string): Promise<CrlvRecord | null> {
  const res = await pool().query("SELECT * FROM crlv_records WHERE public_code = $1", [code]);
  return res.rows[0] ? rowToCrlv(res.rows[0]) : null;
}

export async function getCrlvById(id: string): Promise<CrlvRecord | null> {
  const res = await pool().query("SELECT * FROM crlv_records WHERE id = $1", [id]);
  return res.rows[0] ? rowToCrlv(res.rows[0]) : null;
}

export async function insertCrlv(record: CrlvRecord): Promise<void> {
  const { id, public_code, origem, hash, created_at, updated_at, ...fields } = record;
  await pool().query(
    `INSERT INTO crlv_records (id, public_code, origem, fields, hash, created_at, updated_at)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7)`,
    [id, public_code, origem, JSON.stringify(fields), hash, created_at, updated_at],
  );
}

export async function updateCrlv(id: string, patch: Partial<CrlvRecord> & { updated_at: string }): Promise<CrlvRecord | null> {
  const { updated_at, hash, ...fields } = patch;
  const res = await pool().query(
    `UPDATE crlv_records SET fields=fields||$2::jsonb, hash=$3, updated_at=$4 WHERE id=$1 RETURNING *`,
    [id, JSON.stringify(fields), hash ?? null, updated_at],
  );
  return res.rows[0] ? rowToCrlv(res.rows[0]) : null;
}

export async function deleteCrlv(id: string): Promise<void> {
  await pool().query("DELETE FROM crlv_records WHERE id = $1", [id]);
}
