#!/usr/bin/env bash
set -euo pipefail

: "${PAYGO_RELEASE_STORE_FILE:?Set PAYGO_RELEASE_STORE_FILE in the secure build environment}"
: "${PAYGO_RELEASE_STORE_PASSWORD:?Set PAYGO_RELEASE_STORE_PASSWORD in the secure build environment}"
: "${PAYGO_RELEASE_KEY_ALIAS:?Set PAYGO_RELEASE_KEY_ALIAS in the secure build environment}"
: "${PAYGO_RELEASE_KEY_PASSWORD:?Set PAYGO_RELEASE_KEY_PASSWORD in the secure build environment}"
: "${PAYGO_PRODUCTION_CERT_SHA256:?Set PAYGO_PRODUCTION_CERT_SHA256 in the secure build environment}"

./gradlew :app:assembleRelease --no-daemon
apk="app/build/outputs/apk/release/app-release.apk"
if [[ ! -f "$apk" ]]; then
  echo "Release APK was not produced: $apk" >&2
  exit 1
fi

checksum_b64=$(openssl dgst -sha256 -binary "$apk" | openssl base64 -A | tr '+/' '-_' | tr -d '=')
echo "APK=$apk"
echo "DPC_APK_CHECKSUM=$checksum_b64"

if command -v apksigner >/dev/null 2>&1; then
  echo "Signing certificate:"
  apksigner verify --verbose --print-certs "$apk" | grep -E 'Signer #1 certificate (SHA-256|DN)' || true
else
  echo "apksigner is unavailable; verify the release certificate with Android build-tools before deployment." >&2
fi
