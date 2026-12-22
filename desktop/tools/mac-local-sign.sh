#!/bin/bash
# Ensure ad-hoc builds have a complete resource seal before creating the DMG.
set -euo pipefail
app=$(find dist -maxdepth 2 -type d -name '*.app' -print -quit)
if codesign --verify --deep --strict "$app" 2>/dev/null; then exit 0; fi
codesign --force --sign - "$app/Contents/Resources/sftp/askpass"
codesign --force --sign - "$app/Contents/Resources/sftp/receipt-ocr"
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
ditto "$app" "$stage/$(basename "$app")"
ln -s /Applications "$stage/Applications"
image=$(find dist -maxdepth 1 -name '*.dmg' -print -quit)
hdiutil create -ov -volname 'WA-Ci Unternehmensverwaltung' -srcfolder "$stage" -format UDZO "$image"
