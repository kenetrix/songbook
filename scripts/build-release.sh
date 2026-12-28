#!/usr/bin/env bash
# Builds the files of a release into dist/: scripts/build-release.sh v1.0.0
set -euo pipefail

version="${1:?usage: build-release.sh <version>}"
cd "$(dirname "$0")/.."

(cd web && npm ci && npm run build)

staging="$(mktemp -d)"
trap 'rm -rf "$staging"' EXIT
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 \
  go build -trimpath -ldflags="-s -w -X main.version=$version" -o "$staging/songbook" ./cmd/songbook
cp proxmox/songbook-command.sh proxmox/songbook.service "$staging/"

mkdir -p dist
cd dist
tar -czf songbook-linux-amd64.tar.gz -C "$staging" songbook songbook-command.sh songbook.service
sha256sum songbook-linux-amd64.tar.gz >SHA256SUMS
echo "Built $version in dist/"
