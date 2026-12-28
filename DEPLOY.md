# DEPLOY.md — COMPOSE on compose.tstephen.com

One-sitting paste-along for the Hetzner VPS at **167.233.233.109** (Ubuntu 24.04).
Everything is numbered; run blocks top to bottom. Prerequisites already done:
DNS A records for `tstephen.com` and `compose.tstephen.com` → 167.233.233.109
(verified 2026-07); this repo pushed to GitHub as `Vrier/compose` (public).

Conventions: blocks marked **[laptop]** run in PowerShell on your machine;
blocks marked **[server]** run in the SSH session on the VPS.

> **Fast path (recommended).** Sections 2–6 and the server side of §9 are
> automated by `deploy/provision.sh` (idempotent — safe to re-run). After
> logging in (§1), the whole deployment is:
>
> ```
> curl -fsSL https://raw.githubusercontent.com/Vrier/compose/main/deploy/provision.sh | bash
> ```
>
> …then follow the three numbered items it prints at the end (admin
> password, GitHub `DEPLOY_SSH_KEY` secret, off-box backups). The manual
> sections below remain as the reference for what the script does, for
> §8/§10 (backups target, restore drill), and for troubleshooting.

---

## 1 · First login

**[laptop]** If your SSH public key was added when the server was created:

```
ssh root@167.233.233.109
```

If not: Hetzner console → your server → **Rescue** → *Reset root password*,
then `ssh root@167.233.233.109` and use that password. Once in, install your
key so passwords are never needed again — paste your public key (the one line
in `C:\Users\Tom\.ssh\id_ed25519.pub`) into this **[server]** block:

```
mkdir -p ~/.ssh && chmod 700 ~/.ssh
echo 'PASTE-YOUR-PUBLIC-KEY-LINE-HERE' >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```

## 2 · System prep: updates, firewall, Node 22, Caddy, git

**[server]**

```
apt-get update && apt-get -y upgrade
apt-get -y install git ufw unzip curl

ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# Node 22 (NodeSource)
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get -y install nodejs

# Caddy (official repo)
apt-get -y install debian-keyring debian-archive-keyring apt-transport-https
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
apt-get update && apt-get -y install caddy
```

## 3 · The compose user and directories

**[server]**

```
adduser --system --group --home /srv/compose --shell /bin/bash compose
mkdir -p /srv/compose-data /srv/site
chown -R compose:compose /srv/compose /srv/compose-data
printf '<!DOCTYPE html><title>tstephen.com</title><p>Coming soon.</p>\n' > /srv/site/index.html
```

## 4 · Clone the repo

The repo (`Vrier/compose`) is public — plain HTTPS clone, no keys needed:

**[server]**

```
sudo -u compose git clone https://github.com/Vrier/compose.git /srv/compose-clone
sudo -u compose cp -rT /srv/compose-clone /srv/compose
rm -rf /srv/compose-clone
```

(The copy dance is because /srv/compose already exists as the user's home
directory. If it errors, the direct route works too:
`sudo -u compose sh -c 'cd /srv/compose && git init -q && git remote add origin https://github.com/Vrier/compose.git && git fetch origin main && git checkout -f -B main origin/main'`)

## 5 · First build

**[server]**

```
cd /srv/compose
sudo -u compose npm ci --no-audit --no-fund
sudo -u compose bash server/get-pocketbase.sh
sudo -u compose node build/server.mjs
```

## 6 · Services: systemd unit, sudoers, Caddy

**[server]**

```
cp /srv/compose/deploy/compose.service /etc/systemd/system/compose.service
cp /srv/compose/deploy/compose-sudoers /etc/sudoers.d/compose
chmod 0440 /etc/sudoers.d/compose
systemctl daemon-reload
systemctl enable --now compose
systemctl status compose --no-pager | head -5

cp /srv/compose/deploy/Caddyfile /etc/caddy/Caddyfile
systemctl reload caddy
```

Smoke test (TLS certificates arrive within ~30 s of the first request):

```
curl -s https://compose.tstephen.com/api/health
```

Expect `{"message":"API is healthy.",…}`. Also open
https://compose.tstephen.com/ in a browser — the COMPOSE app with the full
C&C library should load.

## 7 · Admin account + invite code

**[server]**

