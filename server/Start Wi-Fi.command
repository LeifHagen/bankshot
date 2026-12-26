#!/bin/sh
set -e
cd "$(dirname "$0")"
if [ ! -f host.cjs ] || [ ! -f ../Bankshot-Campaign.html ]; then
  echo 'Extract all of Bankshot-WiFi.zip and open lan/Start Wi-Fi.command there.'
  echo 'From the repository root, run npm run build, then node dist/server/host.cjs.'
  exit 1
fi
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null && [ -s "$HOME/.nvm/nvm.sh" ]; then
  . "$HOME/.nvm/nvm.sh"
fi
if ! command -v node >/dev/null; then
  echo 'Install Node.js on the host (recommended: 22.x, at least 22.14). The guest only needs a browser.'
  exit 1
fi
exec node host.cjs
