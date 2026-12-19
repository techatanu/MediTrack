# Speed

The target is that 95% of searches finish within 500 ms for an account with 1,000 records, and other reads within 300 ms.

Measured on 19 December 2026 with `node scripts/measure-speed.js` in `backend`: 1,000 records with 2 KB of document text each, 200 requests per row, 10 at a time, on a Mac laptop with a local database.

| Request | Median | p95 |
| --- | --- | --- |
| First page of records | 14 ms | 35 ms |
| Filter by type and dates | 11 ms | 12 ms |
| Search titles, notes, tags and inside PDFs | 18 ms | 37 ms |
| One record | 7 ms | 10 ms |

**This is not the live site.** It leaves out the network, the free server is slower, and it can take a minute to wake up.

- [ ] TODO: run k6 against a staging copy on Render and record the results here