```
sudo -u compose /srv/compose/server/pocketbase superuser upsert tom.stephen64@gmail.com 'CHOOSE-A-STRONG-PASSWORD' --dir /srv/compose-data
```

Then in a browser: **https://compose.tstephen.com/_/** → log in → collection
`invite_codes` → the seeded `COMPOSE-INVITE-2026` row → **change the code**
to something private before telling anyone the dashboard exists. This admin
UI is also where you reset a locked-out instructor's password (users →
record → change password) — there is no email flow in V1, by design.

**The code for anyone who teaches (S214).** The row with `published` ticked, made as
`BETTER-WORLDS`, is shown and filled in by the sign-up form, so instructors make their
own accounts. To stop that, untick `active` or `published`: the form then says to write for a
code, at once and with no deploy, and accounts already made stay. To change the code, edit it
in the row. An account holds up to 50 versions, of 25 million characters in all (`versions.pb.js`,
`versions_lib.js`), and one address makes 40 versions in ten minutes (migration 1751700022).

An
account used for DACE is deleted there too, on request (S132): deleting the
record deletes its judgements, so export them first if they are to be kept.

**DACE.** A judge code is a row of `invite_codes` with `judge` ticked; a volunteer code is one
with `volunteer` ticked and `judge` not (S225). Set `max_uses` on a judge code. Unticking
`active` stops new people and leaves those who have joined. The Judges panel at
https://dace.tstephen.com/judge/ makes the link and the QR code.

## 7b · Reading the feedback (S145)

Messages from the Send feedback form are on the **Feedback received** page of the app:
in the sidebar on a computer, in the Menu on a phone. The page opens for accounts with
`feedback_admin` ticked. The update that brought it ticked it for tom.stephen64@gmail.com,
if that is an instructor's account; for another account: admin dashboard → `users` → the
record → tick `feedback_admin` → Save, and reload the app.

**The nudge.** `.github/workflows/watch.yml` counts every morning (asked for at 04:23 UTC; GitHub starts it some hours late) how many
messages have not been opened, and opens an issue that gives the number, assigned to the
owner; GitHub sends that on by email when its notifications are set to (GitHub → Settings →
Notifications → Participating, @mentions and custom → Email). It closes the issue on the
next morning on which none is left. The repository is public, so neither the issue nor the
log says anything of the messages. To run it at once: GitHub → Actions → watch → Run
workflow.

## 7c · The study: the attempt log (S163)

The server can keep a record of what participants do on the exercises
(`server/pb_hooks/study.pb.js`, migration 1751700017; the design is in the
Claude project, `claude/attempt-log-design.md`). It is deployed dark: until
the steps below are taken its routes answer 404 and nothing is kept. **Do not
open it before the Research Ethics Committee has approved the study.**

To open it, in the admin dashboard (`/_/`):

0. **The privacy page.** Add the study to `build/privacy-body.html` and publish it
   first: `/privacy/` promises that a new use of the data is described there before
   it begins.
1. **Settings → Logs: switch off "Log IP".** The leaflet says no address is
   kept, and PocketBase's own log of requests would keep one. While that
   switch is on, no record is taken whatever else is set.
2. **study_cohorts:** one record for each class or study code that is invited,
   with `invited` ticked. `cohort` is the class's slug (the last part of its
   `/v/…` address) or the study code. For a class the researcher teaches, set
   `release` to a date after its marks are final: until then its records are
   left out of every export.
3. **study_settings** (one record): `consent_v` is the version of the consent
   text in force; tick `public` only if the public site is invited; then set
   `state` to `open`.
4. **users:** tick `study_admin` on the account that will download the log.

`state` has three values. `dark`: the routes are not there. `open`: records
are taken. `closed`: no more are taken, a participant can still delete their
record, and the exports still work. Set `closed` when collection ends; `dark`
only once the data has been exported and is to be left alone.

The exports, signed in as the account with `study_admin`:
`/api/compose/study/events.jsonl`, `events.csv` and `participants.csv`. A
participant appears under a code (P001 onwards) and never under the study
number, since the study number is what deletes a record. `?skip=` and `?limit=`
page through the log (5,000 records a page, 20,000 at most), and the response
header `X-Study-More` says whether there is more.

