export type RevalidationIdentity = {
  id?: string;
  public_code: string;
};

type IdentifiableRecord = {
  id: string;
  public_code: string;
};

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CODE_PATTERN = /^[0-9a-f]{12}$/i;

export function isRevalidationRequest(body: Record<string, unknown>): boolean {
  return body.operation === "validate";
}

export function getRevalidationData(body: Record<string, unknown>): Record<string, unknown> {
  const data = body.data;
  return typeof data === "object" && data !== null && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : body;
}

export function getRevalidationIdentity(
  body: Record<string, unknown>,
  routePrefix: "c" | "r" | "n" | "v",
): { identity: RevalidationIdentity } | { error: string } {
  const suppliedId = body.id;
  if (
    suppliedId !== undefined &&
    (typeof suppliedId !== "string" || !ID_PATTERN.test(suppliedId))
  ) {
    return { error: "O campo 'id' deve ser o UUID retornado na criação original." };
  }

  let code = typeof body.public_code === "string" ? body.public_code.trim() : "";
  if (typeof body.url === "string") {
    try {
      const path = new URL(body.url, "https://qr.invalid").pathname;
      const match = path.match(/^\/([crnv])\/([0-9a-f]{12})\/?$/i);
      if (!match || match[1].toLowerCase() !== routePrefix) {
        return {
          error: `A URL informada não corresponde ao tipo de documento /${routePrefix}/.`,
        };
      }
      if (code && code.toLowerCase() !== match[2].toLowerCase()) {
        return { error: "A URL e o public_code informados são diferentes." };
      }
      if (!code) code = match[2];
    } catch {
      return { error: "A URL do QR code é inválida." };
    }
  }

  if (!CODE_PATTERN.test(code)) {
    return {
      error:
        "Informe o public_code original (12 caracteres) ou a URL completa do QR code para preservar o mesmo link.",
    };
  }

  return {
    identity: {
      ...(typeof suppliedId === "string" ? { id: suppliedId } : {}),
      public_code: code.toLowerCase(),
    },
  };
}

export function validateRevalidationFields(
  data: Record<string, unknown>,
  keys: string[],
): string | null {
  const missing = keys.find(
    (key) =>
      !Object.hasOwn(data, key) || (typeof data[key] !== "string" && typeof data[key] !== "number"),
  );
  return missing
    ? `Para revalidar, envie todos os campos do documento. Campo ausente ou inválido: ${missing}.`
    : null;
}

export function invalidImageInput(value: unknown, sanitized: string | null): boolean {
  return value !== undefined && value !== null && value !== "" && sanitized === null;
}

export function matchesRevalidationData(
  record: Record<string, unknown>,
  fields: Record<string, string>,
  images: Record<string, string | null> = {},
): boolean {
  const fieldsMatch = Object.entries(fields).every(
    ([key, value]) => String(record[key] ?? "") === value,
  );
  const imagesMatch = Object.entries(images).every(
    ([key, value]) => (record[key] ?? null) === value,
  );
  return fieldsMatch && imagesMatch;
}

export async function ensureRecordForRevalidation<T extends IdentifiableRecord>(options: {
  identity: RevalidationIdentity;
  fields: Record<string, string>;
  images?: Record<string, string | null>;
  getByCode: (code: string) => Promise<T | null>;
  getById: (id: string) => Promise<T | null>;
  createRecord: (identity: RevalidationIdentity) => T;
  insertRecord: (record: T) => Promise<void>;
}): Promise<{ record: T; restored: boolean } | { error: string; status: 409 | 500 }> {
  const { identity, fields, images = {} } = options;
  const [byCode, byId] = await Promise.all([
    options.getByCode(identity.public_code),
    identity.id ? options.getById(identity.id) : Promise.resolve(null),
  ]);
  const existing = byCode ?? byId;

  if (existing) {
    if (
      existing.public_code !== identity.public_code ||
      (identity.id !== undefined && existing.id !== identity.id) ||
      (byCode !== null && byId !== null && byCode.id !== byId.id)
    ) {
      return {
        error: "O ID ou public_code já pertence a outro documento.",
        status: 409,
      };
    }
    if (!matchesRevalidationData(existing, fields, images)) {
      return {
        error: "Esse QR code já existe, mas os dados enviados são diferentes. Nada foi alterado.",
        status: 409,
      };
    }
    return { record: existing, restored: false };
  }

  const candidate = options.createRecord(identity);
  try {
    await options.insertRecord(candidate);
    return { record: candidate, restored: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes("unique") && !message.includes("duplicate")) {
      return {
        error: "Erro ao revalidar documento. Tente novamente.",
        status: 500,
      };
    }

    const [racedByCode, racedById] = await Promise.all([
      options.getByCode(identity.public_code),
      options.getById(candidate.id),
    ]);
    const raced = racedByCode ?? racedById;
    if (
      raced &&
      raced.public_code === identity.public_code &&
      (identity.id === undefined || raced.id === identity.id) &&
      matchesRevalidationData(raced, fields, images)
    ) {
      return { record: raced, restored: false };
    }
    return {
      error: "O ID ou public_code já foi usado por outro documento.",
      status: 409,
    };
  }
}
