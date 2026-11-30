/**
 * Public REST API — Carteira de Habilitação Náutica (CHN).
 * Header: x-api-key: <key>  or  Authorization: Bearer <key>
 */
import { createFileRoute } from "@tanstack/react-router";
import { CHN_FIELDS, CHN_DATE_FIELDS } from "@/lib/chn-fields";
import { hashKey, qrDataUrl } from "@/lib/cnh-utils";
import { sanitizeImage, randomId, randomCode, generateHash, toBrDate } from "@/lib/doc-utils";
import {
  getApiKeyByHash,
  updateApiKeyLastUsed,
  listChnRecords,
  getChnByCode,
  getChnById,
  insertChn,
} from "@/lib/db";
import type { ChnRecord } from "@/lib/chn-fields";
import {
  ensureRecordForRevalidation,
  getRevalidationData,
  getRevalidationIdentity,
  invalidImageInput,
  isRevalidationRequest,
  validateRevalidationFields,
} from "@/lib/api-revalidation";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "content-type, x-api-key, authorization",
      "access-control-allow-methods": "GET, POST, OPTIONS",
    },
  });

async function authenticate(request: Request): Promise<{ error: Response } | { keyId: string }> {
  const raw =
    request.headers.get("x-api-key") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";
  if (!raw) return { error: json({ error: "Chave de API ausente." }, 401) };
  const hashed = await hashKey(raw);
  const key = await getApiKeyByHash(hashed);
  if (!key || key.revoked) return { error: json({ error: "Chave de API inválida." }, 401) };
  await updateApiKeyLastUsed(key.id);
  return { keyId: key.id };
}

function sanitizePayload(input: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of CHN_FIELDS) {
    const raw = input[field.key];
    let value = typeof raw === "string" ? raw.trim().slice(0, 300) : "";
    if (typeof raw === "number") value = String(raw);
    if (CHN_DATE_FIELDS.includes(field.key)) value = toBrDate(value);
    out[field.key] = value;
  }
  return out;
}

export const Route = createFileRoute("/api/public/v1/chn")({
  server: {
    handlers: {
      OPTIONS: async () => json({ ok: true }),

      GET: async ({ request }) => {
        const auth = await authenticate(request);
        if ("error" in auth) return auth.error;
        const origin = new URL(request.url).origin;
        const url = (code: string) => `${origin}/n/${code}`;
        const code = new URL(request.url).searchParams.get("code");
        if (!code) {
          const records = await listChnRecords();
          return json({
            data: records.slice(0, 100).map((r) => ({ ...r, url: url(r.public_code) })),
          });
        }
        const record = await getChnByCode(code);
        if (!record) return json({ error: "Registro não encontrado." }, 404);
        return json({
          data: { ...record, url: url(record.public_code) },
          qr_code: await qrDataUrl(url(record.public_code)),
        });
      },

      POST: async ({ request }) => {
        const auth = await authenticate(request);
        if ("error" in auth) return auth.error;
        let body: Record<string, unknown>;
        try {
          body = (await request.json()) as Record<string, unknown>;
        } catch {
          return json({ error: "JSON inválido." }, 400);
        }

        const revalidating = isRevalidationRequest(body);
        const input = revalidating ? getRevalidationData(body) : body;
        const fields = sanitizePayload(input);
        if (!fields.nome) return json({ error: "O campo 'nome' é obrigatório." }, 400);

        const fotoInput = input.foto_url ?? input.foto;
        const foto_url = sanitizeImage(fotoInput);
        const now = new Date().toISOString();
        const hash = await generateHash({ ...fields, foto_url });

        if (revalidating) {
          const identityResult = getRevalidationIdentity(body, "n");
          if ("error" in identityResult) return json({ error: identityResult.error }, 400);
          const missing = validateRevalidationFields(
            input,
            CHN_FIELDS.map((f) => f.key),
          );
          if (missing) return json({ error: missing }, 400);
          if (invalidImageInput(fotoInput, foto_url)) {
            return json({ error: "A foto informada é inválida ou excede o limite de 3 MB." }, 400);
          }

          const result = await ensureRecordForRevalidation({
            identity: identityResult.identity,
            fields,
            images: { foto_url },
            getByCode: getChnByCode,
            getById: getChnById,
            insertRecord: insertChn,
            createRecord: (identity) =>
              ({
                id: identity.id ?? randomId(),
                public_code: identity.public_code,
                foto_url,
                origem: "api",
                hash,
                created_at: now,
                updated_at: now,
                ...fields,
              }) as ChnRecord,
          });
          if ("error" in result) return json({ error: result.error }, result.status);

          const origin = new URL(request.url).origin;
          const publicUrl = `${origin}/n/${result.record.public_code}`;
          return json(
            {
              ok: true,
              revalidated: true,
              restored: result.restored,
              id: result.record.id,
              public_code: result.record.public_code,
              url: publicUrl,
              qr_code: await qrDataUrl(publicUrl),
              hash: result.record.hash,
              data: {
                ...Object.fromEntries(CHN_FIELDS.map((f) => [f.key, result.record[f.key]])),
                foto_url: result.record.foto_url,
              },
            },
            result.restored ? 201 : 200,
          );
        }

        let record: ChnRecord | null = null;
        for (let i = 0; i < 5; i++) {
          const candidate = {
            id: randomId(),
            public_code: randomCode(),
            foto_url,
            origem: "api",
            hash,
            created_at: now,
            updated_at: now,
            ...fields,
          } as ChnRecord;
          try {
            await insertChn(candidate);
            record = candidate;
            break;
          } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : String(e);
            if (msg.includes("unique") || msg.includes("duplicate")) continue;
            return json({ error: "Erro ao salvar registro." }, 500);
          }
        }
        if (!record) return json({ error: "Não foi possível gerar código único." }, 500);

        const origin = new URL(request.url).origin;
        const publicUrl = `${origin}/n/${record.public_code}`;
        return json(
          {
            id: record.id,
            public_code: record.public_code,
            url: publicUrl,
            qr_code: await qrDataUrl(publicUrl),
            hash: record.hash,
            data: {
              ...Object.fromEntries(
                CHN_FIELDS.map((f) => [f.key, (record as Record<string, unknown>)[f.key]]),
              ),
              foto_url: record.foto_url,
            },
          },
          201,
        );
      },
    },
  },
});
