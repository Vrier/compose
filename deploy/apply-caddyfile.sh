#!/usr/bin/env bash
# ===========================================================================
# Apply deploy/Caddyfile from GitHub to /etc/caddy/Caddyfile. Run as root
# from the Hetzner web console (no capitals or shifted symbols in these two
# lines, which the console can drop):
#
#   curl -f --location -o /root/caddy-apply.sh raw.githubusercontent.com/vrier/compose/main/deploy/apply-caddyfile.sh
#   bash /root/caddy-apply.sh
#
# It fetches the Caddyfile from the main branch, validates it, backs up the
# current one, installs it and reloads Caddy. If validation or the reload
# fails, the previous file is restored and Caddy keeps serving the old
# config. Finally it checks all six sites answer. Safe to run again. It
# changes nothing while one of the addresses is missing from the DNS (S208).
# ===========================================================================
set -euo pipefail

RAW="https://raw.githubusercontent.com/Vrier/compose/main/deploy/Caddyfile"
CADDYFILE="${CADDYFILE:-/etc/caddy/Caddyfile}"
NEW="/root/Caddyfile.new"
SITES="www.tstephen.com slides.tstephen.com dace.tstephen.com compose.tstephen.com research.tstephen.com"

[ "$(id -u)" -eq 0 ] || { echo "Run this as root."; exit 1; }
command -v caddy >/dev/null || { echo "caddy is not installed."; exit 1; }

echo "== 1/4  Fetching deploy/Caddyfile from GitHub"
curl -fsSL -o "$NEW" "$RAW"
grep -q "^compose.tstephen.com" "$NEW" || { echo "   the fetched file doesn't look like our Caddyfile; stopping."; exit 1; }
# Caddy cannot get a certificate for an address the DNS does not have
for h in $(grep -oE '^[a-z.]*tstephen\.com' "$NEW"); do
  getent hosts "$h" >/dev/null || { echo "   there is no DNS record for $h yet (Porkbun, A record to this server); nothing changed."; exit 1; }
done

# Validating opens the log files, and as root it would make them root's, which
# Caddy could then not write to (S126). So they are made first, as Caddy's own.
LOGS="$(grep -o '/var/log/caddy/[a-z.-]*' "$NEW" | sort -u || true)"
for f in $LOGS; do
  install -d -o caddy -g caddy -m 755 /var/log/caddy
  [ -e "$f" ] || install -o caddy -g caddy -m 600 /dev/null "$f"
  chown caddy:caddy "$f"
done
# A new file each day and none older than 90 days, also on days with no visits.
if [ -n "$LOGS" ]; then
  command -v logrotate >/dev/null || apt-get install -yq logrotate
  cat > /etc/logrotate.d/caddy-visits <<'ROTATE'
/var/log/caddy/whos-visits.log {
	su caddy caddy
	daily
	rotate 90
	maxage 90
	dateext
	missingok
	ifempty
	copytruncate
	nocompress
}
ROTATE
  chmod 644 /etc/logrotate.d/caddy-visits
fi

echo "== 2/4  Validating"
if ! caddy validate --config "$NEW" --adapter caddyfile >/dev/null 2>&1; then
  caddy validate --config "$NEW" --adapter caddyfile || true
  echo "   validation FAILED; nothing changed."
  exit 1
fi
echo "   ok"

if cmp -s "$NEW" "$CADDYFILE"; then
  echo "== 3/4  $CADDYFILE already matches; nothing to install"
else
  BACKUP="$CADDYFILE.before-$(date +%Y%m%d-%H%M%S)"
  cp -a "$CADDYFILE" "$BACKUP"
  cp "$NEW" "$CADDYFILE"
  chmod 644 "$CADDYFILE"
  echo "== 3/4  Installed (previous file saved as $BACKUP)"
  if systemctl reload caddy; then
    echo "   Caddy reloaded"
  else
    cp -a "$BACKUP" "$CADDYFILE"
    echo "   reload FAILED: previous Caddyfile restored, Caddy still serving the old config"
    journalctl -u caddy -n 20 --no-pager || true
    exit 1
  fi
fi

echo "== 4/4  Checking the sites"
fail=0
for s in $SITES; do
  code="$(curl -s -o /dev/null -w '%{http_code}' "https://$s/" || true)"
  echo "   $s -> $code"
  [ "$code" = "200" ] || fail=1
done
for s in www.tstephen.com slides.tstephen.com research.tstephen.com; do
  code="$(curl -s -o /dev/null -w '%{http_code}' "https://$s/.git/HEAD" || true)"
  echo "   $s/.git/HEAD -> $code (want 404)"
  [ "$code" = "404" ] || fail=1
done
# demo.tstephen.com has nothing at its root (S208); a new address waits for its certificate
for i in 1 2 3 4 5 6; do
  code="$(curl -s -o /dev/null -w '%{http_code}' "https://demo.tstephen.com/" || true)"
  [ "$code" = "404" ] && break
  sleep 10
done
echo "   demo.tstephen.com -> $code (want 404)"
[ "$code" = "404" ] || fail=1
[ "$fail" = "0" ] && echo "== Done: all sites up, .git hidden." || { echo "== Done, but something above isn't right."; exit 1; }
