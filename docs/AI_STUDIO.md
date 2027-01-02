# Dual-Runtime Guide: Vercel Production & Google AI Studio Build

Job Acquisition OS runs from a single codebase on both **Vercel** (production & PR previews) and **Google AI Studio Build** (Express + Vite server) with zero manual compatibility edits.

## How the Two Runtimes Work

| Subsystem | Vercel Production / Preview | Google AI Studio Build / Local Node |
|---|---|---|
| **Server** | Vercel Serverless Functions (`api/**/*.ts`) + static `dist/` | Express server (`server.ts`, respects `PORT`) |
| **Analytics & Speed Insights** | Loaded on `*.vercel.app` only after visitor consent (respects GPC/DNT) | Skipped automatically via `src/lib/runtime.ts` (fails silently if absent) |
| **Job Shard Blob Store** | `@vercel/blob` (lazily imported when `BLOB_READ_WRITE_TOKEN` is set) | In-memory `BlobApi` adapter (`server/blobStore.ts`) + committed `public/data` shards |
| **Dashboard Database** | Postgres (`DATABASE_URL`) → Encrypted Vercel Blob (`BLOB_READ_WRITE_TOKEN`) | Isolated in-memory store (`server/dashboardDb.ts`), zero `pg`/`@vercel/blob` import |
| **Allowed API Origins** | Production + Vercel preview origins | Also allows `*.aistudio.google.com`, `*.run.app`, `*.googleusercontent.com`, `*.scf.usercontent.goog`, and `localhost` (anchored allowlist, no wildcard CORS with credentials) |
| **Framing / Headers** | `X-Frame-Options: DENY` + CSP `frame-ancestors 'none'` in `vercel.json` | Baseline headers (`nosniff`, `Referrer-Policy`, `Permissions-Policy`) without `DENY` so AI Studio's preview iframe renders |

## Environment Variables

All environment variables are optional for booting a preview. Production behavior is byte-for-byte unchanged when they are set.

- `DATABASE_URL` — Postgres connection string (e.g. Neon). When unset, dashboard persistence falls back to encrypted Vercel Blob or in-memory storage.
- `BLOB_READ_WRITE_TOKEN` — Vercel Blob token for daily job shards and encrypted dashboard fallback. When unset, the app serves committed shards and uses in-memory fallback.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — Needed only if you want Google Sign-In and Gmail Sync active in the AI Studio preview (also add the preview origin as an Authorized JavaScript Origin in Google Cloud Console).
- `GEMINI_API_KEY` — Optional server-side Gemini key for public free AI tier (users can always bring their own key in Settings).
- `ADMIN_TOKEN`, `DASHBOARD_VAULT_KEY`, `GMAIL_SYNC_SECRET`, `CRON_SECRET` — Optional admin, encryption, and cron secrets. Never commit secrets or paste them into code.
- `PORT` — Express listen port (defaults to `3000`; automatically respected on AI Studio / Cloud Run).

## Verifying Runtime Mode

Hit `GET /api/health` on either runtime to inspect non-sensitive diagnostics:

```json
{ "ok": true, "status": "healthy", "runtime": "vercel", "storage": "postgres" }
```

## Package Managers

Both `package-lock.json` (npm) and `bun.lock` (bun) are kept in the repository. Standard `npm ci && npm run build` works without Bun installed.
