/* ===========================================================================
   Who's on my head? — the shared games, as a file (S125).

     node tools/whos-games/export.mjs [games.jsonl]

   Asks for the administrator's email address and password (or reads PB_EMAIL
   and PB_PASSWORD), reads every record of `whos_games` and writes one game a
   line, with the numbers turned into the players and questions of the page.
   PB_URL and WHOS_URL point it at another server or copy of the page. The
   numbers belong to the page's lists of the version in `data`; a game from
   another version than the page has now is written with a warning, since the
   lists of its own version are in that repository's history.
   =========================================================================== */
import fs from 'node:fs';
import readline from 'node:readline';

const PB = process.env.PB_URL || 'https://compose.tstephen.com';
const PAGE = (process.env.WHOS_URL || 'https://www.tstephen.com/whos-on-my-head').replace(/\/$/, '');
const out = process.argv[2] || 'games.jsonl';

function ask(text, hidden) {
  return new Promise((done) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) rl._writeToOutput = (s) => { if (s.includes(text)) rl.output.write(text); };
    rl.question(text, (a) => { rl.close(); if (hidden) process.stdout.write('\n'); done(a); });
  });
}
async function get(url, token) {
  const r = await fetch(url, token ? { headers: { Authorization: token } } : undefined);
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return r.json();
}

const identity = process.env.PB_EMAIL || await ask('Administrator email: ');
const password = process.env.PB_PASSWORD || await ask('Password: ', true);
const signIn = await fetch(`${PB}/api/collections/_superusers/auth-with-password`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identity, password }) });
if (!signIn.ok) { console.error('That email address and password were not accepted.'); process.exit(1); }
const { token } = await signIn.json();

const [players, questions, page] = await Promise.all([get(`${PAGE}/players.json`), get(`${PAGE}/questions.json`), fetch(`${PAGE}/`).then((r) => r.text())]);
const current = (page.match(/DATA = "([0-9-]+)"/) || [])[1];
const player = (i) => (i >= 0 && players[i] ? players[i].name : null);
const said = { y: 'yes', n: 'no', s: 'sort of, more yes', t: 'sort of, more no', '?': "don't know" };
const asked = (list) => list.map(([kind, i, a]) => ({ kind, number: i, question: kind === 'guess' ? `Am I ${player(i)}?` : (questions[i] || {}).text || null, answer: said[a] }));

const lines = [];
const other = new Set();
for (let n = 1, pages = 1; n <= pages; n++) {
  const r = await get(`${PB}/api/collections/whos_games/records?perPage=200&sort=created&page=${n}`, token);
  pages = r.totalPages;
  for (const { gid, mode, result, data, game: g, created } of r.items) {
    if (data !== current) other.add(data);
    lines.push(JSON.stringify({ gid, created, mode, result, data, programs_player: player(mode === 'play' ? g.mine : g.truth), other_player: player(g.card), first: g.first, temp: g.temp, only: g.only, repeats: g.repeats, opened_prediction: g.hint ?? null, program_asked: asked(g.log), person_asked: asked(g.yours) }));
  }
}
fs.writeFileSync(out, lines.length ? lines.join('\n') + '\n' : '');
console.log(`${lines.length} games written to ${out}`);
if (other.size) console.log(`Some are from other versions of the lists (${[...other].join(', ')}; the page has ${current}): their names may be wrong.`);
