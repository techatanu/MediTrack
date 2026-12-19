# 1. Where files are kept

**Status:** Cloudinary for now. Look again before real users depend on it.

| | Cloudinary (in use) | AWS S3, Mumbai | Cloudflare R2 |
| --- | --- | --- | --- |
| Private files, short-lived links | Yes | Yes | Yes |
| Browser uploads straight to it | Yes, signed | Yes, signed | Yes, signed |
| You choose the country | Depends on the plan | Yes, India | Region hints only |
| Your own encryption keys | No | Yes (KMS) | Partly |
| Set up already | Yes | No | No |

**Why Cloudinary stays for now:** it works, and moving has a cost but no benefit users would notice yet.

**What would change this:** needing files to stay in India, or needing control of the keys. S3 in Mumbai is the better fit for medical papers then.

**Keeping it cheap to change:** only `services/fileStorage.js` knows about Cloudinary, and a local-disk version of it already exists for development. Check provider limits and prices again when deciding; they are not recorded here because they change.
