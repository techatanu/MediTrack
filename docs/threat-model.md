# Threat model

What MediTrack protects, from whom, and how. Update it when a feature changes the picture.

## What we protect

1. Medical files and the details, notes and health cards around them.
2. The fact that someone has a record at all (a title can reveal a diagnosis).
3. Accounts: passwords, sessions, login codes, share links.

## From whom, and how

| Threat | Protection | Where |
| --- | --- | --- |
| Another user reads or changes your data | One access rule applied to every query; a test on every route | `policies/access.js`, `tests/access.test.js` |
| Password guessing | Waits after failed logins per account and per IP; warning email; optional login codes | `loginThrottle.js`, `twoFactor.js` |
| Stolen session | 15-minute token kept in memory; rotating refresh cookie that scripts can't read; reuse ends the session | `sessions.js` |
| Malicious script in the page (XSS) | Strict Content-Security-Policy; PDFs are drawn as pictures, never run | `vercel.json`, `PdfPages.jsx` |
| Cross-site requests (CSRF) | SameSite=Strict cookie and an Origin check | `trustedOrigin.js` |
| Malicious upload | Type checked from the file's contents; size limit; virus scan where ClamAV is set up | `uploads.js`, `malwareScan.js` |
| Leaked file link | Links expire in 5 minutes; share links never expose storage addresses | `fileStorage.js`, `shareController.js` |
| Guessed or forwarded share link | 256-bit secret, optional PIN with 5 tries, expiry, revocation, every visit logged | `shares.js` |
| Stolen database copy | Passwords and all link tokens are hashed; login-code secrets are encrypted with a key that isn't in the database | `User.js`, `twoFactor.js` |
| Copying everything with a script | Limits per user on requests, uploads and file links; export needs the password | `rateLimit.js` |
| Hostile PDF attacks the server | Text is read in a separate thread with a time and memory limit | `jobs/pdfText.js` |
| Health data leaks through logs or error reports | Only ids of requests, error types and code locations are kept | `logger.js`, `errorTracking.js` |
| Quiet misuse | Append-only access history the user can read | `AuditEvent.js` |

## Encryption and keys

- In transit: HTTPS everywhere.
- At rest: we rely on MongoDB Atlas and Cloudinary encrypting their disks. Check this for the plan in use.
- `JWT_SECRET` signs access tokens and derives the key for login-code secrets. Keep it only in Render's environment settings. Re-encrypt those secrets before changing it, or the people using login codes will need their recovery codes.
- `CLOUDINARY_API_SECRET` can open every file. Rotate it if anyone who had it leaves.

## Known gaps

- **Notes and titles are not encrypted field by field.** Someone with full database access can read them. Search would not work on encrypted text.
- **Virus scanning is off in production** until there is a server with room for ClamAV (about 2 GB of memory). File types are still checked.
- **Without `REDIS_URL`, rate limits are kept in memory**, so they reset on restart and apply per server.
- **The database administrator can read and delete the access history.** It shows misuse of accounts, not misuse by an administrator.
