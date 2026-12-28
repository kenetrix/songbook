#!/usr/bin/env bash
# Install scripts (install/, ct/headers/) are fetched from this repository, the framework itself from community-scripts
export COMMUNITY_SCRIPTS_URL="${COMMUNITY_SCRIPTS_URL:-https://raw.githubusercontent.com/kenetrix/songbook/main/proxmox}"
_cs_boot="${COMMUNITY_SCRIPTS_CORE_DIR:-$(dirname "${BASH_SOURCE[0]}")/../../core}/core/build.func"
source "$_cs_boot" 2>/dev/null || source <(curl -fsSL "${COMMUNITY_SCRIPTS_CORE_URL:-https://raw.githubusercontent.com/community-scripts/core/main}/core/build.func")
# Source: https://github.com/kenetrix/songbook

APP="Songbook"
var_tags="${var_tags:-music}"
var_cpu="${var_cpu:-1}"
var_ram="${var_ram:-512}"
var_disk="${var_disk:-4}"
var_os="${var_os:-debian}"
var_version="${var_version:-13}"
var_arm64="${var_arm64:-no}"
var_unprivileged="${var_unprivileged:-1}"

header_info "$APP"
variables
color
catch_errors

function songbook_is_healthy() {
  local _
  for _ in $(seq 60); do
    if curl -fs -o /dev/null http://127.0.0.1:8080/healthz; then return 0; fi
    sleep 0.5
  done
  return 1
}

function update_script() {
  header_info
  if [[ ! -x /opt/songbook/songbook ]]; then
    msg_error "No ${APP} Installation Found!"
    exit
  fi

  local app=/opt/songbook data=/var/lib/songbook unit=/etc/systemd/system/songbook.service
  local releases=https://github.com/kenetrix/songbook/releases
  local current latest tmp backup
  current=$("$app/songbook" version)
  latest=$(curl -fsSL -o /dev/null -w '%{url_effective}' "$releases/latest")
  latest=${latest##*/}
  if [[ ! $latest =~ ^v[0-9] ]]; then
    msg_error "Could not determine the latest release"
    exit 1
  fi
  if [[ $latest == "$current" ]]; then
    msg_ok "${APP} is already up to date (${current})"
    exit
  fi

  msg_info "Downloading ${APP} ${latest}"
  tmp=$(mktemp -d)
  curl -fsSL "$releases/download/$latest/songbook-linux-amd64.tar.gz" -o "$tmp/songbook-linux-amd64.tar.gz"
  curl -fsSL "$releases/download/$latest/SHA256SUMS" -o "$tmp/SHA256SUMS"
  if ! (cd "$tmp" && sha256sum --check --quiet --strict SHA256SUMS); then
    msg_error "The download is damaged"
    exit 1
  fi
  tar -xzf "$tmp/songbook-linux-amd64.tar.gz" -C "$tmp" --no-same-owner
  msg_ok "Downloaded ${APP} ${latest}"

  msg_info "Backing up Database"
  backup="$data/backups/songbook-$(date +%Y%m%d-%H%M%S).db"
  install -d -m 700 -o songbook -g songbook "$data/backups"
  songbook backup "$backup"
  # The last five are enough
  find "$data/backups" -maxdepth 1 -name 'songbook-*.db' | sort -r | tail -n +6 | xargs -r rm --
  msg_ok "Backed up Database to ${backup}"

  msg_info "Updating ${APP} to ${latest}"
  systemctl stop songbook
  cp "$app/songbook" "$tmp/songbook.old"
  cp "$unit" "$tmp/songbook.service.old"
  install -m 755 "$tmp/songbook" "$app/songbook"
  install -m 755 "$tmp/songbook-command.sh" /usr/local/bin/songbook
  install -m 644 "$tmp/songbook.service" "$unit"
  systemctl daemon-reload
  systemctl start songbook || true
  if ! songbook_is_healthy; then
    # The old program cannot read a database that the new one has migrated
    systemctl stop songbook || true
    install -m 755 "$tmp/songbook.old" "$app/songbook"
    install -m 644 "$tmp/songbook.service.old" "$unit"
    rm -f "$data/songbook.db-wal" "$data/songbook.db-shm"
    install -m 600 -o songbook -g songbook "$backup" "$data/songbook.db"
    systemctl daemon-reload
    systemctl start songbook
    rm -rf "$tmp"
    msg_error "${latest} does not start. ${current} is running again with the data from before the update."
    exit 1
  fi
  rm -rf "$tmp"
  msg_ok "Updated ${APP} to ${latest}"
  msg_ok "Updated successfully!"
  exit
}

start
build_container
description

msg_ok "Completed successfully!\n"
echo -e "${CREATING}${GN}${APP} setup has been successfully initialized!${CL}"
echo -e "${INFO}${YW}Access it using the following URL:${CL}"
echo -e "${TAB}${GATEWAY}${BGN}http://${IP}:8080${CL}"
if CREDENTIALS=$(pct exec "$CTID" -- cat /root/songbook.creds 2>/dev/null); then
  echo -e "${INFO}${YW}Administrator login (also in /root/songbook.creds in the container):${CL}"
  while read -r line; do
    echo -e "${TAB}${BGN}${line}${CL}"
  done <<<"$CREDENTIALS"
fi
