#!/bin/zsh
# Resolve the program relative to this launcher, including paths with spaces.
cd "${0:A:h}" || exit 78
export PORT="${PORT:-8788}"
exec node server.js
