#!/usr/bin/env bash
# ===========================================================================
# COMPOSE — server-side deploy (S7/W8): fetch → build → restart.
# Run as the `compose` user (GitHub Actions SSHes in and runs exactly this;
# it can also be run by hand after a manual push).
#
#   bash /srv/compose/deploy/deploy.sh [commit]
#   bash /srv/compose/deploy/deploy.sh --back <commit>
#
# S149: puts up the commit it is given, which is the one the run on GitHub has
# tested, and leaves the site alone when a later one is live already. By hand,
# with no commit, it puts up the newest on main. Its last line says which commit
# is live, for the workflow to go by. What is live is kept in the ref
# refs/deploy/live of the server's copy, set once the server has answered.
#
# S219: --back puts up an earlier commit of main over a later one, by hand, when
# what is live is broken and a revert on main would take a whole run to arrive.
# The data stays as it is: a migration that has run is not taken back.
#
# PocketBase data lives in /srv/compose-data, untouched by anything here.
# ===========================================================================
set -euo pipefail

cd "${COMPOSE_REPO:-/srv/compose}"   # the tests run it on a copy of their own

BACK=""
if [ "${1:-}" = "--back" ]; then
  BACK=1; shift
  [ -n "${1:-}" ] || { echo "== --back needs the commit to go back to" >&2; exit 1; }
fi

echo "== fetch"
git fetch origin main
TAKE=$(git rev-parse --verify --quiet "${1:-origin/main}^{commit}") || { echo "== there is no commit $1" >&2; exit 1; }
git merge-base --is-ancestor "$TAKE" origin/main || { echo "== $TAKE is not on main: nothing is changed" >&2; exit 1; }
LIVE=$(git rev-parse --verify --quiet refs/deploy/live || git rev-parse HEAD)
if [ -z "$BACK" ] && [ "$TAKE" != "$LIVE" ] && git merge-base --is-ancestor "$TAKE" "$LIVE"; then
  echo "== a later version is live already: nothing is changed"
  echo "COMPOSE-LIVE $LIVE"
  exit 0
fi
git reset --hard "$TAKE"

echo "== install deps (dev toolchain: esbuild, react, sdk, qrcode)"
npm ci --no-audit --no-fund

echo "== ensure pinned PocketBase binary"
if [ ! -x server/pocketbase ]; then
  bash server/get-pocketbase.sh
else
  # re-fetch only if the pin changed
  WANT=$(grep -oP 'PB_VERSION="\K[0-9.]+' server/get-pocketbase.sh)
  HAVE=$(server/pocketbase --version 2>/dev/null | grep -oP '[0-9]+\.[0-9]+\.[0-9]+' | head -1 || echo none)
  if [ "$WANT" != "$HAVE" ]; then
    echo "   pin changed ($HAVE → $WANT) — fetching"
    bash server/get-pocketbase.sh
  fi
fi

echo "== build server artifacts (templates, root instance, dash, vendored engine)"
node build/server.mjs

echo "== restart"
sudo /usr/bin/systemctl restart compose
sleep 2
# S122: an update that leaves the server down ends in an error
bash deploy/health.sh
git update-ref refs/deploy/live "$TAKE"
echo "COMPOSE-LIVE $TAKE"
