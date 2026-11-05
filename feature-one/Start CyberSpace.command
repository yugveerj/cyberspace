#!/bin/zsh
cd -- "$(dirname -- "$0")" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  print "Install Node.js 24 or newer, then open this launcher again."
  read "?Press Enter to close."
  exit 1
fi
if [[ ! -d node_modules ]]; then
  npm ci --cache .cache/npm || exit 1
fi
npm run dev
