#!/bin/bash
# One-step installer for Bubsy Daily. Paste into Terminal:
#   curl -fsSL https://github.com/Noahenglmann/bubsy-daily/releases/latest/download/install.sh | bash
set -e
REPO="Noahenglmann/bubsy-daily"
if [ "$(uname -m)" = "arm64" ]; then ARCH=arm64; else ARCH=x64; fi
TMP=$(mktemp -d)
echo "✦ Downloading Bubsy Daily…"
curl -fsSL "https://github.com/$REPO/releases/latest/download/Bubsy-Daily-mac-$ARCH.zip" -o "$TMP/app.zip"
osascript -e 'quit app "Bubsy Daily"' >/dev/null 2>&1 || true
sleep 1
rm -rf "/Applications/Bubsy Daily.app"
ditto -x -k "$TMP/app.zip" /Applications
xattr -cr "/Applications/Bubsy Daily.app" 2>/dev/null || true
# put it in the Dock (once)
if ! defaults read com.apple.dock persistent-apps 2>/dev/null | grep -q "Bubsy Daily.app"; then
  defaults write com.apple.dock persistent-apps -array-add "<dict><key>tile-data</key><dict><key>file-data</key><dict><key>_CFURLString</key><string>/Applications/Bubsy Daily.app/</string><key>_CFURLStringType</key><integer>0</integer></dict></dict></dict>"
  killall Dock 2>/dev/null || true
fi
rm -rf "$TMP"
open "/Applications/Bubsy Daily.app"
echo "✦ All done. Bubsy Daily is in your Applications folder and your Dock."
