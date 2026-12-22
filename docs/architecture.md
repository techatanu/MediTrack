# MediTrack architecture and implementation boundary

## Current application

MediTrack is the existing MERN application in this repository. The React/Vite client talks to the Express API under `/api`; the API uses 15-minute JWT access tokens with rotating refresh tokens, Mongoose/MongoDB, and Cloudinary for private report files. Controllers reach reports and doctors only through `src/repositories`, which adds the access rule from `src/policies/access.js` to every query; ESLint blocks importing those models in a controller. `tests/access.test.js` checks on every route that one user cannot touch another's data, and fails if a route is added without a check. Cloudinary assets use authenticated delivery, and the API issues short-lived signed download URLs after an ownership check.

The current records workflow supports record details and files. Browsers send files straight to storage with a short-lived signature; the API then checks each file's contents, size and hash before it becomes part of a record. It does not extract text from uploaded files or create structured medical data. The public landing page's assistant example is fictional UI content and is not wired to the backend.

## Local setup

1. Install Node.js compatible with the package lockfiles.
2. In `backend`, run `npm ci`, copy `.env.example` to `.env`, and configure MongoDB, JWT, Cloudinary, and the frontend origin.
3. In `frontend`, run `npm ci`. Vite forwards `/api` to the backend on port 5050; set `API_URL` if it runs elsewhere.
4. Start the backend with `npm run dev` in `backend`, then start Vite with `npm run dev` in `frontend`.

Never commit populated `.env` files or use real patient data for demos or tests. Current `.env.example` files document the existing backend and frontend settings.

See also the [threat model](threat-model.md) and the [incident runbook](incident-runbook.md).

## Background jobs

The API's own process runs them by default. With `REDIS_URL` they go through BullMQ and survive restarts, and with `RUN_JOBS=false` a separate worker (`npm run worker`) does them, as in Docker. A job is tried three times, waiting longer each time. The database records what is left to do, and a check every 10 minutes picks up anything that was lost.

- `readFile`: reads the text inside a PDF for search, then looks for lab results and medicines. Those stay suggestions until the user confirms them, and only confirmed ones reach charts and summaries. A file that can't be read shows why on the record, with a "Try again" button.
- `reminders`: emails people the day before a follow-up, between 9:00 and midnight in India.
- `tidyUp`: deletes files that were uploaded but never saved, and finds PDFs still to be read.

Render's free server sleeps when nobody uses it, and no jobs run then. A reminder is missed if it sleeps from 9:00 to midnight.

## Data model

With `DATA_MODEL=v1` (the default), a Report holds its details and at most one file. With `v2`:

- **User**: the login.
- **Profile**: a person whose records are kept in the account. Everyone has one `self` profile; family profiles have no API yet.
- **Record**: one visit or document of one profile.
- **File**: one upload belonging to a record, in page order, with its SHA-256 hash and processing status.

The API returns the same JSON for both, so the frontend does not change. The report tests run against both.

### Switching to data model v2

1. Take a backup with `mongodump`, unless your Atlas plan already makes them.
2. If any files still have public URLs, run `npm run migrate:uploads -- --apply`.
3. Run `npm run migrate:records`. It is a dry run: it writes nothing and lists anything that could not be copied. To rehearse the whole switch, restore the backup to another database and add `-- --apply` there.
4. Set `DATA_MODEL=v2` on the API and restart it.
5. Restart it once more a few minutes later. This picks up any report that was added or edited on the old instance while the new one was starting.

At startup the server checks every report, copies each one to a Record and File with the same id, reads the copies back and compares every field. If any report cannot be copied exactly, it logs why, by id and field name, and does not start. Reports are never edited; one is removed only when the user deletes that record.

Do not switch back to `v1` once people are using `v2`: records added or edited in `v2` would not show. Delete the `reports` collection only after `v2` has run well for a while.

## Running the API on Vercel

This is being tested and is not serving the live site yet, which still uses Render.

`backend/index.js` runs the same app as a Vercel Function. It connects to MongoDB on the first request, and answers 503 if it can't; the next request tries again. `src/server.js` is unchanged.

Set the project's root directory to `backend`. `backend/vercel.json` puts it in Mumbai (`bom1`), because the database is there. Set these variables (`backend/.env.example` describes them):

- Required: `MONGO_URI`, `JWT_SECRET`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- For the website and email: `FRONTEND_URL`, `BREVO_API_KEY`, `EMAIL_FROM`
- Optional: `NODE_ENV`, `TRUST_PROXY`, `DATA_MODEL`, `STORAGE_QUOTA_MB`, `REDIS_URL`, `SENTRY_DSN`, `CORS_PREVIEW_ORIGIN_REGEX`

Current limits:

- Background jobs do not run there yet, and neither does the copying of old reports at startup, so keep `DATA_MODEL=v1`.
- Emails sent after the response, such as the sign-up confirmation, may be delayed or lost, because an instance can be paused once it has answered.
- Without `REDIS_URL`, each instance keeps its own rate-limit counters.
- Request bodies over 4.5 MB are refused, so `v1` uploads above that size fail.

## AI and OCR work required

The following pieces must be added before the product can claim AI-assisted document understanding:

- An authenticated document processing job model and durable worker.
- PDF text extraction and a configurable OCR/vision provider for scanned documents, with consent, provider retention review, timeouts, and failure states.
- Schema-validated extraction that preserves raw text, page references, uncertainty, and user corrections.
- Per-owner document chunks and embeddings with an indexed retrieval store, document filters, and deletion cleanup.
- A configurable LLM service that only receives authorized retrieved evidence, validates citations against source pages, rejects prompt instructions embedded in uploaded files, and declines unsupported claims.
- Conversation/message persistence and authenticated APIs for single-record and user-selected multi-record scopes.
- Rate limits, usage limits, safety checks, and isolation tests for every retrieval and mutation route.

No OCR, embedding, vector-index, RAG, conversation, or AI-provider credentials are configured in this repository today. Avoid sending patient information to an external provider until explicit in-product consent and provider retention terms have been addressed. No paid services are provisioned by this change.

## Deployment

The README records the existing Vercel frontend and Render backend arrangement. Before deployment, configure the Vercel build root as `frontend`, set the Render service root as `backend`, configure the backend environment variables from `backend/.env.example`, and restrict CORS to the real frontend origin. The browser calls the API at `/api` on the frontend's own domain, and `frontend/vercel.json` forwards it to Render; without that, browsers would block the refresh cookie as cross-site. Keep `TRUST_PROXY` at 1: the Render URL is also public, and a higher value would let callers forge their IP address and dodge the rate limits. Users arriving through Vercel can share an IP address, so the per-IP limits are generous and failed logins are also limited per account.

To check what is live, open `/api/health`: `commit` is the deployed Git commit.

Authenticator secrets are encrypted with a key derived from `JWT_SECRET`. Re-encrypt them before rotating it, or those users will need their recovery codes to log in. Confirm Cloudinary authenticated delivery and database access in the target environment. No production deployment was made as part of this work.