A participant's records are in `study_events` under their study number
(`pid`). Deleting them by hand, for a request that reaches the researcher
another way: delete the `study_events` records with that `pid` and the
`study_participants` record. The nightly backups keep them for two weeks
longer (seven kept by PocketBase, seven by Hetzner).

## 7d · What is deleted in time (S189)

`server/pb_hooks/retention.pb.js` runs every night at 03:40 and deletes feedback
marked done a year ago, and accounts unused for three years (never one that hosts a
version, belongs to DACE, or has `feedback_admin` or `study_admin`). Both counts
start on the day migration 1751700018 runs. `/privacy/` gives the same periods:
change `build/privacy-body.html` and the hook together. A message that is never
marked done is never deleted. To run it at once: admin dashboard → Settings →
Crons → `compose_retention`. What it did is in the logs, under `retention`.

A request about someone's data (a copy, a correction, a deletion) is answered within
a month: the records are in `users`, `progress`, `enrollments` and, if they gave an
address, `feedback`.

## 8 · Backups (DECIDED 2026-07-10: Hetzner Backups + nightly PB zips)

Three layers, cheapest-first:

1. **On-box, automatic (already running):** PocketBase zips /srv/compose-data
   nightly at 03:00, keeping 7 (migration `1751700003`). Protects against
   application-level accidents (bad upgrade, deleted version). Same disk as
   the data — not a disaster copy.
2. **Off-box, automatic — Hetzner Backups (the chosen mechanism):** in the
   Hetzner console, server view → **Backups** tab → enable. Costs 20% of the
   server price (~€1/mo at this size); daily whole-server snapshots held on
   separate infrastructure, 7 slots. Covers disk death, host failure, botched
   server surgery. The nightly PB zips inside each image give file-level
   granularity after an image restore.
3. **Off-site, manual (tail risk — account compromise, billing lapse, DC
   catastrophe):** roughly monthly, download the newest zip to your own
   machine — PB admin UI → Settings → Backups → download, or:
   `scp compose@167.233.233.109:/srv/compose-data/backups/$(ssh compose@167.233.233.109 ls -1t /srv/compose-data/backups | head -1) .`
   The irreplaceable data (instructor versions) is tiny; this takes seconds.
   None is kept at present (S189). `/privacy/` says that what is deleted leaves the
   backups within two weeks, so a copy made this way is deleted within two weeks too,
   or the page is changed first.

**A check every morning (S133).** `.github/workflows/watch.yml` is asked for at 04:23 UTC, and GitHub starts it some hours late:
it asks whether the site answers, and runs `deploy/backup-check.sh` on the server,
which wants a zip from the last 26 hours that is whole and holds a database that
opens, and a tenth of the disk free. When something is wrong it opens an issue in
the repository, assigned to the owner, and GitHub sends that on by email. The issue
closes by itself once the check passes. It looks at layer 1 only: Hetzner's images
and the manual copy are still for you to look at. To run it at once: GitHub →
Actions → watch → Run workflow, or on the server `bash /srv/compose/deploy/backup-check.sh`.

If it says there is no new backup: `journalctl -u compose --since yesterday | grep -i backup`
on the server, then the admin dashboard → Settings → Backups, where one can be made by
hand. If the disk is full: `du -xh / --max-depth=2 | sort -h | tail`.
GitHub switches a schedule off after 60 days without a commit; it writes to you first,
and one press on the Actions page switches it on again.

**Optional alternative** (not required with layers 1–3): the original
Storage Box nightly scp. `deploy/backup.sh` still supports it — write the
target to /srv/compose-data/backup-target and add the 04:17 cron per the
script header. Until configured it exits harmlessly with a notice.

## 9 · GitHub Actions auto-deploy (the Cowork bridge)

Generate a dedicated keypair for Actions→server:

**[server]**

```
ssh-keygen -t ed25519 -N '' -f /tmp/actions_key
cat /tmp/actions_key.pub | sudo -u compose tee -a /srv/compose/.ssh/authorized_keys
mkdir -p /home/compose 2>/dev/null || true
base64 -w0 /tmp/actions_key; echo   # ← copy the ONE long line it prints
shred -u /tmp/actions_key /tmp/actions_key.pub
```

GitHub repo → **Settings → Secrets and variables → Actions → New repository
secret** → name `DEPLOY_SSH_KEY`, value = the single base64 line you just copied (the workflow decodes it).

