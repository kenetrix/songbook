#!/usr/bin/env bash
# Creates a container for Songbook on a Proxmox VE host. If there is one
# already, the script offers to update it. See README.md for how to start it.
set -euo pipefail

readonly DEBIAN=debian-13-standard
readonly PORT=8080

if [[ -t 1 ]]; then
  readonly BOLD=$'\e[1m' GREEN=$'\e[32m' RED=$'\e[31m' RESET=$'\e[0m'
else
  readonly BOLD='' GREEN='' RED='' RESET=''
fi
step() { printf '%s>%s %s\n' "$BOLD" "$RESET" "$*"; }
ok() { printf '%s✓%s %s\n' "$GREEN" "$RESET" "$*"; }
warn() { printf '%s!%s %s\n' "$RED" "$RESET" "$*" >&2; }
fail() {
  warn "$*"
  exit 1
}

# ask <variable> <question> <default> [pattern] [hint]
ask() {
  local answer
  while true; do
    read -rp "$2${3:+ [$3]}: " answer || fail "Cancelled"
    answer="${answer:-$3}"
    if [[ $answer =~ ${4:-.} ]]; then break; fi
    warn "${5:-Please enter a value.}"
  done
  printf -v "$1" '%s' "$answer"
}

# ask_secret <variable> <question>
ask_secret() {
  local answer
  read -rsp "$2: " answer || fail "Cancelled"
  echo
  printf -v "$1" '%s' "$answer"
}

confirm() {
  local answer
  read -rp "$1 [Y/n]: " answer || fail "Cancelled"
  [[ ! $answer =~ ^[Nn] ]]
}

