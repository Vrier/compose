#!/usr/bin/env bash
# ===========================================================================
# COMPOSE — an issue that says how many new messages the feedback form has
# brought (S145), which GitHub sends on to the owner by email.
#
#   OWNER=<login> GITHUB_REPOSITORY=<owner/name> GH_TOKEN=… bash deploy/feedback-nudge.sh <how many>
#
# One issue at a time. While it is open it is written to again only when there
# are more; when none is left unread it is closed. The repository is public, so
# the issue holds the number and a link and nothing of the messages. Run by
# .github/workflows/watch.yml.
# ===========================================================================
set -euo pipefail
N="${1:-}"
[[ "$N" =~ ^[0-9]+$ ]] || { echo "not a number of messages: $N" >&2; exit 1; }
AFTER='from the COMPOSE feedback form'
PAGE='https://compose.tstephen.com/?received=1'
if [ "$N" = 1 ]; then TITLE="1 new message $AFTER"; else TITLE="$N new messages $AFTER"; fi

ISSUES="repos/${GITHUB_REPOSITORY:?}/issues"

# the issue this script opened, and the number in its title
OPEN=$(gh api "$ISSUES?state=open&per_page=100" \
  --jq '[.[] | select(.user.type == "Bot" and (.title | test("^[0-9]+ new messages? '"$AFTER"'$")))][0] // empty | "\(.number) \(.title | split(" ")[0])"')
ISSUE="${OPEN%% *}"; WAS="${OPEN##* }"

if [ "$N" = 0 ]; then
  if [ -z "$ISSUE" ]; then echo "nothing new"; exit 0; fi
  gh api -X PATCH "$ISSUES/$ISSUE" -f state=closed --jq '"closed " + .html_url'
  exit 0
fi
if [ -n "$ISSUE" ]; then
  if [ "$N" -le "$WAS" ]; then echo "issue $ISSUE says so already"; exit 0; fi
  gh api -X PATCH "$ISSUES/$ISSUE" -f title="$TITLE" --jq '"renamed " + .html_url'
  gh api "$ISSUES/$ISSUE/comments" -f body="@$OWNER $N are waiting now: [Feedback received]($PAGE)." --jq .html_url
  exit 0
fi
gh api "$ISSUES" -f title="$TITLE" -f "assignees[]=$OWNER" --jq '"opened " + .html_url' \
  -f body="@$OWNER $TITLE: [Feedback received]($PAGE). This closes by itself on the morning after they have been read."
