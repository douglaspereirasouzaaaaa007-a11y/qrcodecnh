-- Esquema do banco de desenvolvimento, compatível com src/lib/db.ts.
-- Aplicar uma vez no banco de desenvolvimento; não executar na inicialização.
BEGIN;

-- Área temporária de restauração: nenhuma parte altera os documentos antes
-- da confirmação atômica. A expiração é renovada a cada parte recebida.
CREATE TABLE IF NOT EXISTS owners (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- O primeiro cadastro é o único dono, inclusive para tentativas concorrentes.
CREATE UNIQUE INDEX IF NOT EXISTS owners_single_owner_idx ON owners ((true));

CREATE TABLE IF NOT EXISTS backup_imports (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '2 hours'
);
CREATE TABLE IF NOT EXISTS backup_import_chunks (
  import_id text NOT NULL REFERENCES backup_imports(id) ON DELETE CASCADE,
  sequence integer NOT NULL CHECK (sequence >= 0),
  records jsonb NOT NULL,
  PRIMARY KEY (import_id, sequence)
);
CREATE INDEX IF NOT EXISTS backup_imports_expires_idx ON backup_imports(expires_at);

CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS cnh_records (
  id text PRIMARY KEY,
  public_code text NOT NULL UNIQUE,
  foto_url text,
  origem text NOT NULL DEFAULT 'painel',
  fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS api_keys (
  id text PRIMARY KEY,
  name text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  key_prefix text NOT NULL,
  revoked boolean NOT NULL DEFAULT false,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rg_records (
  id text PRIMARY KEY,
  public_code text NOT NULL UNIQUE,
  digital_1_url text,
  digital_2_url text,
  origem text NOT NULL DEFAULT 'painel',
  fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chn_records (
  id text PRIMARY KEY,
  public_code text NOT NULL UNIQUE,
  foto_url text,
  origem text NOT NULL DEFAULT 'painel',
  fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crlv_records (
  id text PRIMARY KEY,
  public_code text NOT NULL UNIQUE,
  origem text NOT NULL DEFAULT 'painel',
  fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cnh_records_page_idx ON cnh_records(created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS rg_records_page_idx ON rg_records(created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS chn_records_page_idx ON chn_records(created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS crlv_records_page_idx ON crlv_records(created_at DESC, id DESC);

COMMIT;
