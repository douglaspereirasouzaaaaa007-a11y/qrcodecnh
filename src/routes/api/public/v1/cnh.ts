/**
 * Public REST API — authenticated via API keys stored in PostgreSQL.
 * Header: x-api-key: <key>   or   Authorization: Bearer <key>
 */
import { createFileRoute } from "@tanstack/react-router";
import { CNH_FIELDS } from "@/lib/cnh-fields";
import { hashKey, qrDataUrl, sanitizeFoto, sanitizePayload } from "@/lib/cnh-utils";
import {
  getApiKeyByHash,
  updateApiKeyLastUsed,
  listRecordsDB,
  getRecordByCode,
  getRecordById,
  insertRecord,
  type CnhRecord,
} from "@/lib/db";
import crypto from "node:crypto";
import {
  getRevalidationData,
  getRevalidationIdentity,
  ensureRecordForRevalidation,
  invalidImageInput,
  isRevalidationRequest,
  validateRevalidationFields,
} from "@/lib/api-revalidation";

function randomId(): string {
  return crypto.randomUUID();
}
function randomCode(): string {
  return crypto.randomBytes(6).toString("hex");
}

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

export const Route = createFileRoute("/api/public/v1/cnh")({
  server: {
    handlers: {
      OPTIONS: async () => json({ ok: true }),

      GET: async ({ request }) => {
        const auth = await authenticate(request);
        if ("error" in auth) return auth.error;

        const origin = new URL(request.url).origin;
        const publicUrl = (code: string) => `${origin}/c/${code}`;

        const code = new URL(request.url).searchParams.get("code");

        if (!code) {
          const records = await listRecordsDB();
          return json({
            data: records.slice(0, 100).map((r) => ({ ...r, url: publicUrl(r.public_code) })),
          });
        }

        const record = await getRecordByCode(code);
        if (!record) return json({ error: "Registro não encontrado." }, 404);

        const url = publicUrl(record.public_code);
        return json({
          data: { ...record, url },
          qr_code: await qrDataUrl(url),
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
        const foto_url = sanitizeFoto(fotoInput);
        if (revalidating) {
          const identityResult = getRevalidationIdentity(body, "c");
          if ("error" in identityResult) return json({ error: identityResult.error }, 400);
          const missing = validateRevalidationFields(
            input,
            CNH_FIELDS.map((f) => f.key),
          );
          if (missing) return json({ error: missing }, 400);
          if (invalidImageInput(fotoInput, foto_url)) {
            return json({ error: "A foto informada é inválida ou excede o limite de 3 MB." }, 400);
          }

          const result = await ensureRecordForRevalidation({
            identity: identityResult.identity,
            fields,
            images: { foto_url },
            getByCode: getRecordByCode,
            getById: getRecordById,
            insertRecord,
            createRecord: (identity) => {
              const now = new Date().toISOString();
              return {
                id: identity.id ?? randomId(),
                public_code: identity.public_code,
                foto_url,
                origem: "api",
                created_at: now,
                updated_at: now,
                ...fields,
              };
            },
          });
          if ("error" in result) return json({ error: result.error }, result.status);

          const origin = new URL(request.url).origin;
          const url = `${origin}/c/${result.record.public_code}`;
          return json(
            {
              ok: true,
              revalidated: true,
              restored: result.restored,
              id: result.record.id,
              public_code: result.record.public_code,
              url,
              qr_code: await qrDataUrl(url),
              data: {
                ...Object.fromEntries(CNH_FIELDS.map((f) => [f.key, result.record[f.key]])),
                foto_url: result.record.foto_url,
              },
            },
            result.restored ? 201 : 200,
          );
        }

        const now = new Date().toISOString();

        // Retry up to 5 times in case of public_code collision (extremely rare)
        let record: CnhRecord | null = null;
        for (let attempt = 0; attempt < 5; attempt++) {
          const candidate: CnhRecord = {
            id: randomId(),
            public_code: randomCode(),
            foto_url,
            origem: "api",
            created_at: now,
            updated_at: now,
            ...fields,
          };
          try {
            await insertRecord(candidate);
            record = candidate;
            break;
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            // Retry only on unique violation for public_code; fail fast on anything else
            if (msg.includes("unique") || msg.includes("duplicate")) continue;
            return json({ error: "Erro ao salvar registro. Tente novamente." }, 500);
          }
        }
        if (!record) {
          return json({ error: "Não foi possível gerar um código único. Tente novamente." }, 500);
        }

        const origin = new URL(request.url).origin;
        const url = `${origin}/c/${record.public_code}`;

        return json(
          {
            id: record.id,
            public_code: record.public_code,
            url,
            qr_code: await qrDataUrl(url),
            data: {
              ...Object.fromEntries(
                CNH_FIELDS.map((f) => [f.key, (record as Record<string, unknown>)[f.key]]),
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
