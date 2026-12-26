#!/bin/sh
set -e
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null && [ -s "$HOME/.nvm/nvm.sh" ]; then
  . "$HOME/.nvm/nvm.sh"
fi
if ! command -v node >/dev/null; then
  echo 'The host needs Node.js 22 or newer. The guest only needs a browser.'
  exit 1
fi
exec node host.cjs
