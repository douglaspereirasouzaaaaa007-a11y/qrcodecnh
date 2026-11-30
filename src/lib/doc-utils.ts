/**
 * Shared utilities for all document types (RG, CHN, CRLV, CNH).
 */
import crypto from "node:crypto";

export function randomId(): string {
  return crypto.randomUUID();
}

export function randomCode(): string {
  return crypto.randomBytes(6).toString("hex");
}

/** Generate a short SHA-256 hash from an object's key fields (auto-hash for documents). */
export async function generateHash(data: Record<string, unknown>): Promise<string> {
  const text = JSON.stringify(data) + Date.now();
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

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
  return v;
}

export function sanitizeImage(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0) return null;
  const ok = /^data:image\/(png|jpe?g|webp);base64,/.test(value) || /^https:\/\//.test(value);
  if (!ok) return null;
  if (value.length > 3_000_000) return null;
  return value;
}
