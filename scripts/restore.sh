#!/usr/bin/env bash
# Restores a backup made by backup.sh into a different database, so a drill can't overwrite
# the real one.
#   MONGO_URI=<address to restore to> BACKUP_PASSWORD=... \
#     scripts/restore.sh backups/2026-12-19.gz.enc meditrack meditrack-restored
set -euo pipefail
: "${MONGO_URI:?Set MONGO_URI}" "${BACKUP_PASSWORD:?Set BACKUP_PASSWORD}"
file=${1:?Which backup?} from=${2:?Database name in the backup?} to=${3:?Database to restore into?}
[ "$from" != "$to" ] || { echo "Restore into a database with another name." >&2; exit 1; }

config=$(mktemp)
trap 'rm -f "$config"' EXIT
chmod 600 "$config"
printf 'uri: "%s"\n' "$MONGO_URI" > "$config"

openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass env:BACKUP_PASSWORD -in "$file" |
  mongorestore --config "$config" --archive --gzip --quiet --nsFrom="$from.*" --nsTo="$to.*"
echo "Restored into $to"
