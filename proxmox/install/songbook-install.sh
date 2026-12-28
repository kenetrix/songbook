#!/usr/bin/env bash

# Source: https://github.com/kenetrix/songbook

source /dev/stdin <<<"$FUNCTIONS_FILE_PATH"
color
verb_ip6
catch_errors
setting_up_container
network_check
update_os

msg_info "Installing Dependencies"
# unattended-upgrades installs security updates of Debian on its own
$STD apt-get install -y curl ca-certificates unattended-upgrades
msg_ok "Installed Dependencies"

msg_info "Installing Songbook"
RELEASES=https://github.com/kenetrix/songbook/releases/latest/download
TMP=$(mktemp -d)
curl -fsSL "$RELEASES/songbook-linux-amd64.tar.gz" -o "$TMP/songbook-linux-amd64.tar.gz"
curl -fsSL "$RELEASES/SHA256SUMS" -o "$TMP/SHA256SUMS"
(cd "$TMP" && sha256sum --check --quiet --strict SHA256SUMS)
tar -xzf "$TMP/songbook-linux-amd64.tar.gz" -C "$TMP" --no-same-owner
useradd --system --home-dir /var/lib/songbook --shell /usr/sbin/nologin songbook
install -d -m 700 -o songbook -g songbook /var/lib/songbook
install -d -m 755 /opt/songbook /etc/songbook
install -m 755 "$TMP/songbook" /opt/songbook/songbook
install -m 755 "$TMP/songbook-command.sh" /usr/local/bin/songbook
install -m 644 "$TMP/songbook.service" /etc/systemd/system/songbook.service
rm -rf "$TMP"
cat <<'EOF' >/etc/songbook/songbook.env
SONGBOOK_ADDR=0.0.0.0:8080
SONGBOOK_DATA_DIR=/var/lib/songbook
EOF
chmod 600 /etc/songbook/songbook.env
msg_ok "Installed Songbook $(/opt/songbook/songbook version)"

msg_info "Creating Admin Account"
ADMIN_PASSWORD=$(head -c 100 /dev/urandom | base64 -w 0 | tr -dc 'A-Za-z0-9' | cut -c 1-20)
$STD songbook set-password admin <<<"$ADMIN_PASSWORD"
(
  umask 077
  printf 'Name: admin\nPassword: %s\n' "$ADMIN_PASSWORD" >/root/songbook.creds
)
msg_ok "Created Admin Account"

msg_info "Starting Service"
systemctl daemon-reload
systemctl enable -q --now songbook
msg_ok "Started Service"

motd_ssh
customize
cleanup_lxc
