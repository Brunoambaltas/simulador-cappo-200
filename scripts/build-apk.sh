#!/usr/bin/env bash
# Gera o APK definitivo (release) assinado com a chave fixa.
# Requer android/keystore.properties e android/keystore/simulador-cappo-200.keystore (fora do Git).
set -euo pipefail
cd "$(dirname "$0")/.."
if [ ! -f android/keystore.properties ]; then
  echo "Falta android/keystore.properties (e a chave em android/keystore/). Veja LEIA-ME da chave." >&2
  exit 1
fi
npm run build
npx cap sync android
(cd android && ./gradlew assembleRelease --no-daemon -q --max-workers=1)
mkdir -p entrega
cp android/app/build/outputs/apk/release/app-release.apk entrega/simulador-cappo-200.apk
echo "APK: entrega/simulador-cappo-200.apk"
