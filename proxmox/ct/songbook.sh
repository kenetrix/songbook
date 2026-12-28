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

function update_script() {
  header_info
  if [[ ! -x /opt/songbook/songbook ]]; then
    msg_error "No ${APP} Installation Found!"
    exit
  fi

  # The same script as for the button in the app, but always the newest one
  local updater
  updater=$(curl -fsSL "${COMMUNITY_SCRIPTS_URL}/songbook-update.sh")
  if ! bash -c "$updater"; then
    msg_error "The update failed"
    exit 1
  fi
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
