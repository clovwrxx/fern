#!/usr/bin/env bash
# Downloads the Mihomo core and places it where Tauri expects a sidecar:
#   src-tauri/binaries/fern-core-<target-triple>[.exe]
# Usage: bash scripts/fetch-core.sh x86_64-unknown-linux-gnu
set -euo pipefail

TRIPLE="${1:?usage: fetch-core.sh <target-triple>}"
OUT_DIR="src-tauri/binaries"
mkdir -p "$OUT_DIR"

PY="$(command -v python3 || command -v python)"

# Latest stable tag (the /latest redirect skips pre-releases).
TAG="${MIHOMO_TAG:-}"
if [ -z "$TAG" ]; then
  FINAL_URL="$(curl -fsSL -o /dev/null -w '%{url_effective}' https://github.com/MetaCubeX/mihomo/releases/latest)"
  TAG="${FINAL_URL##*/}"
fi
echo "Mihomo tag: $TAG"

case "$TRIPLE" in
  x86_64-unknown-linux-gnu)  ASSET="mihomo-linux-amd64-${TAG}.gz";   KIND=gz;  DEST="fern-core-${TRIPLE}" ;;
  aarch64-unknown-linux-gnu) ASSET="mihomo-linux-arm64-${TAG}.gz";   KIND=gz;  DEST="fern-core-${TRIPLE}" ;;
  x86_64-pc-windows-msvc)    ASSET="mihomo-windows-amd64-${TAG}.zip"; KIND=zip; DEST="fern-core-${TRIPLE}.exe" ;;
  *) echo "Unsupported target: $TRIPLE" >&2; exit 1 ;;
esac

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
curl -fL --retry 3 -o "$TMP/$ASSET" "https://github.com/MetaCubeX/mihomo/releases/download/${TAG}/${ASSET}"

"$PY" - "$TMP/$ASSET" "$OUT_DIR/$DEST" "$KIND" <<'PYEOF'
import gzip, shutil, sys, zipfile, os
src, dst, kind = sys.argv[1:4]
if kind == "gz":
    with gzip.open(src, "rb") as f, open(dst, "wb") as o:
        shutil.copyfileobj(f, o)
else:
    with zipfile.ZipFile(src) as z:
        name = next(n for n in z.namelist() if n.lower().endswith(".exe"))
        with z.open(name) as f, open(dst, "wb") as o:
            shutil.copyfileobj(f, o)
os.chmod(dst, 0o755)
PYEOF

echo "Wrote $OUT_DIR/$DEST"

# Windows TUN needs the Wintun driver library next to the core (GPLv2/MIT, https://www.wintun.net).
if [ "$KIND" = "zip" ]; then
  curl -fL --retry 3 -o "$TMP/wintun.zip" "https://www.wintun.net/builds/wintun-0.14.1.zip"
  "$PY" - "$TMP/wintun.zip" "$OUT_DIR/wintun.dll" <<'PYEOF'
import shutil, sys, zipfile
src, dst = sys.argv[1:3]
with zipfile.ZipFile(src) as z, z.open("wintun/bin/amd64/wintun.dll") as f, open(dst, "wb") as o:
    shutil.copyfileobj(f, o)
PYEOF
  echo "Wrote $OUT_DIR/wintun.dll"
fi
