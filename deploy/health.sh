#!/usr/bin/env bash
# ===========================================================================
# COMPOSE — is the server answering? (S122)
#
#   bash deploy/health.sh [address] [seconds]
#
# Asks the health route until it answers, for at most `seconds` (30), and
# ends with an error if it never does. deploy.sh ends with this, so an update
# that leaves the site down turns the GitHub run red.
# ===========================================================================
set -u
URL="${1:-http://127.0.0.1:8090}"
LEFT="${2:-30}"

while :; do
  if OUT=$(curl -fsS --max-time 5 "$URL/api/health" 2>&1) && [[ "$OUT" == *'"code":200'* ]]; then
    echo "== live: $OUT"
    exit 0
  fi
  [ "$LEFT" -le 0 ] && break
  LEFT=$((LEFT - 1))
  sleep 1
done
echo "== HEALTH CHECK FAILED: $URL does not answer ($OUT)" >&2
echo "   On the server: journalctl -u compose -n 50" >&2
exit 1