# choose <variable> <question> <option>...
choose() {
  local variable="$1" question="$2" number i
  shift 2
  if [[ $# -eq 1 ]]; then
    printf -v "$variable" '%s' "$1"
    return
  fi
  echo "$question"
  for ((i = 1; i <= $#; i++)); do echo "  $i) ${!i}"; done
  while true; do
    ask number "Number" 1 '^[0-9]+$' "Please enter a number."
    if ((number >= 1 && number <= $#)); then break; fi
    warn "Please choose a number from 1 to $#."
  done
  printf -v "$variable" '%s' "${!number}"
}

# github <path below the repository> <media type>
# The token goes through stdin, so it does not show up in the process list.
github() {
  curl -fsSL --retry 3 --config - -H "Accept: $2" "https://api.github.com/repos/$REPO/$1" \
    <<<"header = \"Authorization: Bearer $GITHUB_TOKEN\""
}

in_container() { pct exec "$CTID" -- "$@"; }

offer_update() {
  local config
  for config in /etc/pve/lxc/*.conf; do
    grep -qsE '^tags:.*\bsongbook\b' "$config" || continue
    CTID="$(basename "$config" .conf)"
    if confirm "Container $CTID already runs Songbook. Update it?"; then
      in_container /usr/local/bin/songbook update
      exit
    fi
  done
}

check_source() {
  if [[ -z ${GITHUB_TOKEN:-} ]]; then ask_secret GITHUB_TOKEN "GitHub token"; fi
  REPO="${SONGBOOK_REPO:-}"
  [[ -n $REPO ]] || ask REPO "GitHub repository (owner/name)" "" '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' "Expected: owner/name"
  [[ $GITHUB_TOKEN =~ ^[A-Za-z0-9_]+$ ]] || fail "This is not a GitHub token."
  github releases/latest application/vnd.github+json >/dev/null ||
    fail "Cannot read a release of $REPO. Check the name, the token, and whether a release exists."
}

choose_settings() {
  CTID="$(pvesh get /cluster/nextid | tr -d '"')"
  NAME=songbook
  CORES=1
  MEMORY=512
  DISK=4
  BRIDGE=vmbr0
  ADDRESS=dhcp
  GATEWAY=''
  echo "Container $CTID, Debian 13, $CORES core, $MEMORY MB RAM, $DISK GB disk, $BRIDGE, DHCP"
  if ! confirm "Use these default settings?"; then
    ask CTID "Container ID" "$CTID" '^[1-9][0-9]{2,8}$' "Expected: a number from 100"
    ask NAME "Host name" "$NAME" '^[A-Za-z0-9-]+$' "Expected: letters, digits, hyphens"
    ask CORES "CPU cores" "$CORES" '^[1-9][0-9]*$' "Expected: a number"
    ask MEMORY "RAM in MB" "$MEMORY" '^[1-9][0-9]*$' "Expected: a number"
    ask DISK "Disk in GB" "$DISK" '^[1-9][0-9]*$' "Expected: a number"
    ask BRIDGE "Network bridge" "$BRIDGE" '^[A-Za-z0-9_.-]+$'
    ask ADDRESS "IP address, dhcp or like 192.168.1.50/24" "$ADDRESS" '^(dhcp|[0-9.]+/[0-9]+)$' "Expected: dhcp or an address with /24"
    if [[ $ADDRESS != dhcp ]]; then ask GATEWAY "Gateway" "" '^[0-9.]+$' "Expected: an IP address"; fi
  fi
  local storages
  mapfile -t storages < <(storages_for rootdir)
  ((${#storages[@]})) || fail "No storage for containers found."
  choose STORAGE "Storage for the container" "${storages[@]}"
}

storages_for() { pvesm status --content "$1" | awk 'NR > 1 && $3 == "active" { print $1 }'; }

prepare_template() {
  local storages template_storage template
  mapfile -t storages < <(storages_for vztmpl)
  ((${#storages[@]})) || fail "No storage for container templates found."
  choose template_storage "Storage for the Debian template" "${storages[@]}"
  step "Preparing Debian template"
  pveam update >/dev/null || warn "Could not refresh the list of templates."
  template="$(pveam available --section system | awk -v name="$DEBIAN" 'index($2, name) == 1 && /amd64/ { print $2 }' | sort -V | tail -n 1)"
  [[ -n $template ]] || fail "Template $DEBIAN not found."
  pveam list "$template_storage" | grep -qF "$template" || pveam download "$template_storage" "$template" >/dev/null
  TEMPLATE="$template_storage:vztmpl/$template"
  ok "Template $template"
}

create_container() {
  local net="name=eth0,bridge=$BRIDGE,ip=$ADDRESS"
  if [[ $ADDRESS != dhcp ]]; then net+=",gw=$GATEWAY"; fi
  step "Creating container $CTID"
  # systemd needs nesting for the protection of its services.
  pct create "$CTID" "$TEMPLATE" --hostname "$NAME" --ostype debian --unprivileged 1 --features nesting=1 \
    --cores "$CORES" --memory "$MEMORY" --swap 512 --rootfs "$STORAGE:$DISK" --net0 "$net" --timezone host \
    --onboot 1 --tags songbook >/dev/null
  created=yes
  pct start "$CTID"
  for _ in $(seq 30); do
    if in_container getent hosts api.github.com >/dev/null 2>&1; then
      ok "Container $CTID is online"
      return
    fi
    sleep 1
  done
  fail "The container has no internet access. Check bridge, IP address and gateway."
}

install_app() {
  step "Installing Songbook"
  printf 'SONGBOOK_ADDR=0.0.0.0:%s\nSONGBOOK_DATA_DIR=/var/lib/songbook\n' "$PORT" >"$temporary/songbook.env"
  # Needed for updates. Only root inside the container can read it.
  printf 'SONGBOOK_REPO=%s\nGITHUB_TOKEN=%s\n' "$REPO" "$GITHUB_TOKEN" >"$temporary/github.conf"

  in_container mkdir -p /opt/songbook /etc/songbook
  pct push "$CTID" "$temporary/container.sh" /opt/songbook/container.sh --perms 755
  pct push "$CTID" "$temporary/songbook.env" /etc/songbook/songbook.env --perms 600
  pct push "$CTID" "$temporary/github.conf" /etc/songbook/github.conf --perms 600
  in_container /opt/songbook/container.sh install
  PASSWORD="$(head -c 100 /dev/urandom | base64 -w 0 | tr -dc 'A-Za-z0-9' | cut -c 1-20)"
  printf '%s\n' "$PASSWORD" | in_container /usr/local/bin/songbook set-password admin >/dev/null
}

summary() {
  local container_ip
  container_ip="$(in_container hostname -I | awk '{ print $1 }')"
  ok "Completed successfully"
  cat <<TEXT

Address:   ${BOLD}http://$container_ip:$PORT${RESET}
Name:      admin
Password:  ${BOLD}$PASSWORD${RESET}   (shown only now)

Update:    pct exec $CTID -- /usr/local/bin/songbook update
TEXT
}

clean_up() {
  local status=$?
  rm -rf "$temporary"
  if ((status != 0)) && [[ -n $created ]]; then
    warn "Container $CTID was not set up completely. To remove it: pct stop $CTID; pct destroy $CTID"
  fi
}

main() {
  if ! command -v pct >/dev/null || [[ $EUID -ne 0 ]]; then
    fail "Please run this as root in the shell of a Proxmox VE host."
  fi
  created=''
  umask 077 # The temporary files contain the token.
  temporary="$(mktemp -d)"
  trap clean_up EXIT

  echo "${BOLD}Songbook for Proxmox VE${RESET}"
  offer_update
  check_source
  choose_settings
  github contents/deploy/container.sh application/vnd.github.raw+json >"$temporary/container.sh"
  prepare_template
  create_container
  install_app
  summary
}

main "$@"
