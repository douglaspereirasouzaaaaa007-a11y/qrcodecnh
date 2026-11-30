import { createHash } from "node:crypto";
import { Zip, ZipDeflate, strToU8 } from "fflate";
import { pool } from "./db";
import { DOCUMENT_TABLES, flattenRecord } from "./document-store";
import { qrSvg } from "./qr-code";

export const BACKUP_FORMAT = "driver-id-manager-backup";
export const MAX_BACKUP_RECORDS = 25_000;
export const MAX_ENTRY_BYTES = 12 * 1024 * 1024;

// Um snapshot consistente, cursor e um arquivo por registro: fotos grandes não
// obrigam a carregar o banco inteiro nem um único JSON gigante na memória.
async function* backupEntries(origin: string) {
  const client = await pool().connect();
  let completed = false;
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    yield { name: "manifest.json", bytes: strToU8(JSON.stringify({
      format: BACKUP_FORMAT, version: 2, created_at: new Date().toISOString(),
    })) };
    yield { name: "LEIA-ME.txt", bytes: strToU8(
      "Backup completo de CNH, RG, CHN e CRLV, com fotos e QR codes SVG.\n" +
      "Importe este ZIP pelo painel. Não altere seus arquivos internos.\n" +
      "Chaves de API e sessões não são exportadas. A restauração é aditiva e atômica.\n",
    ) };
    const checksums: Record<string, string> = {};
    let count = 0;
    const paths = { cnh: "c", rg: "r", chn: "n", crlv: "v" };
    for (const kind of ["cnh", "rg", "chn", "crlv"] as const) {
      await client.query(`DECLARE backup_cursor NO SCROLL CURSOR FOR SELECT * FROM ${DOCUMENT_TABLES[kind]} ORDER BY id`);
      while (true) {
        const result = await client.query("FETCH FORWARD 10 FROM backup_cursor");
        if (!result.rows.length) break;
        for (const row of result.rows) {
          if (++count > MAX_BACKUP_RECORDS) throw new Error("O backup excede 25.000 registros.");
          const record = flattenRecord(row);
          const code = String(record.public_code);
          const name = `records/${kind}/${code}.json`;
          const bytes = strToU8(JSON.stringify(record));
          if (bytes.length > MAX_ENTRY_BYTES) throw new Error("Registro excede 12 MB.");
          checksums[name] = createHash("sha256").update(bytes).digest("hex");
          yield { name, bytes };
          yield { name: `qr-codes/${kind}/${code}.svg`,
            bytes: strToU8(await qrSvg(`${origin}/${paths[kind]}/${code}`)) };
        }
      }
      await client.query("CLOSE backup_cursor");
    }
    yield { name: "complete.json", bytes: strToU8(JSON.stringify({ count, checksums })) };
    await client.query("COMMIT");
    completed = true;
  } finally {
    if (!completed) await client.query("ROLLBACK").catch(() => {});
    client.release();
  }
}

export function streamBackup(origin: string): ReadableStream<Uint8Array> {
  const entries = backupEntries(origin);
  let zip: Zip;
  let totalBytes = 0;
  return new ReadableStream<Uint8Array>({
    start(controller) {
      zip = new Zip((error, chunk, final) => {
        if (error) { controller.error(error); return; }
        totalBytes += chunk.length;
        // ZIP32 deliberado: o importador também recusa ZIP64/multivolume.
        if (totalBytes > 2 * 1024 ** 3) throw new Error("O ZIP excede 2 GB.");
        if (chunk.length) controller.enqueue(chunk);
        if (final) controller.close();
      });
    },
    async pull(controller) {
      try {
        const next = await entries.next();
        if (next.done) { zip.end(); return; }
        const file = new ZipDeflate(next.value.name, { level: 1 });
        zip.add(file);
        file.push(next.value.bytes, true);
      } catch (error) {
        zip.terminate();
        await entries.return(undefined);
        controller.error(error);
      }
    },
    async cancel() {
      zip.terminate();
      await entries.return(undefined);
    },
  });
}
