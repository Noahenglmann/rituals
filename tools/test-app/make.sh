#!/bin/bash
# Makes "Rituals Test.app" on this Mac out of the installed Rituals and this branch. Usage: make.sh <folder with this branch>
# It uses the relay's /test seats, never the real ones, and only reads from the real Rituals.
set -euo pipefail
SRC="$1"; REAL="/Applications/Rituals.app"; APP="/Applications/Rituals Test.app"; BASE="$HOME/Library/Application Support/Rituals Test"
RELAY="https://rituals-relay.noahenglmann.workers.dev"
[ -f "$SRC/content/js/duo.js" ] || { echo "no branch at $SRC"; exit 1; }
NEW="$(mktemp -d /Applications/.rituals-test.XXXX)"; trap 'rm -rf "$NEW"' EXIT
cp -cR "$REAL" "$NEW/Rituals Test.app"; R="$NEW/Rituals Test.app/Contents/Resources"
rm -rf "$R/app/content" "$R/app/shell"; cp -R "$SRC/content" "$R/app/content"; cp -R "$SRC/shell" "$R/app/shell"; cp "$SRC/tools/test-app/boot.js" "$R/app/boot.js"
/usr/bin/sed -i '' 's#"main": "shell/main.js"#"main": "boot.js"#' "$R/app/package.json"
echo '{"repo":""}' > "$R/app/shell/config.json"        # it never updates itself
/usr/bin/sed -i '' "s#const RELAY = '$RELAY'#const RELAY = '$RELAY/test'#" "$R/app/content/js/duo.js"
grep -q "workers.dev/test'" "$R/app/content/js/duo.js" && grep -q '"main": "boot.js"' "$R/app/package.json"
P="$NEW/Rituals Test.app/Contents/Info.plist"
plutil -replace CFBundleIdentifier -string com.rituals.test "$P"; plutil -replace CFBundleDisplayName -string "Rituals Test" "$P"
codesign --force --deep --sign - "$NEW/Rituals Test.app" 2>/dev/null; codesign --verify "$NEW/Rituals Test.app"
rm -rf "$APP"; mv "$NEW/Rituals Test.app" "$APP"
for s in noah bubsy; do
  D="$BASE/$s/Rituals"; mkdir -p "$D/packs" "$BASE/$s/Documents"
  PACK="$HOME/Library/Application Support/Rituals/packs/tarot"
  [ -d "$PACK" ] && [ ! -e "$D/packs/tarot" ] && cp -cR "$PACK" "$D/packs/tarot"
done
[ -f "$BASE/bubsy/Rituals/bubsy-data.json" ] || echo '{"tarotOn":true}' > "$BASE/bubsy/Rituals/bubsy-data.json"
# noah's window starts signed in. His key goes straight from the relay into that window's own data file.
D="$BASE/noah/Rituals/bubsy-data.json"
if [ ! -f "$D" ]; then
  python3 - "$HOME/.rituals-relay/setup-code.txt" <<'PY' | curl -sf -m 20 -H 'Content-Type: application/json' --data-binary @- "$RELAY/test/pair" | (umask 077; python3 -c 'import json,sys; r=json.load(sys.stdin); assert r["me"]=="noah"; json.dump({"tarotOn":True,"duo":{"token":r["token"],"me":"noah"}}, open(sys.argv[1],"w"))' "$D")
import json, sys
print(json.dumps({"code": open(sys.argv[1]).read().strip()}))
PY
fi
ln -sfn "$APP" "$HOME/Desktop/Rituals Test"
echo "made: $APP"
