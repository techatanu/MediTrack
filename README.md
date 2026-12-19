# MediTrack

[![CI](https://github.com/techatanu/MediTrack/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/techatanu/MediTrack/actions/workflows/ci.yml)

A private place to keep your medical reports and prescriptions.

**Live app:** https://medi-track-lemon.vercel.app

<!-- TODO: add a demo GIF (sign up, upload, find a report) using made-up data. -->

## The problem

Medical reports, prescriptions and test results end up scattered across photos, WhatsApp chats and paper files. They are hard to find when they matter most: in an emergency, or when a doctor asks what the last report said.

## What works today

- Sign up, log in, edit your profile, and change your email or password
- Confirm your email address, and reset a forgotten password
- Turn on two-step login with an authenticator app, with recovery codes as a backup
- See which devices are signed in, and sign out one or all of them
- Keep a personal list of doctors
- Photograph or upload papers (PDF, JPG, PNG or WEBP): several pages per record, up to 20 files at once
- Edit, tag and search records, and filter them by type, doctor, tag and date
- Keep up to 6 family profiles, each with a health card for emergencies
- Share chosen records with a doctor by link or QR code, with an expiry and an optional PIN
- Check the lab results and medicines read from a PDF, then see them as charts and on a one-page sheet for the doctor
- Find words inside PDFs, and get an email the day before a follow-up
- See who opened your records, export everything as a ZIP, or delete your account
- Install it on a phone; on Android it then appears in WhatsApp's share menu

Several pages per record, family profiles, tags and sharing need `DATA_MODEL=v2` on the API. Docker turns it on; see [switching to data model v2](docs/architecture.md#switching-to-data-model-v2).

**Not built yet:** reading photos and scans (OCR), and all AI features. Reading a PDF uses fixed rules, not AI; [how well it works](docs/evaluation.md). The assistant on the landing page is a demo that uses fictional data.

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>React + Vite, on Vercel] -->|/api, forwarded by Vercel| A[API<br/>Express, on Render]
  A -->|accounts, doctors, report details| M[(MongoDB Atlas)]
  A -->|private files| C[(Cloudinary)]
  A -->|link valid for 5 minutes| B
  B -->|opens the link| C
```

More detail: [docs/architecture.md](docs/architecture.md), and why things are the way they are: [file storage](docs/decisions/0001-file-storage.md), [sessions](docs/decisions/0002-sessions.md), [background jobs](docs/decisions/0003-background-jobs.md). Also [speed measurements](docs/performance.md).

## Security

- Every query for reports and doctors is filtered by the signed-in user.
- Files are private. The API checks ownership, then issues a signed link that expires in 5 minutes.
- File types are checked from the file's contents, not its name, before anything is stored.
- Passwords are hashed with bcrypt, and changing one signs out every other session.
- The access token lasts 15 minutes and is kept only in memory. A refresh token in an httpOnly, SameSite cookie is replaced on every use and stored hashed. Reusing an old one ends that session.
- Signing out a device takes effect on its next request.
- After 5 failed logins an account must wait, starting at 1 minute and doubling up to 15.
- Two-step login codes work once. The authenticator secret is stored encrypted and recovery codes hashed.
- Login, signup and password checks are also rate-limited, and request bodies are validated with zod.

- Email links work once, expire (24 hours to confirm an address, 30 minutes to reset a password) and are stored hashed. Asking for a reset never reveals whether an account exists.

Known gaps: virus scanning needs a ClamAV server (`CLAMAV_HOST`) and is off without one, and the [backup drill](docs/backups.md) has not been done on production data yet. See the [threat model](docs/threat-model.md) and [incident runbook](docs/incident-runbook.md).

## Run it locally

### With Docker

```bash
git clone https://github.com/techatanu/MediTrack.git
cd MediTrack
docker compose up
```

Open http://localhost:5173. Emails the app sends appear at http://localhost:8025. Nothing to set up: uploaded files stay in a Docker volume.

### Without Docker

You need Node.js 22 (22.13 or later), a MongoDB database and a Cloudinary account.

```bash
cd backend
npm ci
cp .env.example .env   # then fill in the required values
npm run dev
```

In a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

## Tests

Run these in `backend` or `frontend`:

```bash
npm test
npm run lint
```

With `docker compose up` running, `npm run test:e2e` in `frontend` tests the app in a real browser (first run `npx playwright install chromium`).

Backend tests use an in-memory MongoDB, so they need no database or keys. CI runs lint, tests, a dependency audit, the frontend build, and browser tests against the Docker setup on every push to `main` and every pull request.

## API

All routes are under `/api`. All except signup, login, refresh, logout, health and the emailed-link routes need an `Authorization: Bearer <token>` header.

| Method | Route | What it does |
| --- | --- | --- |
| POST | `/users/signup` | Create an account |
| POST | `/users/login` | Log in |
| POST | `/users/refresh` | Swap the refresh cookie for a new access token |
| POST | `/users/verify-email` | Confirm an address with an emailed token |
| POST | `/users/verify-email/resend` | Send that email again (signed in) |
| POST | `/users/forgot-password` | Email a reset link |
| POST | `/users/reset-password` | Set a new password with an emailed token |
| POST | `/users/logout` | End this session |
| GET, DELETE | `/users/sessions` | List signed-in devices, or sign out all of them |
| DELETE | `/users/sessions/:id` | Sign out one device |
| POST | `/users/2fa/setup`, `/enable`, `/disable` | Manage two-step login |
| GET, PUT | `/users/profile` | Read or update your profile |
| PUT | `/users/profile/password` | Change your password |
| GET, POST | `/doctors` | List or add doctors |
| PUT, DELETE | `/doctors/:id` | Update or delete a doctor |
| GET, POST | `/reports` | List, search or upload reports |
| GET, PUT, DELETE | `/reports/:id` | Read, update or delete a report |
| GET | `/reports/:id/file` | Get a short-lived link to the file |
| GET | `/reports/:id/files/:fileId` | Get a short-lived link to one page (v2) |
| POST | `/uploads` | Get permission to send files straight to storage (v2) |
| GET, POST | `/profiles` | List or add family profiles (v2) |
| PUT, DELETE | `/profiles/:id` | Update or delete one, with its records (v2) |
| GET, PUT | `/reports/:id/findings` | What was read from a record, and what the user confirmed (v2) |
| GET | `/summary?profile=` | Confirmed lab results and medicines of one person (v2) |
| GET, POST | `/shares` | List or create share links (v2) |
| DELETE | `/shares/:id` | Turn off a share link (v2) |
| POST | `/shared`, `/shared/file` | Open a share link, without an account (v2) |
| GET, POST | `/users/consents` | See or give consent |
| GET | `/users/access-history`, `/users/storage` | Who opened what, and space used |
| POST | `/users/export`, `/users/delete-account` | Take or delete everything |
| GET | `/health` | Health check |

## Tech

React 18, React Router 7, Vite, Axios · Node.js 22, Express 5, Mongoose 9, zod · MongoDB Atlas · Cloudinary · Jest, Supertest, Vitest, Testing Library, Playwright · GitHub Actions
