import { createServerFn } from "@tanstack/react-start";
import {
  listRgRecords, getRgByCode, getRgById,
  insertRg, updateRg, deleteRg,
} from "./db";
import { requireOwner } from "./owner-middleware";
import { RG_FIELDS, RG_DATE_FIELDS, type RgRecord } from "./rg-fields";
import { randomId, randomCode, generateHash, toBrDate, sanitizeImage } from "./doc-utils";

function sanitizeRgPayload(input: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of RG_FIELDS) {
    const raw = input[field.key];
    let value = typeof raw === "string" ? raw.trim().slice(0, 300) : "";
    if (typeof raw === "number") value = String(raw);
    if (RG_DATE_FIELDS.includes(field.key as any)) value = toBrDate(value);
    out[field.key] = value;
  }
  return out;
}

export const getPublicRg = createServerFn({ method: "GET" })
  .validator((data: { code: string }) => data)
  .handler(async ({ data }) => {
    const record = await getRgByCode(data.code);
    return record ?? null;
  });

export const listRg = createServerFn({ method: "GET" })
  .middleware([requireOwner])
  .handler(async () => listRgRecords());

export const saveRg = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator((data: { id?: string; digital_1_url?: string | null; digital_2_url?: string | null } & Record<string, unknown>) => data)
  .handler(async ({ data }) => {
    const fields = sanitizeRgPayload(data as Record<string, unknown>);
    const digital_1_url = sanitizeImage(data.digital_1_url);
    const digital_2_url = sanitizeImage(data.digital_2_url);
    const now = new Date().toISOString();
    const hash = await generateHash({ ...fields, digital_1_url, digital_2_url });

    if (data.id) {
      const updated = await updateRg(data.id as string, { ...fields, digital_1_url, digital_2_url, hash, updated_at: now });
      if (!updated) throw new Error("Registro não encontrado.");
      return updated;
    }
    const record: RgRecord = {
      id: randomId(), public_code: randomCode(),
      digital_1_url, digital_2_url,
      origem: "painel", hash, created_at: now, updated_at: now,
      ...fields,
    } as RgRecord;
    await insertRg(record);
    return record;
  });

export const deleteRgRecord = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator((data: { id: string }) => data)
  .handler(async ({ data }) => {
    const existing = await getRgById(data.id);
    if (!existing) throw new Error("Registro não encontrado.");
    await deleteRg(data.id);
    return { ok: true };
  });

export { RG_FIELDS };
