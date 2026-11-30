import crypto from "node:crypto";
import { pool, importBackupRecords, type BackupRecords } from "./db";

export async function createBackupImport(ownerId: string) {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM owners WHERE id = $1 FOR UPDATE", [ownerId]);
    await client.query("DELETE FROM backup_imports WHERE expires_at < now()");
    const active = await client.query("SELECT count(*)::int AS n FROM backup_imports WHERE owner_id = $1", [ownerId]);
    if (active.rows[0].n >= 3) throw new Error("Já existem importações em andamento. Aguarde ou cancele uma delas.");
    const id = crypto.randomUUID();
    await client.query("INSERT INTO backup_imports (id, owner_id) VALUES ($1, $2)", [id, ownerId]);
    await client.query("COMMIT");
    return id;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

export async function stageBackupChunk(ownerId: string, id: string, sequence: number, records: BackupRecords) {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const job = await client.query(
      "SELECT id FROM backup_imports WHERE id = $1 AND owner_id = $2 AND expires_at > now() FOR UPDATE",
      [id, ownerId],
    );
    if (!job.rows.length) throw new Error("Importação expirada ou não encontrada.");
    if (!Number.isInteger(sequence) || sequence < 0 || sequence >= 25_000) throw new Error("Parte inválida.");
    const result = await client.query(
      `INSERT INTO backup_import_chunks (import_id, sequence, records) VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (import_id, sequence) DO UPDATE SET records = EXCLUDED.records
       WHERE backup_import_chunks.records = EXCLUDED.records RETURNING sequence`,
      [id, sequence, JSON.stringify(records)],
    );
    if (!result.rows.length) throw new Error("Parte duplicada com conteúdo diferente.");
    await client.query("UPDATE backup_imports SET expires_at = now() + interval '2 hours' WHERE id = $1", [id]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

export async function commitBackupImport(ownerId: string, id: string, parts: number, count: number) {
  if (!Number.isInteger(parts) || parts < 0 || parts > 25_000 ||
      !Number.isInteger(count) || count < 0 || count > 25_000) throw new Error("Contagem inválida.");
  return importBackupRecords(async function* (client) {
    const job = await client.query(
      "SELECT id FROM backup_imports WHERE id = $1 AND owner_id = $2 AND expires_at > now() FOR UPDATE", [id, ownerId],
    );
    if (!job.rows.length) throw new Error("Importação expirada ou não encontrada.");
    const summary = await client.query(
      "SELECT count(*)::int AS n, min(sequence) AS lo, max(sequence) AS hi FROM backup_import_chunks WHERE import_id = $1", [id],
    );
    const { n, lo, hi } = summary.rows[0];
    if (n !== parts || (parts > 0 && (lo !== 0 || hi !== parts - 1))) throw new Error("Backup incompleto: faltam partes.");
    let actualCount = 0;
    for (let sequence = 0; sequence < parts; sequence++) {
      const result = await client.query("SELECT records FROM backup_import_chunks WHERE import_id = $1 AND sequence = $2", [id, sequence]);
      const records = result.rows[0].records as BackupRecords;
      actualCount += Object.values(records).reduce((sum, rows) => sum + rows.length, 0);
      if (actualCount > count) throw new Error("Contagem de registros divergente.");
      yield records;
    }
    if (actualCount !== count) throw new Error("Backup incompleto: contagem de registros divergente.");
    await client.query("DELETE FROM backup_imports WHERE id = $1", [id]);
  });
}

export async function cancelBackupImport(ownerId: string, id: string) {
  await pool().query("DELETE FROM backup_imports WHERE id = $1 AND owner_id = $2", [id, ownerId]);
}
