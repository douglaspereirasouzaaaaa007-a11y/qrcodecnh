import { createFileRoute } from "@tanstack/react-router";
import { type BackupRecords } from "@/lib/db";
import { ownerRequest } from "@/lib/owner-request";
import { streamBackup } from "@/lib/backup-stream";
import { createBackupImport, stageBackupChunk, commitBackupImport, cancelBackupImport } from "@/lib/backup-staging";
import { CNH_FIELDS, type CnhRecord } from "@/lib/cnh-fields";
import { RG_FIELDS, type RgRecord } from "@/lib/rg-fields";
import { CHN_FIELDS, type ChnRecord } from "@/lib/chn-fields";
import { CRLV_FIELDS, type CrlvRecord } from "@/lib/crlv-fields";

const MAX_BACKUP_BYTES = 12 * 1024 * 1024;
const MAX_RECORDS = 25_000;
const BACKUP_FORMAT = "driver-id-manager-backup";

type DocumentKind = keyof BackupRecords;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function validDate(value: unknown): value is string {
  return typeof value === "string" && value.length <= 40 && Number.isFinite(Date.parse(value));
}

function validImage(value: unknown): value is string | null {
  return (
    value === null ||
    (typeof value === "string" &&
      value.length <= 3_000_000 &&
      (/^data:image\/(png|jpe?g|webp);base64,/.test(value) || /^https:\/\//.test(value)))
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateRecords(value: unknown, kind: DocumentKind): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new Error(`A coleção ${kind} não é uma lista.`);
  if (value.length > MAX_RECORDS)
    throw new Error(`A coleção ${kind} excede o limite de registros.`);

  const fieldKeys = {
    cnh: CNH_FIELDS.map((field) => field.key),
    rg: RG_FIELDS.map((field) => field.key),
    chn: CHN_FIELDS.map((field) => field.key),
    crlv: CRLV_FIELDS.map((field) => field.key),
  }[kind];
  const metadataKeys = {
    cnh: ["id", "public_code", "foto_url", "origem", "created_at", "updated_at"],
    rg: [
      "id",
      "public_code",
      "digital_1_url",
      "digital_2_url",
      "origem",
      "hash",
      "created_at",
      "updated_at",
    ],
    chn: ["id", "public_code", "foto_url", "origem", "hash", "created_at", "updated_at"],
    crlv: ["id", "public_code", "origem", "hash", "created_at", "updated_at"],
  }[kind];
  const allowed = new Set([...metadataKeys, ...fieldKeys]);
  const ids = new Set<string>();
  const codes = new Set<string>();

  return value.map((item, index) => {
    if (!isPlainObject(item)) throw new Error(`Registro ${index + 1} de ${kind} inválido.`);
    if (Object.keys(item).some((key) => !allowed.has(key))) {
      throw new Error(`Registro ${index + 1} de ${kind} contém campos desconhecidos.`);
    }
    if (
      typeof item.id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.id)
    ) {
      throw new Error(`ID inválido no registro ${index + 1} de ${kind}.`);
    }
    if (typeof item.public_code !== "string" || !/^[0-9a-f]{12}$/i.test(item.public_code)) {
      throw new Error(`Código QR inválido no registro ${index + 1} de ${kind}.`);
    }
    if (ids.has(item.id) || codes.has(item.public_code)) {
      throw new Error(`O arquivo contém IDs ou códigos QR repetidos na coleção ${kind}.`);
    }
    ids.add(item.id);
    codes.add(item.public_code);

    if (!validDate(item.created_at) || !validDate(item.updated_at)) {
      throw new Error(`Data inválida no registro ${index + 1} de ${kind}.`);
    }
    if (item.origem !== "painel" && item.origem !== "api") {
      throw new Error(`Origem inválida no registro ${index + 1} de ${kind}.`);
    }
    if ("foto_url" in item && !validImage(item.foto_url)) {
      throw new Error(`Foto inválida no registro ${index + 1} de ${kind}.`);
    }
    for (const imageKey of ["digital_1_url", "digital_2_url"]) {
      if (imageKey in item && !validImage(item[imageKey])) {
        throw new Error(`Imagem inválida no registro ${index + 1} de ${kind}.`);
      }
    }
    if ("hash" in item && (typeof item.hash !== "string" || item.hash.length > 256)) {
      throw new Error(`Hash inválido no registro ${index + 1} de ${kind}.`);
    }
    for (const key of fieldKeys) {
      if (typeof item[key] !== "string" || item[key].length > 10_000) {
        throw new Error(`Campo ${key} inválido no registro ${index + 1} de ${kind}.`);
      }
    }
    return item;
  });
}

export function parseBackup(value: unknown): BackupRecords {
  if (
    !isPlainObject(value) ||
    value.format !== BACKUP_FORMAT ||
    value.version !== 1 ||
    !isPlainObject(value.records)
  ) {
    throw new Error("Arquivo incompatível. Use um backup ZIP criado por este painel.");
  }

  const cnh = validateRecords(value.records.cnh, "cnh") as CnhRecord[];
  const rg = validateRecords(value.records.rg, "rg") as RgRecord[];
  const chn = validateRecords(value.records.chn, "chn") as ChnRecord[];
  const crlv = validateRecords(value.records.crlv, "crlv") as CrlvRecord[];
  const total = cnh.length + rg.length + chn.length + crlv.length;
  if (total > MAX_RECORDS) throw new Error("O backup excede o limite total de registros.");
  return { cnh, rg, chn, crlv };
}

export const Route = createFileRoute("/api/owner/backup")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!(await ownerRequest(request))) return json({ error: "Não autorizado." }, 401);
        return new Response(streamBackup(new URL(request.url).origin), {
          headers: {
            "content-type": "application/zip",
            "content-disposition": `attachment; filename="backup-qr-${new Date().toISOString().slice(0, 10)}.zip"`,
            "cache-control": "no-store",
            "x-accel-buffering": "no",
          },
        });
      },

      POST: async ({ request }) => {
        const ownerId = await ownerRequest(request);
        if (!ownerId) return json({ error: "Não autorizado." }, 401);

        const declaredLength = Number(request.headers.get("content-length") ?? 0);
        if (declaredLength > MAX_BACKUP_BYTES) {
          return json({ error: "Uma parte do backup excede 12 MB." }, 413);
        }

        try {
          const chunks: Uint8Array[] = [];
          const reader = request.body?.getReader();
          let length = 0;
          if (!reader) return json({ error: "Corpo vazio." }, 400);
          while (true) {
            const chunk = await reader.read();
            if (chunk.done) break;
            length += chunk.value.length;
            if (length > MAX_BACKUP_BYTES) {
              await reader.cancel();
              return json({ error: "Uma parte do backup excede 12 MB." }, 413);
            }
            chunks.push(chunk.value);
          }
          const bytes = new Uint8Array(length);
          let offset = 0;
          for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
          const parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
          if (!isPlainObject(parsed)) throw new Error("Solicitação inválida.");
          if (parsed.action === "start") return json({ id: await createBackupImport(ownerId) });
          if (typeof parsed.id !== "string" || !/^[0-9a-f-]{36}$/i.test(parsed.id)) throw new Error("Importação inválida.");
          if (parsed.action === "cancel") {
            await cancelBackupImport(ownerId, parsed.id);
            return json({ ok: true });
          }
          if (parsed.action === "chunk") {
            const records = parseBackup({ format: BACKUP_FORMAT, version: 1, records: parsed.records });
            await stageBackupChunk(ownerId, parsed.id, Number(parsed.sequence), records);
            return json({ ok: true });
          }
          if (parsed.action === "commit") {
            const result = await commitBackupImport(ownerId, parsed.id, Number(parsed.parts), Number(parsed.count));
            return json({ ok: true, ...result });
          }
          throw new Error("Solicitação inválida.");
        } catch (error) {
          const message = error instanceof Error ? error.message : "";
          if (
            message.startsWith("Arquivo incompatível") ||
            message.startsWith("A coleção") ||
            message.startsWith("Registro") ||
            message.startsWith("ID inválido") ||
            message.startsWith("Código QR") ||
            message.startsWith("O arquivo contém") ||
            message.startsWith("Data inválida") ||
            message.startsWith("Origem inválida") ||
            message.startsWith("Foto inválida") ||
            message.startsWith("Imagem inválida") ||
            message.startsWith("Hash inválido") ||
            message.startsWith("Campo ") ||
            message.startsWith("O backup excede") ||
            message.startsWith("Importação") ||
            message.startsWith("Solicitação") ||
            message.startsWith("Parte") ||
            message.startsWith("Contagem") ||
            message.startsWith("Backup incompleto")
          ) {
            return json({ error: message }, 400);
          }
          if (message.startsWith("Conflito de código ou ID")) {
            return json({ error: `${message} Nenhum registro foi importado.` }, 409);
          }
          console.error("Falha ao importar backup:", error);
          return json(
            { error: "Arquivo JSON inválido ou falha no banco. Nenhum registro foi importado." },
            400,
          );
        }
      },
    },
  },
});
