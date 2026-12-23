#!/usr/bin/env bash
# ===========================================================================
# COMPOSE — how many messages from the feedback form have not been on the
# owner's screen yet (S145). Prints one number.
#
#   bash deploy/feedback-count.sh [database]
#
# .github/workflows/watch.yml runs it on the server every morning. What it
# prints ends up in a public log, so it says nothing of the messages.
# ===========================================================================
set -u
python3 -I - "${1:-/srv/compose-data/data.db}" <<'PY'
import sqlite3, sys
from urllib.parse import quote
try:
    db = sqlite3.connect('file:' + quote(sys.argv[1]) + '?mode=ro', uri=True, timeout=10)
    print(db.execute("SELECT count(*) FROM feedback WHERE NOT seen AND state != 'done'").fetchone()[0])
except sqlite3.Error as e:
    sys.exit('the feedback could not be counted: ' + type(e).__name__)
PY
