#!/usr/bin/env bash
# Fern installer for Linux (x86_64).
#   curl -fsSL https://raw.githubusercontent.com/clovwrxx/fern/main/scripts/install.sh | bash
# Arch / CachyOS / Manjaro -> builds a package from the release .deb (so the core gets network rights)
# Debian / Ubuntu          -> installs the .deb
# Fedora / openSUSE        -> installs the .rpm
set -euo pipefail

REPO="${FERN_REPO:-clovwrxx/fern}"

need() { command -v "$1" >/dev/null 2>&1 || { echo "Нужна утилита: $1" >&2; exit 1; }; }
need curl

[ "$(uname -m)" = "x86_64" ] || { echo "Пока поддерживается только x86_64." >&2; exit 1; }

JSON="$(curl -fsSL "https://api.github.com/repos/${REPO}/releases/latest")"
TAG="$(printf '%s' "$JSON" | grep -m1 '"tag_name"' | sed -E 's/.*"tag_name": *"([^"]+)".*/\1/')"
[ -n "$TAG" ] || { echo "Не нашёл опубликованный релиз у ${REPO}. Он не должен быть черновиком." >&2; exit 1; }
VER="${TAG#v}"

asset_url() {
  printf '%s' "$JSON" | grep -o "\"browser_download_url\": *\"[^\"]*$1\"" | head -n1 | sed -E 's/.*"(https[^"]+)"$/\1/'
}

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if command -v pacman >/dev/null 2>&1; then
  need makepkg
  echo "Arch-подобная система: собираю пакет fern-bin ${VER}"
  RAW="https://raw.githubusercontent.com/${REPO}/main/packaging/arch"
  curl -fsSL "${RAW}/PKGBUILD" -o "${TMP}/PKGBUILD"
  curl -fsSL "${RAW}/fern.install" -o "${TMP}/fern.install"
  sed -i "s/^pkgver=.*/pkgver=${VER}/; s#clovwrxx/fern#${REPO}#g" "${TMP}/PKGBUILD"
  (cd "$TMP" && makepkg -si)
elif command -v apt-get >/dev/null 2>&1; then
  URL="$(asset_url '_amd64.deb')"; [ -n "$URL" ] || { echo "В релизе нет .deb" >&2; exit 1; }
  curl -fL "$URL" -o "${TMP}/fern.deb"
  sudo apt-get install -y "${TMP}/fern.deb"
elif command -v dnf >/dev/null 2>&1; then
  URL="$(asset_url '.x86_64.rpm')"; [ -n "$URL" ] || { echo "В релизе нет .rpm" >&2; exit 1; }
  curl -fL "$URL" -o "${TMP}/fern.rpm"
  sudo dnf install -y "${TMP}/fern.rpm"
else
  echo "Не узнал пакетный менеджер. Скачай .AppImage со страницы релиза (без TUN): https://github.com/${REPO}/releases" >&2
  exit 1
fi

echo "Готово. Запусти: fern"
