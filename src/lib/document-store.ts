import { pool, type BackupRecords } from "./db";

export type DocumentKind = keyof BackupRecords;
export const DOCUMENT_TABLES = {
  cnh: "cnh_records", rg: "rg_records", chn: "chn_records", crlv: "crlv_records",
} as const;

export function documentKind(value: unknown): DocumentKind {
  if (typeof value !== "string" || !Object.hasOwn(DOCUMENT_TABLES, value)) {
    throw new Error("Tipo de documento inválido.");
  }
  return value as DocumentKind;
}

export function flattenRecord(row: Record<string, unknown>) {
  const { fields, ...rest } = row;
  return Object.fromEntries(Object.entries({ ...rest, ...(fields as Record<string, unknown>) })
    .map(([key, value]) => [key, value instanceof Date ? value.toISOString() : value])) as Record<string, string | null>;
}

// A lista nunca transfere fotos/digitais em base64. O formulário carrega o
// documento completo somente quando o dono escolhe editar.
export async function listDocumentPage(kind: DocumentKind, page = 0, search = "") {
  page = Number.isSafeInteger(page) ? Math.max(0, page) : 0;
  search = typeof search === "string" ? search.trim().slice(0, 200) : "";
  const images = kind === "rg"
    ? ["digital_1_url", "digital_2_url"]
    : kind === "crlv" ? [] : ["foto_url"];
  const projection = ["id", "public_code", "origem", "fields", "created_at", "updated_at",
    ...(kind === "cnh" ? [] : ["hash"]),
    ...images.map((key) =>
      `CASE WHEN ${key} IS NULL THEN NULL ELSE '/api/owner/document?kind=${kind}&image=${key}&id=' || id END AS ${key}`),
  ].join(", ");
  const result = await pool().query(
    `SELECT ${projection} FROM ${DOCUMENT_TABLES[kind]}
     WHERE ($1 = '' OR fields::text ILIKE $2)
     ORDER BY created_at DESC, id DESC LIMIT 26 OFFSET $3`,
    [search, `%${search.replace(/[\\%_]/g, "\\$&")}%`, page * 25],
  );
  return { records: result.rows.slice(0, 25).map(flattenRecord), hasMore: result.rows.length > 25 };
}

export async function getOwnerDocument(kind: DocumentKind, id: string) {
  const result = await pool().query(`SELECT * FROM ${DOCUMENT_TABLES[kind]} WHERE id = $1`, [id]);
  return result.rows[0] ? flattenRecord(result.rows[0]) : null;
}
