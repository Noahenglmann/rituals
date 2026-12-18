#!/bin/bash
# Builds Bubsy Daily for Intel (x64) and Apple Silicon (arm64) Macs, plus the release files.
# On a Mac it also signs the apps (ad hoc), which Apple Silicon needs to open them.
set -e
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./content/version.json').version")
SHELLV=$(node -p "require('./package.json').version")
OUT=dist
rm -rf "$OUT" && mkdir -p "$OUT"
for ARCH in x64 arm64; do
  npx @electron/packager . "Bubsy Daily" --platform=darwin --arch=$ARCH --out="$OUT/tmp" \
    --icon=build/icon.icns --app-bundle-id=com.bubsy.daily --app-version="$SHELLV" \
    --app-category-type=public.app-category.games --overwrite \
    --ignore='^/(tools|dist|scripts|build|\.github)($|/)' --ignore='^/node_modules/(an-array-of-english-words|wordlist-english|@electron|electron)($|/)' >/dev/null
  APP="$OUT/tmp/Bubsy Daily-darwin-$ARCH/Bubsy Daily.app"
  # Apple Silicon only runs signed code; an ad hoc signature is enough. Intel needs none.
  if [ "$ARCH" = arm64 ] && command -v codesign >/dev/null; then xattr -cr "$APP"; codesign --force --deep --sign - "$APP"; fi
  (cd "$OUT/tmp/Bubsy Daily-darwin-$ARCH" && if command -v ditto >/dev/null; then ditto -c -k --sequesterRsrc --keepParent "Bubsy Daily.app" "../../Bubsy-Daily-mac-$ARCH.zip"; else zip -qry "../../Bubsy-Daily-mac-$ARCH.zip" "Bubsy Daily.app"; fi)
done
(cd content && zip -qr ../$OUT/content.zip .)
node -e "
const fs=require('fs');
const notes=(process.env.NOTES||fs.readFileSync('content/whats-new.txt','utf8')).trim()||'A little update for Bubsy Daily.';
fs.writeFileSync('$OUT/manifest.json', JSON.stringify({version:'$VERSION', minShell:'$SHELLV', notes}, null, 2));"
cp scripts/install.sh "$OUT/install.sh"
rm -rf "$OUT/tmp"
ls -la "$OUT"
