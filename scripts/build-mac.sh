#!/bin/bash
# Builds Rituals for Intel (x64) and Apple Silicon (arm64) Macs, plus the release files.
# On a Mac it also signs the apps (ad hoc), which Apple Silicon needs to open them.
set -e
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./content/version.json').version")
SHELLV=$(node -p "require('./package.json').version")
OUT=dist
rm -rf "$OUT" && mkdir -p "$OUT"
for ARCH in x64 arm64; do
  # Intel Macs can't run macOS 26, which rounds icons itself, so they get the icon already rounded, with the standard margin.
  ICON=build/icon.icns; [ "$ARCH" = x64 ] && ICON=build/icon-classic.icns
  npx @electron/packager . "Rituals" --platform=darwin --arch=$ARCH --out="$OUT/tmp" \
    --icon=$ICON --app-bundle-id=com.rituals.app --app-version="$SHELLV" \
    --app-category-type=public.app-category.games --extend-info=build/extend-info.plist --overwrite \
    --ignore='^/(tools|dist|scripts|build|decks|\.github)($|/)' --ignore='^/node_modules/(an-array-of-english-words|wordlist-english|@electron|electron)($|/)' >/dev/null
  APP="$OUT/tmp/Rituals-darwin-$ARCH/Rituals.app"
  # Apple Silicon only runs signed code; an ad hoc signature is enough. Intel needs none.
  if [ "$ARCH" = arm64 ] && command -v codesign >/dev/null; then xattr -cr "$APP"; codesign --force --deep --sign - "$APP"; fi
  (cd "$OUT/tmp/Rituals-darwin-$ARCH" && if command -v ditto >/dev/null; then ditto -c -k --sequesterRsrc --keepParent "Rituals.app" "../../Rituals-mac-$ARCH.zip"; else zip -qry "../../Rituals-mac-$ARCH.zip" "Rituals.app"; fi)
done
(cd content && zip -qr ../$OUT/content.zip .)
# the tarot decks: fetched only when she says yes to the tarot reader (the pictures are already compressed)
(cd decks && zip -q0r ../$OUT/pack-tarot.zip . -x decks.json)
node -e "
const fs=require('fs');
const notes=(process.env.NOTES||fs.readFileSync('content/whats-new.txt','utf8')).trim()||'A little update for Rituals.';
fs.writeFileSync('$OUT/manifest.json', JSON.stringify({version:'$VERSION', minShell:'$SHELLV', notes}, null, 2));"
cp scripts/install.sh "$OUT/install.sh"
rm -rf "$OUT/tmp"
ls -la "$OUT"