From now on every push to `main` runs the full test suite (including the
full live-PocketBase suite) and, only if green, deploys. Verify: repo →
Actions tab → the next push shows *test-and-deploy* ending in
`== live: {"message":"API is healthy.`…

**Which version goes up (S149).** A run puts up the commit it has tested
(`deploy.sh <commit>`), and a commit merged while it ran waits for its own run. GitHub
lets one run go at a time and keeps only the newest of those that wait; the others show
as cancelled, and their changes go up with the newest. Where a later version is live
already, for instance after an old run was started again, `deploy.sh` changes nothing
and the run says so and stays green. The server keeps what is live in the ref
`refs/deploy/live`: `git -C /srv/compose rev-parse refs/deploy/live`.

**A red deploy run (S122).** `deploy.sh` ends with `deploy/health.sh`, which
waits up to 30 seconds for the server to answer, and the workflow then compares
the live page with the build. If either fails the run is red and the site may be
down: look at `journalctl -u compose -n 50` on the server. To go back, revert the
commit on `main` and push.

**Going back at once (S219).** A revert arrives only after its own run, some twenty
minutes of tests. When the live site is broken, put the last good commit up by hand
first, and revert on `main` afterwards:

**[server]**

```
sudo -u compose bash /srv/compose/deploy/deploy.sh --back COMMIT
```

`COMMIT` is a commit of `main` from before the fault: the deploy runs on GitHub name
theirs, and `git -C /srv/compose log --oneline -5` lists the last ones. The script builds
that commit, restarts the server and waits for its answer, as any deploy does. Three
things to know. The data is not taken back: a migration that has run stays, and an older
PocketBase is fetched again if the pin was other then. A run of the faulty commit that is
started again puts the fault back, so revert on `main` soon. And the browsers that hold
the newer page keep it until they next ask for it.

**Caddy caveat (S47).** The auto-deploy (`deploy/deploy.sh`) pulls the repo,
rebuilds, and restarts the `compose` service — it does **not** touch Caddy.
So changes to `deploy/Caddyfile` (e.g. the S47 security headers:
`Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`)
do NOT take effect on push. `deploy/Caddyfile` is the whole server's config
(www, slides, dace and compose — S68 — and research.tstephen.com for
Vrier/Papers since 2026-12-08), so after a change apply it with the
script, which validates, backs up, reloads, rolls back on failure and checks
all five sites. From the Hetzner web console, as root (lowercase, no shifted
symbols — the console drops them):

**[server]**

```
curl -f --location -o /root/caddy-apply.sh raw.githubusercontent.com/vrier/compose/main/deploy/apply-caddyfile.sh
bash /root/caddy-apply.sh
```

Never `cp` the file over by hand: an older copy that lacks the slides or dace
block takes those sites offline.

**Visits to /whos-on-my-head/ (S126).** The www block logs visits to that page and
to nothing else, in `/var/log/caddy/whos-visits.log`: the time, the page, the
browser, the site that linked here and the network address without its last part.
The script above also sets up `/etc/logrotate.d/caddy-visits`, which starts a new
file each day and deletes those older than 90 days. To read the counts, as root:

**[server]**

```
node /srv/compose/deploy/visits.mjs
```

## 10 · Restore drill — perform once now, before real content exists

A backup that has never been restored is a hope, not a backup. The drill is
scripted (S16) — non-destructive, never touches the live service:

**[server]**

```
bash /srv/compose/deploy/restore-drill.sh
```

It restores the newest zip into /tmp, boots a throwaway PocketBase on
127.0.0.1:8190, checks health + that the versions collection is served from
the restored data, and cleans up. Re-run after any PocketBase upgrade.

Manual equivalent, for reference:

```
# 1. make a fresh backup zip via the admin UI (Settings → Backups → Create) or wait for 03:00
ls -lt /srv/compose-data/backups | head -3
# 2. restore it into a scratch dir and boot a second instance against it:
mkdir -p /tmp/restore-drill && cd /tmp/restore-drill
unzip -o /srv/compose-data/backups/$(ls -1t /srv/compose-data/backups | head -1) -d pb_data_restored
/srv/compose/server/pocketbase serve --http 127.0.0.1:8190 --dir ./pb_data_restored \
  --hooksDir /srv/compose/server/pb_hooks --migrationsDir /srv/compose/server/pb_migrations \
  --publicDir /srv/compose/server/pb_public &
sleep 3
curl -s http://127.0.0.1:8190/api/health && echo ' ← RESTORE DRILL OK'
kill %1 && cd / && rm -rf /tmp/restore-drill
```

