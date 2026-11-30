import { Unzip, UnzipInflate } from "fflate";

const MB = 1024 * 1024;
const MAX_FILES = 50_010;
const decoder = new TextDecoder("utf-8", { fatal: true });
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(bytes: Uint8Array) {
  let crc = -1;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ -1) >>> 0;
}

type Entry = { size: number; crc: number };
type Collections = Record<"cnh" | "rg" | "chn" | "crlv", Record<string, unknown>[]>;
const emptyRecords = (): Collections => ({ cnh: [], rg: [], chn: [], crlv: [] });

// Inspeciona só o diretório do ZIP antes de descompactar. Não carrega o arquivo
// inteiro e não confia nos tamanhos anunciados durante a extração.
export async function inspectBackupZip(file: Blob): Promise<Map<string, Entry>> {
  if (file.size < 22 || file.size > 2 * 1024 ** 3) throw new Error("Selecione um ZIP válido de até 2 GB.");
  const start = Math.max(0, file.size - 65_557);
  const tail = new Uint8Array(await file.slice(start).arrayBuffer());
  const view = new DataView(tail.buffer);
  let end = -1;
  for (let p = tail.length - 22; p >= 0; p--) {
    if (view.getUint32(p, true) === 0x06054b50 &&
        p + 22 + view.getUint16(p + 20, true) === tail.length) { end = p; break; }
  }
  if (end < 0) throw new Error("ZIP incompleto ou inválido.");
  const count = view.getUint16(end + 10, true);
  const size = view.getUint32(end + 12, true);
  const offset = view.getUint32(end + 16, true);
  if (view.getUint16(end + 4, true) || view.getUint16(end + 6, true) ||
      view.getUint16(end + 8, true) !== count || count < 1 || count > MAX_FILES ||
      size > 12 * MB || offset + size !== start + end) {
    throw new Error("ZIP multivolume, ZIP64 ou estrutura incompatível.");
  }
  const directory = new Uint8Array(await file.slice(offset, offset + size).arrayBuffer());
  const dv = new DataView(directory.buffer);
  const entries = new Map<string, Entry>();
  let p = 0;
  let expanded = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > directory.length || dv.getUint32(p, true) !== 0x02014b50) throw new Error("Diretório ZIP inválido.");
    const nameLength = dv.getUint16(p + 28, true);
    const next = p + 46 + nameLength + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    if (next > directory.length) throw new Error("Diretório ZIP truncado.");
    const name = decoder.decode(directory.subarray(p + 46, p + 46 + nameLength));
    const uncompressed = dv.getUint32(p + 24, true);
    const allowed = /^(?:records|qr-codes)\/(?:cnh|rg|chn|crlv)\/[a-f0-9]{12}\.(?:json|svg)$/i.test(name) ||
      /^(?:manifest\.json|complete\.json|backup\.json|LEIA-ME\.txt|qr-codes\/(?:(?:cnh|rg|chn|crlv)\/)?)$/.test(name);
    const limit = name === "backup.json" ? 256 * MB : 12 * MB;
    if (!allowed || entries.has(name) || uncompressed > limit ||
        (dv.getUint16(p + 8, true) & 1) ||
        ![0, 8].includes(dv.getUint16(p + 10, true)) ||
        dv.getUint32(p + 42, true) >= offset) throw new Error("ZIP contém arquivo inválido, duplicado ou grande demais.");
    expanded += uncompressed;
    if (expanded > 4 * 1024 ** 3) throw new Error("Conteúdo descompactado excede 4 GB.");
    entries.set(name, { size: uncompressed, crc: dv.getUint32(p + 16, true) });
    p = next;
  }
  if (p !== directory.length) throw new Error("Diretório ZIP inválido.");
  const legacy = entries.has("backup.json");
  if (legacy ? entries.has("manifest.json") : !entries.has("manifest.json") || !entries.has("complete.json")) {
    throw new Error("ZIP não é um backup completo deste painel.");
  }
  return entries;
}

