#!/bin/bash
# One-step installer for Rituals. Paste into Terminal:
#   curl -fsSL https://github.com/Noahenglmann/rituals/releases/latest/download/install.sh | bash
set -e
REPO="Noahenglmann/rituals"
if [ "$(uname -m)" = "arm64" ]; then ARCH=arm64; else ARCH=x64; fi
TMP=$(mktemp -d)
echo "Downloading Rituals…"
curl -fsSL "https://github.com/$REPO/releases/latest/download/Rituals-mac-$ARCH.zip" -o "$TMP/app.zip"
osascript -e 'quit app "Rituals"' >/dev/null 2>&1 || true
sleep 1
rm -rf "/Applications/Rituals.app"
ditto -x -k "$TMP/app.zip" /Applications
xattr -cr "/Applications/Rituals.app" 2>/dev/null || true
# put it in the Dock (once)
if ! defaults read com.apple.dock persistent-apps 2>/dev/null | grep -q "Rituals.app"; then
  defaults write com.apple.dock persistent-apps -array-add "<dict><key>tile-data</key><dict><key>file-data</key><dict><key>_CFURLString</key><string>/Applications/Rituals.app/</string><key>_CFURLStringType</key><integer>0</integer></dict></dict></dict>"
  killall Dock 2>/dev/null || true
fi
rm -rf "$TMP"
open "/Applications/Rituals.app"
echo "All done. Rituals is in your Applications folder and your Dock."