Record the date it was performed here: **2026-07-11** (scripted drill, ✓ RESTORE DRILL OK; Hetzner Backups enabled the same day). A real restore is the
same unzip pointed at /srv/compose-data (with the service stopped).

## 10b · SSH hygiene (one-time, from the provisioning era)

Provisioning left password login enabled for root (`99-root.conf`, created by
`deploy/unlock-ssh.sh` because the web console dropped Shift). Once your own
key logs in, close it:

**[server]**

```
# confirm your key works FIRST in a second terminal, then:
rm -f /etc/ssh/sshd_config.d/99-root.conf
systemctl restart ssh
```

## 11 · Update procedure (between terms only)

PocketBase is pinned (currently **v0.39.7** in `server/get-pocketbase.sh`).
To update: read the changelog for breaking changes → bump `PB_VERSION` in a
Cowork session → tests run in CI against the new pin → push. The deploy
script notices the pin change and fetches the new binary. Never update
mid-term.

## 11b · Personal site at www.tstephen.com (added 2026-07-10)

The same VPS serves the personal site (github.com/Vrier/vrier.github.io) at
https://www.tstephen.com; the apex redirects to www. Setup:

- DNS (Porkbun): A record `www` → 167.233.233.109.
- `/srv/www` is a clone of the site repo, owned by `compose`.
- `/etc/caddy/Caddyfile` matches `deploy/Caddyfile` in this repo (apex
  redirect + www, slides and dace file_servers with `.git` hidden + compose
  reverse-proxy); apply with `deploy/apply-caddyfile.sh`.
- The SITE repo carries its own `.github/workflows/deploy.yml`: every push
  to its main SSHes in as `compose` and fast-forwards `/srv/www`. It uses
  the same `DEPLOY_SSH_KEY` secret as this repo (add it to the site repo's
  Actions secrets), plus its own write deploy key for pushes from Cowork
  (`.site-deploy-key` beside `.github-deploy-key` — GitHub deploy keys are
  unique per repo, so the compose key could not be reused).
- No build step, no service restart — Caddy serves the files directly.

## 11c · Demo pages at demo.tstephen.com (2026-12-25; an address of their own since S208)

Caddy serves the `demo/` folder of the clone at `/srv/papers` (Vrier/Papers, private) at
https://demo.tstephen.com. The pages are static and unlisted: every response is marked
noindex, the address by itself answers 404, and research.tstephen.com does not serve the
folder. They stood under compose.tstephen.com/demo/ first, where a page shared the browser
storage of the site, sign-ins included; an address there leads to the new one. What a visitor
had done on a page at the old address stays in that browser under the old address. To add or
change a page, push it to Vrier/Papers; nothing here changes.

To put it in place, once: (1) Porkbun: A record `demo` → 167.233.233.109; (2) when
`getent hosts demo.tstephen.com` answers on the server, run `deploy/apply-caddyfile.sh` (§11b).
Until then the server goes on as it is, with the pages under `/demo/`.

## 12 · Troubleshooting

Service logs: `journalctl -u compose -f` · Caddy logs: `journalctl -u caddy -f`
· service status: `systemctl status compose` · kill-test recovery:
`kill -9 $(pgrep -f 'pocketbase serve')` then watch systemd bring it back
(`Restart=always`, 3 s) · if `/v/…` pages ever serve the ROOT app instead of a
version, the hooks did not load — check the unit's explicit `--hooksDir` flags
(S3 finding) · the database is /srv/compose-data — never delete it; it is the
product.

If a whole class is turned away at sign-in (the form says many people are signing
in from this network), look at the settings in the PocketBase dashboard: the
trusted proxy header should be `X-Forwarded-For`, with the leftmost address not
used. Migration 1751700016 (S152) sets it where none was set. Without it
PocketBase sees every request as coming from Caddy on 127.0.0.1, and the limits
that are meant for one address hold for all visitors together.
