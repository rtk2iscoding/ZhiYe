#!/bin/sh
set -eu
cd "$(dirname "$0")"
./node_modules/.bin/esbuild panel.jsx --bundle --minify --legal-comments=linked --outfile=../PaperMap/panel.js
