#!/usr/bin/env bash
# Installs and updates Songbook inside its container.
# deploy/proxmox.sh copies it there, later "songbook update" runs it.
set -euo pipefail

readonly APP_DIR=/opt/songbook
readonly CONFIG_DIR=/etc/songbook
readonly DATA_DIR=/var/lib/songbook
readonly BACKUP_DIR=$DATA_DIR/backups
readonly KEPT_BACKUPS=5
readonly ASSET=songbook-linux-amd64.tar.gz

info() { printf ' - %s\n' "$*"; }
fail() {
  printf 'Error: %s\n' "$*" >&2
  exit 1
}

# github <path below the repository> <media type>
# The token goes through stdin, so it does not show up in the process list.
github() {
  curl -fsSL --retry 3 --config - -H "Accept: $2" \
    "${SONGBOOK_GITHUB_API:-https://api.github.com}/repos/$SONGBOOK_REPO/$1" \
    <<<"header = \"Authorization: Bearer $GITHUB_TOKEN\""
}

load_release() {
  release="$(github releases/latest application/vnd.github+json)" ||
    fail "cannot read the latest release of $SONGBOOK_REPO. Has the token in $CONFIG_DIR/github.conf expired?"
  latest="$(jq -er .tag_name <<<"$release")"
}

download_asset() {
  local id
  id="$(jq -er --arg name "$1" '.assets[] | select(.name == $name) | .id' <<<"$release")" ||
    fail "release $latest has no file $1"
  github "releases/assets/$id" application/octet-stream >"$staging/$1"
}

# Leaves the checked files of the release in $staging.
download_release() {
  staging="$(mktemp -d)"
  trap 'rm -rf "$staging"' EXIT
  download_asset "$ASSET"
  download_asset SHA256SUMS
  (cd "$staging" && sha256sum --check --quiet --strict SHA256SUMS) || fail "the download is damaged"
  tar -xzf "$staging/$ASSET" -C "$staging" --no-same-owner songbook container.sh songbook.service
}

# Moving instead of overwriting keeps running programs intact.
place() {
  install -m "$3" "$1" "$2.new"
  mv -f "$2.new" "$2"
}

place_release() {
  place "$staging/songbook" "$APP_DIR/songbook" 755
  place "$staging/container.sh" "$APP_DIR/container.sh" 755
  place "$staging/songbook.service" /etc/systemd/system/songbook.service 644
  systemctl daemon-reload
}

wait_until_healthy() {
  for _ in $(seq 60); do
    if curl -fs -o /dev/null http://127.0.0.1:8080/healthz; then return 0; fi
    sleep 0.5
  done
  return 1
}

# Runs the program like the service does, but for any command.
place_command() {
  cat >"$staging/command" <<'COMMAND'
#!/usr/bin/env bash
# Usage: songbook update | set-password [name] | disable-2fa [name] | version
set -euo pipefail
if [[ $EUID -ne 0 ]]; then
  echo "Please run this as root." >&2
  exit 1
fi
if [[ ${1-} == update ]]; then exec /opt/songbook/container.sh update; fi
set -a
source /etc/songbook/songbook.env
set +a
cd /var/lib/songbook
exec runuser -u songbook -- /opt/songbook/songbook "$@"
COMMAND
  place "$staging/command" /usr/local/bin/songbook 755
}

install_app() {
  export DEBIAN_FRONTEND=noninteractive
  info "Installing system packages"
  apt-get -qq update
  # unattended-upgrades installs security updates of Debian on its own.
  apt-get -qq install -y ca-certificates curl jq unattended-upgrades >/dev/null
  id songbook &>/dev/null ||
    useradd --system --home-dir "$DATA_DIR" --shell /usr/sbin/nologin songbook
  install -d -m 700 -o songbook -g songbook "$DATA_DIR"
  install -d -m 755 "$APP_DIR" "$CONFIG_DIR"

  load_release
  info "Installing Songbook $latest"
  download_release
  place_release
  place_command
  systemctl enable --quiet songbook
  systemctl restart songbook
  wait_until_healthy || fail "Songbook does not start, see: journalctl -u songbook"
  info "Songbook $latest is running"
}

backup_database() {
  install -d -m 700 -o songbook -g songbook "$BACKUP_DIR"
  backup="$BACKUP_DIR/songbook-$(date +%Y%m%d-%H%M%S).db"
  /usr/local/bin/songbook backup "$backup"
  find "$BACKUP_DIR" -maxdepth 1 -name 'songbook-*.db' | sort -r | tail -n +$((KEPT_BACKUPS + 1)) | xargs -r rm --
}

# The old program cannot read a database that the new one has migrated.
roll_back() {
  systemctl stop songbook || true
  place "$staging/previous" "$APP_DIR/songbook" 755
  place "$staging/previous.service" /etc/systemd/system/songbook.service 644
  systemctl daemon-reload
  rm -f "$DATA_DIR"/songbook.db-wal "$DATA_DIR"/songbook.db-shm
  install -m 600 -o songbook -g songbook "$backup" "$DATA_DIR/songbook.db"
  systemctl start songbook
  wait_until_healthy || fail "neither the new nor the old version starts, see: journalctl -u songbook"
}

update_app() {
  local current
  current="$("$APP_DIR/songbook" version)"
  load_release
  if [[ $current == "$latest" ]]; then
    info "Songbook $current is up to date"
    return
  fi
  info "Updating Songbook $current to $latest"
  download_release
  cp "$APP_DIR/songbook" "$staging/previous"
  cp /etc/systemd/system/songbook.service "$staging/previous.service"
  backup_database
  info "Database saved to $backup"
  place_release
  place_command
  # A failing start is handled below.
  systemctl restart songbook || true
  if ! wait_until_healthy; then
    roll_back
    fail "version $latest does not start. $current is running again with the data from before the update."
  fi
  info "Songbook $latest is running"
}

main() {
  [[ $EUID -eq 0 ]] || fail "please run this as root"
  # The host script runs with a stricter one, which "pct exec" may pass on.
  umask 022
  # shellcheck source=/dev/null
  source "$CONFIG_DIR/github.conf"
  case "${1-}" in
    install) install_app ;;
    update) update_app ;;
    *) fail "usage: container.sh install | update" ;;
  esac
}

main "$@"
