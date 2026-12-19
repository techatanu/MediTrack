#!/usr/bin/env bash
# Saves an encrypted copy of the database. Files in Cloudinary are not included.
#   MONGO_URI=... BACKUP_PASSWORD=... scripts/backup.sh backups/2026-12-19.gz.enc
# Needs mongodump (MongoDB Database Tools) and openssl.
set -euo pipefail
: "${MONGO_URI:?Set MONGO_URI}" "${BACKUP_PASSWORD:?Set BACKUP_PASSWORD, and keep it somewhere other than the backup}"
out=${1:?Say where to save the backup}

mkdir -p "$(dirname "$out")"
umask 077
# The address goes in a file: on the command line, other programs could read the password in it.
config=$(mktemp)
trap 'rm -f "$config"' EXIT
printf 'uri: "%s"\n' "$MONGO_URI" > "$config"

mongodump --config "$config" --archive --gzip --quiet |
  openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:BACKUP_PASSWORD -out "$out.partial"
mv "$out.partial" "$out" # so an interrupted backup never looks finished
echo "Saved $out ($(wc -c < "$out" | tr -d ' ') bytes)"
