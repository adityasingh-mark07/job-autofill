#!/bin/sh
# Builds the file to upload to the Chrome Web Store, with only what the extension needs.
set -e
cd "$(dirname "$0")/.."
version=$(sed -nE 's/.*"version": "([^"]+)".*/\1/p' manifest.json)
mkdir -p dist
out="dist/job-autofill-$version.zip"
rm -f "$out"
zip -qrX "$out" manifest.json LICENSE src icons -x '*.DS_Store'
echo "$out"
