# Central de QR Code CNH

Sistema privado para gerar QR codes e páginas de consulta de dados do condutor (CNH).

## Stack

- **Frontend/SSR**: React 19 + TanStack Start + TanStack Router
- **Build**: Vite 8 + `@lovable.dev/vite-tanstack-config`
- **Styling**: Tailwind CSS v4 + shadcn/ui (Radix UI)
- **Auth**: Autenticação própria com senha e cookie de sessão
- **DB**: PostgreSQL gerenciado pelo Replit (`DATABASE_URL`)
- **Runtime**: Bun

## Running the app

```bash
bun run dev
```

Served on port 5000. The workflow "Start application" runs this automatically.

Dependencies are installed with Bun using `bun.lock`. The Vite server binds to
`0.0.0.0:5000` and accepts Replit's preview hosts.

The development database schema is in `database/schema.sql` and has been applied
to this project's development database. It is not executed at application startup.
The historical `supabase/migrations` files do not describe the current data layer.
No Supabase credentials are needed for the current app.

On the first visit, open `/auth` and create the owner account yourself. No default
account or password is provided. Subsequent visits use the login form.

## Key routes

| Route | Description |
|---|---|
| `/` | Landing page — shows "Criar conta" if no owner, "Entrar" otherwise |
| `/auth` | Register (first visit only) or Login |
| `/painel` | Owner dashboard — manage records, API keys |
| `/c/:code` | Public CNH viewer page (QR code destination) |
| `/api/public/v1/cnh` | REST API (GET list/single, POST create) |

## Auth architecture

- **No Supabase** — fully local, no external services needed
- Owner registration: one-time only (form disappears after first signup)
- Session: random 64-char hex token, stored in PostgreSQL, sent as `HttpOnly; SameSite=Strict` cookie
- Passwords: PBKDF2-SHA512, 100k iterations (Node `crypto` module)
- CSRF: built-in TanStack Start CSRF middleware protects all server functions
- API keys: `cnh_live_<48hex>`, SHA-256 hash stored (raw key shown once, never again)

## Data

All data lives in PostgreSQL: `owners`, `sessions`, `cnh_records`, `api_keys`,
`rg_records`, `chn_records`, and `crlv_records`. Document fields use JSONB.
The app reads the managed `DATABASE_URL` from the environment; never commit
connection strings or credentials. The old `data/db.json` store is not used.

The first successful registration creates the single owner; a database-level
unique index prevents concurrent or later registrations. The owner can sign in
normally afterward.

In the owner panel, download a ZIP backup containing all CNH, RG, CHN, and CRLV
records, photos, and QR codes as SVGs. Import accepts the panel's own ZIP format.
Restore is additive and transactional: exact duplicates are skipped; conflicting
IDs/codes or invalid data abort the entire import. API keys and sessions are
intentionally excluded; generate fresh API keys after restoring. QR codes in a
backup use the hostname from the download request.

Backups now use streaming ZIP v2 with individual record JSON files, SVGs, and
SHA-256 integrity checks. Legacy ZIP v1 imports remain supported. Import parts
are staged in `backup_imports` and `backup_import_chunks`; the final transaction
is all-or-nothing. Apply schema changes only to development; Publish handles the
production schema. Never add startup-time migrations. See `TRANSFERENCIA.md`.
The owner panel paginates 25 lightweight records and loads full images/details
only when needed; public API contracts and QR encoding remain unchanged.

## API usage

```bash
# Create a record
curl -X POST https://<host>/api/public/v1/cnh \
  -H "x-api-key: cnh_live_..." \
  -H "Content-Type: application/json" \
  -d '{"nome": "João Silva", "cpf": "123.456.789-00", ...}'

# Response includes: id, public_code, url, qr_code (base64 data URL)
```

## User preferences

- Keep Portuguese language in UI and code comments (original project language).
