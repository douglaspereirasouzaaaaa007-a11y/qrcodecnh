import { createServerFn } from "@tanstack/react-start";
import {
  listCrlvRecords, getCrlvByCode, getCrlvById,
  insertCrlv, updateCrlv, deleteCrlv,
} from "./db";
import { requireOwner } from "./owner-middleware";
import { CRLV_FIELDS, CRLV_DATE_FIELDS, type CrlvRecord } from "./crlv-fields";
import { randomId, randomCode, generateHash, toBrDate } from "./doc-utils";

function sanitizeCrlvPayload(input: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of CRLV_FIELDS) {
    const raw = input[field.key];
    let value = typeof raw === "string" ? raw.trim().slice(0, 300) : "";
    if (typeof raw === "number") value = String(raw);
    if (CRLV_DATE_FIELDS.includes(field.key as any)) value = toBrDate(value);
    out[field.key] = value;
  }
  return out;
}

export const getPublicCrlv = createServerFn({ method: "GET" })
  .validator((data: { code: string }) => data)
  .handler(async ({ data }) => {
    const record = await getCrlvByCode(data.code);
    return record ?? null;
  });

export const listCrlv = createServerFn({ method: "GET" })
  .middleware([requireOwner])
  .handler(async () => listCrlvRecords());

export const saveCrlv = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator((data: { id?: string } & Record<string, unknown>) => data)
  .handler(async ({ data }) => {
    const fields = sanitizeCrlvPayload(data as Record<string, unknown>);
    const now = new Date().toISOString();
    const hash = await generateHash(fields);

    if (data.id) {
      const updated = await updateCrlv(data.id as string, { ...fields, hash, updated_at: now });
      if (!updated) throw new Error("Registro não encontrado.");
      return updated;
    }
    const record: CrlvRecord = {
      id: randomId(), public_code: randomCode(),
      origem: "painel", hash, created_at: now, updated_at: now,
      ...fields,
    } as CrlvRecord;
    await insertCrlv(record);
    return record;
  });

export const deleteCrlvRecord = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator((data: { id: string }) => data)
  .handler(async ({ data }) => {
    const existing = await getCrlvById(data.id);
    if (!existing) throw new Error("Registro não encontrado.");
    await deleteCrlv(data.id);
    return { ok: true };
  });

export { CRLV_FIELDS };
