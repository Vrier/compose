#!/usr/bin/env bash
# ===========================================================================
# COMPOSE — is there a good backup from last night? (S133)
#
#   bash deploy/backup-check.sh [directory] [hours]
#
# PocketBase writes a zip of the data at 03:00 (migration 1751700003) and says
# nothing when it does not. This looks at the newest one: it has to be under
# `hours` old (26), whole, and hold a database that opens and passes SQLite's
# own check. It also wants a tenth of the disk free, since a full disk is what
# would stop the next one. The first thing wrong ends it with an error.
#
# .github/workflows/watch.yml runs it on the server every morning and opens an
# issue when it fails. What it prints ends up in a public log, so it names
# nothing that is in the database.
# ===========================================================================
set -u
DIR="${1:-/srv/compose-data/backups}"
HOURS="${2:-26}"
bad() { echo "BACKUP CHECK FAILED: $1" >&2; exit 1; }

[ -d "$DIR" ] || bad "there is no directory $DIR"
NEWEST=$(find "$DIR" -maxdepth 1 -name '*.zip' -type f -printf '%T@ %p\n' | sort -rn | head -1 | cut -d' ' -f2-)
[ -n "$NEWEST" ] || bad "there is no backup in $DIR"

AGE=$(( ($(date +%s) - $(stat -c %Y "$NEWEST")) / 3600 ))
[ "$AGE" -lt "$HOURS" ] || bad "the newest backup is $AGE hours old (it should be under $HOURS)"

python3 -I - "$NEWEST" <<'PY' || bad "the newest backup cannot be used"
import sqlite3, sys, tempfile, zipfile
try:
    with zipfile.ZipFile(sys.argv[1]) as z, tempfile.TemporaryDirectory() as tmp:
        broken = z.testzip()
        if broken: sys.exit('damaged in the zip: ' + broken)
        parts = [n for n in z.namelist() if n in ('data.db', 'data.db-wal', 'data.db-shm')]
        if 'data.db' not in parts: sys.exit('no data.db in the zip')
        for n in parts: z.extract(n, tmp)
        db = sqlite3.connect(tmp + '/data.db')
        said = db.execute('PRAGMA quick_check').fetchone()[0]
        if said != 'ok': sys.exit('the database is damaged')
        have = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        gone = {'users', 'versions', 'progress', 'dace_events'} - have
        if gone: sys.exit('tables missing: ' + ', '.join(sorted(gone)))
        db.close()
except (OSError, zipfile.BadZipFile, sqlite3.Error) as e:
    sys.exit(type(e).__name__ + ': ' + str(e))
PY

USED=$(df --output=pcent "$DIR" | tail -1 | tr -dc 0-9)
[ "${USED:-0}" -lt 90 ] || bad "the disk is $USED% full"

echo "== backup good: $AGE h old, $(( $(stat -c %s "$NEWEST") / 1024 )) kB, disk $USED% full"
