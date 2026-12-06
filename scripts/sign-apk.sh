#!/usr/bin/env bash
# Signs the release APK with your own key. Run it in a terminal: keytool and apksigner ask for the
# password themselves, and it is never stored or passed on the command line.
#
#   bash scripts/sign-apk.sh
#
# The first run creates the keystore outside the repository. Back it up with its password:
# Android only installs an update that is signed with the same key.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IN="${1:-$ROOT/app/android/app/build/outputs/apk/release/app-release.apk}"
VERSION="$(sed -nE 's/.*"version": "([0-9.]+)".*/\1/p' "$ROOT/app/app.json" | head -1)"
OUT="${HANDSHAKE_APK_OUT:-$ROOT/dist/handshake-v$VERSION.apk}"
KEYSTORE="${HANDSHAKE_KEYSTORE:-$HOME/.handshake/release.keystore}"
ALIAS="${HANDSHAKE_KEY_ALIAS:-handshake}"

if [ -z "${JAVA_HOME:-}" ] && [ -d /opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home ]; then
  export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
fi
[ -n "${JAVA_HOME:-}" ] && export PATH="$JAVA_HOME/bin:$PATH"
ANDROID_HOME="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
APKSIGNER="$(ls -d "$ANDROID_HOME"/build-tools/*/apksigner 2>/dev/null | sort -V | tail -1)"
[ -n "$APKSIGNER" ] || { echo "apksigner not found under $ANDROID_HOME/build-tools" >&2; exit 1; }
[ -f "$IN" ] || { echo "No APK at $IN. Build it first (see README, Setup)." >&2; exit 1; }

if [ ! -f "$KEYSTORE" ]; then
  echo "Creating a new release key at $KEYSTORE. Choose a password and keep it safe."
  mkdir -p "$(dirname "$KEYSTORE")"
  chmod 700 "$(dirname "$KEYSTORE")"
  keytool -genkeypair -keystore "$KEYSTORE" -alias "$ALIAS" -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Handshake"
  chmod 600 "$KEYSTORE"
fi

mkdir -p "$(dirname "$OUT")"
"$APKSIGNER" sign --ks "$KEYSTORE" --ks-key-alias "$ALIAS" --out "$OUT" "$IN"
"$APKSIGNER" verify --print-certs "$OUT" | grep -E 'certificate (DN|SHA-256)'
echo
echo "Signed APK: $OUT"
shasum -a 256 "$OUT"
