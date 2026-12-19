# Backups

## What we aim for

- **At most 24 hours of lost changes** (RPO), with one backup a day.
- **Back within 4 hours** (RTO): create a cluster, restore, change `MONGO_URI`, redeploy.

These are targets. Write the measured time here after each drill.

| Drill | Backup size | Restore time | Result |
| --- | --- | --- | --- |
| TODO: first drill with production data | | | |

CI backs up, encrypts and restores the Docker database on every push, and compares every document, so the scripts are known to work.

## Making one

Needs the [MongoDB Database Tools](https://www.mongodb.com/docs/database-tools/) and `openssl`.

```bash
MONGO_URI='mongodb+srv://…/meditrack' BACKUP_PASSWORD='…' scripts/backup.sh backups/$(date +%F).gz.enc
```

Keep the password away from the backups, such as in a password manager. Without it they can't be opened. Delete backups after 30 days: the privacy notice promises that deleted accounts are gone from them by then.

Files are in Cloudinary and are **not** in these backups. Turn on Cloudinary's own backup if your plan has it.

## Drill, every three months

1. Restore into another database name: `scripts/restore.sh backups/<file> meditrack meditrack-drill`. Time it.
2. Compare the number of `users`, `records` and `files` with production.
3. Start the API locally against `meditrack-drill`, log in, and open a record.
4. Delete `meditrack-drill` and fill in the table above.