async function sha256(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function restoreBackup(file: Blob, progress: (message: string) => void) {
  const entries = await inspectBackupZip(file);
  async function api(body: unknown) {
    const response = await fetch("/api/owner/backup", {
      method: "POST", credentials: "same-origin",
      headers: { "content-type": "application/json" }, body: JSON.stringify(body),
      signal: AbortSignal.timeout(180_000),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) throw new Error(result?.error ?? "Falha de conexão na importação. Nenhum documento foi alterado.");
    return result;
  }
  const { id } = await api({ action: "start" });
  let sequence = 0;
  let count = 0;
  let batch = emptyRecords();
  let batchBytes = 0;
  let committed = false;
  const actualHashes: Record<string, string> = {};
  let manifest: { format?: string; version?: number } | undefined;
  let complete: { count?: number; checksums?: Record<string, string> } | undefined;
  const seen = new Set<string>();
  const queue: { name: string; bytes: Uint8Array }[] = [];
  let failure: Error | undefined;
  async function flush() {
    if (!Object.values(batch).some((rows) => rows.length)) return;
    await api({ action: "chunk", id, sequence, records: batch });
    sequence++;
    batch = emptyRecords();
    batchBytes = 0;
    progress(`${count} registro(s) conferido(s) e enviado(s)…`);
  }
  async function add(kind: keyof Collections, record: Record<string, unknown>) {
    const size = new TextEncoder().encode(JSON.stringify(record)).length;
    if (size > 11 * MB) throw new Error("Registro excede o tamanho permitido.");
    if (batchBytes + size > 6 * MB) await flush();
    if (++count > 25_000) throw new Error("O backup excede 25.000 registros.");
    batch[kind].push(record);
    batchBytes += size;
    if (Object.values(batch).reduce((n, rows) => n + rows.length, 0) >= 50) await flush();
  }
  async function processQueue() {
    while (queue.length) {
      const { name, bytes } = queue.shift()!;
      const data = JSON.parse(decoder.decode(bytes));
      if (name === "manifest.json") manifest = data;
      else if (name === "complete.json") complete = data;
      else if (name === "backup.json") {
        if (data.format !== "driver-id-manager-backup" || data.version !== 1 || !data.records) throw new Error("Backup antigo incompatível.");
        for (const kind of ["cnh", "rg", "chn", "crlv"] as const) {
          if (!Array.isArray(data.records[kind])) throw new Error("Coleção ausente no backup.");
          for (const record of data.records[kind]) await add(kind, record);
        }
      } else {
        const match = /^records\/(cnh|rg|chn|crlv)\/([a-f0-9]{12})\.json$/i.exec(name);
        if (!match || data.public_code !== match[2]) throw new Error("Identificador de registro divergente.");
        actualHashes[name] = await sha256(bytes);
        await add(match[1] as keyof Collections, data);
      }
    }
  }
  try {
    const unzip = new Unzip((entry) => {
      const metadata = entries.get(entry.name);
      if (!metadata || seen.has(entry.name)) { failure = new Error("Arquivo ZIP não corresponde ao diretório."); return; }
      seen.add(entry.name);
      if (!entry.name.endsWith(".json")) return;
      const chunks: Uint8Array[] = [];
      let length = 0;
      entry.ondata = (error, bytes, final) => {
        if (error) { failure = error; entry.terminate(); return; }
        length += bytes.length;
        if (length > metadata.size) {
          failure = new Error("Conteúdo ZIP excede o tamanho informado."); entry.terminate(); return;
        }
        chunks.push(bytes);
        if (final) {
          const all = new Uint8Array(length);
          let at = 0;
          for (const chunk of chunks) { all.set(chunk, at); at += chunk.length; }
          if (length !== metadata.size || crc32(all) !== metadata.crc) failure = new Error("Backup corrompido: verificação de integridade falhou.");
          else queue.push({ name: entry.name, bytes: all });
        }
      };
      entry.start();
    });
    unzip.register(UnzipInflate);
    for (let offset = 0; offset < file.size; offset += 16 * 1024) {
      const bytes = new Uint8Array(await file.slice(offset, offset + 16 * 1024).arrayBuffer());
      unzip.push(bytes, offset + bytes.length === file.size);
      if (failure) throw failure;
      await processQueue();
    }
    if (seen.size !== entries.size) throw new Error("ZIP incompleto.");
    if (!entries.has("backup.json")) {
      if (manifest?.format !== "driver-id-manager-backup" || manifest.version !== 2 ||
          complete?.count !== count || !complete.checksums ||
          Object.keys(complete.checksums).length !== count ||
          Object.entries(actualHashes).some(([name, hash]) => complete!.checksums![name] !== hash)) {
        throw new Error("Backup incompleto ou alterado. Nenhum documento foi importado.");
      }
    }
    await flush();
    progress("Conferindo conflitos e concluindo a restauração…");
    const result = await api({ action: "commit", id, parts: sequence, count });
    committed = true;
    return result as { imported: number; skipped: number };
  } finally {
    if (!committed) await api({ action: "cancel", id }).catch(() => {});
  }
}
