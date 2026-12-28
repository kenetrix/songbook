#!/usr/bin/env bash
# Installs the latest release and returns to the old version if it does not
# start. Runs as root: by hand, or through songbook-update.service after an
# admin has pressed the button in the app.
#
#   songbook-update.sh                        update
#   songbook-update.sh --install-files <dir>  only copy the files of a release
#
# The data directory belongs to the app. A broken app could place links there,
# so root never reads, writes or deletes file contents in it. That is done with
# the rights of the app.
set -Eeuo pipefail
# The app may not enter the directory of whoever started this, such as /root.
cd /

RELEASES=https://github.com/kenetrix/songbook/releases
ARCHIVE=songbook-linux-amd64.tar.gz
APP=/opt/songbook
DATA=/var/lib/songbook
# Only root may write here, the app reads the status from it.
RESULTS=/var/lib/songbook-update
UNITS=/etc/systemd/system

# name in the release | target | mode
FILES="songbook|$APP/songbook|755
songbook-command.sh|/usr/local/bin/songbook|755
songbook-update.sh|$APP/songbook-update.sh|755
songbook.service|$UNITS/songbook.service|644
songbook-update.service|$UNITS/songbook-update.service|644
songbook-update.path|$UNITS/songbook-update.path|644"

as_app() { runuser -u songbook -- "$@"; }

# Reports errors itself, because "set -e" is off where its result is checked.
install_files() {
  local name target mode
  install -d -m 755 "$APP" "$RESULTS" || return 1
  while IFS='|' read -r name target mode; do
    if [[ -f "$1/$name" ]]; then install -m "$mode" "$1/$name" "$target" || return 1; fi
  done <<<"$FILES"
  systemctl daemon-reload || return 1
  if [[ -f "$UNITS/songbook-update.path" ]]; then
    systemctl enable -q --now songbook-update.path
  fi
}

save_files() {
  local name target mode
  while IFS='|' read -r name target mode; do
    if [[ -f "$target" ]]; then cp "$target" "$1/$name"; fi
  done <<<"$FILES"
}

report() {
  printf '%s\n' "$*" >"$RESULTS/status.new"
  chmod 644 "$RESULTS/status.new"
  mv -f "$RESULTS/status.new" "$RESULTS/status"
}

fail() {
  trap - ERR
  report failed "${latest:--}" "$1"
  echo "Error: $2" >&2
  exit 1
}

is_healthy() {
  local addr _
  addr=$(sed -n 's/^SONGBOOK_ADDR=//p' /etc/songbook/songbook.env)
  for _ in $(seq 60); do
    if curl -fs -m 2 -o /dev/null "http://127.0.0.1:${addr##*:}/healthz"; then return 0; fi
    sleep 0.5
  done
  return 1
}

update() {
  local current backup file
  latest=
  install -d -m 755 "$RESULTS"
  # Also if an update is running already, or systemd would start this forever.
  rm -f "$DATA/update-requested"
  exec 9>"$RESULTS/lock"
  if ! flock -n 9; then
    echo "Another update is running." >&2
    exit 1
  fi
  report running
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  trap 'fail internal "The update was interrupted."' ERR

  current=$("$APP/songbook" version)
  latest=$(curl -fsSL -m 30 -o /dev/null -w '%{url_effective}' "$RELEASES/latest") ||
    fail download "GitHub cannot be reached."
  latest=${latest##*/}
  if [[ ! $latest =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    latest=
    fail download "Could not determine the latest release."
  fi
  if [[ $latest == "$current" ]]; then
    report "done" "$current"
    echo "Songbook is already up to date ($current)."
    return
  fi

  report running "$latest"
  echo "Downloading Songbook $latest"
  mkdir "$tmp/new" "$tmp/old"
  for file in "$ARCHIVE" SHA256SUMS; do
    curl -fsSL -m 300 "$RELEASES/download/$latest/$file" -o "$tmp/$file" || fail download "The download failed."
  done
  (cd "$tmp" && sha256sum --check --quiet --strict SHA256SUMS) || fail damaged "The download is damaged."
  tar -xzf "$tmp/$ARCHIVE" -C "$tmp/new" --no-same-owner

  echo "Backing up the database"
  backup="$DATA/backups/songbook-$(date +%Y%m%d-%H%M%S).db"
  as_app mkdir -p -m 700 "$DATA/backups"
  songbook backup "$backup"
  # The last five are enough.
  as_app find "$DATA/backups" -maxdepth 1 -name 'songbook-*.db' | sort -r | tail -n +6 | as_app xargs -r rm --

  echo "Installing $latest"
  save_files "$tmp/old"
  systemctl stop songbook
  if ! install_files "$tmp/new" || ! systemctl start songbook || ! is_healthy; then
    # The old program cannot read a database that the new one has migrated.
    systemctl stop songbook || true
    install_files "$tmp/old"
    as_app rm -f "$DATA/songbook.db-wal" "$DATA/songbook.db-shm" "$DATA/songbook.db"
    as_app cp "$backup" "$DATA/songbook.db"
    systemctl start songbook
    fail start "$latest does not start. $current is running again with the data from before the update."
  fi
  report "done" "$latest"
  echo "Songbook $latest is running."
}

# Reading everything first lets the script replace itself.
main() {
  case "${1:-}" in
  "") update ;;
  --install-files) install_files "$2" ;;
  *)
    echo "Unknown option: $1" >&2
    exit 1
    ;;
  esac
  exit
}
main "$@"
