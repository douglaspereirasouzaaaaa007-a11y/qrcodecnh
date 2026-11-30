import { CNH_DATE_FIELDS, CNH_FIELDS, type CnhFieldKey } from "./cnh-fields";
export { qrDataUrl } from "./qr-code";

/**
 * Normaliza datas para o padrão brasileiro DD/MM/AAAA.
 * Aceita: 13/11/2034, 13-11-2034, 13.11.2034, 2034-11-13 (ISO) e 13112034.
 */
export function toBrDate(value: string): string {
  const v = value.trim();
  if (!v) return "";
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const br = v.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/);
  if (br) {
    const y = br[3].length === 2 ? `20${br[3]}` : br[3];
    return `${br[1].padStart(2, "0")}/${br[2].padStart(2, "0")}/${y}`;
  }
  const digits = v.match(/^(\d{2})(\d{2})(\d{4})$/);
  if (digits) return `${digits[1]}/${digits[2]}/${digits[3]}`;
  return v;
}

export function randomKey(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `cnh_live_${hex}`;
}

export async function hashKey(key: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function sanitizePayload(input: Record<string, unknown>): Record<CnhFieldKey, string> {
  const out = {} as Record<CnhFieldKey, string>;
  for (const field of CNH_FIELDS) {
    const raw = input[field.key];
    let value = typeof raw === "string" ? raw.trim().slice(0, 300) : "";
    if (typeof raw === "number") value = String(raw);
    if (CNH_DATE_FIELDS.includes(field.key)) value = toBrDate(value);
    out[field.key] = value;
  }
  return out;
}

export function sanitizeFoto(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0) return null;
  const ok = /^data:image\/(png|jpe?g|webp);base64,/.test(value) || /^https:\/\//.test(value);
  if (!ok) return null;
  if (value.length > 3_000_000) return null;
  return value;
}
