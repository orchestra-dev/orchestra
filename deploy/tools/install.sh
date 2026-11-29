#!/usr/bin/env bash
# Installs the pinned helm, kubectl and k3d for linux-amd64 into the directory
# given, checking each download against its pinned SHA-256. The chart's tests
# find them on PATH.
set -euo pipefail

bin=${1:?usage: install.sh <directory>}
# shellcheck source=versions.env
. "$(dirname "$0")/versions.env"
mkdir -p "$bin"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

fetch() {
  curl -fsSL -o "$work/$1" "$2"
  echo "$3  $work/$1" | sha256sum -c --quiet
}

fetch helm.tar.gz "https://get.helm.sh/helm-v$HELM-linux-amd64.tar.gz" "$HELM_SHA256"
tar -xzf "$work/helm.tar.gz" -C "$work" linux-amd64/helm
install -m 0755 "$work/linux-amd64/helm" "$bin/helm"

fetch kubectl "https://dl.k8s.io/release/v$KUBECTL/bin/linux/amd64/kubectl" "$KUBECTL_SHA256"
install -m 0755 "$work/kubectl" "$bin/kubectl"

fetch k3d "https://github.com/k3d-io/k3d/releases/download/v$K3D/k3d-linux-amd64" "$K3D_SHA256"
install -m 0755 "$work/k3d" "$bin/k3d"
