#!/bin/sh
# Prepare the storage directory as root, then drop to the image's node user.
set -eu

if ! storage_dir=$(node /app/scripts/docker-entrypoint.mjs print-storage); then
  exit 1
fi

mkdir -p "${storage_dir}"
chown node:node "${storage_dir}"

export KUBO_STORAGE_DIR="${storage_dir}"
export HOME=/home/node
export USER=node
export LOGNAME=node

cd /app
exec setpriv --reuid=node --regid=node --init-groups --inh-caps=-all \
  node scripts/docker-entrypoint.mjs "$@"
