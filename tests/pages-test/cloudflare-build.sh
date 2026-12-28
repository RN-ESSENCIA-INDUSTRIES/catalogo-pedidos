#!/usr/bin/env sh
set -eu
if [ "${CF_PAGES_BRANCH:-}" != "test/cloudflare-pages" ]; then
    echo "This Pages project only accepts test/cloudflare-pages." >&2
    exit 1
fi
node tests/pages-test/build-faithful.mjs
