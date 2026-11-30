import { createServerFn } from "@tanstack/react-start";
import {
  listChnRecords, getChnByCode, getChnById,
  insertChn, updateChn, deleteChn,
} from "./db";
import { requireOwner } from "./owner-middleware";
import { CHN_FIELDS, CHN_DATE_FIELDS, type ChnRecord } from "./chn-fields";
import { randomId, randomCode, generateHash, toBrDate, sanitizeImage } from "./doc-utils";

function sanitizeChnPayload(input: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of CHN_FIELDS) {
    const raw = input[field.key];
    let value = typeof raw === "string" ? raw.trim().slice(0, 300) : "";
    if (typeof raw === "number") value = String(raw);
    if (CHN_DATE_FIELDS.includes(field.key as any)) value = toBrDate(value);
    out[field.key] = value;
  }
  return out;
}

export const getPublicChn = createServerFn({ method: "GET" })
  .validator((data: { code: string }) => data)
  .handler(async ({ data }) => {
    const record = await getChnByCode(data.code);
    return record ?? null;
  });

export const listChn = createServerFn({ method: "GET" })
  .middleware([requireOwner])
  .handler(async () => listChnRecords());

export const saveChn = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator((data: { id?: string; foto_url?: string | null } & Record<string, unknown>) => data)
  .handler(async ({ data }) => {
    const fields = sanitizeChnPayload(data as Record<string, unknown>);
    const foto_url = sanitizeImage(data.foto_url);
    const now = new Date().toISOString();
    const hash = await generateHash({ ...fields, foto_url });

    if (data.id) {
      const updated = await updateChn(data.id as string, { ...fields, foto_url, hash, updated_at: now });
      if (!updated) throw new Error("Registro não encontrado.");
      return updated;
    }
    const record: ChnRecord = {
      id: randomId(), public_code: randomCode(),
      foto_url, origem: "painel", hash, created_at: now, updated_at: now,
      ...fields,
    } as ChnRecord;
    await insertChn(record);
    return record;
  });

export const deleteChnRecord = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator((data: { id: string }) => data)
  .handler(async ({ data }) => {
    const existing = await getChnById(data.id);
    if (!existing) throw new Error("Registro não encontrado.");
    await deleteChn(data.id);
    return { ok: true };
  });

export { CHN_FIELDS };
