#!/usr/bin/env bash
# Runs the program like the service does: songbook set-password | disable-2fa | version
set -euo pipefail
if [[ $EUID -ne 0 ]]; then
  echo "Please run this as root." >&2
  exit 1
fi
set -a
source /etc/songbook/songbook.env
set +a
cd /var/lib/songbook
exec runuser -u songbook -- /opt/songbook/songbook "$@"
