/* ===========================================================================
   Visits to https://www.tstephen.com/whos-on-my-head/ (S126). On the server,
   as root:

     node /srv/compose/deploy/visits.mjs

   Reads the log that deploy/Caddyfile keeps (whos-visits.log and one
   file for each earlier day) and prints, for each day in Irish time, how often
   the page was opened and by about how many people, then where they came from.

   "People" are different pairs of network address and browser in one day. The
   address has lost its last part, so two people on one network with the same
   browser count as one, and one person on two devices as two. Programs that
   say what they are (search engines, link previews, scripts) are left out and
   counted on a line of their own.
   =========================================================================== */
import fs from 'node:fs';
import path from 'node:path';

const DIR = process.argv[2] || '/var/log/caddy';
const PROGRAM = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|embed|monitor|headless|lighthouse|curl|wget|python|node|undici|go-http|java\/|okhttp|axios|scrapy|httpx/i;
const KEPT_DAYS = 90;
const dayOf = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Dublin', year: 'numeric', month: '2-digit', day: '2-digit' });

let files = [];
try { files = fs.readdirSync(DIR).filter((f) => /^whos-visits\.log(-\d+)?$/.test(f)); } catch { /* said below */ }
if (!files.length) { console.log(`No visit log in ${DIR} yet. Has deploy/apply-caddyfile.sh been run?`); process.exit(1); }

const days = new Map(), from = new Map();
let programs = 0, unreadable = 0;
const since = Date.now() / 1000 - KEPT_DAYS * 86400;
for (const f of files) {
  for (const line of fs.readFileSync(path.join(DIR, f), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let v;
    try { v = JSON.parse(line); } catch { unreadable++; continue; }
    if (!v.request || v.request.method !== 'GET' || ![200, 304].includes(v.status) || v.ts < since) continue;
    if (!v.browser || PROGRAM.test(v.browser)) { programs++; continue; }
    const day = dayOf.format(new Date(v.ts * 1000));
    if (!days.has(day)) days.set(day, { opened: 0, people: new Set() });
    days.get(day).opened++;
    days.get(day).people.add(`${v.request.remote_ip} ${v.browser}`);
    let site = '';
    try { site = new URL(v.from).hostname; } catch { site = ''; }
    site = site || '(typed, a private link, or not said)';
    from.set(site, (from.get(site) || 0) + 1);
  }
}

if (!days.size) console.log('No visits yet.');
else {
  console.log('Day          Opened   People (about)');
  for (const [day, d] of [...days].sort()) console.log(`${day}   ${String(d.opened).padStart(6)}   ${String(d.people.size).padStart(6)}`);
  console.log('\nOpened   From');
  for (const [site, n] of [...from].sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(`${String(n).padStart(6)}   ${site}`);
}
console.log(`\nLeft out: ${programs} by programs${unreadable ? `; ${unreadable} lines could not be read` : ''}.`);
