import { beforeAll, afterAll, test, expect } from "bun:test";
import crypto from "node:crypto";
import { zipSync, unzipSync, strToU8 } from "fflate";
import { pool, importBackupRecords, getAllRecordsForBackup } from "../src/lib/db";
import { CNH_FIELDS } from "../src/lib/cnh-fields";
import { RG_FIELDS } from "../src/lib/rg-fields";
import { CHN_FIELDS } from "../src/lib/chn-fields";
import { CRLV_FIELDS } from "../src/lib/crlv-fields";
import { streamBackup } from "../src/lib/backup-stream";
import { restoreBackup, inspectBackupZip } from "../src/lib/backup-client";
import { listDocumentPage, getOwnerDocument } from "../src/lib/document-store";
import { Route } from "../src/routes/api/owner/backup";

const schema = `qr_test_${crypto.randomBytes(8).toString("hex")}`;
const db = pool();
// Schema exclusivo: nunca registra um dono ou documentos nas tabelas reais.
db.options.options = `-c search_path=${schema}`;
const owner = crypto.randomUUID();
const session = "ab".repeat(32);
const now = new Date().toISOString();
const realFetch = globalThis.fetch;
const fields = { cnh: CNH_FIELDS, rg: RG_FIELDS, chn: CHN_FIELDS, crlv: CRLV_FIELDS };
const empty = () => ({ cnh: [], rg: [], chn: [], crlv: [] });
function record(kind, index, image = null) {
  return {
    ...Object.fromEntries(fields[kind].map(({ key }) => [key, `Teste ${index}`])),
    id: crypto.randomUUID(), public_code: crypto.randomBytes(6).toString("hex"),
    origem: "painel", created_at: now, updated_at: now,
    ...(kind === "rg" ? { digital_1_url: image, digital_2_url: null } :
      kind === "crlv" ? {} : { foto_url: image }),
    ...(kind === "cnh" ? {} : { hash: `hash-${index}` }),
  };
}
beforeAll(async () => {
  await db.query(`CREATE SCHEMA ${schema}`);
  await db.query(await Bun.file("database/schema.sql").text());
  await db.query("INSERT INTO owners (id,email,password_hash) VALUES ($1,$2,$3)", [owner, "test@example.invalid", "not-a-login"]);
  await db.query("INSERT INTO sessions (id,owner_id,expires_at) VALUES ($1,$2,now()+interval '1 hour')", [session, owner]);
  globalThis.fetch = async (_url, init) => {
    const request = new Request("https://test.example/api/owner/backup", {
      ...init, headers: { ...init?.headers, cookie: `drv_session=${session}`, origin: "https://test.example" },
    });
    return Route.options.server.handlers.POST({ request });
  };
});
afterAll(async () => {
  globalThis.fetch = realFetch;
  await db.query(`DROP SCHEMA ${schema} CASCADE`);
  await db.end();
});

test("backup >64MB, quatro tipos, fotos, QR SVG e restauração idempotente", async () => {
  const records = empty();
  const image = `data:image/png;base64,${crypto.randomBytes(2_100_000).toString("base64")}`;
  for (let i = 0; i < 25; i++) records.cnh.push(record("cnh", i, image));
  for (const kind of ["rg", "chn", "crlv"]) records[kind].push(record(kind, 26));
  expect(new TextEncoder().encode(JSON.stringify(records)).length).toBeGreaterThan(64 * 1024 ** 2);
  await importBackupRecords(records);
  const archive = await new Response(streamBackup("https://test.example")).blob();
  const directory = await inspectBackupZip(archive);
  expect(directory.has("complete.json")).toBe(true);
  expect([...directory.keys()].filter((name) => name.endsWith(".svg")).length).toBe(28);
  const page = await listDocumentPage("cnh");
  expect(page.records.length).toBe(25);
  expect(JSON.stringify(page).length).toBeLessThan(100_000);
  expect(page.records[0].foto_url.startsWith("/api/owner/document?")).toBe(true);
  expect((await getOwnerDocument("cnh", records.cnh[0].id)).foto_url).toBe(image);
  for (const table of ["cnh_records", "rg_records", "chn_records", "crlv_records"]) await db.query(`DELETE FROM ${table}`);
  const result = await restoreBackup(archive, () => {});
  expect(result).toMatchObject({ imported: 28, skipped: 0 });
  const restored = await getAllRecordsForBackup();
  expect(restored.cnh.find((r) => r.id === records.cnh[0].id).foto_url).toBe(image);
  expect(restored.rg[0].public_code).toBe(records.rg[0].public_code);
  expect(await restoreBackup(archive, () => {})).toMatchObject({ imported: 0, skipped: 28 });
}, 180_000);

test("backup antigo v1 continua aceito", async () => {
  const records = empty();
  records.crlv.push(record("crlv", 99));
  const archive = new Blob([zipSync({ "backup.json": strToU8(JSON.stringify({
    format: "driver-id-manager-backup", version: 1, records,
  })) })]);
  expect(await restoreBackup(archive, () => {})).toMatchObject({ imported: 1, skipped: 0 });
});

test("arquivo alterado não grava nenhum documento", async () => {
  const files = unzipSync(new Uint8Array(await new Response(streamBackup("https://test.example")).arrayBuffer()));
  const name = Object.keys(files).find((key) => key.startsWith("records/crlv/"));
  const item = JSON.parse(new TextDecoder().decode(files[name]));
  item.placa = "ALTERADO";
  files[name] = strToU8(JSON.stringify(item));
  const before = await db.query("SELECT count(*)::int AS n FROM crlv_records");
  await expect(restoreBackup(new Blob([zipSync(files)]), () => {})).rejects.toThrow("incompleto ou alterado");
  const after = await db.query("SELECT count(*)::int AS n FROM crlv_records");
  expect(after.rows).toEqual(before.rows);
  expect((await db.query("SELECT count(*)::int AS n FROM backup_imports")).rows[0].n).toBe(0);
}, 180_000);

test("conflito aborta toda a transação, inclusive registros anteriores", async () => {
  const before = await db.query("SELECT count(*)::int AS n FROM crlv_records");
  const existing = (await getAllRecordsForBackup()).crlv[0];
  const records = empty();
  records.crlv.push(record("crlv", 100), { ...record("crlv", 101), public_code: existing.public_code });
  await expect(importBackupRecords(records)).rejects.toThrow("Conflito");
  expect((await db.query("SELECT count(*)::int AS n FROM crlv_records")).rows).toEqual(before.rows);
});

test("ZIP truncado e caminhos inesperados são rejeitados", async () => {
  await expect(inspectBackupZip(new Blob(["incompleto"]))).rejects.toThrow();
  const bad = zipSync({ "../backup.json": strToU8("{}") });
  await expect(inspectBackupZip(new Blob([bad]))).rejects.toThrow();
});

test("backup exige sessão do dono e protege POST de outra origem", async () => {
  expect((await Route.options.server.handlers.GET({ request: new Request("https://test.example/api/owner/backup") })).status).toBe(401);
  const request = new Request("https://test.example/api/owner/backup", {
    method: "POST", headers: { cookie: `drv_session=${session}`, origin: "https://outro.example" },
    body: JSON.stringify({ action: "start" }),
  });
  expect((await Route.options.server.handlers.POST({ request })).status).toBe(401);
});
