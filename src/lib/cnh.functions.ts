/**
 * All server functions — data layer backed by PostgreSQL.
 * No Supabase. No JSON file. Auth via session cookie.
 */
import { createServerFn } from "@tanstack/react-start";
import crypto from "node:crypto";
import {
  getOwner,
  createOwner,
  getSession,
  createSession,
  deleteSession,
  pruneSessionsDB,
  listRecordsDB,
  getRecordByCode,
  getRecordById,
  insertRecord,
  updateRecord,
  deleteRecordDB,
  listApiKeysDB,
  getApiKeyByHash,
  insertApiKey,
  updateApiKeyLastUsed,
  setApiKeyRevokedDB,
  deleteApiKeyDB,
  type CnhRecord,
} from "./db";
import {
  hashPassword,
  verifyPassword,
  generateSessionId,
  sessionExpiry,
  getSessionCookie,
  setSessionCookie,
  clearSessionCookie,
  isSessionExpired,
} from "./auth.server";
import { requireOwner } from "./owner-middleware";
import { CNH_FIELDS } from "./cnh-fields";
import {
  hashKey,
  randomKey,
  sanitizeFoto,
  sanitizePayload,
} from "./cnh-utils";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function randomId(): string {
  return crypto.randomUUID();
}

function randomCode(): string {
  return crypto.randomBytes(6).toString("hex");
}

// ─── Public: registration / auth ─────────────────────────────────────────────

export const ownerExists = createServerFn({ method: "GET" }).handler(
  async () => {
    const owner = await getOwner();
    return { exists: owner !== null };
  },
);

export const registerOwner = createServerFn({ method: "POST" })
  .validator((data: { email: string; password: string }) => data)
  .handler(async ({ data }) => {
    const existing = await getOwner();
    if (existing !== null) throw new Error("Dono já cadastrado. Faça login.");

    const email = data.email.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new Error("E-mail inválido.");
    if (data.password.length < 8)
      throw new Error("Senha deve ter ao menos 8 caracteres.");

    const owner = {
      id: randomId(),
      email,
      password_hash: hashPassword(data.password),
      created_at: new Date().toISOString(),
    };
    try {
      await createOwner(owner);
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23505"
      ) {
        throw new Error("O cadastro do dono já foi realizado. Faça login.");
      }
      throw error;
    }

    const sessionId = generateSessionId();
    await createSession(sessionId, {
      owner_id: owner.id,
      expires_at: sessionExpiry(),
    });
    setSessionCookie(sessionId);
    return { ok: true };
  });

export const loginOwner = createServerFn({ method: "POST" })
  .validator((data: { email: string; password: string }) => data)
  .handler(async ({ data }) => {
    const owner = await getOwner();
    if (!owner) throw new Error("Nenhum dono cadastrado.");

    const email = data.email.trim().toLowerCase();
    if (owner.email !== email) throw new Error("E-mail ou senha incorretos.");
    if (!verifyPassword(data.password, owner.password_hash))
      throw new Error("E-mail ou senha incorretos.");

    await pruneSessionsDB();
    const sessionId = generateSessionId();
    await createSession(sessionId, {
      owner_id: owner.id,
      expires_at: sessionExpiry(),
    });
    setSessionCookie(sessionId);
    return { ok: true };
  });

export const logoutOwner = createServerFn({ method: "POST" }).handler(
  async () => {
    const sessionId = getSessionCookie();
    if (sessionId) {
      await deleteSession(sessionId);
    }
    clearSessionCookie();
    return { ok: true };
  },
);

export const amIOwner = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const sessionId = getSessionCookie();
    if (!sessionId) return { owner: false };
    const session = await getSession(sessionId);
    if (!session || isSessionExpired(session.expires_at)) return { owner: false };
    return { owner: true };
  } catch {
    return { owner: false };
  }
});

// ─── Public: CNH record viewer ────────────────────────────────────────────────

export const getPublicRecord = createServerFn({ method: "GET" })
  .validator((data: { code: string }) => data)
  .handler(async ({ data }) => {
    const record = await getRecordByCode(data.code);
    return record ?? null;
  });

// ─── Protected: record management ────────────────────────────────────────────

export const listRecords = createServerFn({ method: "GET" })
  .middleware([requireOwner])
  .handler(async () => {
    return listRecordsDB();
  });

export const saveRecord = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator(
    (data: { id?: string; foto_url?: string | null } & Record<string, unknown>) => data,
  )
  .handler(async ({ data }) => {
    const fields = sanitizePayload(data);
    const foto_url = sanitizeFoto(data.foto_url);
    const now = new Date().toISOString();

    if (data.id) {
      const updated = await updateRecord(data.id as string, {
        ...fields,
        foto_url,
        updated_at: now,
      });
      if (!updated) throw new Error("Registro não encontrado.");
      return updated;
    } else {
      const record: CnhRecord = {
        id: randomId(),
        public_code: randomCode(),
        foto_url,
        origem: "painel",
        created_at: now,
        updated_at: now,
        ...fields,
      };
      await insertRecord(record);
      return record;
    }
  });

export const deleteRecord = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator((data: { id: string }) => data)
  .handler(async ({ data }) => {
    const existing = await getRecordById(data.id);
    if (!existing) throw new Error("Registro não encontrado.");
    await deleteRecordDB(data.id);
    return { ok: true };
  });

// ─── Protected: API key management ───────────────────────────────────────────

export const listApiKeys = createServerFn({ method: "GET" })
  .middleware([requireOwner])
  .handler(async () => {
    const keys = await listApiKeysDB();
    return keys.map(({ key_hash: _h, ...k }) => k);
  });

export const createApiKey = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator((data: { name: string }) => data)
  .handler(async ({ data }) => {
    const rawKey = randomKey();
    const key_hash = await hashKey(rawKey);
    const key_prefix = rawKey.slice(0, 16) + "…";
    const now = new Date().toISOString();
    await insertApiKey({
      id: randomId(),
      name: data.name || "Chave",
      key_hash,
      key_prefix,
      revoked: false,
      last_used_at: null,
      created_at: now,
    });
    return { key: rawKey };
  });

export const setApiKeyRevoked = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator((data: { id: string; revoked: boolean }) => data)
  .handler(async ({ data }) => {
    await setApiKeyRevokedDB(data.id, data.revoked);
    return { ok: true };
  });

export const deleteApiKey = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator((data: { id: string }) => data)
  .handler(async ({ data }) => {
    await deleteApiKeyDB(data.id);
    return { ok: true };
  });

export { CNH_FIELDS };
