/* ===========================================================================
   COMPOSE — server test suite (S6/W7)

   Zero-dependency Node script: boots the pinned PocketBase against a
   THROWAWAY data directory and drives the real HTTP API through the
   acceptance journeys of W2 (registration/ownership), W3 (serving routes,
   modes), W4 (edit route, dash) and W6 (validation, limits, rate limiting).

   Wiring: third stage of `npm test`. If server/pocketbase is absent the
   suite SKIPS with a clear notice (fresh clones stay green; run
   server/get-pocketbase.sh to enable it). Missing generated artifacts
   (template.html, vendor engine) are rebuilt automatically.

   Budget note: ONE server instance runs everything, and the S5 rate limiter
   is live — keep register calls in the budget. Since S152 (migration
   1751700016) the users collection has 40 password sign-ins a minute and
   120 session checks, so the suite's own logins are well inside; the
   administrator's sign-in is still under *:auth, 8 a minute, and the suite
   makes one. Register stays 5/min; the rate-limit probes run LAST, each
   from an address of its own.
   =========================================================================== */
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
/* S81: read the canonical version rather than pinning it here, so a bump in
   compose/version.js does not turn the suite red for the wrong reason. */
const { COMPOSE_VERSION } = createRequire(import.meta.url)('../compose/version.js');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const SERVER = path.join(ROOT, 'server');
const PB = path.join(SERVER, 'pocketbase');
const PORT = 8123;
const B = `http://127.0.0.1:${PORT}`;

/* ---- skip / prepare ------------------------------------------------------ */
if (!fs.existsSync(PB)) {
  console.log('⚠ server suite SKIPPED — server/pocketbase not present (run server/get-pocketbase.sh to enable it)');
  process.exit(0);
}
if (!fs.existsSync(path.join(SERVER, 'template.html')) ||
    !fs.existsSync(path.join(SERVER, 'pb_hooks', 'vendor', 'lcformat.js'))) {
  console.log('  (server artifacts missing — running build:server once)');
  execFileSync(process.execPath, [path.join(ROOT, 'build', 'server.mjs')], { cwd: ROOT, stdio: 'ignore' });
}

/* ---- tiny harness -------------------------------------------------------- */
let pass = 0, fail = 0;
const ok = (d) => { pass++; };
const bad = (d, extra) => { fail++; console.error(`  ✗ ${d}${extra ? '\n      ' + String(extra).slice(0, 220) : ''}`); };
const expect = (desc, cond, extra) => cond ? ok(desc) : bad(desc, extra);
const contains = (desc, hay, needle) =>
  expect(desc, typeof hay === 'string' && hay.includes(needle), `expected …${needle}… in: ${String(hay).slice(0, 180)}`);
const lacks = (desc, hay, needle) =>
  expect(desc, !(typeof hay === 'string' && hay.includes(needle)), `expected NO …${needle}…`);

// S223: one address makes only so many versions and records in ten minutes, and the suite
// makes more, so each it makes comes from an address of its own
let made = 0;
async function req(method, p, { body, token, raw, noRedirect, ip } = {}) {
  const headers = {};
  if (ip) headers['X-Forwarded-For'] = ip;
  else if (/collections\/(versions|progress)\/records/.test(p) && method !== 'GET') headers['X-Forwarded-For'] = '10.9.' + (++made >> 8) + '.' + (made & 255);
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = token;
  const res = await fetch(B + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    redirect: noRedirect ? 'manual' : 'follow' });
  const text = await res.text();
  if (raw) return { status: res.status, text, headers: res.headers };
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: res.status, text, json };
}

/* ---- fixtures ------------------------------------------------------------ */
const ws = (title) => ({ compose: 1, title, domain: { constants: { e: 'f' } },
  lexicon: [{ words: ['Frodo'], denotation: 'f' }, { words: ['runs'], denotation: 'Lx.run(x)' }],
  exercises: [{ id: 'g1', title: 'A', items: [{ id: 'd1', tree: '[.S [.DP Frodo ] [.VP runs ] ]', targets: ['run(f)'] }] }] });
const bundleOf = (worksheets) => ({ compose_bundle: 1, title: 'Suite Bundle', chapters: [], worksheets });

/* ---- boot ---------------------------------------------------------------- */
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'compose-pb-'));
execFileSync(PB, ['superuser', 'upsert', 'suite@compose.test', 'SuitePass1234!', '--dir', DATA], { stdio: 'ignore' });
const whosPage = http.createServer((q, w) => { w.setHeader('Content-Type', 'application/json'); w.end(JSON.stringify({ start: '2026-12-28', days: ['one', 'two', 'three'] })); });
await new Promise((go) => whosPage.listen(0, '127.0.0.1', go));
const child = spawn(PB, ['serve', '--http', `127.0.0.1:${PORT}`, '--dir', DATA,
  // explicit dirs — PB's relative-default resolution is unreliable behind mounts (S3 finding)
  '--hooksDir', './pb_hooks', '--migrationsDir', './pb_migrations', '--publicDir', './pb_public'],
  // S222: a stand-in for the list of daily games on www.tstephen.com
  { cwd: SERVER, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WHOS_PAGE: `http://127.0.0.1:${whosPage.address().port}` } });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });

function cleanup(code) {
  try { child.kill(); } catch {}
  try { fs.rmSync(DATA, { recursive: true, force: true }); } catch {}
  process.exit(code);
}
process.on('SIGINT', () => cleanup(2));

async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(B + '/api/health'); if (r.ok) return true; } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

/* ---- journeys ------------------------------------------------------------ */
async function main() {
  if (!(await waitUp())) { console.error('✗ server did not come up:\n' + serverLog.slice(-800)); cleanup(1); }

  // S43 — curated unlock-code registry (static checks; the app resolves
  // these codes client-side, BEFORE the server redeem API — curated codes
  // shadow instructor version codes by design)
  {
    const regPath = path.join(ROOT, 'compose', 'curated-codes.json');
    expect('curated-codes.json exists', fs.existsSync(regPath));
    const entries = (JSON.parse(fs.readFileSync(regPath, 'utf8')).entries) || [];
    const codes = entries.map((x) => x.code);
    expect('registry has no duplicate codes', new Set(codes).size === codes.length, codes.length + ' entries');
    const ALPH = new Set('abcdefghijkmnpqrstuvwxyz23456789'.toUpperCase());
    expect('codes are 6 chars in the unlock alphabet',
      codes.every((c) => c.length === 6 && [...c].every((ch) => ALPH.has(ch))));
    const wsKeys = fs.readdirSync(path.join(ROOT, 'compose', 'exercises'))
      .filter((f) => f.endsWith('.compose.json')).map((f) => f.replace('.compose.json', ''));
    expect('every worksheet key has a code (' + wsKeys.length + ')',
      wsKeys.every((k) => entries.some((x) => x.kind === 'worksheet' && x.key === k)));
    const { curatedTable, isHeld, RENAMED } = await import(pathToFileURL(path.join(ROOT, 'build', 'curated-map.mjs')).href);
    const curated = curatedTable(wsKeys);
    expect('every curated chapter page has a code',
      curated.filter((e) => e.path.includes('/')).every((e) => entries.some((x) => x.kind === 'chapter' && x.key === e.path)));
    expect('families cc/hk/aps/vfh/papers have codes',
      ['cc', 'hk', 'aps', 'vfh', 'papers'].every((k) => entries.some((x) => x.kind === 'family' && x.key === k)));
    const tmpReg = path.join(os.tmpdir(), 'compose-curated-regen-' + process.pid + '.json');
    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'gen-curated-codes.mjs'), tmpReg], { cwd: ROOT, stdio: 'ignore' });
    expect('gen-curated-codes.mjs regenerates the committed registry byte-for-byte',
      fs.readFileSync(tmpReg, 'utf8') === fs.readFileSync(regPath, 'utf8'));
    fs.rmSync(tmpReg, { force: true });
    const rootHtml = fs.readFileSync(path.join(SERVER, 'pb_public', 'index.html'), 'utf8');
    expect('registry embedded in built pages (window.COMPOSE_CURATED)', rootHtml.includes('window.COMPOSE_CURATED'));
    // S44 — single app entry: registry urls point INTO the app, the library
    // manifest is embedded, and worksheet files remain byte-identical copies
    // of compose/exercises (the app fetches them on demand).
    expect('registry urls are app links (/?code=…, S44)',
      entries.every((x) => typeof x.url === 'string' && x.url.startsWith('/?code=')));
    expect('library manifest embedded (window.COMPOSE_LIBRARY, S44)', rootHtml.includes('window.COMPOSE_LIBRARY'));
    expect('manifest carries the families that are published (S44, aps S86, vfh S148, S175)',
      ['cc', 'hk', 'aps', 'vfh', 'papers'].every((k) => rootHtml.includes('"key":"' + k + '"') === !isHeld(k)));
    expect('manifest lists the aps worksheets (S86)', rootHtml.includes('"aps3.2-quantifiers"') && rootHtml.includes('"aps5.1-tense"'));
    expect('the aps bundle is published under /files/ (S86)',
      fs.readFileSync(path.join(SERVER, 'pb_public', 'files', 'altshuler-parsons-schwarzschild.compose-bundle.json'), 'utf8')
      === fs.readFileSync(path.join(ROOT, 'compose', 'bundles', 'altshuler-parsons-schwarzschild.compose-bundle.json'), 'utf8'));
    // S175: what is held (build/curated-map.mjs) is nowhere in public_html, though
    // it was there before; what is not held is published as before
    const pub = path.join(SERVER, 'pb_public'), vfhKeys = wsKeys.filter((k) => k.startsWith('vfh')), vfhCode = entries.find((x) => x.key === 'vfh').code;
    expect('the 17 von Fintel & Heim worksheets are in the repository (S148)', vfhKeys.length === 17);
    expect('von Fintel & Heim: in the manifest, the codes and Downloads if published, in none if held (S175)',
      vfhKeys.every((k) => rootHtml.includes('{"key":"' + k + '"') === !isHeld(k) && fs.existsSync(path.join(pub, 'files', 'worksheets', k + '.compose.json')) === !isHeld(k))
      && rootHtml.includes('"' + vfhCode + '"') === !isHeld('vfh')
      && fs.existsSync(path.join(pub, 'files', 'von-fintel-heim.compose-bundle.json')) === !isHeld('vfh')
      && fs.existsSync(path.join(pub, 'vfh')) === !isHeld('vfh'));
    for (const page of ['about', 'files', 'guide', 'help']) {
      const text = fs.readFileSync(path.join(pub, page, 'index.html'), 'utf8');
      expect('/' + page + '/ names von Fintel & Heim only if published (S175)', /von Fintel/.test(text) === !isHeld('vfh') && !/<!--(if|unless|end):/.test(text));
    }
    // S218: nor is it in the app's scripts, and the rule EFA, which is from the notes,
    // is in no list the editor, Help or the guide offers; what composes by it stays
    expect('the app\'s scripts name what is held only if it is published (S218)',
      ["'vfh1-intensions'", "prefix: 'vfh1'", 'von Fintel & Heim'].every((x) => rootHtml.includes(x) === !isHeld('vfh')) && !/\/\*(if|unless|end):[a-z]+\*\//.test(rootHtml));
    expect('the editor offers EFA only if the notes are published (S218)',
      /key: "efa", label: "Extensionalizing/.test(rootHtml) === !isHeld('vfh') && /const BASIC = \[[^\]]*'efa'/.test(rootHtml) === !isHeld('vfh') && rootHtml.includes('function candidateEFA('));
    for (const page of ['guide', 'help']) expect('/' + page + '/ has EFA only if the notes are published (S218)',
      /\bEFA\b|Extensionalizing/.test(fs.readFileSync(path.join(pub, page, 'index.html'), 'utf8')) === !isHeld('vfh'));
    expect('manifest lists the intensional worksheets (S44)', rootHtml.includes('"ch12.1-worlds"'));
    // S177: chapters 9 to 12 were renumbered. These codes were given out before,
    // so what each opens is stated here and not read from the table
    const opens = { YJB8SZ: 'ch9.1-coord', PH72N8: 'ch9.6-fragment', HNAWBH: 'ch10.1-dav', M8IYND: 'ch10.4-continuation', '4TC5QP': 'ch11.1-times', IESWEU: 'ch12.6-dere',
      JV5NKN: 'cc/ch9', F7Q8Y7: 'cc/ch10', '7N7UWF': 'cc/ch11', VYDXIG: 'cc/ch12' };
    // S178: and the chapter that has the number now has a code of its own
    expect('chapter 13 has a code that nothing else had (S178)', entries.filter((x) => x.key === 'cc/ch13').length === 1 && entries.find((x) => x.key === 'cc/ch13').code !== 'VYDXIG');
    for (const [code, key] of Object.entries(opens)) expect('the code ' + code + ' still opens ' + key + ' (S177)', entries.some((x) => x.code === code && x.key === key));
    const renamedKeys = Object.keys(RENAMED).filter((k) => !k.includes('/'));
    expect('every renamed worksheet exists, says what it was, and leaves its old key unused (S177)',
      renamedKeys.length === 20 && renamedKeys.every((k) => wsKeys.includes(k) && !wsKeys.includes(RENAMED[k]) && entries.find((x) => x.key === k).was === RENAMED[k]));
    expect('and its file is served under the old name too (S177)',
      renamedKeys.every((k) => fs.readFileSync(path.join(SERVER, 'pb_public', 'files', 'worksheets', RENAMED[k] + '.compose.json'), 'utf8') === fs.readFileSync(path.join(ROOT, 'compose', 'exercises', k + '.compose.json'), 'utf8')));
    expect('/files/worksheets copies are byte-identical to compose/exercises (S44)',
      wsKeys.filter((k) => !isHeld(k)).every((k) =>
        fs.readFileSync(path.join(SERVER, 'pb_public', 'files', 'worksheets', k + '.compose.json'), 'utf8')
        === fs.readFileSync(path.join(ROOT, 'compose', 'exercises', k + '.compose.json'), 'utf8')));
  }

  // W2 — registration gating (register budget: 3 of 5)
  let r = await req('POST', '/api/compose/register', { body: { email: 'a@suite.org', password: 'alicepass123' } });
  expect('register without code rejected', r.status === 400 && !!(r.json && r.json.error));
  r = await req('POST', '/api/compose/register', { body: { email: 'a@suite.org', password: 'alicepass123', inviteCode: 'WRONG' } });
  contains('register with bad code rejected', r.text, 'Invalid invite code');
  r = await req('POST', '/api/compose/register', { body: { email: 'a@suite.org', password: 'alicepass123', inviteCode: 'COMPOSE-INVITE-2026' } });
  contains('register with good code succeeds', r.text, '"ok":true');
  r = await req('POST', '/api/collections/users/records', { body: { email: 'm@suite.org', password: 'mallorypass1', passwordConfirm: 'mallorypass1' } });
  lacks('direct users API create is closed', r.text, '"email":"m@suite.org"');

  // login A (auth budget: 1 of 5)
  r = await req('POST', '/api/collections/users/auth-with-password', { body: { identity: 'a@suite.org', password: 'alicepass123' } });
  const TA = r.json && r.json.token;
  expect('instructor logs in', !!TA, r.text);
  expect('invite-registered account carries the instructor role (N2)', r.json && r.json.record && r.json.record.role === 'instructor', r.json && r.json.record && JSON.stringify(r.json.record.role));

  // W2 — creation: server slug, forced owner, defaults
  r = await req('POST', '/api/collections/versions/records', { token: TA,
    body: { title: 'Suite Version', bundle: bundleOf([{ key: 'suitews', title: 'Suite WS', content: ws('Suite WS') }]),
            owner: 'SPOOFED', slug: 'hackhack' } });
  const VID = r.json && r.json.id, SLUG = r.json && r.json.slug;
  expect('version created', !!VID, r.text);
  expect('slug server-generated (8 lowercase chars, spoof ignored)', /^[a-z0-9]{8}$/.test(SLUG || '') && SLUG !== 'hackhack', SLUG);
  const CODE0 = r.json && r.json.unlockCode;
  expect('unlock code server-generated (6 chars, N0)', /^[A-Z2-9]{6}$/.test(CODE0 || ''), CODE0);
  lacks('owner spoof ignored', r.text, 'SPOOFED');
  contains('mode defaults to practice', r.text, '"mode":"practice"');
  contains('published defaults to true', r.text, '"published":true');

  // W3 — student serving
  r = await req('GET', `/v/${SLUG}`, { raw: true });
  let page = r.text;
  expect('a class page asks search engines to leave it out (S176)', r.headers.get('x-robots-tag') === 'noindex, nofollow', r.headers.get('x-robots-tag'));
  r = await req('GET', `/v/${SLUG}/bundle.json`, { raw: true });
  expect('and so does its bundle (S176)', r.headers.get('x-robots-tag') === 'noindex, nofollow', r.headers.get('x-robots-tag'));
  contains('student page injects worksheet content', page, 'suitews');
  contains('student page injects isolated island', page, `"island":"${SLUG}"`);
  contains('student page injects practice mode', page, '"mode":"practice"');
  contains('student page injects picker chapters for uncovered keys', page, 'COMPOSE_CHAPTERS_EXTRA');
  contains('student page carries version title', page, 'Suite Version');
  await req('GET', `/v/${SLUG}`, { raw: true }); // second open
  // S205: what an instructor writes is put into the page as it is, whatever it says
  {
    const odd = '/*__COMPOSE_LIBRARY__*/ and /*__COMPOSE_IDENTITY__*/ and <!--<script>';
    r = await req('POST', '/api/collections/versions/records', { token: TA, body: { title: 'Odd ' + odd, notes: odd, bundle: bundleOf([{ key: 'odd', title: odd, content: ws('Odd') }]) } });
    const oddPage = (await req('GET', `/v/${r.json && r.json.slug}`, { raw: true })).text, win = {};
    const scripts = Array.from(oddPage.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)).map((m) => m[1]).filter((s) => /^\s*window\.(COMPOSE_BUILD|LC_FILES_INLINE) = /.test(s));
    try { scripts.forEach((s) => new Function('window', s)(win)); } catch (e) { win.failed = String(e); }
    expect('the notes and titles of a version stay text in its page', scripts.length === 2 && !win.failed && win.COMPOSE_NOTES === odd && win.COMPOSE_BUILD.label === 'Odd ' + odd && win.LC_FILES_INLINE.odd.title === odd, JSON.stringify([scripts.length, win.failed, win.COMPOSE_NOTES]));
    lacks('and open no comment in a script', scripts.join(''), '<!--');
    await req('DELETE', `/api/collections/versions/records/${r.json && r.json.id}`, { token: TA });
  }
  r = await req('POST', '/api/collections/_superusers/auth-with-password', { body: { identity: 'suite@compose.test', password: 'SuitePass1234!' } });
  const TS = r.json && r.json.token;
  r = await req('GET', `/api/collections/versions/records/${VID}`, { token: TS });
  expect('open counter incremented twice', r.json && r.json.opens === 2, r.text.slice(0, 120));
  r = await req('GET', `/v/${SLUG}/bundle.json`);
  contains('bundle.json serves the raw companion', r.text, '"compose_bundle":1');
  r = await req('GET', '/v/nosuchsl', { raw: true });
  expect('unknown slug 404s with the branded page', r.status === 404 && r.text.includes('404'), r.status);
  // S208: an address with nothing at it, and what a page may load
  {
    const page = (p) => fetch(B + p, { headers: { Accept: 'text/html' } }), r1 = await page('/no/such/page'), t1 = await r1.text();
    expect('an address with nothing at it is a 404 with a page', r1.status === 404 && t1.includes('There is no page at this address') && /noindex/.test(r1.headers.get('x-robots-tag') || ''), r1.status);
    r = await req('GET', '/files/worksheets/none.compose.json');
    expect('a file that is not there too', r.status === 404 && !!r.json, r.status);
    for (const p of ['/', '/about/', '/help/guides/', '/files/', '/guide/', '/cc/', '/privacy/', '/sw.js', '/manifest.json', '/robots.txt', '/lingdown.css']) expect('there is something at ' + p, (await fetch(B + p)).status === 200);
    const nonces = [];
    for (const p of ['/', '/about/', `/v/${SLUG}`, `/v/${SLUG}`]) {
      const html = await (await page(p)).text(), policy = (html.match(/http-equiv="Content-Security-Policy" content="([^"]*)"/) || [])[1] || '';
      const { createHash } = await import('node:crypto');
      const stray = Array.from(html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)).filter((m) => { const n = (m[1].match(/nonce="([^"]+)"/) || [])[1]; if (n) nonces.push(n); return !policy.includes(n ? `'nonce-${n}'` : `'sha256-${createHash('sha256').update(m[2]).digest('base64')}'`); });
      expect('the policy of ' + p + ' admits its scripts and no others', policy.includes("script-src '") && !/script-src[^;]*unsafe/.test(policy) && !stray.length && !html.includes('__COMPOSE_NONCE__'), stray.length + ' ' + policy.slice(0, 80));
    }
    expect('each class page has a number of its own', new Set(nonces).size === 2, nonces.join(' '));
  }
  r = await req('GET', '/', { raw: true });
  contains('root serves the hosted root instance', r.text, 'hosted-root');

  // W4 → S40 — /edit/:id is retired from navigation; the route serves a
  // minimal "moved" page pointing old bookmarks at the in-app editor.
  page = (await req('GET', `/edit/${VID}`, { raw: true })).text;
  contains('edit route: serves the moved page', page, 'moved into the app');
  contains('edit route: links to the in-app editor', page, `/?edit=${VID}`);
  lacks('edit route: no hosted-editor app anymore', page, 'COMPOSE_HOSTED');
  lacks('edit route: no instructor identity anymore', page, 'hosted-teacher');
  r = await req('GET', '/edit/nonexistent12345', { raw: true });
  expect('edit page for unknown id 404s', r.status === 404, r.status);
  r = await req('GET', '/dash/', { raw: true });
  expect('/dash is a stub that leads to My versions (S192)', r.status === 200 && r.text.includes('<!--compose-stub-->') && r.text.includes('/?versions=1') && r.text.length < 2000, r.status + ' ' + r.text.length);

  // W4 — live upsert propagation (editor Save-to-server equivalent)
  r = await req('PATCH', `/api/collections/versions/records/${VID}`, { token: TA,
    body: { bundle: bundleOf([{ key: 'suitews', title: 'Suite WS EDITED', content: ws('Suite WS EDITED') }]) } });
  expect('valid bundle update accepted', r.status === 200, r.text.slice(0, 160));
  page = (await req('GET', `/v/${SLUG}`, { raw: true })).text;
  contains('live edit propagates to the student URL', page, 'Suite WS EDITED');

  // W3 — mode switch + pinned fields
  await req('PATCH', `/api/collections/versions/records/${VID}`, { token: TA, body: { mode: 'assessment', slug: 'evilslug', opens: 999 } });
  page = (await req('GET', `/v/${SLUG}`, { raw: true })).text;
  contains('assessment mode propagates', page, '"mode":"assessment"');
  contains('slug PATCH pinned (URL still lives)', page, `"island":"${SLUG}"`);
  r = await req('GET', `/api/collections/versions/records/${VID}`, { token: TS });
  expect('opens PATCH pinned (server-managed)', r.json && r.json.opens !== 999, r.json && r.json.opens);

  // W6 — validation and limits
  const badWs = { compose: 1, title: 'Bad', lexicon: [{ words: ['runs'], denotation: 'Lx.run(x' }],
    exercises: [{ items: [{ tree: '[.S runs ]', targets: ['run(f'] }] }] };
  r = await req('POST', '/api/collections/versions/records', { token: TA, body: { title: 'Bad', bundle: bundleOf([{ key: 'bad', content: badWs }]) } });
  expect('garbage bundle rejected with 400', r.status === 400, r.status);
  contains('…naming the broken denotation path', r.text, 'lexicon[0].denotation');
  contains('…naming the broken target path', r.text, 'targets[0]');
  contains('…with a structured diagnostics payload', r.text, '"diagnostics"');
  // S187, S188: words with several entries and an author's own type shifts are read by the
  // same engine in this VM, and a shift whose function has other types is refused
  const shiftWs = (to) => ({ ...ws('Own shifts'), lexicon: [{ words: ['shaves'], denotation: 'Ly.Lx.shave(x,y)', alternative: true }, { words: ['shaves', 'runs'], denotation: 'Lx.run(x)' }],
    rules: { composition: { functionApplication: true }, ownShifts: [{ id: 'geach', name: 'Geach', from: '<σ,τ>', to, denotation: 'Lf.Lg.Lx.f(g(x))' }, { id: 'refl', name: 'Reflexive', from: '⟨e,⟨e,t⟩⟩', denotation: 'LR.Lx.R(x)(x)' }] } });
  r = await req('POST', '/api/collections/versions/records', { token: TA, body: { title: 'Own shifts', bundle: bundleOf([{ key: 'own', content: shiftWs('<<e,σ>,<e,τ>>') }]) } });
  expect('a worksheet with type shifts of its own is accepted', r.status === 200, r.text.slice(0, 300));
  if (r.json && r.json.id) await req('DELETE', '/api/collections/versions/records/' + r.json.id, { token: TA });
  r = await req('POST', '/api/collections/versions/records', { token: TA, body: { title: 'Own shifts', bundle: bundleOf([{ key: 'own', content: shiftWs('<e,τ>') }]) } });
  expect('one whose function has other types is refused', r.status === 400, r.status);
  contains('…naming the shift', r.text, 'rules.ownShifts[0].to');
  r = await req('POST', '/api/collections/versions/records', { token: TA,
    body: { title: 'Dup', bundle: bundleOf([{ key: 'k1', content: ws('A') }, { key: 'k1', content: ws('B') }]) } });
  contains('duplicate worksheet keys rejected', r.text, 'duplicate key');
  r = await req('POST', '/api/collections/versions/records', { token: TA,
    body: { title: 'Many', bundle: bundleOf(Array.from({ length: 41 }, (_, i) => ({ key: 'w' + i, content: ws('W' + i) }))) } });
  contains('41 worksheets rejected', r.text, 'limit is 40');
  const bigWs = { ...ws('Big'), exercises: [{ id: 'g1', items: Array.from({ length: 81 }, (_, i) => ({ id: 'd' + i, tree: '[.S runs ]' })) }] };
  r = await req('POST', '/api/collections/versions/records', { token: TA,
    body: { title: 'Deep', bundle: bundleOf(Array.from({ length: 5 }, (_, i) => ({ key: 'big' + i, content: bigWs }))) } });
  contains('405 derivations rejected', r.text, 'limit is 400');
  const fat = { ...ws('Fat'), subtitle: 'x'.repeat(2 * 1024 * 1024 + 1000) };
  r = await req('POST', '/api/collections/versions/records', { token: TA, body: { title: 'Fat', bundle: bundleOf([{ key: 'fat', content: fat }]) } });
  contains('oversize bundle rejected', r.text, 'limit is 2 MB');

  // W2 — ownership isolation (register budget: 4 of 5; auth budget: 2 of 5)
  // S214: the code for anyone who teaches, and how many versions an account holds
  {
    const shown = async () => (await req('GET', '/api/compose/instructor-code')).json.code;
    const row = (await req('GET', "/api/collections/invite_codes/records?filter=(published=true)", { token: TS })).json.items;
    const set = (d) => req('PATCH', '/api/collections/invite_codes/records/' + row[0].id, { token: TS, body: d });
    expect('one code is published, and it is the one shown', row.length === 1 && row[0].active && !row[0].judge && await shown() === row[0].code, JSON.stringify(row).slice(0, 200));
    await set({ active: false }); expect('none is shown once it is switched off', await shown() === '');
    await set({ active: true, max_uses: 1, used_count: 1 }); expect('nor one that is used up', await shown() === '');
    await set({ max_uses: 0, used_count: 0, judge: true }); expect('nor a code for judges', await shown() === '');
    await set({ judge: false }); expect('and it is shown again', await shown() === row[0].code);
    r = await req('GET', '/api/collections/invite_codes/records'); expect('the list of codes stays closed', r.status === 403, r.status);
    await req('POST', '/api/collections/users/records', { token: TS, body: { email: 'many@suite.org', password: 'manypassword12', passwordConfirm: 'manypassword12', role: 'instructor' } });
    const TM = (await req('POST', '/api/collections/users/auth-with-password', { body: { identity: 'many@suite.org', password: 'manypassword12' } })).json.token;
    const make = () => req('POST', '/api/collections/versions/records', { token: TM, body: { title: 'One of many', bundle: bundleOf([]) } });
    let n = 0; for (r = await make(); r.status === 200 && n < 60; r = await make()) n++;
    expect('an account holds fifty versions and says so', n === 50 && r.status === 400 && /50 versions/.test(r.text), n + ' ' + r.text.slice(0, 160));
    const one = (await req('GET', '/api/collections/versions/records?perPage=1', { token: TM })).json.items[0];
    await req('DELETE', '/api/collections/versions/records/' + one.id, { token: TM });
    expect('deleting one makes room', (await make()).status === 200);
    // S223: requests sent at the same moment do not each find room, and there is a limit in all
    const body = (n, ch) => ({ title: 'Large', notes: '', bundle: Object.assign(bundleOf([]), { padding: ch.repeat(n) }) });
    const account = async (mail) => { await req('POST', '/api/collections/users/records', { token: TS, body: { email: mail, password: 'manypassword12', passwordConfirm: 'manypassword12', role: 'instructor' } }); return (await req('POST', '/api/collections/users/auth-with-password', { ip: '10.8.0.1', body: { identity: mail, password: 'manypassword12' } })).json.token; };
    const TP = await account('parallel@suite.org');
    const all = await Promise.all(Array.from({ length: 70 }, () => req('POST', '/api/collections/versions/records', { token: TP, body: { title: 'At once', bundle: bundleOf([]) } })));
    expect('seventy at the same moment leave fifty', all.filter((x) => x.status === 200).length === 50, all.filter((x) => x.status === 200).length);
    const TL = await account('large@suite.org');
    let kept = 0, last = null; for (; kept < 20; kept++) { last = await req('POST', '/api/collections/versions/records', { token: TL, body: body(1990000, 'a') }); if (last.status !== 200) break; }
    expect('an account holds twenty-five million characters and says so', kept === 12 && last.status === 400 && /as much room as they can have/.test(last.text), kept + ' ' + last.status + ' ' + last.text.slice(0, 160));
    const small = (await req('POST', '/api/collections/versions/records', { token: TL, body: body(500000, 'a') })).json;
    let up = await req('PATCH', '/api/collections/versions/records/' + small.id, { token: TL, body: { bundle: body(1990000, 'a').bundle } });
    expect('nor does a change get past it', up.status === 400 && /as much room/.test(up.text), up.status + ' ' + up.text.slice(0, 120));
    up = await req('PATCH', '/api/collections/versions/records/' + small.id, { token: TL, body: { title: 'Renamed', bundle: body(1000, 'a').bundle } });
    expect('one that makes it smaller goes through', up.status === 200 && up.json.title === 'Renamed', up.status + ' ' + up.text.slice(0, 120));
  }
  await req('POST', '/api/compose/register', { body: { email: 'B@Suite.org', password: 'bobpassword12', inviteCode: 'COMPOSE-INVITE-2026' } });
  r = await req('POST', '/api/collections/users/auth-with-password', { body: { identity: 'b@suite.org', password: 'bobpassword12' } });
  const TB = r.json && r.json.token;
  // S205: an address is the same with capitals or without
  expect('an address registered with capitals is kept without', !!TB && r.json.record.email === 'b@suite.org', r.text.slice(0, 160));
  r = await req('POST', '/api/collections/users/auth-with-password', { body: { identity: 'B@Suite.org', password: 'bobpassword12' } });
  expect('and signs in as it was typed', r.status === 200, r.text.slice(0, 160));
  r = await req('POST', '/api/collections/users/auth-with-password', { body: { identity: 'B@Suite.org', password: 'notbobpassword' } });
  expect('with the right password only', r.status === 400, r.status);
  await req('POST', '/api/collections/users/records', { token: TS, body: { email: 'Old.Timer@Suite.org', password: 'oldpassword12', passwordConfirm: 'oldpassword12', role: 'instructor' } });
  r = await req('POST', '/api/collections/users/auth-with-password', { body: { identity: 'old.timer@suite.org', password: 'oldpassword12' } });
  expect('an account kept with capitals from before signs in without them', r.status === 200 && r.json.record.email === 'Old.Timer@Suite.org', r.text.slice(0, 160));
  r = await req('GET', '/api/collections/versions/records', { token: TB });
  expect("second account's list is empty", r.json && r.json.totalItems === 0, r.text.slice(0, 120));
  // S176: an instructor's worksheet is reached by its link or its code alone
  r = await req('GET', `/api/collections/versions/records/${VID}`, { token: TB });
  expect('second account cannot read it by its id', r.status === 404, r.status);
  for (const [who, token] of [['a visitor', undefined], ['another instructor', TB]]) {
    r = await req('GET', '/api/collections/versions/records?filter=' + encodeURIComponent("title ~ 'Suite' || bundle ~ 'suitews' || unlockCode != ''"), { token });
    expect(who + ' finds none by a filter', !(r.json && r.json.totalItems), r.text.slice(0, 120));
  }
  for (const p of ['/', '/files/', '/guide/', '/sitemap.xml']) {
    r = await req('GET', p, { raw: true });
    expect(p + ' does not name a class', !r.text.includes(SLUG) && !r.text.includes('Suite Version') && !r.text.includes('suitews'));
  }
  r = await req('PATCH', `/api/collections/versions/records/${VID}`, { token: TB, body: { title: 'stolen' } });
  expect('second account cannot modify', r.status === 404 || r.status === 403, r.status);
  r = await req('DELETE', `/api/collections/versions/records/${VID}`, { token: TB });
  expect('second account cannot delete', r.status === 404 || r.status === 403, r.status);

  // W10 — instructor notes injection (S8)
  r = await req('PATCH', `/api/collections/versions/records/${VID}`, { token: TA,
    body: { notes: '## Week 1\nRead §6.1 before attempting these. $λx.run(x)$' } });
  expect('notes PATCH accepted', r.status === 200, r.text.slice(0, 120));
  page = (await req('GET', `/v/${SLUG}`, { raw: true })).text;
  contains('version notes injected into the student page', page, 'window.COMPOSE_NOTES = ');
  contains('notes carry the lingdown source', page, 'Read §6.1 before attempting');
  r = await req('PATCH', `/api/collections/versions/records/${VID}`, { token: TA, body: { notes: '' } });
  expect('notes clearing PATCH accepted', r.status === 200, r.status + ' ' + r.text.slice(0, 160));
  expect('notes actually cleared in the record', r.json && !(r.json.notes || '').trim(), JSON.stringify(r.json && r.json.notes));
  page = (await req('GET', `/v/${SLUG}`, { raw: true })).text;
  lacks('cleared notes disappear from the page', page, 'window.COMPOSE_NOTES = ');

  // W11 — student resilience surfaces compiled into served pages (S9)
  page = (await req('GET', `/v/${SLUG}`, { raw: true })).text;
  // S99: one Progress page (its heading, Your progress) holds the summary and
  // the save-to-file export
  contains('progress summary shipped to students', page, 'Your progress');
  contains('progress export shipped to students', page, 'Save to a file');
  // S135: a phone opens on Home, and no notice stands before it
  contains('the phone\'s Home shipped to students', page, 'mb-home');
  lacks('no notice against phones', page, 'phone-gate');

  // W16 — scratchpad + PWA (S11)
  page = (await req('GET', `/v/${SLUG}`, { raw: true })).text;
  contains('scratchpad shipped to students', page, 'Scratchpad');
  // S39 — export.jsx is now just the download helpers; the served page must
  // still ship a live composeDownload (worksheet/progress .json downloads).
  contains('served /v page ships composeDownload (S39)', page, 'window.composeDownload = composeDownload');
  lacks('served /v page has no export modal (S39)', page, 'ExportModal');
  contains('service-worker registration shipped', page, 'serviceWorker.register');
  r = await req('GET', '/sw.js', { raw: true });
  expect('sw.js served', r.status === 200, r.status);
  contains('sw cache name is versioned', r.text, "CACHE = 'compose-v" + COMPOSE_VERSION + "'");
  contains('sw never touches dash/edit/admin/api', r.text, "p.startsWith('/dash') || p.startsWith('/edit') || p.startsWith('/_') || p.startsWith('/api')");
  r = await req('GET', '/manifest.json', { raw: true });
  contains('web manifest served', r.text, '"short_name": "COMPOSE"');
  r = await req('GET', '/icon.svg', { raw: true });
  expect('icon served', r.status === 200 && r.text.includes('svg'), r.status);

  // S13 — curated library entry points
  // NB: assert the inline-map entry syntax "key":{ — the app bundle itself
  // names every key in LC_ORDER, so bare-name checks false-positive (same
  // lesson as the S8 COMPOSE_NOTES marker).
  r = await req('GET', '/', { raw: true });
  lacks('root is the bare starter (no full library inlined)', r.text, '"ch7.1-adj":{');
  contains('root still identifies as hosted-root', r.text, 'hosted-root');
  contains('root build requests the demo sample for students', r.text, '"sample":true');
  contains('root carries a meta description (S15)', r.text, '<meta name="description"');
  contains('root carries OpenGraph tags (S15)', r.text, 'property="og:title"');
  contains('root links the favicon (S15)', r.text, 'rel="icon"');
  contains('derivation surface is SR-announcing (S13.5)', r.text, 'aria-live');
  contains('tree nodes carry focus anchors (S13.5)', r.text, 'data-nodeid');
  // N2 (S30) — sign-in + in-app pages compiled into the site bundle
  contains('root ships the sign-in surface (N2)', r.text, 'Create an account');
  contains('root ships the My-versions page (N2)', r.text, 'My versions');
  contains('root vendors QRCode for the in-app share modal (N2)', r.text, 'QRCode');
  // S41 — one-click unlock-code + QR share from an instructor's own worksheet
  contains('root ships the Host-&-get-code affordance (S41)', r.text, 'Host & get code');
  contains('root ships the big unlock-code share block (S41)', r.text, 'vd-share-code-big');
  contains('root ships the practice/editor Share affordance (S41)', r.text, 'Share this worksheet');
  // S58 — instructor-owned versions render as sidebar rows (My versions)
  contains('root ships the own-version sidebar rows (S58)', r.text, 'This version has no worksheets yet.');
  // S135 — the phone's three levels
  contains('root ships the phone\'s Home (S135)', r.text, 'mb-home');
  contains('root ships the phone\'s worksheet page (S135)', r.text, 'Start with exercise 1');
  // S100: the sidebar foot and the phone Menu's pages
  contains('root ships the sidebar foot (S100)', r.text, 'For instructors');
  contains('root ships the Resume row (S100)', r.text, 'sb-resume');
  contains('root ships the phone Worksheets page (S100)', r.text, 'Sign in to sync your progress');
  // N3 (S31) — right reference panel compiled into the site bundle
  contains('root ships the right reference panel tabs (N3)', r.text, 'rp-tabs');
  // NB esbuild ASCII-escapes the middots in the strip's label — assert the
  // ASCII aria-label instead.
  contains('root ships the panel reopen affordance (N3)', r.text, 'Open the reference panel (Lexicon, Rules, Notes)');
  // N7/A1 — in-app doc pages compiled into the site bundle
  contains('root ships the in-app doc view (N7/A1)', r.text, 'open standalone');
  // N4 (S32) — command palette + progress page compiled into the site bundle
  contains('root ships the command palette (N4)', r.text, 'pal-list');
  contains('root ships the progress page (N4)', r.text, 'pg-inner');
  // N5 (S33) — unlock dialog + assign & share page compiled into the site bundle
  contains('root ships the unlock dialog (N5)', r.text, 'ul-dialog');
  contains('root keeps a class code through sign-in (S118)', r.text, 'lc2-class-code');
  contains('root ships the assign & share page (N5)', r.text, 'as-inner');
  contains('root ships the mobile tab bar (N6)', r.text, 'mb-tabbar');
  lacks('the phone\'s Derive header and Exercises tab are gone (S135)', r.text, 'mb-exview');
  // S37 — the scratchpad is a page in the shell (the modal chrome is gone)
  contains('root ships the scratchpad page (S37)', r.text, 'scratch-page');
  lacks('the scratchpad modal chrome is gone (S37)', r.text, 'scratch-modal');
  // S44 — the standalone editor sandbox is a redirect stub into the app
  r = await req('GET', '/editor/', { raw: true });
  contains('/editor is a redirect stub (S44)', r.text, '<!--compose-stub-->');
  contains('/editor stub points at the in-app editor (S44)', r.text, '/?editor=1');
  lacks('/editor no longer ships the sandbox app (S44)', r.text, '"id":"hosted-sandbox"');
  contains('root ships the ?editor entry effect (S44)', (await req('GET', '/', { raw: true })).text, 'editor=1');
  // S39 — exercise-HTML export removed: the tokenized template is no longer
  // published at /template.html (the SPA fallback may answer 200 with the
  // root page, so assert on content, not status), and no build embeds an
  // export template or the HTML importer.
  r = await req('GET', '/template.html', { raw: true });
  lacks('template no longer published (S39)', r.text, '/*__COMPOSE_IDENTITY__*/');
  {
    const distDir = path.join(HERE, '..', 'dist');
    const t = fs.readFileSync(path.join(distDir, 'COMPOSE-teacher.html'), 'utf8');
    const st = fs.readFileSync(path.join(distDir, 'COMPOSE-student.html'), 'utf8');
    ok('teacher dist carries no export template (S39)', !t.includes('window.COMPOSE_TEMPLATE = '), 'unexpected COMPOSE_TEMPLATE embed');
    ok('student dist carries no export template (S39)', !st.includes('window.COMPOSE_TEMPLATE = '), 'unexpected COMPOSE_TEMPLATE embed');
    ok('teacher dist has no HTML importer (S39)', !t.includes('importHtmlFile'), 'unexpected importHtmlFile');
  }

  // S13 → S44 — the 37 curated pages (25 + the aps family, S86, + the vfh family, S148) are tiny redirect stubs: every old
  // link/QR forwards into the app at /?code=<that set's fixed code>, and no
  // stub inlines worksheet content any more. Sweep them ALL against the
  // registry so coverage stays equivalent to the old per-page checks.
  {
    const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'compose', 'curated-codes.json'), 'utf8')).entries;
    const pageEntries = reg.filter((e) => e.kind === 'chapter' || e.kind === 'family');
    expect('registry covers all 44 curated paths', pageEntries.length === 44, pageEntries.length);
    const { isHeld } = await import(pathToFileURL(path.join(ROOT, 'build', 'curated-map.mjs')).href);
    for (const e of pageEntries.filter((x) => isHeld(x.key))) {
      const rr = await req('GET', '/' + e.key + '/', { raw: true });
      // the server answers an address it does not have with the app's own page
      expect('/' + e.key + '/ is no stub while it is held (S175)', !rr.text.includes('<!--compose-stub-->') && !rr.text.includes(e.code), 'status ' + rr.status);
    }
    for (const e of pageEntries.filter((x) => !isHeld(x.key))) {
      const rr = await req('GET', '/' + e.key + '/', { raw: true });
      const okStub = rr.status === 200 && rr.text.includes('<!--compose-stub-->')
        && rr.text.includes('/?code=' + e.code) && !rr.text.includes('window.LC_FILES_INLINE');
      expect('/' + e.key + '/ is a stub → /?code=' + e.code + ' (S44)', okStub,
        'status ' + rr.status + ': ' + rr.text.slice(0, 120));
    }
  }
  r = await req('GET', '/', { raw: true });
  contains('the sign-in page says whom to ask for a code when none is published (S26, S214)', r.text, 'To ask for one, write to');
  r = await req('GET', '/help/', { raw: true });
  contains('/help serves the student reference (S23)', r.text, 'How grading works');
  r = await req('GET', '/help/guides/', { raw: true });
  contains('/help/guides serves the walkthroughs (S23)', r.text, 'the Getting Started worksheet');
  contains('/help/guides embeds the walkthrough videos (S24)', r.text, '/guide/wt-first.mp4');
  for (const v of ['wt-first', 'wt-tv', 'wt-pm', 'wt-editor', 'wt-host']) {
    r = await req('GET', '/guide/' + v + '.mp4', { raw: true });
    ok('/guide/' + v + '.mp4 served (S24/N7)', r.status === 200 && r.text.length > 50000, 'status ' + r.status + ' len ' + r.text.length);
  }
  r = await req('GET', '/lingdown.css', { raw: true });
  ok('/lingdown.css serves real CSS, not the SPA fallback (S23)', r.status === 200 && !/^\s*</.test(r.text) && r.text.includes('.ld-'), 'status ' + r.status);
  r = await req('GET', '/lingdown.js', { raw: true });
  ok('/lingdown.js serves the renderer (S23)', r.status === 200 && r.text.includes('window.Lingdown'), 'status ' + r.status);
  // PocketBase system endpoints must reject unauthenticated access (S23 audit)
  for (const ep of ['/api/logs', '/api/settings', '/api/backups', '/api/crons']) {
    r = await req('GET', ep, { raw: true, noRedirect: true });
    ok('unauthenticated ' + ep + ' rejected', r.status === 401 || r.status === 403 || r.status === 404, 'status ' + r.status);
  }
  r = await req('GET', '/CC', { raw: true, noRedirect: true });
  ok('uppercase /CC redirects', r.status === 302 && r.headers.get('location') === '/cc/',
    `expected 302 -> /cc/, got ${r.status} -> ${r.headers.get('location')}`);
  r = await req('GET', '/HK/ch2', { raw: true, noRedirect: true });
  ok('uppercase /HK/ch2 redirects', r.status === 302 && r.headers.get('location') === '/hk/ch2',
    `expected 302 -> /hk/ch2, got ${r.status} -> ${r.headers.get('location')}`);
  r = await req('GET', '/sw.js', { raw: true });
  contains('sw caches the on-demand worksheet files (S44)', r.text, "p.startsWith('/files/worksheets/')");
  lacks('sw no longer caches the retired curated pages (S44)', r.text, "p.startsWith('/cc')");

  // S14.1 — files page, downloads, machine sitemap
  r = await req('GET', '/files/', { raw: true });
  contains('/files lists the CC bundle', r.text, 'coppock-champollion.compose-bundle.json');
  contains('/files links worksheet downloads', r.text, '/files/worksheets/ch7.1-adj.compose.json');
  contains('/files carries the site map', r.text, '<h2>Site map</h2>');
  r = await req('GET', '/files/worksheets/ch7.1-adj.compose.json', { raw: true });
  contains('worksheet file serves as JSON', r.text, '"compose": 1');
  r = await req('GET', '/files/heim-kratzer.compose-bundle.json', { raw: true });
  contains('bundle file serves', r.text, '"compose_bundle": 1');
  // S219 — the server takes every published worksheet and bundle as the app and /files
  // send them, as an object, whose keys PocketBase stores in an order of its own
  {
    const { isHeld } = await import(pathToFileURL(path.join(ROOT, 'build', 'curated-map.mjs')).href);
    const exd = path.join(ROOT, 'compose', 'exercises'), refused = [];
    const host = async (title, bundle) => {
      const v = await req('POST', '/api/collections/versions/records', { token: TA, body: { title, bundle } });
      if (v.status !== 200) refused.push(title + ': ' + ((v.json && v.json.message) || v.status));
      else await req('DELETE', `/api/collections/versions/records/${v.json.id}`, { token: TA });
    };
    const sheets = fs.readdirSync(exd).filter((f) => f.endsWith('.compose.json') && !isHeld(f));
    for (const f of sheets) { const key = f.replace('.compose.json', ''); await host(key, bundleOf([{ key, title: key, content: JSON.parse(fs.readFileSync(path.join(exd, f), 'utf8')) }])); }
    const bundles = fs.readdirSync(path.join(SERVER, 'pb_public', 'files')).filter((f) => f.endsWith('.compose-bundle.json'));
    for (const f of bundles) await host(f, JSON.parse(fs.readFileSync(path.join(SERVER, 'pb_public', 'files', f), 'utf8')));
    expect('every published worksheet and bundle can be hosted as an object (' + sheets.length + ' and ' + bundles.length + ')', sheets.length > 70 && bundles.length >= 3 && !refused.length, refused.join(' | '));
  }
  r = await req('GET', '/guide/', { raw: true });
  contains('/guide serves the instructor guide (S17)', r.text, 'Instructor guide');
  contains('/guide embeds screenshots', r.text, '/guide/student-view.jpg');
  contains('/guide is scrollable (S17.2 fix)', r.text, 'height: auto !important');
  contains('/guide carries the notes input reference (S17.3)', r.text, 'Notes input reference');
  contains('/guide embeds the My-versions capture (N7)', r.text, '/guide/my-versions.jpg');
  contains('/guide embeds the assign-page capture (N7)', r.text, '/guide/assign-page.jpg');
  contains('/guide embeds the instructor walkthrough videos (N7)', r.text, '/guide/wt-host.mp4');
  contains('/guide documents the one-click code+QR share (S42)', r.text, 'Host &amp; get code');
  contains('/guide embeds the tablet-drawer capture (S57)', r.text, '/guide/tablet-view.jpg');
  r = await req('GET', '/guide/my-versions.jpg', { raw: true });
  expect('My-versions screenshot serves (N7)', r.status === 200, r.status);
  r = await req('GET', '/guide/student-view.jpg', { raw: true });
  expect('guide screenshot serves', r.status === 200, r.status);
  r = await req('GET', '/guide/tablet-view.jpg', { raw: true });
  expect('tablet screenshot serves (S57)', r.status === 200, r.status);
  r = await req('GET', '/sitemap.xml', { raw: true });
  lacks('sitemap no longer lists the stubbed curated pages (S44)', r.text, '/cc/ch7/</loc>');
  lacks('sitemap no longer lists the stubbed editor (S44)', r.text, '/editor/</loc>');
  contains('sitemap keeps the real documents', r.text, '<loc>https://compose.tstephen.com/guide/</loc>');
  r = await req('GET', '/robots.txt', { raw: true });
  contains('robots exists and points at the sitemap', r.text, 'Sitemap: https://compose.tstephen.com/sitemap.xml');
  lacks('robots keeps crawlers out of the dash', r.text, 'Allow: /dash');

  // W9 — about page (S8)
  r = await req('GET', '/about/', { raw: true });
  contains('about page serves', r.text, 'How to cite');
  contains('about page carries the canonical version', r.text, 'version ' + COMPOSE_VERSION);
  contains('about page shares the family codes as app links (S44)', r.text, '/?code=KT6WF4');
  contains('about page lists the Altshuler, Parsons & Schwarzschild companion (S86)', r.text, '/?code=JEF75G');
  const heldVfh = (await import(pathToFileURL(path.join(ROOT, 'build', 'curated-map.mjs')).href)).isHeld('vfh');
  (heldVfh ? lacks : contains)('about page lists the von Fintel & Heim companion if it is published (S148, S175)', r.text, '/?code=7CFQFB');
  (heldVfh ? lacks : contains)('about page credits the notes if it is (S148, S175)', r.text, 'fintelkai/fintel-heim-intensional-notes');
  contains('about page states what accounts store (N7)', r.text, 'password hash');

  // S189 — the privacy notice: what the GDPR asks a notice to say, and the ways to it
  contains('about page points at the privacy page (S189)', r.text, '<a href="/privacy/">');
  r = await req('GET', '/privacy/', { raw: true });
  contains('the privacy page serves (S189)', r.text, '<h1>Privacy</h1>');
  for (const [what, has] of [['who is responsible', 'is the controller'], ['how to reach him', 'mailto:tom.stephen64@gmail.com'], ['the lawful bases', 'Article 6(1)(b)'],
    ['the legitimate interests', 'Article 6(1)(f)'], ['how long things are kept', 'unused for three years'], ['who else has the data', 'Hetzner Online GmbH'],
    ['the rights', 'object to the uses'], ['where to complain', 'Data Protection Commission'], ['what the browser keeps', 'sets no cookies'],
    ['automatic decisions', 'no decision about anyone is made automatically']]) contains('it says ' + what, r.text, has);
  lacks('and no longer the address at Trinity (S194)', r.text, 'tmurrays@tcd.ie');
  lacks('and carries the version', r.text, '__VERSION__');
  lacks('and has no gap left to confirm', r.text, 'class="to-confirm"');
  r = await req('GET', '/sitemap.xml', { raw: true });
  contains('it is in the sitemap', r.text, '/privacy/</loc>');
  r = await req('GET', '/', { raw: true });
  contains('and in the app\'s help and sign-up form', r.text, 'Privacy: what is kept and why');
  for (const f of ['index.html', 'dash/index.html', 'about/index.html', 'privacy/index.html']) {
    lacks(f + ' asks nothing of Google', fs.readFileSync(path.join(SERVER, 'pb_public', f), 'utf8'), 'fonts.googleapis');
  }

  // N0 (§11) — student accounts, unlock codes, enrollments, progress, drafts
  r = await req('POST', '/api/compose/register-student', { body: { email: 'stu@suite.org', password: 'short' } });
  expect('student register rejects short password', r.status === 400, r.status);
  r = await req('POST', '/api/compose/register-student', { body: { email: 'stu@suite.org', password: 'studentpass12' } });
  contains('student register succeeds without invite', r.text, '"ok":true');
  r = await req('POST', '/api/compose/register-student', { body: { email: 'Stu@Suite.org', password: 'studentpass12' } });
  expect('duplicate student email rejected', r.status === 400, r.status);
  r = await req('POST', '/api/collections/users/auth-with-password', { body: { identity: 'stu@suite.org', password: 'studentpass12' } });
  const TSTU = r.json && r.json.token;
  expect('student logs in', !!TSTU, r.text);
  expect('student role recorded', r.json && r.json.record && r.json.record.role === 'student', r.text);

  r = await req('POST', '/api/compose/redeem', { body: { code: 'ABCDEF' } });
  expect('redeem requires auth', r.status === 401, r.status);
  r = await req('POST', '/api/compose/redeem', { token: TSTU, body: { code: 'ZZZZZZ' } });
  expect('redeem with unknown code 404s', r.status === 404, r.status);
  r = await req('POST', '/api/compose/redeem', { token: TSTU, body: { code: CODE0 } });
  expect('redeem enrolls the student', r.status === 200 && r.json && r.json.enrolled === true, r.text);
  contains('redeem returns the version title', r.text, 'Suite Version');
  r = await req('POST', '/api/compose/redeem', { token: TSTU, body: { code: CODE0.toLowerCase() } });
  expect('redeem is idempotent (case-insensitive)', r.status === 200 && r.json && r.json.enrolled === false, r.text);
  r = await req('GET', '/api/collections/enrollments/records', { token: TSTU });
  expect('student sees own enrollment', r.json && r.json.totalItems === 1, r.text);
  r = await req('GET', '/api/collections/enrollments/records', { token: TA });
  expect('others see no foreign enrollments', r.json && r.json.totalItems === 0, r.text);

  // N5 (S33) — my-classes: the enrollment-scoped bundle read behind "My classes"
  r = await req('GET', '/api/compose/my-classes');
  expect('my-classes requires auth', r.status === 401, r.status);
  r = await req('GET', '/api/compose/my-classes', { token: TSTU });
  expect('my-classes says which colour the version has (S216)', r.json && r.json.classes && r.json.classes[0].colour === '', JSON.stringify(r.json && r.json.classes && r.json.classes[0] && r.json.classes[0].colour));
  expect('my-classes lists the enrolled version', r.status === 200 && r.json && Array.isArray(r.json.classes) && r.json.classes.length === 1, r.text.slice(0, 160));
  const CLS = r.json && r.json.classes && r.json.classes[0];
  expect('…with slug, title, mode and enrollment id', !!(CLS && CLS.slug === SLUG && CLS.title === 'Suite Version' && CLS.mode && CLS.enrollment), JSON.stringify(CLS || {}).slice(0, 160));
  expect('…with the PARSED bundle (raw-bytes gotcha)', !!(CLS && CLS.bundle && CLS.bundle.compose_bundle === 1), JSON.stringify(CLS && CLS.bundle).slice(0, 120));
  contains('…bundle carries the live worksheet content', JSON.stringify(CLS && CLS.bundle), 'Suite WS EDITED');
  lacks('…and never leaks the unlock code', r.text, CODE0);
  r = await req('DELETE', `/api/collections/enrollments/records/${CLS.enrollment}`, { token: TSTU });
  expect('student leaves the class (deletes own enrollment)', r.status === 204, r.status);
  r = await req('GET', '/api/compose/my-classes', { token: TSTU });
  expect('my-classes empty after leaving', r.json && r.json.classes && r.json.classes.length === 0, r.text.slice(0, 120));
  r = await req('POST', '/api/compose/redeem', { token: TSTU, body: { code: CODE0 } });
  expect('re-redeeming after leaving re-enrolls', r.status === 200 && r.json && r.json.enrolled === true, r.text);

  r = await req('POST', '/api/collections/users/auth-refresh', { token: TSTU });
  const STUID = r.json && r.json.record && r.json.record.id;
  r = await req('POST', '/api/collections/progress/records', { token: TSTU, body: { user: 'SPOOFED', island: 'cc', data: { a: 1 } } });
  expect('progress user spoof rejected', r.status >= 400, r.status);
  r = await req('POST', '/api/collections/progress/records', { token: TSTU, body: { user: STUID, island: 'cc', data: { solved: 3 } } });
  expect('student saves progress', r.status === 200, r.text);
  r = await req('GET', '/api/collections/progress/records', { token: TA });
  expect('progress is owner-only', r.json && r.json.totalItems === 0, r.text);

  // S47 (security hardening) — role is server-pinned; hosting is instructor-only.
  // Uses existing tokens (TSTU student, TA instructor) — no extra auth budget.
  r = await req('PATCH', `/api/collections/users/records/${STUID}`, { token: TSTU, body: { role: 'instructor' } });
  expect('student self-PATCH role does not error (S47)', r.status === 200, r.status + ' ' + r.text.slice(0, 120));
  r = await req('POST', '/api/collections/users/auth-refresh', { token: TSTU });
  expect('student cannot self-promote to instructor — role pinned (S47)', r.json && r.json.record && r.json.record.role === 'student', r.json && r.json.record && JSON.stringify(r.json.record.role));
  r = await req('PATCH', `/api/collections/users/records/${STUID}`, { token: TSTU, body: { emailVisibility: true } });
  expect('legitimate self-update still works (S47)', r.status === 200, r.status + ' ' + r.text.slice(0, 120));
  r = await req('POST', '/api/collections/versions/records', { token: TSTU,
    body: { title: 'Student Host', bundle: bundleOf([{ key: 'shw', title: 'SHW', content: ws('SHW') }]) } });
  expect('student cannot create a hosted version (S47)', r.status === 403 || r.status === 400, r.status + ' ' + r.text.slice(0, 120));
  r = await req('POST', '/api/collections/versions/records', { token: TA,
    body: { title: 'Instructor Host', bundle: bundleOf([{ key: 'ihw', title: 'IHW', content: ws('IHW') }]) } });
  expect('instructor can still create a hosted version (S47)', r.status === 200 && r.json && r.json.id, r.status + ' ' + r.text.slice(0, 120));

  r = await req('POST', '/api/compose/new-code', { token: TSTU, body: { version: VID } });
  expect('non-owner cannot regenerate a code', r.status === 403, r.status);
  r = await req('POST', '/api/compose/new-code', { token: TA, body: { version: VID } });
  const CODE1 = r.json && r.json.unlockCode;
  expect('owner regenerates the unlock code', /^[A-Z2-9]{6}$/.test(CODE1 || '') && CODE1 !== CODE0, r.text);
  await req('PATCH', `/api/collections/versions/records/${VID}`, { token: TA, body: { unlockCode: 'HACKED' } });
  r = await req('GET', `/api/collections/versions/records/${VID}`, { token: TA });
  expect('unlock code is server-managed on update', r.json && r.json.unlockCode === CODE1, r.text);

  // W3 — unpublish
  await req('PATCH', `/api/collections/versions/records/${VID}`, { token: TA, body: { published: false } });
  r = await req('GET', `/v/${SLUG}`, { raw: true });
  expect('unpublished version 404s', r.status === 404, r.status);
  r = await req('POST', '/api/compose/redeem', { token: TSTU, body: { code: CODE1 } });
  expect('redeem refuses unpublished versions', r.status === 404, r.status);
  r = await req('GET', '/api/compose/my-classes', { token: TSTU });
  expect('my-classes excludes unpublished versions (N5)', r.json && r.json.classes && r.json.classes.length === 0, r.text.slice(0, 120));

  // DACE — judge accounts (migration 1751700008) and the judgement event log
  // (1751700009), dace.pb.js. Register budget: /api/dace/register has its own
  // 5/min rule. Auth budget: ONE login here (6 of 8). Admin routes read e.auth
  // fresh, so no auth-refresh.
  r = await req('POST', '/api/collections/invite_codes/records', { token: TS,
    body: { code: 'DACE-SUITE', note: 'suite judge code', max_uses: 0, used_count: 0, active: true, judge: true } });
  expect('superuser creates a judge invite code', r.status === 200, r.text.slice(0, 120));
  r = await req('POST', '/api/compose/register', { body: { email: 'nojudge@suite.org', password: 'nojudgepass12', inviteCode: 'DACE-SUITE' } });
  contains('judge code is refused by /api/compose/register', r.text, 'Invalid invite code');
  r = await req('POST', '/api/dace/register', { body: { email: 'j@suite.org', password: 'judgepass1234', inviteCode: 'COMPOSE-INVITE-2026' } });
  contains('instructor code is refused by /api/dace/register', r.text, 'Invalid judge code');
  r = await req('POST', '/api/dace/register', { body: { email: 'j@suite.org', password: 'short', inviteCode: 'DACE-SUITE' } });
  expect('judge register rejects short password', r.status === 400, r.status);
  r = await req('POST', '/api/dace/register', { body: { email: 'j@suite.org', password: 'judgepass1234', inviteCode: 'DACE-SUITE' } });
  contains('judge register succeeds with a judge code', r.text, '"ok":true');
  r = await req('POST', '/api/dace/register', { body: { email: 'j@suite.org', password: 'judgepass1234', inviteCode: 'DACE-SUITE' } });
  expect('duplicate judge email rejected', r.status === 400, r.status);
  r = await req('POST', '/api/collections/users/auth-with-password', { body: { identity: 'j@suite.org', password: 'judgepass1234' } });
  const TJ = r.json && r.json.token, JID = r.json && r.json.record && r.json.record.id;
  expect('judge logs in', !!TJ, r.text.slice(0, 120));
  expect('judge record carries judge=true and role=student', r.json && r.json.record && r.json.record.judge === true && r.json.record.role === 'student', r.text.slice(0, 200));
  expect('judge record is not a DACE admin', r.json && r.json.record && r.json.record.dace_admin === false, r.text.slice(0, 200));
  expect('first judge gets judge code J01 at registration', r.json && r.json.record && r.json.record.judge_code === 'J01', r.text.slice(0, 300));

  // the event log: append-only, own events only, validated, server-timed
  const evt = (token, uid, body) => req('POST', '/api/collections/dace_events/records', { token, body: Object.assign({ user: uid }, body) });
  const J = (verb, feature, response, extra) => Object.assign({ verb, feature, kind: 'judge', response, item: feature + ':base', frame_v: 1, sentence: 'She ' + verb + ' it.' }, extra || {});
  r = await evt(TJ, JID, Object.assign(J('know', 'comp_inf', 'acceptable'), { at: '1999-01-01 00:00:00.000Z' }));
  const EV1 = r.json && r.json.id;
  expect('judge appends a judge event', r.status === 200 && !!EV1, r.text.slice(0, 200));
  expect('event time is the server\'s, not the client\'s', r.json && r.json.at && !r.json.at.startsWith('1999'), r.text.slice(0, 300));
  r = await evt(TJ, JID, J('know', 'ecm', 'unacceptable'));
  expect('second judge event', r.status === 200, r.text.slice(0, 160));
  r = await evt(TJ, JID, { verb: 'know', feature: 'ecm', kind: 'flag' });
  expect('flag event', r.status === 200, r.text.slice(0, 160));
  r = await evt(TJ, JID, { verb: 'know', kind: 'sentence', response: 'They knew that it rained.' });
  expect('sentence event', r.status === 200, r.text.slice(0, 160));
  r = await evt(TJ, JID, { verb: 'know', kind: 'nominal', response: 'knowledge' });
  expect('nominal event', r.status === 200, r.text.slice(0, 160));
  r = await evt(TJ, JID, J('know', 'comp_inf', 'marginal', { repeat: true }));
  expect('repeat (test–retest) event', r.status === 200, r.text.slice(0, 160));
  r = await evt(TJ, JID, J('know', 'raising', 'acceptable'));
  r = await evt(TJ, JID, { verb: 'know', feature: 'raising', kind: 'judge', response: 'clear' });
  expect('clear event (withdraws a judgement)', r.status === 200, r.text.slice(0, 160));
  r = await evt(TJ, JID, J('know', 'comp_inf', 'maybe'));
  expect('unknown response rejected', r.status === 400, r.status);
  r = await evt(TJ, JID, J('know', 'comp_inf', 'acceptable', { item: '' }));
  expect('judge event without an item rejected', r.status === 400, r.status);
  r = await evt(TJ, JID, { verb: 'know', feature: 'ecm', kind: 'sentence', response: 'x' });
  expect('sentence event with a feature rejected', r.status === 400, r.status);
  r = await evt(TJ, JID, { verb: 'know', feature: 'ecm', kind: 'flag', response: 'x' });
  expect('flag event with a response rejected', r.status === 400, r.status);
  r = await evt(TJ, JID, { verb: 'Know!', feature: 'ecm', kind: 'flag' });
  expect('bad verb key rejected', r.status === 400, r.status);
  r = await evt(TJ, 'someoneelse0000', J('know', 'comp_inf', 'acceptable'));
  expect('judge cannot write events as someone else', r.status === 400 || r.status === 403, r.status);
  r = await evt(TSTU, 'stu', J('know', 'comp_inf', 'acceptable'));
  expect('non-judge cannot create events', r.status === 400 || r.status === 403, r.status);
  r = await req('PATCH', `/api/collections/dace_events/records/${EV1}`, { token: TJ, body: { response: 'unacceptable' } });
  expect('events cannot be edited (append-only)', r.status === 403 || r.status === 404, r.status);
  r = await req('DELETE', `/api/collections/dace_events/records/${EV1}`, { token: TJ });
  expect('events cannot be deleted (append-only)', r.status === 403 || r.status === 404, r.status);
  r = await req('GET', '/api/collections/dace_events/records', { token: TJ });
  expect('judge lists own events (8)', r.json && r.json.totalItems === 8, r.text.slice(0, 120));
  r = await req('GET', '/api/collections/dace_events/records', { token: TA });
  expect('others see no events', r.json && r.json.totalItems === 0, r.text.slice(0, 120));

  // the cache (dace_judgements) follows the events; the Judge can only read it
  r = await req('GET', '/api/collections/dace_judgements/records', { token: TJ });
  const C = r.json && r.json.items && r.json.items[0];
  const cd = (C && C.data) || {};
  expect('one cache record per (judge, verb)', r.json && r.json.totalItems === 1 && C.verb === 'know', r.text.slice(0, 160));
  expect('cache holds current responses (format v2)', cd.v === 2 && cd.r && cd.r.comp_inf === 'acceptable' && cd.r.ecm === 'unacceptable', JSON.stringify(cd).slice(0, 300));
  expect('cache: repeat did not overwrite, clear removed', cd.r && !('raising' in cd.r) && cd.t && !('raising' in cd.t), JSON.stringify(cd).slice(0, 300));
  expect('cache: flag, sentence, nominal', cd.flags && cd.flags.ecm === true && cd.sentence === 'They knew that it rained.' && cd.nominal === 'knowledge', JSON.stringify(cd).slice(0, 300));
  r = await req('POST', '/api/collections/dace_judgements/records', { token: TJ, body: { user: JID, verb: 'think', data: { v: 2, r: {} } } });
  expect('judge cannot write the cache directly', r.status === 400 || r.status === 403, r.status);
  r = await req('PATCH', `/api/collections/dace_judgements/records/${C && C.id}`, { token: TJ, body: { data: { v: 2, r: {} } } });
  expect('judge cannot edit the cache directly', r.status === 403 || r.status === 404, r.status);
  r = await req('GET', '/api/collections/dace_judgements/records', { token: TA });
  expect('others see no cache records', r.json && r.json.totalItems === 0, r.text.slice(0, 120));

  // profile: self-editable, judge code and dace_admin pinned
  r = await req('PATCH', `/api/collections/users/records/${JID}`, { token: TJ,
    body: { variety: 'Irish English', linguist: true, consent_publish: true, profile_done: true, judge_code: 'J99', dace_admin: true } });
  expect('judge saves their profile', r.status === 200 && r.json && r.json.variety === 'Irish English' && r.json.profile_done === true, r.text.slice(0, 200));
  expect('judge cannot change their judge code (guard)', r.json && r.json.judge_code === 'J01', r.text.slice(0, 200));
  expect('judge cannot self-promote to dace_admin (guard)', r.json && r.json.dace_admin === false, r.text.slice(0, 200));

  // admin routes
  r = await req('GET', '/api/dace/judges', { token: TJ });
  expect('/api/dace/judges needs dace_admin', r.status === 403, r.status);
  r = await req('PATCH', `/api/collections/users/records/${JID}`, { token: TS, body: { dace_admin: true } });
  expect('superuser grants dace_admin', r.status === 200 && r.json && r.json.dace_admin === true, r.text.slice(0, 160));
  r = await req('GET', '/api/dace/judges', { token: TJ });
  const jl = r.json && r.json.judges;
  expect('/api/dace/judges lists the judge with code, profile and counts',
    Array.isArray(jl) && jl.length === 1 && jl[0].email === 'j@suite.org' && jl[0].judge_code === 'J01' && jl[0].variety === 'Irish English' &&
    jl[0].cells === 2 && jl[0].flagged === 1 && jl[0].records === 1 && jl[0].events === 8, r.text.slice(0, 300));
  const HEAD = 'event_id,judge,verb,feature,kind,response,item,frame_v,sentence,gold,repeat,at';
  r = await req('GET', `/api/dace/judges/${JID}/judgements.csv`, { token: TJ, raw: true });
  const jrows = r.text.trim().split('\n');
  expect('per-judge CSV is served as text/csv', r.status === 200 && String(r.headers.get('content-type')).startsWith('text/csv'), r.status + ' ' + r.headers.get('content-type'));
  expect('per-judge CSV: event columns + 8 events, oldest first', jrows[0] === HEAD && jrows.length === 9 && jrows[1].startsWith(EV1 + ',J01,know,comp_inf,judge,acceptable,comp_inf:base,1,She know it.,0,0,'), JSON.stringify(r.text.slice(0, 300)));
  lacks('per-judge CSV carries no email', r.text, '@');
  r = await req('GET', '/api/dace/events.csv', { token: TJ, raw: true });
  expect('events.csv: every judge\'s events', r.status === 200 && r.text.trim().split('\n').length === 9 && r.text.startsWith(HEAD + '\n'), JSON.stringify(r.text.slice(0, 200)));
  contains('events.csv: repeat flagged', r.text, ',comp_inf,judge,marginal,comp_inf:base,1,She know it.,0,1,');
  lacks('events.csv carries no email', r.text, '@');
  r = await req('GET', '/api/dace/judges.csv', { token: TJ, raw: true });
  expect('judges.csv: one row per judge, by code', r.status === 200 && /^judge,variety,linguist,consent_publish,joined,events,cells,last_activity\nJ01,Irish English,1,1,\d{4}-\d\d-\d\d,8,2,/.test(r.text), JSON.stringify(r.text.slice(0, 200)));
  r = await req('GET', `/api/dace/judges/${JID}/annotations.json`, { token: TJ });
  expect('per-judge annotations in sidecar format', r.json && r.json.sentences && r.json.sentences._dace === 'sentences' && r.json.sentences.data.know === 'They knew that it rained.' && r.json.nominals.data.know === 'knowledge', r.text.slice(0, 200));
  r = await req('GET', `/api/dace/judges/${JID}/judgements.csv`, { token: TSTU, raw: true });
  expect('CSV route refuses non-admins', r.status === 403, r.status);
  r = await req('GET', '/api/dace/events.csv', { token: TSTU, raw: true });
  expect('events.csv refuses non-admins', r.status === 403, r.status);
  r = await req('GET', `/api/dace/judges/${VID}/judgements.csv`, { token: TJ, raw: true });
  expect('CSV route 404s for non-judges', r.status === 404, r.status);

  // DACE — agreement across judges (second judge: register #2 on /api/dace/register,
  // login = auth call 7 of 8)
  r = await req('POST', '/api/dace/register', { body: { email: 'j2@suite.org', password: 'judgepass1234', inviteCode: 'DACE-SUITE' } });
  contains('second judge registers', r.text, '"ok":true');
  r = await req('POST', '/api/collections/users/auth-with-password', { body: { identity: 'j2@suite.org', password: 'judgepass1234' } });
  const TJ2 = r.json && r.json.token, J2ID = r.json && r.json.record && r.json.record.id;
  expect('second judge logs in with code J02', !!TJ2 && r.json.record.judge_code === 'J02', r.text.slice(0, 200));
  for (const [fk, resp] of [['comp_inf', 'unacceptable'], ['ecm', 'unacceptable'], ['raising', 'acceptable'], ['that_omission', 'cant_judge']]) {
    r = await evt(TJ2, J2ID, J('know', fk, resp));
  }
  expect('second judge records know', r.status === 200, r.text.slice(0, 120));
  r = await req('GET', '/api/collections/dace_events/records', { token: TJ2 });
  expect('second judge sees only their own events', r.json && r.json.totalItems === 4, r.text.slice(0, 120));
  r = await req('GET', '/api/dace/agreement', { token: TJ });
  const ag = r.json || {};
  expect('agreement: 2 shared cells, 1 agree, 1 disagree', ag.cells_multi === 2 && ag.agree === 1 && ag.disagree === 1, r.text.slice(0, 300));
  expect('agreement: the disagreement is know/comp_inf acceptable vs unacceptable', ag.disagreements && ag.disagreements[0].verb === 'know' && ag.disagreements[0].feature === 'comp_inf' && ag.disagreements[0].values['j@suite.org'] === 'acceptable' && ag.disagreements[0].values['j2@suite.org'] === 'unacceptable', r.text.slice(0, 300));
  expect('agreement: pairwise 1/2', ag.pairs && ag.pairs.length === 1 && ag.pairs[0].overlap === 2 && ag.pairs[0].agree === 1, r.text.slice(0, 300));
  r = await req('GET', '/api/dace/agreement.csv', { token: TJ, raw: true });
  expect('agreement.csv: header + 2 rows, judge columns, agree flag', r.text === 'verb,feature,j2@suite.org,j@suite.org,agree\nknow,comp_inf,unacceptable,acceptable,0\nknow,ecm,unacceptable,unacceptable,1\n', JSON.stringify(r.text.slice(0, 200)));
  r = await req('GET', '/api/dace/agreement', { token: TJ2 });
  expect('agreement needs dace_admin', r.status === 403, r.status);

  // DACE — ratings from 1 to 7 and "better on another reading" (migration 1751700013)
  r = await evt(TJ, JID, J('worry.oe', 'comp_that', '6'));
  expect('a rating is accepted, and so is a verb key with a sense suffix', r.status === 200, r.text.slice(0, 200));
  for (const bad of ['0', '8', '4.5', '']) {
    r = await evt(TJ, JID, J('worry.oe', 'comp_that', bad));
    expect('rating "' + bad + '" rejected', r.status === 400, r.status);
  }
  r = await evt(TJ, JID, { verb: 'worry.', feature: 'comp_that', kind: 'flag' });
  expect('a bare dot in a verb key is rejected', r.status === 400, r.status);
  r = await evt(TJ, JID, { verb: 'worry.oe', feature: 'comp_that', kind: 'reading' });
  expect('reading event', r.status === 200, r.text.slice(0, 160));
  r = await evt(TJ, JID, { verb: 'worry.oe', feature: 'epi_nec', kind: 'reading' });
  r = await evt(TJ, JID, { verb: 'worry.oe', feature: 'epi_nec', kind: 'unreading' });
  expect('unreading event', r.status === 200, r.text.slice(0, 160));
  r = await evt(TJ, JID, { verb: 'worry.oe', kind: 'reading' });
  expect('reading event without a feature rejected', r.status === 400, r.status);
  r = await evt(TJ, JID, { verb: 'worry.oe', feature: 'comp_that', kind: 'reading', response: 'x' });
  expect('reading event with a response rejected', r.status === 400, r.status);
  r = await req('GET', `/api/collections/dace_judgements/records?filter=${encodeURIComponent("verb='worry.oe'")}`, { token: TJ });
  const wd = (r.json && r.json.items && r.json.items[0] && r.json.items[0].data) || {};
  expect('cache: the rating and the reading mark', wd.r && wd.r.comp_that === '6' && wd.alt && wd.alt.comp_that === true && !('epi_nec' in wd.alt), JSON.stringify(wd).slice(0, 300));
  // one point apart agrees, two points don't; a rating and an old answer aren't compared
  r = await evt(TJ, JID, J('worry.oe', 'comp_inf', '2'));
  r = await evt(TJ, JID, J('worry.oe', 'ecm', '5'));
  for (const [fk, resp] of [['comp_that', '7'], ['comp_inf', '4'], ['ecm', 'marginal']]) r = await evt(TJ2, J2ID, J('worry.oe', fk, resp));
  r = await req('GET', '/api/dace/agreement', { token: TJ });
  const ag7 = r.json || {};
  expect('agreement on ratings: within one point, never across scales', ag7.cells_multi === 4 && ag7.agree === 2 && ag7.disagree === 2 && ag7.pairs[0].overlap === 4 && ag7.pairs[0].agree === 2, r.text.slice(0, 300));
  r = await req('GET', '/api/dace/agreement.csv', { token: TJ, raw: true });
  expect('agreement.csv on ratings', r.text.includes('\nworry.oe,comp_inf,4,2,0\n') && r.text.includes('\nworry.oe,comp_that,7,6,1\n') && !r.text.includes('worry.oe,ecm'), JSON.stringify(r.text.slice(0, 300)));

  // an account made a judge in the dashboard gets a code with its first event
  r = await req('GET', `/api/collections/users/records?filter=${encodeURIComponent("email='a@suite.org'")}`, { token: TS });
  const AID = r.json && r.json.items && r.json.items[0] && r.json.items[0].id;
  r = await req('PATCH', `/api/collections/users/records/${AID}`, { token: TS, body: { judge: true } });
  r = await evt(TA, AID, J('know', 'ecm', 'acceptable'));
  expect('dashboard-made judge can append events', r.status === 200, r.text.slice(0, 160));
  r = await req('GET', `/api/collections/users/records/${AID}`, { token: TS });
  expect('dashboard-made judge gets the next code (J03)', r.json && r.json.judge_code === 'J03', r.text.slice(0, 200));

  // DACE — volunteers (migration 1751700023, dace_volunteers.pb.js)
  {
    const panelBefore = (await req('GET', '/api/dace/events.csv', { token: TJ, raw: true })).text;
    const registerBefore = (await req('GET', '/api/dace/judges.csv', { token: TJ, raw: true })).text;
    const agreementBefore = (await req('GET', '/api/dace/agreement', { token: TJ })).text;
    const join = (body) => req('POST', '/api/dace/volunteer/join', { body: Object.assign({ code: 'DACE-VOL', nickname: 'Wren', variety: 'Irish English', linguist: false, adult: true, consent: 'suite-1' }, body) });
    r = await join({});
    expect('nobody can join while there is no volunteer code', r.status === 400 && /not taking volunteers/.test(r.text), r.text);
    r = await req('POST', '/api/collections/invite_codes/records', { token: TS, body: { code: 'DACE-VOL', note: 'suite volunteers', max_uses: 0, used_count: 0, active: true, volunteer: true } });
    const VCODE = r.json && r.json.id;
    expect('the administrator makes a volunteer code', r.status === 200, r.text.slice(0, 160));
    r = await join({ code: 'DACE-SUITE' });
    expect('a judge code makes no volunteer', r.status === 400, r.text);
    r = await req('POST', '/api/dace/register', { body: { email: 'v@suite.org', password: 'judgepass1234', inviteCode: 'DACE-VOL' }, ip: '10.8.0.2' });
    contains('a volunteer code makes no panel judge', r.text, 'Invalid judge code');
    r = await req('POST', '/api/compose/register', { body: { email: 'v@suite.org', password: 'judgepass1234', inviteCode: 'DACE-VOL' }, ip: '10.8.0.1' });
    contains('nor an instructor', r.text, 'Invalid invite code');
    for (const [why, body] of [['no nickname', { nickname: ' ' }], ['an email address for a nickname', { nickname: 'a@b.org' }], ['no variety', { variety: '' }], ['a minor', { adult: false }], ['no consent', { consent: '' }]]) {
      r = await join(body);
      expect('joining is refused: ' + why, r.status === 400, r.text);
    }
    const signIn = async (key) => {
      const [id, ...rest] = key.split('-');
      return req('POST', '/api/collections/users/auth-with-password', { body: { identity: 'v-' + id.toLowerCase() + '@volunteer.invalid', password: rest.join('') } });
    };
    r = await join({ consent_publish: true });
    expect('a volunteer joins and is given a key', r.status === 200 && /^[A-Z2-9]{8}(-[A-Z2-9]{4}){3}$/.test(r.json.key), r.text);
    const V1 = (await signIn(r.json.key)).json;
    expect('the key signs in', !!(V1 && V1.token) && V1.record.judge === true && V1.record.dace_tier === 'volunteer' && V1.record.judge_code === 'V001' && V1.record.role === 'student' && V1.record.dace_admin === false && V1.record.nickname === 'Wren' && V1.record.dace_consent === 'suite-1', JSON.stringify(V1).slice(0, 400));
    // a class joins at the same moment: a code each
    const klass = await Promise.all(Array.from({ length: 12 }, (_, i) => join({ nickname: 'Class ' + i })));
    r = await req('GET', '/api/dace/volunteers', { token: TJ });
    const vs = (r.json && r.json.volunteers) || [];
    expect('twelve who join together get a code each', klass.every((x) => x.status === 200) && vs.length === 13 && new Set(vs.map((x) => x.judge_code)).size === 13 && vs[12].judge_code === 'V013', r.text.slice(0, 300));
    r = await req('GET', '/api/collections/invite_codes/records/' + VCODE, { token: TS });
    expect('and the code counts them', r.json.used_count === 13, r.json.used_count);
    const V2 = (await signIn(klass[0].json.key)).json;

    // what a volunteer may do
    const v1 = (body) => evt(V1.token, V1.record.id, body), v2 = (body) => evt(V2.token, V2.record.id, body);
    r = await v1(J('know', 'ecm', '3'));
    expect('a volunteer rates a card', r.status === 200, r.text.slice(0, 200));
    await v1(J('know', 'ecm', '4')); await v1(J('know', 'comp_inf', '7', { gold: true }));
    await v2(J('know', 'ecm', '2')); await v2(J('worry.oe', 'comp_that', 'cant_judge')); await v2(J('know', 'raising', '1')); await v2(J('know', 'raising', 'clear'));
    for (const kind of ['note', 'sentence', 'nominal', 'flag', 'reading']) {
      r = await v1(Object.assign({ verb: 'know', kind }, ['sentence', 'nominal'].includes(kind) ? { response: 'text' } : { feature: 'ecm', response: kind === 'note' ? 'text' : '' }));
      expect('a volunteer writes no ' + kind + ' event', r.status === 400, r.text.slice(0, 160));
    }
    r = await evt(V1.token, V2.record.id, J('know', 'ecm', '5'));
    expect('nor rates for another', r.status === 400 || r.status === 403, r.status);
    r = await req('PATCH', '/api/collections/users/records/' + V1.record.id, { token: V1.token, body: { dace_tier: '', judge_code: 'J09', dace_admin: true, dace_consent: 'none', nickname: 'Robin' } });
    expect('a volunteer cannot join the panel (guard), but can change the nickname', r.json && r.json.dace_tier === 'volunteer' && r.json.judge_code === 'V001' && r.json.dace_admin === false && r.json.dace_consent === 'suite-1' && r.json.nickname === 'Robin', r.text.slice(0, 300));
    r = await req('GET', '/api/dace/volunteer/counts', { token: V1.token });
    expect('the counts: volunteers for each sentence, one a person, no ratings', r.json && r.json.people === 2 && JSON.stringify(Object.entries(r.json.cells).sort()) === JSON.stringify([['know|comp_inf:base@1', 1], ['know|ecm:base@1', 2], ['worry.oe|comp_that:base@1', 1]]), r.text);
    r = await req('GET', '/api/dace/volunteer/counts', { token: TJ2 });
    expect('the counts are not for a panel judge', r.status === 403, r.status);

    // kept apart from the panel
    expect('events.csv is the panel\'s alone', (await req('GET', '/api/dace/events.csv', { token: TJ, raw: true })).text === panelBefore);
    expect('judges.csv too', (await req('GET', '/api/dace/judges.csv', { token: TJ, raw: true })).text === registerBefore);
    expect('and the agreement', (await req('GET', '/api/dace/agreement', { token: TJ })).text === agreementBefore);
    r = await req('GET', '/api/dace/judges', { token: TJ });
    expect('and the list of judges', r.json.judges.every((x) => /^J/.test(x.judge_code)), r.text.slice(0, 300));
    r = await req('GET', '/api/dace/volunteer-events.csv', { token: TJ, raw: true });
    const vrows = r.text.trim().split('\n');
    expect('volunteer-events.csv has theirs', vrows[0] === HEAD && vrows.length === 8 && vrows.slice(1).every((x) => /^[a-z0-9]+,V\d{3},/.test(x)), r.text.slice(0, 300));
    r = await req('GET', '/api/dace/volunteers.csv', { token: TJ, raw: true });
    expect('volunteers.csv: the columns of judges.csv, no nickname or address', r.text.startsWith('judge,variety,linguist,consent_publish,joined,events,cells,last_activity\nV001,Irish English,0,1,') && !/Robin|Class|@/.test(r.text), r.text.slice(0, 300));
    for (const p of ['volunteers', 'volunteers.csv', 'volunteer-events.csv', 'events.csv', 'judges.csv']) {
      for (const [who, token, want] of [['a volunteer', V1.token, 403], ['a judge', TJ2, 403], ['anyone', undefined, 401]]) {
        r = await req('GET', '/api/dace/' + p, { token, raw: true });
        expect('/api/dace/' + p + ' is refused to ' + who, r.status === want && !/V0|J0/.test(r.text), r.status + ' ' + r.text.slice(0, 120));
      }
    }
    r = await req('PATCH', '/api/collections/invite_codes/records/' + VCODE, { token: TS, body: { active: false } });
    r = await join({});
    expect('a code switched off takes nobody', r.status === 400, r.status);
    expect('and those who have joined go on', (await v2(J('know', 'comp_inf', '6'))).status === 200);

    // withdrawing takes the ratings too
    r = await req('POST', '/api/dace/volunteer/withdraw', { token: V1.token, body: {} });
    expect('withdrawing has to be confirmed', r.status === 400, r.status);
    r = await req('POST', '/api/dace/volunteer/withdraw', { token: TJ2, body: { confirm: true } });
    expect('a panel judge cannot withdraw that way', r.status === 403, r.status);
    r = await req('POST', '/api/dace/volunteer/withdraw', { token: V1.token, body: { confirm: true } });
    const gone = await req('GET', '/api/collections/dace_events/records?filter=' + encodeURIComponent("user='" + V1.record.id + "'"), { token: TS });
    const after = (await req('GET', '/api/dace/volunteer-events.csv', { token: TJ, raw: true })).text;
    expect('a volunteer withdraws, and the ratings go', r.status === 200 && gone.json.totalItems === 0 && !after.includes(',V001,') && after.includes(',' + V2.record.judge_code + ','), r.text + after.slice(0, 200));
  }

  // ---- feedback (S121): open to anyone, read by the administrator only
  const fb = (body, token) => req('POST', '/api/compose/feedback', { body, token });
  r = await fb({ kind: 'problem', message: '  The tree is cut off.  ', email: 'reader@suite.org', context: { sheet: 'hk1-conventions', layout: 'phone', secret: 'x', version: 7 } });
  expect('feedback is taken without an account', r.status === 200 && r.json.ok === true, r.text.slice(0, 160));
  r = await fb({ kind: 'nonsense', message: 'An idea' }, TA);
  expect('and with one', r.status === 200, r.text.slice(0, 160));
  r = await fb({ message: '   ' });
  expect('an empty message is refused', r.status === 400 && /Write a message/.test(r.text), r.text.slice(0, 160));
  r = await fb({ message: 'x'.repeat(4001) });
  expect('a message over 4,000 characters is refused', r.status === 400 && /longer/.test(r.text), r.text.slice(0, 160));
  r = await fb({ message: 'hello', email: 'not an address' });
  expect('a broken email address is refused', r.status === 400 && /email/.test(r.text), r.text.slice(0, 160));
  r = await fb({ message: 'buy this', website: 'spam.example' });
  expect('a filled trap field is answered and not kept', r.status === 200, r.text.slice(0, 160));
  r = await req('GET', '/api/collections/feedback/records?sort=created', { token: TS });
  const kept = (r.json && r.json.items) || [];
  expect('the administrator reads what was kept', kept.length === 2 && kept[0].message === 'The tree is cut off.' && kept[0].kind === 'problem' && kept[0].email === 'reader@suite.org' && kept[0].state === 'new' && kept[0].seen === false, r.text.slice(0, 300));
  expect('only the listed details are kept', kept[0] && JSON.stringify(kept[0].context) === '{"layout":"phone","sheet":"hk1-conventions"}' || JSON.stringify(kept[0].context) === '{"sheet":"hk1-conventions","layout":"phone"}', kept[0] && JSON.stringify(kept[0].context));
  expect('nothing says who a signed-in sender was', kept[1] && kept[1].kind === 'other' && !JSON.stringify(kept[1]).includes('a@suite.org') && !JSON.stringify(kept[1]).includes(AID), JSON.stringify(kept[1]));
  for (const t of [undefined, TA]) {
    r = await req('GET', '/api/collections/feedback/records', { token: t });
    expect('nobody else lists it', r.status === 403, r.status);
    r = await req('POST', '/api/collections/feedback/records', { token: t, body: { kind: 'idea', message: 'round the route' } });
    expect('nor writes to it past the route', r.status === 403 || r.status === 400, r.status);
  }
  // S223: the picture beside a link to the site
  {
    const pic = await fetch(B + '/preview.png'), bytes = Buffer.from(await pic.arrayBuffer());
    expect('the preview picture is a PNG of 1200 by 630', pic.status === 200 && pic.headers.get('content-type') === 'image/png' && bytes.readUInt32BE(16) === 1200 && bytes.readUInt32BE(20) === 630, pic.status + ' ' + pic.headers.get('content-type'));
    for (const at of ['/', '/about/', '/guide/', '/help/', '/files/']) contains('it is named in the head of ' + at, (await req('GET', at, { raw: true })).text, 'property="og:image" content="https://compose.tstephen.com/preview.png"');
  }
  r = await req('GET', '/feedback/', { raw: true });
  contains('/feedback opens the form in the app', r.text, '/?feedback=1');
  r = await req('GET', '/api/settings', { token: TS });
  const limits = ((r.json && r.json.rateLimits && r.json.rateLimits.rules) || []).map((x) => x.label + ' ' + x.maxRequests + '/' + x.duration);
  expect('the limits in force before are kept, and the new ones are added', ['*:auth 8/60', 'POST /api/compose/register 5/60', 'POST /api/compose/register-student 40/60', 'POST /api/compose/redeem 40/60', 'versions:create 40/600', 'versions:update 60/60', 'progress:create 120/600', 'POST /api/dace/register 5/60', 'POST /api/compose/feedback 10/60', 'POST /api/whos/games 10/60', 'POST /api/whos/daily 20/60', 'POST /api/compose/change-password 5/60', 'POST /api/compose/delete-account 5/60', 'users:authWithPassword 40/60', 'users:authRefresh 120/60', 'POST /api/compose/study/events 300/60', 'POST /api/compose/study/withdraw 10/60', 'POST /api/dace/volunteer/join 40/60', 'POST /api/whos/rooms 10/60', 'POST /api/whos/rooms/join 20/60', 'POST /api/whos/rooms/move 60/60', 'POST /api/whos/rooms/look 240/60', 'POST /api/whos/rooms/drop 20/60', 'POST /api/whos/rooms/start 20/60', 'POST /api/whos/asks 6/60'].every((x) => limits.includes(x)) && limits.length === 25 && r.json.rateLimits.enabled, limits.join(', '));
  const sent = [];
  for (let i = 0; i < 12; i++) sent.push((await fb({ message: 'again ' + i })).status);
  expect('a flood of messages is stopped (429)', sent.includes(429), sent.join(' '));

  // ---- the Feedback received page (S145): for the account with feedback_admin
  const count = () => execFileSync('bash', [path.join(ROOT, 'deploy', 'feedback-count.sh'), path.join(DATA, 'data.db')], { encoding: 'utf8' }).trim();
  for (const t of [undefined, TA]) {
    for (const [m, u] of [['GET', ''], ['GET', '/count'], ['POST', '/seen'], ['PATCH', '/' + kept[0].id]]) {
      r = await req(m, '/api/compose/feedback' + u, { token: t, body: m === 'GET' ? undefined : { state: 'done', ids: [kept[0].id] } });
      expect('nobody else reads or changes it: ' + m + ' ' + u, r.status === 403 && !r.text.includes('cut off'), r.status + ' ' + r.text.slice(0, 160));
    }
  }
  r = await req('PATCH', `/api/collections/users/records/${AID}`, { token: TA, body: { feedback_admin: true } });
  r = await req('GET', '/api/compose/feedback', { token: TA });
  expect('nobody gives it to himself', r.status === 403, r.status);
  await req('PATCH', `/api/collections/users/records/${AID}`, { token: TS, body: { feedback_admin: true } });
  r = await req('GET', '/api/compose/feedback', { token: TA });
  const all = (r.json && r.json.items) || [];
  expect('the account that may reads it, the newest first', r.status === 200 && all.length > 2 && all[all.length - 1].id === kept[0].id && r.json.counts.new === all.length && r.json.more === false, r.text.slice(0, 300));
  expect('with the details that came with it', all.length > 0 && all[all.length - 1].context.sheet === 'hk1-conventions' && all[all.length - 1].email === 'reader@suite.org', JSON.stringify(all[all.length - 1]));
  expect('the look from outside counts what has not been seen', count() === String(all.length), count());
  r = await req('GET', '/api/compose/feedback?kind=problem', { token: TA });
  expect('one kind by itself', r.json && r.json.items.length === 1 && r.json.items[0].kind === 'problem', r.text.slice(0, 200));
  r = await req('GET', '/api/compose/feedback?skip=2', { token: TA });
  expect('the next ones', r.json && r.json.items.length === all.length - 2 && r.json.items[0].id === all[2].id, r.text.slice(0, 200));
  r = await req('PATCH', '/api/compose/feedback/' + kept[0].id, { token: TA, body: { state: 'planned', note: ' look at it on Monday ' } });
  expect('a message is planned, with a note', r.status === 200 && r.json.item.state === 'planned' && r.json.item.note === 'look at it on Monday' && r.json.counts.planned === 1, r.text.slice(0, 300));
  expect('what was dealt with counts as seen', count() === String(all.length - 1), count());
  r = await req('PATCH', '/api/compose/feedback/' + kept[0].id, { token: TA, body: { state: 'lost' } });
  expect('there is no other state', r.status === 400, r.status);
  r = await req('PATCH', '/api/compose/feedback/' + kept[0].id, { token: TA, body: { message: 'rewritten', state: 'done' } });
  expect('the message itself stays as it was sent', r.status === 200 && r.json.item.message === 'The tree is cut off.' && r.json.item.note === 'look at it on Monday', r.text.slice(0, 200));
  await req('POST', '/api/compose/feedback/seen', { token: TA, body: { ids: all.map((x) => x.id).concat('nosuchmessage01') } });
  r = await req('GET', '/api/compose/feedback/count', { token: TA });
  expect('seen ones stay new until they are dealt with, and are not counted again', r.json && r.json.new === all.length - 1 && count() === '0', r.text + ' ' + count());
  await req('PATCH', `/api/collections/users/records/${AID}`, { token: TS, body: { feedback_admin: false } });

  // the issue that gives their number, with a stand-in for GitHub
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compose-gh-')), log = path.join(dir, 'log'), open = path.join(dir, 'open');
    // `gh api <issues>?state=open` answers with the open issue; anything else is written down
    fs.writeFileSync(path.join(dir, 'gh'), '#!/bin/bash\ncase "$2" in *state=open*) cat "' + open + '" 2>/dev/null; exit 0;; esac\nprintf "%s\\n" "$*" >> "' + log + '"\n', { mode: 0o755 });
    const nudge = (n, was) => {
      fs.writeFileSync(open, was || ''); fs.writeFileSync(log, '');
      try { execFileSync('bash', [path.join(ROOT, 'deploy', 'feedback-nudge.sh'), n], { env: { ...process.env, PATH: dir + ':' + process.env.PATH, OWNER: 'Someone', GITHUB_REPOSITORY: 'o/r' }, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return 'failed'; }
      return fs.readFileSync(log, 'utf8');
    };
    expect('no message, no issue', nudge('0') === '');
    expect('one message opens one', /title=1 new message from the COMPOSE feedback form/.test(nudge('1')) && /@Someone/.test(nudge('1')) && /received=1/.test(nudge('1')));
    expect('an open issue that says so is left alone', nudge('3', '12 3') === '' && nudge('2', '12 3') === '');
    expect('more of them are said in it', /issues\/12 .*title=5 new messages/.test(nudge('5', '12 3')) && /issues\/12\/comments/.test(nudge('5', '12 3')) && !/assignees/.test(nudge('5', '12 3')));
    expect('none left closes it', /issues\/12 .*state=closed/.test(nudge('0', '12 3')));
    expect('anything but a number is refused', nudge('the feedback could not be counted') === 'failed' && nudge('') === 'failed');
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // ---- Who's on my head? (S125): games people choose to share, from another origin
  const whos = (over = {}, game = {}, token) => req('POST', '/api/whos/games', { token, body: { gid: 'abcdefabcdef01', mode: 'play', result: 'you', data: '2026-12', ...over,
    game: { card: 12, mine: 340, truth: -1, first: 'you', temp: 2, only: 'all', repeats: false, log: [['ask', 0, 'y'], ['guess', 340, 'n']], yours: [['ask', 3, 's'], ['guess', 12, 'y']], ...game } } });
  r = await req('GET', '/api/whos/games');
  expect('the page is told that games are being taken, and nothing else', r.status === 200 && r.text.trim() === '{"taking":true}', r.text.slice(0, 160));
  r = await whos({ note: 'Thomas' }, { name: 'Thomas', browser: 'x' }, TA);
  expect('a game is taken', r.status === 200 && r.json.ok === true, r.text.slice(0, 160));
  r = await whos({ result: 'it' }, { hint: true });
  expect('the same game finished again replaces it', r.status === 200, r.text.slice(0, 160));
  r = await whos({ gid: 'abcdefabcdef02', mode: 'help', result: 'told' }, { mine: -1, truth: 77, first: 'unknown', yours: [], hint: 'a name' });
  expect('and a real game played with its help', r.status === 200, r.text.slice(0, 160));
  const bad = [];
  for (const [o, g] of [[{ result: 'told' }], [{ gid: 'Thomas' }], [{}, { log: [['ask', 0, 'a name']] }], [{}, { log: [['ask', 'text', 'y']] }], [{}, { log: Array(61).fill(['ask', 1, 'y']) }], [{}, { only: 'anything' }]]) bad.push((await whos({ gid: 'abcdefabcdef03', ...o }, g)).status);
  expect('anything that is not a game is refused', bad.every((x) => x === 400), bad.join(' '));
  r = await req('GET', '/api/collections/whos_games/records?sort=created', { token: TS });
  const games = (r.json && r.json.items) || [];
  expect('the administrator reads the games', games.length === 2 && games[0].result === 'it' && games[1].game.truth === 77, r.text.slice(0, 400));
  expect('whether the prediction was opened is kept, and nothing else in its place', games[0] && games[0].game.hint === true && games[1].game.hint === null, r.text.slice(0, 400));
  expect('only the numbers and fixed words are kept', games[0] && Object.keys(games[0].game).sort().join() === 'card,first,hint,log,mine,only,repeats,temp,truth,yours' && !JSON.stringify(games).includes('Thomas') && !JSON.stringify(games).includes(AID), JSON.stringify(games[0]));
  for (const t of [undefined, TA]) {
    r = await req('GET', '/api/collections/whos_games/records', { token: t });
    expect('nobody else lists the games', r.status === 403, r.status);
  }
  r = await fetch(B + '/api/whos/games', { method: 'OPTIONS', headers: { Origin: 'https://www.tstephen.com', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' } });
  expect('the page may send from its own address', ['*', 'https://www.tstephen.com'].includes(r.headers.get('access-control-allow-origin')), r.status + ' ' + r.headers.get('access-control-allow-origin'));
  const flood = [];
  for (let i = 0; i < 12; i++) flood.push((await whos({ gid: 'floodfloodflood' + i })).status);
  expect('a flood of games is stopped (429)', flood.includes(429), flood.join(' '));

  // ---- a game between two people, with a code (S230)
  {
    const room = (at, b) => req('POST', '/api/whos/rooms' + at, { body: b }), own = (v) => v.hid ^ 10847;
    let a = (await room('', { how: 'deal', heads: [11, 22], name: 'Thomas' })).json;
    expect('a game is made, with a code and a key', a && /^[2-9A-HJKMNP-Z]{6}$/.test(a.code) && a.key.length === 24 && a.ready === false && a.turn === '' && a.seen === 22 && own(a) === 11, JSON.stringify(a));
    const A = { code: a.code, key: a.key };
    r = await room('/move', { ...A, n: 0, kind: 'ask', k: 1, a: 'y' });
    expect('nobody asks before the friend is there', r.status === 409, r.status);
    let b = (await room('/join', { code: a.code.toLowerCase() })).json;
    expect('the friend joins, and sees the other footballer', b && b.ready && b.seen === 11 && own(b) === 22 && b.key !== a.key && b.first !== (await room('/look', A)).json.first, JSON.stringify(b));
    const F = { code: a.code, key: b.key };
    r = await room('/join', { code: a.code });
    expect('there are two places', r.status === 409, r.status);
    const none = [];
    for (const x of [{ code: 'ZZZZZZ' }, { code: 5 }, {}]) none.push((await room('/join', x)).status);
    for (const x of [{ code: a.code, key: 'x'.repeat(24) }, { code: a.code }, { code: 'ZZZZZZ', key: a.key }]) none.push((await room('/look', x)).status, (await room('/move', { ...x, kind: 'quit' })).status);
    expect('a wrong code or key opens nothing', none.every((x) => x === 404), none.join(' '));
    a = (await room('/look', A)).json;
    const [one, two] = a.turn === 'you' ? [A, F] : [F, A], [h1, h2] = a.turn === 'you' ? [11, 22] : [22, 11];
    r = await room('/move', { ...two, n: 0, kind: 'ask', k: 1, a: 'y' });
    expect('one waits for the other', r.status === 409 && r.json.turn === 'it', r.status);
    r = await room('/move', { ...one, n: 0, kind: 'ask', k: 7, a: 'n', f: 1, q: 'Am I Thomas?' });
    expect('a question is kept as numbers', r.status === 200 && JSON.stringify(r.json.log) === '[[1,"ask",7,"n",1]]' && r.json.turn === 'it', r.text.slice(0, 200));
    r = await room('/move', { ...one, n: 0, kind: 'ask', k: 7, a: 'n' });
    expect('and not asked twice', r.status === 409 && r.json.log.length === 1, r.status);
    r = await room('/move', { ...two, n: 1, kind: 'guess', k: h2 + 1, a: 'y' });
    expect('whether a guess is right is settled here', r.status === 200 && r.json.log[1][3] === 'n' && r.json.ends.join() === ',', r.text.slice(0, 200));
    const odd = [];
    for (const x of [{ kind: 'ask', k: 'text', a: 'y' }, { kind: 'ask', k: 1, a: 'Thomas' }, { kind: 'ask', k: 1.5, a: 'y' }, { kind: 'say', k: 1 }, { kind: 'guess', k: -1 }]) odd.push((await room('/move', { ...one, n: 2, ...x })).status);
    expect('anything else is refused', odd.every((x) => x === 400), odd.join(' '));
    r = await room('/move', { ...one, n: 2, kind: 'guess', k: h1 });
    expect('the first to name their footballer has found him', r.status === 200 && r.json.ends.join() === 'found,' && r.json.turn === 'it', r.text.slice(0, 200));
    await room('/move', { ...two, n: 3, kind: 'ask', k: 3, a: '?' });
    r = await room('/move', { ...two, n: 4, kind: 'ask', k: 4, a: 's' });
    expect('the other carries on alone', r.status === 200 && r.json.turn === 'you' && r.json.ends.join() === ',found', r.text.slice(0, 200));
    r = await room('/move', { ...one, kind: 'quit' });
    expect('one who has finished stays finished', r.status === 409 && r.json.ends[0] === 'found', r.status);
    r = await room('/move', { ...two, kind: 'quit' });
    expect('or gives up', r.status === 200 && r.json.ends.join() === 'quit,found' && r.json.turn === '', r.text.slice(0, 200));
    // another game, where each picks for the other
    r = await room('', { how: 'pick', friend: 33, after: two });
    const next = r.json;
    expect('another game with the same friend, where the one who asked second goes first', r.status === 200 && next.first === 'you' && next.seen === 33 && next.hid === -1 && (await room('/look', one)).json.next === next.code, r.text.slice(0, 200));
    r = await room('', { how: 'deal', heads: [1, 2], after: one });
    expect('only one next game is made', r.status === 409 && r.json.next === next.code, r.text.slice(0, 200));
    r = await room('/join', { code: next.code });
    expect('the friend is asked to pick', r.status === 422 && r.json.how === 'pick', r.status);
    r = await room('/join', { code: next.code, friend: 44 });
    expect('and then it begins', r.status === 200 && r.json.ready && r.json.seen === 44 && own(r.json) === 33, r.text.slice(0, 200));
    const bad = [];
    for (const x of [{}, { how: 'deal' }, { how: 'deal', heads: [3, 3] }, { how: 'deal', heads: ['a', 1] }, { how: 'pick' }]) bad.push((await room('', x)).status);
    expect('nothing else makes a game', bad.every((x) => x === 400), bad.join(' '));
    r = await req('GET', '/api/collections/whos_rooms/records', { token: TS });
    const kept = (r.json && r.json.items) || [];
    expect('only numbers, fixed words and hashed keys are kept', kept.length === 2 && !r.text.includes('Thomas') && !r.text.includes(A.key) && Object.keys(kept[0]).sort().join() === 'at,code,collectionId,collectionName,cols,ends,first,heads,hints,how,id,idle,keys,link,log,moved,next,old,picks,pool,prev,score,seats,started,used', r.text.slice(0, 500));
    r = await req('GET', '/api/collections/whos_rooms/records', { token: TA });
    expect('nobody else lists them', r.status === 403, r.status);
    await req('PATCH', '/api/collections/whos_rooms/records/' + kept[0].id, { token: TS, body: { moved: '2026-01-01 00:00:00.000Z' } });
    const gone = kept[0].code === A.code ? A : { code: kept[0].code, key: next.key };
    expect('a game is over two days after its last move', (await room('/look', gone)).status === 404);
    await req('POST', '/api/crons/whos_rooms', { token: TS }); await new Promise((f) => setTimeout(f, 400));
    r = await req('GET', '/api/collections/whos_rooms/records', { token: TS });
    expect('and is deleted', r.json.items.length === 1 && r.json.items[0].id !== kept[0].id, r.text.slice(0, 200));
    // a game taken off the screen (S233)
    const d = (await room('', { how: 'deal', heads: [5, 6] })).json, D = { code: d.code, key: d.key }, G = { code: d.code, key: (await room('/join', { code: d.code })).json.key };
    const c = (await room('', { how: 'deal', heads: [7, 8], after: D })).json, C = { code: c.code, key: c.key };
    expect('a next game is offered', (await room('/look', G)).json.next === c.code);
    r = await room('/drop', { code: c.code, key: 'x'.repeat(24) });
    expect('a game is deleted only with its key', r.status === 404 && (await room('/look', C)).status === 200, r.status);
    r = await room('/drop', { ...C, waiting: true });
    expect('one nobody has joined is deleted, and its code opens nothing', r.status === 200 && (await room('/look', C)).status === 404 && (await room('/join', { code: c.code })).status === 404, r.status);
    expect('nor is it offered any longer', (await room('/look', G)).json.next === '');
    r = await room('/drop', { ...D, waiting: true });
    expect('one a friend has just joined is not', r.status === 409 && r.json.ready && r.json.ends.join() === ',', r.text.slice(0, 200));
    r = await room('/drop', D);
    const left = (await room('/look', G)).json;
    expect('whoever leaves one that has begun gives up, and the friend plays on', r.status === 200 && left.ends.join() === ',quit' && left.turn === 'you', JSON.stringify(left));
    r = await req('GET', '/api/collections/whos_friends/records', { token: TS });
    const f = (r.json && r.json.items) || [];
    expect('the games are counted by the day, and nothing else is kept', f.length === 1 && [f[0].made, f[0].picked, f[0].again, f[0].joined, f[0].finished, f[0].dropped].join() === '4,1,2,3,1,1' && Object.keys(f[0]).sort().join() === 'again,collectionId,collectionName,day,dropped,finished,id,joined,linked,made,more,picked,races', r.text.slice(0, 400));
    expect('nobody else lists the totals', (await req('GET', '/api/collections/whos_friends/records', { token: TA })).status === 403);
  }

  // ---- up to four in a game (S238). The owner's token keeps these clear of the limit on how many a minute
  {
    const room = (at, b) => req('POST', '/api/whos/rooms' + at, { token: TS, body: { v: 2, ...b } }), OWN = 10847, was = (await req('GET', '/api/collections/whos_friends/records', { token: TS })).json.items[0];
    const sit = async (body, joins) => {                              // a game with everybody in it: their keys, in the order of the seats
      const a = (await room('', body)).json, P = [{ code: a.code, key: a.key }], seen = [a];
      for (const j of joins) { const x = await room('/join', { code: a.code, ...j }); seen.push(x.json); P.push({ code: a.code, key: x.json.key }); }
      return { P, seen, code: a.code };
    };
    const look = async (p) => (await room('/look', p)).json;
    const play = async (P, kind, k, a) => { const v = await look(P[0]), s = v.turn; return room('/move', { ...P[s], n: v.asked.reduce((x, y) => x + y, 0), kind, k, a }); };
    let g = await sit({ how: 'deal', seats: 3, heads: [11, 22, 33], name: 'Thomas' }, [{}, {}]);
    const [w, x, y] = [g.seen[0], g.seen[1], g.seen[2]];
    expect('a game for three waits for the third', !w.ready && w.seats === 3 && !x.ready && x.heads.join() === '-1,-1' && y.ready && y.cols.join() === '0,1,2', JSON.stringify([w, x, y]));
    let v = await look(g.P[1]);
    expect('each sees every footballer but their own', v.me === 1 && v.heads[0] === 11 && v.heads[2] === 33 && (v.heads[1] ^ OWN) === 22 && !JSON.stringify(v.heads).includes('22,'), JSON.stringify(v));
    r = await room('/join', { code: g.code });
    expect('a fourth is turned away', r.status === 409 && /three players/.test(r.json.error), r.text.slice(0, 160));
    r = await req('POST', '/api/whos/rooms/look', { token: TS, body: g.P[0] });
    expect('a page from before cannot open it', r.status === 404, r.status);
    const s0 = v.first, turns = [];
    for (let i = 0; i < 4; i++) { r = await play(g.P, 'ask', 5 + i, i === 1 ? 'y' : 'n'); turns.push(r.json.turn); }
    expect('the turn goes round, and a yes makes no difference', turns.join() === [1, 2, 3, 4].map((k) => (s0 + k) % 3).join(), s0 + ': ' + turns.join());
    const at = r.json.turn, other = g.P[(at + 1) % 3];
    r = await room('/move', { ...other, kind: 'skip', at });
    expect('nobody is skipped in the first minute', r.status === 409 && /minute/.test(r.json.error) && r.json.turn === at, r.text.slice(0, 160));
    const row = async (code) => (await req('GET', `/api/collections/whos_rooms/records?filter=(code='${code}')`, { token: TS })).json.items[0], back = async (code, s) => req('PATCH', '/api/collections/whos_rooms/records/' + (await row(code)).id, { token: TS, body: { moved: new Date(Date.now() - s * 1000).toISOString().replace('T', ' ') } });
    await back(g.code, 70);
    r = await room('/move', { ...g.P[at], kind: 'skip', at });
    expect('nor by themselves', r.status === 409, r.status);
    r = await room('/move', { ...other, kind: 'skip', at });
    expect('after that they can be', r.status === 200 && r.json.turn === (at + 1) % 3 && r.json.idle[at] === 1, r.text.slice(0, 300));
    r = await room('/move', { ...other, kind: 'skip', at });
    expect('once for each turn', r.status === 409, r.status);
    await play(g.P, 'ask', 20, 'n'); await play(g.P, 'ask', 21, 'n');
    r = await room('/move', { ...other, kind: 'skip', at });
    expect('and at once the second time, when they are taken to be away', r.status === 200 && r.json.idle[at] === 2, r.text.slice(0, 300));
    await play(g.P, 'ask', 22, 'n'); r = await play(g.P, 'ask', 23, 'n');
    expect('so that the turn goes past them', r.json.turn === (at + 1) % 3, r.json.turn);
    r = await room('/look', { ...g.P[at], here: true });
    expect('until they look in again', r.json.idle.join() === '0,0,0', JSON.stringify(r.json.idle));
    // to the end: one finds theirs, one gives up, the last goes on alone
    const heads = [11, 22, 33]; v = await look(g.P[0]); const f1 = v.turn;
    r = await play(g.P, 'guess', heads[f1]);
    expect('one gets there, and sees nothing more of the others than before', r.json.ends[f1] === 'found' && r.json.turn !== f1 && r.json.turn >= 0, r.text.slice(0, 300));
    const f2 = r.json.turn, f3 = 3 - f1 - f2;
    r = await room('/move', { ...g.P[f2], kind: 'quit' });
    expect('one gives up on their turn, which goes on to the last', r.json.ends[f2] === 'quit' && r.json.turn === f3, r.text.slice(0, 300));
    r = await play(g.P, 'ask', 30, 'n');
    expect('who keeps it', r.json.turn === f3, r.json.turn);
    r = await play(g.P, 'guess', heads[f3]);
    expect('and it is over', r.json.turn === -1 && r.json.ends.every((e) => e), r.text.slice(0, 300));
    // again: the score, the colours and who goes first carry over, whatever order people come in
    const took = r.json.asked, least = Math.min(took[f1], took[f3]), winner = [0, 1, 2].map((i) => +(i !== f2 && took[i] === least));
    const n1 = await room('', { how: 'deal', seats: 3, heads: [1, 2, 3], after: g.P[2] }), nc = n1.json.code;
    expect('whoever starts the next keeps their colour', n1.json.cols.join() === '2', n1.text.slice(0, 200));
    const n2 = await room('/join', { code: nc, after: g.P[0] }), n3 = await room('/join', { code: nc, after: g.P[1] });
    expect('and so do the others, with the games they have won', n3.json.ready && n3.json.cols.join() === '2,0,1' && n3.json.score.join() === [winner[2], winner[0], winner[1]].join(), JSON.stringify([n3.json, winner]));
    expect('whoever asked second goes first', n3.json.cols[n3.json.first] === (s0 + 1) % 3, JSON.stringify([n3.json.first, s0]));
    r = await room('', { how: 'deal', seats: 3, heads: [1, 2, 3], after: g.P[1] });
    expect('there is one next game', r.status === 409 && r.json.next === nc, r.text.slice(0, 160));
    // fewer than there was room for
    g = await sit({ how: 'link', seats: 4, heads: [1, 2, 3, 4], link: 77, pool: 5 }, [{}, {}]);
    r = await room('/start', g.P[1]);
    expect('only whoever made it starts it', r.status === 403, r.status);
    await room('/drop', g.P[1]);
    v = await look(g.P[2]);
    expect('a seat can be given up before it begins', v.me === 1 && v.cols.join() === '0,2' && !v.ready, JSON.stringify(v));
    r = await room('/start', g.P[0]);
    expect('it can begin with those who are there', r.status === 200 && r.json.ready && r.json.seats === 2 && r.json.heads[1] === 2 && r.json.link === -1 && r.json.pool === 5, r.text.slice(0, 300));
    const Q = [g.P[0], g.P[2]], first = r.json.first, hold = [];
    for (const a of ['y', 'y', 's']) hold.push((await play(Q, 'ask', 40 + hold.length, a)).json.turn);
    expect('the two take turns, whatever the answer', hold.join() === [1 - first, first, 1 - first].join(), hold.join());
    r = await room('/drop', { ...Q[0], waiting: true });
    expect('one that has begun is not deleted', r.status === 409 && r.json.ready, r.status);
    await room('/move', { ...Q[0], kind: 'quit' });
    expect('the link shows once you have finished', (await look(Q[0])).link === 77 && (await look(Q[1])).link === -1);
    // a race
    g = await sit({ how: 'race', seats: 2, heads: [9] }, [{}]);
    v = g.seen[1];
    expect('in a race everybody has the same footballer, and nobody is shown him', v.ready && v.turn === -1 && v.heads[0] === -1 && (v.heads[1] ^ OWN) === 9 && !('again' in v), JSON.stringify(v));
    for (const n of [0, 1, 2]) r = await room('/move', { ...g.P[0], n, kind: 'ask', k: 50 + n, a: 'y' });
    v = await look(g.P[1]);
    expect('nobody waits, and the questions of the others are only counted', r.status === 200 && v.asked.join() === '3,0' && v.log.length === 0, JSON.stringify([r.status, v]));
    r = await room('/move', { ...g.P[0], n: 2, kind: 'ask', k: 53, a: 'y' });
    expect('nor is one asked twice', r.status === 409, r.status);
    r = await room('/move', { ...g.P[1], n: 0, kind: 'guess', k: 9 });
    expect('whoever gets there sees the rest', r.json.ends[1] === 'found' && r.json.log.length === 4 && r.json.heads[0] === 9, r.text.slice(0, 300));
    await room('/move', { ...g.P[0], n: 3, kind: 'guess', k: 9 });
    // each picks for the next
    r = await room('', { how: 'pick', seats: 3, friend: 101 }); const pc = r.json.code, pick = [{ code: pc, key: r.json.key }];
    r = await room('/join', { code: pc });
    expect('each picks a footballer', r.status === 422 && r.json.seats === 3, r.text.slice(0, 160));
    for (const friend of [102, 103]) { r = await room('/join', { code: pc, friend }); pick.push({ code: pc, key: r.json.key }); }
    expect('who goes on the next head round', r.json.heads[0] === 103 && r.json.heads[1] === 101 && (r.json.heads[2] ^ OWN) === 102, JSON.stringify(r.json.heads));
    // hints (S242): as many as whoever made the game chose, and everybody is told when one is taken
    expect('the page can ask whether there are hints', (await req('GET', '/api/whos/rooms')).json.hints === true);
    expect('a game has none unless it is made with some', g.seen[0].hints === 0 && g.seen[0].used.length === 0);
    r = await room('/move', { ...g.P[0], kind: 'hint', what: 'clue', n: 0 });
    expect('and gives none', r.status === 409 && (r.json.used || []).length === 0, r.text.slice(0, 200));
    const hg = await sit({ how: 'deal', seats: 3, heads: [71, 72, 73], hints: 2 }, [{}, {}]), hint = (s, what, n, more) => room('/move', { ...hg.P[s], kind: 'hint', what, n, ...more });
    v = await look(hg.P[2]);
    expect('those who join are told how many', hg.seen[1].hints === 2 && v.hints === 2 && v.used.length === 0, JSON.stringify(v));
    const before_ = v.turn; r = await hint(1, 'team', 0, { team: 'Arsenal', text: 'Arsenal' });
    expect('one is taken at any time, and the turn stays where it is', r.status === 200 && JSON.stringify(r.json.used) === '[[1,"team",0]]' && r.json.turn === before_ && r.json.asked.join() === '0,0,0', r.text.slice(0, 300));
    expect('the others see it', JSON.stringify((await look(hg.P[0])).used) === '[[1,"team",0]]');
    expect('the same one is not counted twice', (await hint(1, 'team', 0)).status === 409 && (await look(hg.P[1])).used.length === 1);
    expect('only the two kinds', (await hint(1, 'Arsenal', 1)).status === 400);
    await play(hg.P, 'ask', 5, 'n'); r = await hint(1, 'clue', 1);
    expect('with how far the game had got', r.status === 200 && JSON.stringify(r.json.used[1]) === '[1,"clue",1]', r.text.slice(0, 300));
    r = await hint(1, 'clue', 2);
    expect('and no more than was agreed', r.status === 409 && /no hints left/.test(r.json.error) && r.json.used.length === 2, r.text.slice(0, 200));
    expect('another player still has theirs', (await hint(0, 'clue', 0)).status === 200);
    await room('/move', { ...hg.P[2], kind: 'quit' });
    expect('none once you have finished', (await hint(2, 'clue', 0)).status === 409);
    const ag = (await room('', { how: 'race', seats: 2, heads: [74], hints: -1 })).json; const ak = [{ code: ag.code, key: ag.key }], aj = (await room('/join', { code: ag.code })).json; ak.push({ code: ag.code, key: aj.key });
    const early_ = (await room('', { how: 'deal', seats: 2, heads: [75, 76], hints: 3 })).json, ek = { code: early_.code, key: early_.key };
    expect('none before the game begins', (await room('/move', { ...ek, kind: 'hint', what: 'clue', n: 0 })).status === 409 && (await look(ek)).used.length === 0);
    await room('/drop', { ...ek, waiting: true });
    for (let i = 0; i < 5; i++) r = await room('/move', { ...ak[1], kind: 'hint', what: 'team', n: i });
    expect('as many as you like where there is no limit', r.status === 200 && r.json.used.length === 5 && r.json.hints === -1, r.text.slice(0, 300));
    expect('which team it was is not kept', !(await req('GET', '/api/collections/whos_rooms/records?perPage=100', { token: TS })).text.includes('Arsenal'));
    for (const hints of [4, -2, 1.5, '2', null]) expect(`not ${JSON.stringify(hints)} hints`, (await room('', { how: 'deal', seats: 2, heads: [1, 2], hints })).status === 400);
    const bad = [];
    for (const b of [{ how: 'deal', seats: 5, heads: [1, 2, 3, 4, 5] }, { how: 'deal', seats: 3, heads: [1, 2] }, { how: 'deal', seats: 3, heads: [1, 2, 2] }, { how: 'race', seats: 2, heads: [1, 2] }, { how: 'link', seats: 2, heads: [1, 2] }, { how: 'deal', heads: [1, 2] }]) bad.push((await room('', b)).status);
    expect('nothing else makes one', bad.every((c) => c === 400), bad.join(' '));
    // a game made by a page from before, opened by one from now
    const e1 = (await req('POST', '/api/whos/rooms', { token: TS, body: { how: 'deal', heads: [61, 62] } })).json, e2 = await room('/join', { code: e1.code });
    expect('a game from an older page can be joined', e2.status === 200 && e2.json.v === 2 && e2.json.ready && e2.json.heads[0] === 61 && (e2.json.heads[1] ^ OWN) === 62 && e2.json.turn === e2.json.first, e2.text.slice(0, 300));
    r = await req('GET', '/api/collections/whos_rooms/records?perPage=100', { token: TS });
    expect('still nothing but numbers and fixed words', !r.text.includes('Thomas'));
    const now_ = (await req('GET', '/api/collections/whos_friends/records', { token: TS })).json.items[0], up = (f) => now_[f] - was[f];
    expect('the new kinds of game are counted', [up('more'), up('races'), up('linked'), up('again')].join() === '4,2,1,1', [up('more'), up('races'), up('linked'), up('again')].join());
  }

  // ---- the daily game's totals (S222): counts and nothing else, read by the owner at /whos/
  {
    const add = (b, token) => req('POST', '/api/whos/daily', { token, body: b });
    r = await add({ day: 1, what: 'start', name: 'Thomas' }, TA);
    expect('a start is counted', r.status === 200 && r.text.trim() === '{"ok":true}', r.text.slice(0, 160));
    await add({ day: 1, what: 'you', asked: 7 }); await add({ day: 1, what: 'start', late: true }); await add({ day: 1, what: 'you', asked: 7 });
    await Promise.all([add({ day: 1, what: 'it' }), add({ day: 1, what: 'quit' }), add({ day: 1, what: 'you', asked: 12 }), add({ day: 1, what: 'found' })]);
    await add({ day: 1, what: 'you', asked: 7, help: true }); await add({ day: 1, what: 'found', asked: 15, help: true }); await add({ day: 1, what: 'it' });
    await add({ day: 1, what: 'you', asked: 9, hint: true }); await add({ day: 1, what: 'found', asked: 11, hint: true }); await add({ day: 1, what: 'it' });
    const ask = (text) => req('POST', '/api/whos/asks', { body: { text } });
    r = await req('GET', '/api/whos/asks');
    expect('suggested questions are being taken', r.json && r.json.taking === true, r.text.slice(0, 120));
    const asked = [(await ask('Have I ever scored  a hat-trick?')).status, (await ask('have i ever scored a hattrick')).status, (await ask('Am I <b>famous</b> for my hair?')).status];
    const refused = []; for (const x of ['', 'hello', 'ring me on 087 123 4567 please', 'write to me@example.com now']) refused.push((await ask(x)).status);
    expect('a question is taken, and one that says how to reach somebody is not', asked.join() === '200,200,200' && refused.every((c) => c === 400 || c === 429), asked.join() + ' | ' + refused.join());
    const no = [];
    for (const b of [{ day: 0, what: 'it' }, { day: 400, what: 'it' }, { day: '1', what: 'it' }, { day: 1, what: 'won' }, { day: 1, what: 'you' }, { day: 1, what: 'you', asked: 99 }]) no.push((await add(b)).status);
    const early = Date.now() < Date.UTC(2028, 0, 1);
    expect('anything else is refused, a day to come among it', no.every((x, i) => x === 400 || (i === 1 && !early)), no.join(' '));
    r = await req('GET', '/api/whos/daily');
    expect('the totals need an account', r.status === 401, r.status);
    r = await req('GET', '/api/whos/daily', { token: TA });
    expect('and the right to read them', r.status === 403, r.status);
    await req('PATCH', `/api/collections/users/records/${AID}`, { token: TS, body: { feedback_admin: true } });
    r = await req('GET', '/api/whos/daily', { token: TA });
    const t = (r.json && r.json.totals) || [];
    expect('the owner reads them, with the page\'s own list up to the last day played', r.status === 200 && t.length === 1 && JSON.stringify(t[0]) === '{"day":1,"found":3,"found_helped":1,"found_hinted":1,"gave":1,"helped":1,"helps":{"7":1},"hinted":1,"hints":{"9":1},"late":1,"lost":3,"started":2,"wins":{"7":2,"12":1},"won":5}' && JSON.stringify(r.json.days) === '["one"]', r.text.slice(0, 300));
    const list = r.json.asks || [];
    expect('and the suggested questions, one that came twice first', list.length === 2 && list[0].text === 'Have I ever scored a hat-trick?' && list[0].times === 2 && list[1].text === 'Am I b famous /b for my hair?', JSON.stringify(list));
    const no1 = (await req('POST', '/api/whos/asks/done', { body: { id: list[0].id } })).status, yes1 = (await req('POST', '/api/whos/asks/done', { token: TA, body: { id: list[0].id } })).status;
    const left = (await req('GET', '/api/whos/daily', { token: TA })).json.asks;
    expect('the owner takes one off the list, and nobody else does', no1 === 401 && yes1 === 200 && left.length === 1, no1 + ' ' + yes1 + ' ' + left.length);
    r = await req('GET', '/api/whos/daily', { token: TA });
    expect('with the games between friends', r.json.friends.length === 1 && r.json.friends[0].made === 13 && r.json.friends[0].more === 4 && r.json.now.going === 8 && r.json.now.waiting === 0, JSON.stringify([r.json.friends, r.json.now]));
    const sh = r.json.shared;
    expect('and how many ordinary games were shared, counted only', sh && Object.keys(sh).sort().join() === 'games,it,quit,week,you' && sh.games >= 2 && sh.week === sh.games && sh.it === 1 && sh.you === sh.games - 2 && sh.quit === 0, JSON.stringify(sh));
    await req('PATCH', `/api/collections/users/records/${AID}`, { token: TS, body: { feedback_admin: false } });
    r = await req('GET', '/api/collections/whos_daily/records', { token: TS });
    expect('nothing is kept but the totals', r.json && r.json.items.length === 1 && Object.keys(r.json.items[0]).sort().join() === 'collectionId,collectionName,day,found,found_helped,found_hinted,gave,helped,helps,hinted,hints,id,late,lost,started,took,wins,won', r.text.slice(0, 300));
    r = await req('GET', '/api/collections/whos_daily/records', { token: TA });
    expect('nobody else lists them', r.status === 403, r.status);
    r = await req('GET', '/whos/');
    expect('their page is there, and is not for search engines', r.status === 200 && r.text.includes('Games with friends') && r.text.includes('noindex'), r.status);
    // how everyone did (S243): for anyone, once there are enough of them
    expect('every number of questions is counted, whoever was first and with hints or without', JSON.stringify(((await req('GET', '/api/collections/whos_daily/records', { token: TS })).json.items[0] || {}).took) === '{"11":1,"12":1,"15":1,"7":3,"9":1}' || JSON.stringify(((await req('GET', '/api/collections/whos_daily/records', { token: TS })).json.items[0] || {}).took) === '{"7":3,"9":1,"11":1,"12":1,"15":1}', r.text.slice(0, 200));
    r = await req('GET', '/api/whos/daily/1');
    expect('a handful of people is not shown', r.status === 200 && r.text.trim() === '{"few":true}', r.text.slice(0, 160));
    const rec = (await req('GET', '/api/collections/whos_daily/records', { token: TS })).json.items[0];
    await req('PATCH', '/api/collections/whos_daily/records/' + rec.id, { token: TS, body: { took: { 5: 4, 7: 9, 8: 7 } } });
    r = await req('GET', '/api/whos/daily/1');
    expect('twenty are, and nothing but how many took how many', r.status === 200 && Object.keys(r.json).join() === 'took' && r.json.took['7'] === 9 && Object.keys(r.json.took).length === 3, r.text.slice(0, 200));
    expect('a day nobody has played is empty, and anything else is none', (await req('GET', '/api/whos/daily/3')).json.few === true && (await req('GET', '/api/whos/daily/x')).status === 404 && (await req('GET', '/api/whos/daily/0')).status === 404);
    const many = [];
    for (let i = 0; i < 22; i++) many.push((await add({ day: 1, what: 'it' })).status);
    expect('a flood of them is stopped (429)', many.includes(429), many.join(' '));
  }

  // ---- the attempt log (S163): dark until it is opened, then records by study number only
  {
    // the hooks' library is CommonJS for PocketBase's VM, in a package of ES modules: read it as the VM does
    const lib = (() => { const m = { exports: {} }; new Function('module', 'exports', fs.readFileSync(path.join(SERVER, 'pb_hooks', 'study_lib.js'), 'utf8'))(m, m.exports); return m.exports; })();
    const PIDA = 'K7Q2-9FXM-3HTP', PIDB = 'ABCD-EFGH-2345', PIDC = 'ZZZZ-YYYY-9999';
    const ev = (seq, over = {}) => ({ pid: PIDA, seq, sid: 'abc123', t: 1798000000000 + seq, kind: 'answer', consent_v: 1, app_v: COMPOSE_VERSION, cohort: 'sem-a',
      sheet: 'ch6.1-fa', sheet_h: 'deadbeef', item: 'g0.g0p0', node: { id: 'n3', label: 'VP', kids: ['⟨e,t⟩', 'e'] }, rule: 'fa', input: 'Lx.run(x)', want: 'λx.run(x)',
      verdict: 'ok', n: 1, ms: 5400, hint: 0, ui: { band: 'desktop', focus: false, tiles: false, how: 'typed', assess: false }, ...over });
    const send = (events, token) => req('POST', '/api/compose/study/events', { body: { events }, token });
    const lines = (t) => t.split('\n').filter(Boolean);
    // the database writes the keys of an object in its own order
    const sorted = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => { o[key] = x[key]; return o; }, {}) : x));

    // the validator, which the page's recorder is held to as well
    expect('a record of an answer is sound', lib.checkEvent(ev(0)) === '', lib.checkEvent(ev(0)));
    expect('so are a consent and a gap, which have no exercise', lib.checkEvent({ pid: PIDA, seq: 1, sid: 'abc123', t: 1798000000001, kind: 'consent', consent_v: 1, app_v: '1.5.0', x: { level: 'ug', logic: true } }) === ''
      && lib.checkEvent({ pid: PIDA, seq: 2, sid: 'abc123', t: 1798000000002, kind: 'gap', consent_v: 1, app_v: '1.5.0', x: { dropped: 40 } }) === '');
    const wrong = [[{ email: 'a@b.ie' }, 'keys'], [{ name: 'Thomas' }, 'keys'], [{ pid: 'k7q2-9fxm-3htp' }, 'pid'], [{ pid: 'K7Q2-9FXM' }, 'pid'], [{ pid: 'L0O1-AAAA-AAAA' }, 'pid'], [{ seq: -1 }, 'seq'], [{ seq: 1.5 }, 'seq'],
      [{ sid: 'A' }, 'sid'], [{ t: 12 }, 't'], [{ t: '1798000000000' }, 't'], [{ kind: 'keystroke' }, 'kind'], [{ consent_v: 0 }, 'consent'], [{ app_v: '' }, 'app'], [{ cohort: 'a b' }, 'cohort'],
      [{ sheet: '' }, 'sheet'], [{ sheet_h: 'xyz' }, 'hash'], [{ item: '' }, 'item'], [{ node: { id: 'n', email: 'x' } }, 'node'], [{ node: { kids: Array(7).fill('e') } }, 'node'], [{ rule: 'x'.repeat(41) }, 'rule'],
      [{ input: 'x'.repeat(2001) }, 'input'], [{ want: 7 }, 'want'], [{ verdict: {} }, 'verdict'], [{ n: -1 }, 'n'], [{ ms: 1.5 }, 'ms'], [{ hint: 21 }, 'hint'], [{ ui: { band: 'watch' } }, 'ui'],
      [{ ui: { focus: 'yes' } }, 'ui'], [{ ui: { ip: '10.0.0.1' } }, 'ui'], [{ x: { Name: 'a' } }, 'x'], [{ x: { deep: { a: 1 } } }, 'x'], [{ x: { long: 'x'.repeat(501) } }, 'x'],
      [{ want: 'x'.repeat(4000), input: 'x'.repeat(2000), x: { a: 'x'.repeat(500), b: 'x'.repeat(500), c: 'x'.repeat(500), d: 'x'.repeat(500) } }, 'size']];
    const got = wrong.map(([over]) => lib.checkEvent(ev(0, over)));
    expect('and each thing that may not be in one is refused by name', got.every((g, i) => g === wrong[i][1]), wrong.map(([, w], i) => w + ':' + got[i]).filter((x) => x.split(':')[0] !== x.split(':')[1]).join(' '));
    expect('nothing that is not a record is one', ['x', null, [], 7].every((v) => lib.checkEvent(v) === 'shape'));
    expect('a stored record keeps what was sent and no more', JSON.stringify(lib.told(lib.row(ev(3)), 'P009')) === JSON.stringify({ participant: 'P009', seq: 3, sid: 'abc123', t: 1798000000003, kind: 'answer', cohort: 'sem-a', consent_v: 1, app_v: COMPOSE_VERSION, sheet: 'ch6.1-fa', sheet_h: 'deadbeef', item: 'g0.g0p0',
      node: { id: 'n3', label: 'VP', kids: ['⟨e,t⟩', 'e'] }, rule: 'fa', input: 'Lx.run(x)', want: 'λx.run(x)', verdict: 'ok', n: 1, ms: 5400, hint: 0, ui: { band: 'desktop', focus: false, tiles: false, how: 'typed', assess: false } }), JSON.stringify(lib.told(lib.row(ev(3)), 'P009')));

    // dark: not there, for anyone
    const routes = [['GET', '/api/compose/study/status'], ['POST', '/api/compose/study/events'], ['POST', '/api/compose/study/withdraw'], ['GET', '/api/compose/study/events.jsonl'], ['GET', '/api/compose/study/events.csv'], ['GET', '/api/compose/study/participants.csv']];
    const dark = async () => { const out = []; for (const [m, p] of routes) for (const t of [undefined, TSTU, TA, TS]) out.push((await req(m, p, { token: t, body: m === 'POST' ? { events: [ev(0)], pid: PIDA } : undefined })).status); return out; };
    let codesGot = await dark();
    expect('until the study is opened none of its routes is there, whoever asks', codesGot.every((c) => c === 404), codesGot.join(' '));
    r = await req('GET', '/api/collections/study_settings/records', { token: TS });
    const SET = r.json && r.json.items && r.json.items[0];
    expect('the switch is one record, dark, with the public site not invited', r.json.items.length === 1 && SET.state === 'dark' && SET.public === false && SET.consent_v === 1 && SET.next_code === 1, r.text);
    for (const name of ['study_settings', 'study_cohorts', 'study_participants', 'study_events']) {
      const seen = [];
      for (const t of [undefined, TSTU, TA]) {
        seen.push((await req('GET', `/api/collections/${name}/records`, { token: t })).status);
        seen.push((await req('POST', `/api/collections/${name}/records`, { token: t, body: { state: 'open', cohort: 'x', pid: PIDA, code: 'P001', kind: 'open' } })).status);
      }
      expect(name + ' is read and written by the administrator alone', seen.every((c) => c === 403 || c === 400 || c === 404), seen.join(' '));
    }
    r = await req('PATCH', `/api/collections/study_settings/records/${SET.id}`, { token: TA, body: { state: 'open' } });
    expect('an instructor cannot open the study', r.status === 403 || r.status === 404, r.status);

    // open, with the server still logging addresses: nothing is taken
    r = await req('PATCH', `/api/collections/study_settings/records/${SET.id}`, { token: TS, body: { state: 'open' } });
    expect('the administrator opens it', r.status === 200 && r.json.state === 'open', r.text);
    r = await req('GET', '/api/settings', { token: TS });
    const logs = r.json && r.json.logs;
    expect('PocketBase logs addresses unless told not to', !!logs && logs.logIP === true, JSON.stringify(logs));
    r = await req('GET', '/api/compose/study/status');
    expect('while it does the study is not open', r.status === 200 && r.json.open === false && r.json.invited === false, r.text);
    r = await send([ev(0)]);
    expect('and no record is taken', r.status === 503, r.status + ' ' + r.text);
    r = await req('PATCH', '/api/settings', { token: TS, body: { logs: Object.assign({}, logs, { logIP: false }) } });
    expect('addresses are switched off in the log', r.status === 200 && r.json.logs.logIP === false, r.text);

    // who is invited
    for (const c of [{ cohort: 'sem-a', invited: true }, { cohort: 'own-class', invited: true, release: '2099-01-01 00:00:00.000Z' }, { cohort: 'not-asked', invited: false }]) {
      r = await req('POST', '/api/collections/study_cohorts/records', { token: TS, body: c });
      expect('a cohort is entered: ' + c.cohort, r.status === 200, r.text);
    }
    const OWN = (await req('GET', '/api/collections/study_cohorts/records?filter=' + encodeURIComponent("cohort='own-class'"), { token: TS })).json.items[0].id;
    const asked = {};
    for (const c of ['', 'sem-a', 'own-class', 'not-asked', 'nobody', 'a%20b']) { r = await req('GET', '/api/compose/study/status?cohort=' + c); asked[c] = r.json.open + ':' + r.json.invited; }
    expect('the page learns whether its own cohort is invited', JSON.stringify(asked) === JSON.stringify({ '': 'true:false', 'sem-a': 'true:true', 'own-class': 'true:true', 'not-asked': 'true:false', nobody: 'true:false', 'a%20b': 'true:false' }), JSON.stringify(asked));
    r = await req('GET', '/api/compose/study/status?cohort=sem-a', { raw: true });
    expect('and is told of no other', !/own-class|not-asked/.test(r.text) && /"consent_v":1/.test(r.text), r.text);

    // records
    r = await send([ev(0), ev(1), ev(2, { cohort: '' }), ev(3, { cohort: 'not-asked' }), ev(4, { email: 'a@b.ie' }), ev(5, { input: 'x'.repeat(2001) })]);
    expect('what is sound is kept, and each record that is not comes back with a word for why', r.status === 200 && r.json.kept === 2 && r.json.had === 0
      && JSON.stringify(r.json.refused) === JSON.stringify([{ seq: 2, why: 'cohort' }, { seq: 3, why: 'cohort' }, { seq: 4, why: 'keys' }, { seq: 5, why: 'input' }]), r.text);
    r = await send([ev(0), ev(1), ev(6, { kind: 'rule', input: undefined, want: undefined, verdict: 'refused', why: 'Neither sister is a function' })]);
    expect('a record sent twice is kept once', r.status === 200 && r.json.kept === 1 && r.json.had === 2 && r.json.refused.length === 0, r.text);
    r = await send([ev(0, { sid: 'tab2xyz' }), ev(1, { sid: 'tab2xyz', kind: 'hint', input: undefined, want: undefined })]);
    const twoTabs = r.json;
    r = await send([ev(1, { sid: 'tab2xyz' }), ev(0, { sid: 'tab2xyz' })]);
    expect('two tabs of one participant count on their own, and each is kept once', twoTabs.kept === 2 && twoTabs.had === 0 && r.json.kept === 0 && r.json.had === 2, JSON.stringify(twoTabs) + ' ' + r.text);
    r = await send([ev(7)], TSTU);
    expect('a record that comes with an account is refused', r.status === 400 && /no account/.test(r.text), r.status + ' ' + r.text);
    const badBatches = [[], Array.from({ length: 51 }, (x, i) => ev(100 + i)), [ev(8), ev(9, { pid: PIDB })], [ev(8, { pid: 'nobody' })], 'x', [null]];
    const refusedAll = [];
    for (const b of badBatches) refusedAll.push((await send(b)).status);
    expect('a batch is 1 to 50 records of one participant', refusedAll.every((c) => c === 400), refusedAll.join(' '));
    r = await send([ev(8, { want: 'x'.repeat(4000) }), ...Array.from({ length: 20 }, (x, i) => ev(200 + i, { want: 'y'.repeat(3900) }))]);
    expect('a batch over 64 KB is turned away whole', r.status === 413 || r.status === 400, r.status);
    r = await send([ev(0, { pid: PIDB, cohort: 'own-class' }), ev(1, { pid: PIDB, cohort: 'own-class', kind: 'done', verdict: 'target' })]);
    expect('a second participant, in a class whose records are held back', r.status === 200 && r.json.kept === 2, r.text);
    r = await req('PATCH', `/api/collections/study_settings/records/${SET.id}`, { token: TS, body: { public: true } });
    r = await send([ev(9, { cohort: '' })]);
    expect('once the public site is invited a record with no cohort is kept', r.status === 200 && r.json.kept === 1, r.text);
    r = await req('GET', '/api/collections/study_events/records?sort=pid,sid,seq&perPage=50', { token: TS });
    const held = r.json.items || [];
    expect('eight records are held, each with the server\'s time and nothing of who sent it', held.length === 8 && held.every((x) => /^20\d\d-/.test(x.at) && !('user' in x) && !('ip' in x))
      && held.map((x) => x.pid + ':' + x.sid + ':' + x.seq).join() === [PIDB + ':abc123:0', PIDB + ':abc123:1', PIDA + ':abc123:0', PIDA + ':abc123:1', PIDA + ':abc123:6', PIDA + ':abc123:9', PIDA + ':tab2xyz:0', PIDA + ':tab2xyz:1'].join(), held.map((x) => x.pid + ':' + x.sid + ':' + x.seq).join());
    r = await req('GET', '/api/collections/study_participants/records?sort=code', { token: TS });
    expect('the participants have their codes in the order they came', (r.json.items || []).map((x) => x.pid + '=' + x.code + '@' + x.cohort).join() === [PIDA + '=P001@sem-a', PIDB + '=P002@own-class'].join(), r.text);

    // the exports: by code, for the account that runs the study
    const exportsSeen = [];
    for (const t of [undefined, TSTU, TA]) for (const p of ['events.jsonl', 'events.csv', 'participants.csv']) exportsSeen.push((await req('GET', '/api/compose/study/' + p, { token: t })).status);
    expect('nobody else reads the log: 401 signed out, 403 for a student and an instructor', exportsSeen.join() === '401,401,401,403,403,403,403,403,403', exportsSeen.join());
    await req('PATCH', `/api/collections/users/records/${AID}`, { token: TA, body: { study_admin: true } });
    r = await req('GET', '/api/compose/study/events.jsonl', { token: TA });
    expect('an account cannot make itself the one that runs the study', r.status === 403, r.status);
    r = await req('PATCH', `/api/collections/users/records/${AID}`, { token: TS, body: { study_admin: true } });
    expect('the administrator can', r.status === 200 && r.json.study_admin === true, r.text);
    r = await req('GET', '/api/compose/study/events.jsonl', { token: TA, raw: true });
    let rows = lines(r.text).map((l) => JSON.parse(l));
    expect('the log comes out by code, with the held class left out', r.status === 200 && rows.length === 6 && rows.every((x) => x.participant === 'P001' && !('pid' in x)) && rows.map((x) => x.sid + x.seq).sort().join() === 'abc1230,abc1231,abc1236,abc1239,tab2xyz0,tab2xyz1'
      && r.headers.get('x-study-held') === '1' && r.headers.get('x-study-more') === '0', r.text.slice(0, 300));
    lacks('no study number is in it', r.text, PIDA);
    rows.sort((a, b) => (a.sid + a.seq < b.sid + b.seq ? -1 : 1));
    expect('a record comes out as it went in', sorted(Object.assign({}, rows[0], { at: undefined })) === sorted(lib.told(lib.row(ev(0)), 'P001')) && /^20\d\d-\d\d-\d\dT/.test(rows[0].at), JSON.stringify(rows[0]));
    const refusedRule = rows.find((x) => x.kind === 'rule');
    expect('a refused rule keeps its reason', !!refusedRule && refusedRule.verdict === 'refused' && refusedRule.why === 'Neither sister is a function' && !('input' in refusedRule), JSON.stringify(refusedRule));
    r = await req('GET', '/api/compose/study/events.csv', { token: TA, raw: true });
    const csv = lines(r.text);
    expect('the same as a table', r.status === 200 && csv[0] === lib.COLUMNS.join(',') && csv.length === 7 && csv[1].startsWith('P001,0,abc123,1798000000000,') && csv[1].includes(',"⟨e,t⟩ | e",fa,Lx.run(x),λx.run(x),ok,,1,5400,0,desktop,false,false,typed,false,'), csv.slice(0, 2).join('\n'));
    lacks('with no study number', r.text, PIDA);
    r = await req('GET', '/api/compose/study/participants.csv', { token: TA, raw: true });
    const who = lines(r.text);
    expect('the participants by code, a held one left out', who.length === 2 && who[0] === 'participant,cohort,consent_v,first,last,records' && /^P001,sem-a,1,20[^,]+,20[^,]+,6$/.test(who[1]), r.text);
    r = await req('GET', '/api/compose/study/events.jsonl?limit=4', { token: TA, raw: true });
    const p1 = lines(r.text).length, more1 = r.headers.get('x-study-more');
    r = await req('GET', '/api/compose/study/events.jsonl?limit=4&skip=4', { token: TA, raw: true });
    expect('the log is read a page at a time', p1 === 4 && more1 === '1' && lines(r.text).length === 2 && r.headers.get('x-study-more') === '0', p1 + ' ' + more1 + ' ' + lines(r.text).length);
    r = await req('PATCH', `/api/collections/study_cohorts/records/${OWN}`, { token: TS, body: { release: '2020-01-01 00:00:00.000Z' } });
    r = await req('GET', '/api/compose/study/participants.csv', { token: TA, raw: true });
    expect('a class is released when its date has come', r.status === 200 && /\nP002,own-class,1,[^,]+,[^,]+,2\n/.test(r.text) && r.headers.get('x-study-held') === '0', r.text);

    // deleting one's record
    const noDelete = [];
    noDelete.push((await req('POST', '/api/compose/study/withdraw', { body: { pid: 'P002' } })).status);
    noDelete.push((await req('POST', '/api/compose/study/withdraw', { body: {} })).status);
    noDelete.push((await req('POST', '/api/compose/study/withdraw', { body: { pid: PIDB }, token: TSTU })).status);
    expect('a record is deleted by its study number and by nothing else', noDelete.every((c) => c === 400), noDelete.join(' '));
    r = await req('POST', '/api/compose/study/withdraw', { body: { pid: PIDB } });
    const gone = r.text;
    r = await req('POST', '/api/compose/study/withdraw', { body: { pid: 'AAAA-BBBB-CCCC' } });
    expect('the answer is the same for a number with no record', r.status === 200 && r.text === gone && gone.trim() === '{"ok":true}', gone + ' ' + r.text);
    r = await req('GET', '/api/compose/study/participants.csv', { token: TA, raw: true });
    lacks('the participant is out of the exports', r.text, 'P002');
    r = await req('GET', '/api/collections/study_events/records?filter=' + encodeURIComponent(`pid='${PIDB}'`), { token: TS });
    const left = r.json.items.length;
    r = await req('GET', '/api/collections/study_participants/records?filter=' + encodeURIComponent(`pid='${PIDB}'`), { token: TS });
    expect('and out of the database', left === 0 && r.json.items.length === 0, left + ' ' + r.text);
    r = await send([ev(0, { pid: PIDC })]);
    r = await req('GET', '/api/compose/study/participants.csv', { token: TA, raw: true });
    expect('a code that was given is not given again', /\nP003,sem-a,/.test(r.text) && !/P002/.test(r.text), r.text);

    // closed: no more records, and the rest still answers
    r = await req('PATCH', `/api/collections/study_settings/records/${SET.id}`, { token: TS, body: { state: 'closed' } });
    r = await send([ev(20)]);
    const shut = r.status;
    r = await req('GET', '/api/compose/study/status?cohort=sem-a');
    expect('a closed study takes no record and says so', shut === 410 && r.status === 200 && r.json.open === false && r.json.invited === false, shut + ' ' + r.text);
    r = await req('POST', '/api/compose/study/withdraw', { body: { pid: PIDC } });
    const after = r.status;
    r = await req('GET', '/api/compose/study/events.jsonl', { token: TA, raw: true });
    expect('a record can still be deleted, and the log still read', after === 200 && r.status === 200 && lines(r.text).length === 6 && !/P003/.test(r.text), after + ' ' + r.text.slice(0, 200));

    // and dark again
    await req('PATCH', `/api/collections/study_settings/records/${SET.id}`, { token: TS, body: { state: 'dark' } });
    codesGot = await dark();
    expect('set to dark, the routes are gone again', codesGot.every((c) => c === 404), codesGot.join(' '));
    await req('PATCH', `/api/collections/users/records/${AID}`, { token: TS, body: { study_admin: false } });
    await req('PATCH', '/api/settings', { token: TS, body: { logs: logs } });
  }


  // ---- S124: how much one account can store, and saves made over each other
  const mk = async (island, token = TSTU, user = STUID) => (await req('POST', '/api/collections/progress/records', { token, body: { user, island, data: { a: 1 } } })).status;
  const made = [];
  for (let i = 0; i < 14; i++) made.push(await mk('full' + i));
  expect('an account cannot make progress records without end', made.filter((s) => s === 200).length <= 12 && made[13] === 400, made.join(' '));
  r = await req('GET', '/api/collections/progress/records?perPage=50', { token: TSTU });
  const mine = r.json.items || [];
  expect('it has twelve at most, its own', mine.length === 12, mine.length);
  r = await req('PATCH', `/api/collections/progress/records/${mine[0].id}`, { token: TSTU, body: { user: AID, data: { a: 'ta' } } });
  expect('a progress record still saves', r.status === 200 && r.json.data.a === 'ta', r.text.slice(0, 160));
  expect('and stays with the account that made it', r.json && r.json.user === STUID, r.text.slice(0, 160));
  // S198: two browsers that know nothing of each other
  const saves = async (data, token = TSTU) => (await req('PATCH', `/api/collections/progress/records/${mine[0].id}`, { token, body: { data } }));
  r = await saves({ a: 'tb', b: 'ta' });
  expect('what a browser sends is joined with what the account holds', r.json && r.json.data.a === 'ta tb' && r.json.data.b === 'ta', r.text.slice(0, 200));
  r = await saves({ c: 'tc' });
  expect('and what it does not mention stays', r.json && r.json.data.a === 'ta tb' && r.json.data.b === 'ta' && r.json.data.c === 'tc', r.text.slice(0, 200));
  r = await saves({ a: 'r1' });
  r = await saves({ a: 'ta' });
  expect('a reset holds against a browser that has not heard of it', r.json && r.json.data.a === 'r1', r.text.slice(0, 200));
  r = await saves({ a: 'r1 ta' });
  expect('and what is solved after it counts', r.json && r.json.data.a === 'r1 ta', r.text.slice(0, 200));
  const both = await Promise.all(Array.from({ length: 12 }, (_, i) => saves({ ['k' + i]: 'ta' })));
  r = await req('GET', `/api/collections/progress/records/${mine[0].id}`, { token: TSTU });
  expect('twelve saves at once all arrive', both.every((x) => x.status === 200) && Array.from({ length: 12 }, (_, i) => i).every((i) => r.json.data['k' + i] === 'ta'), r.text.slice(0, 300));
  r = await saves(Object.fromEntries(Array.from({ length: 9000 }, (_, i) => ['class:abcdefgh:worksheet/g' + i + '/i-a', 'tabcdefg'])));
  expect('a record too large is refused as before', r.status === 400, r.status + ' ' + r.text.slice(0, 200));
  r = await saves([1, 2]);
  expect('anything but ticks changes nothing', r.status === 200 && r.json.data.c === 'tc', r.text.slice(0, 200));
  r = await req('POST', '/api/collections/drafts/records', { token: TSTU, body: { user: STUID, title: 'x', text: 'y' } });
  expect('nobody writes to drafts', r.status === 403 || r.status === 400, r.status);

  r = await req('GET', `/api/collections/versions/records/${VID}`, { token: TA });
  const seenAt = r.json.updated, theBundle = r.json.bundle;
  r = await req('PATCH', `/api/collections/versions/records/${VID}`, { token: TA, body: { bundle: theBundle, basedOn: seenAt } });
  expect('a save made from the version as it is goes through', r.status === 200, r.text.slice(0, 160));
  r = await req('PATCH', `/api/collections/versions/records/${VID}`, { token: TA, body: { bundle: theBundle, basedOn: seenAt } });
  expect('one made from a state replaced since is refused (409)', r.status === 409, r.status + ' ' + r.text.slice(0, 160));
  r = await req('PATCH', `/api/collections/versions/records/${VID}`, { token: TA, body: { bundle: theBundle } });
  expect('one that does not say goes through, as before', r.status === 200, r.text.slice(0, 160));

  // the fonts come from the site
  r = await req('GET', '/', { raw: true });
  expect('the app links no font from elsewhere', !/<link[^>]+(googleapis|gstatic)/.test(r.text.slice(0, r.text.indexOf('<body>'))) && r.text.includes('url(/fonts/spectral-latin-400-normal.woff2)'));
  r = await req('GET', '/fonts/spectral-latin-400-normal.woff2', { raw: true });
  expect('and serves them', r.status === 200 && r.text.startsWith('wOF2'), r.status);

  // ---- S132: a new password, and deleting one's own account. The accounts are
  // made in the dashboard and signed in by impersonation, which spares the
  // register and auth budgets.
  const person = async (m, role) => {
    const u = await req('POST', '/api/collections/users/records', { token: TS, body: { email: m, password: 'firstpassword', passwordConfirm: 'firstpassword', role } });
    const t = await req('POST', '/api/collections/users/impersonate/' + u.json.id, { token: TS, body: {} });
    return { id: u.json.id, token: t.json && t.json.token };
  };
  const standing = async (id) => (await req('GET', '/api/collections/users/records/' + id, { token: TS })).status === 200;
  const pwTo = (t, b) => req('POST', '/api/compose/change-password', { token: t, body: b });
  const goes = (t, b) => req('POST', '/api/compose/delete-account', { token: t, body: b });
  const S1 = await person('leaver@suite.org', 'student'), I1 = await person('host@suite.org', 'instructor');
  expect('two accounts to try it on', !!(S1.token && I1.token));

  r = await pwTo(undefined, { current: 'firstpassword', password: 'secondpassword' });
  expect('changing a password needs a signed-in account', r.status === 401, r.status);
  r = await pwTo(TS, { current: 'SuitePass1234!', password: 'secondpassword' });
  expect('and one of the site, so not the administrator\'s', r.status === 401, r.status);
  r = await pwTo(S1.token, { current: 'notmypassword', password: 'secondpassword' });
  expect('the current password has to be right', r.status === 400 && r.json.field === 'current', r.text);
  r = await pwTo(S1.token, { current: 'firstpassword', password: 'short' });
  expect('a new password has ten characters', r.status === 400 && r.json.field === 'password', r.text);
  r = await pwTo(S1.token, { current: 'firstpassword', password: 'secondpassword' });
  const T2 = r.json && r.json.token;
  expect('the password is changed, and a new token comes back', r.status === 200 && !!T2, r.text.slice(0, 160));
  r = await req('GET', '/api/compose/my-classes', { token: S1.token });
  expect('sessions from before are over', r.status === 401, r.status);
  r = await req('GET', '/api/compose/my-classes', { token: T2 });
  expect('this one goes on', r.status === 200, r.status);

  r = await req('DELETE', '/api/collections/users/records/' + S1.id, { token: T2 });
  expect('no account deletes itself without its password', r.status === 403 && await standing(S1.id), r.status);
  r = await req('POST', '/api/collections/progress/records', { token: T2, body: { user: S1.id, island: 'leaving', data: { a: 1 } } });
  const kept132 = r.json && r.json.id;
  r = await req('POST', '/api/collections/versions/records', { token: I1.token, body: { title: 'Kept class', bundle: bundleOf([{ key: 'k', title: 'K', content: ws('K') }]) } });
  const KV = r.json && r.json.id;
  r = await req('PATCH', '/api/collections/versions/records/' + KV, { token: I1.token, body: { published: true } });
  r = await req('POST', '/api/compose/redeem', { token: T2, body: { code: r.json && r.json.unlockCode } });
  expect('the student joins a class first', r.status === 200, r.text.slice(0, 160));
  r = await goes(T2, { password: 'firstpassword' });
  expect('the old password does not delete it', r.status === 400 && await standing(S1.id), r.text);
  r = await goes(T2, { password: 'secondpassword' });
  expect('the right one does', r.status === 200 && !(await standing(S1.id)), r.text);
  r = await req('GET', '/api/collections/progress/records/' + kept132, { token: TS });
  const gone132 = await req('GET', '/api/collections/enrollments/records?filter=' + encodeURIComponent("user='" + S1.id + "'"), { token: TS });
  expect('its progress and its place in the class go with it', r.status === 404 && gone132.json.totalItems === 0, r.status + ' ' + gone132.text.slice(0, 120));

  // ---- how long things are kept (S189, retention.pb.js)
  {
    const sql = (q) => execFileSync('python3', ['-c', 'import sqlite3,sys\nc=sqlite3.connect(sys.argv[1],timeout=5)\nr=c.execute(sys.argv[2]).fetchone()\nc.commit()\nprint("" if r is None or r[0] is None else r[0])', path.join(DATA, 'data.db'), q], { encoding: 'utf8' }).trim();
    const today = new Date().toISOString().slice(0, 10);
    const day = async (id) => ((await req('GET', '/api/collections/users/records/' + id, { token: TS })).json || {}).last_used || '';
    const night = async () => { const n = await req('POST', '/api/crons/compose_retention', { token: TS }); await new Promise((ok) => setTimeout(ok, 700)); return n.status; };
    const P = {};
    for (const n of ['idle', 'recent', 'fresh', 'judge', 'reader']) P[n] = await person(n + '@suite.org', 'student');
    expect('signing in notes the day on the account', (await day(P.idle.id)).startsWith(today), await day(P.idle.id));
    await req('POST', '/api/collections/progress/records', { token: P.idle.token, body: { user: P.idle.id, island: 'x', data: { a: 1 } } });
    r = await req('PATCH', '/api/collections/users/records/' + P.recent.id, { token: P.recent.token, body: { last_used: '2031-01-01 00:00:00.000Z' } });
    expect('nobody sets that day for himself', (await day(P.recent.id)).startsWith(today), await day(P.recent.id));
    const old = (days) => new Date(Date.now() - days * 864e5).toISOString().replace('T', ' ');
    const ids = (l) => l.map((n) => "'" + P[n].id + "'").join(',');
    sql(`UPDATE users SET created='${old(2000)}', last_used='${old(1100)}' WHERE id IN (${ids(['idle', 'judge', 'reader'])}, '${I1.id}')`);
    sql(`UPDATE users SET created='${old(2000)}', last_used='${old(1090)}' WHERE id='${P.recent.id}'`);
    sql(`UPDATE users SET judge=TRUE WHERE id='${P.judge.id}'`);
    sql(`UPDATE users SET feedback_admin=TRUE WHERE id='${P.reader.id}'`);
    const V = await req('GET', '/api/collections/versions/records?filter=' + encodeURIComponent("owner='" + I1.id + "'"), { token: TS });
    expect('the instructor to try it on has a version', V.json.totalItems > 0, V.text.slice(0, 120));
    const say = async (message, done) => {
      await req('POST', '/api/collections/feedback/records', { token: TS, body: { kind: 'idea', message, state: done === null ? 'new' : 'done', done_at: done === null ? '' : old(done) } });
      return sql(`SELECT id FROM feedback WHERE message='${message}'`);
    };
    const F = { dealt: await say('retention dealt with', 370), lately: await say('retention dealt with lately', 360), open: await say('retention not dealt with', null) };
    expect('three messages to try it on', !!(F.dealt && F.lately && F.open), JSON.stringify(F));
    sql(`UPDATE feedback SET created='${old(900)}' WHERE id='${F.open}'`);
    expect('the night\'s round runs', (await night()) === 204);
    const kept = {};
    for (const n of Object.keys(P)) kept[n] = await standing(P[n].id);
    expect('an account unused for three years goes, and one used since stays', !kept.idle && kept.recent && kept.fresh, JSON.stringify(kept));
    expect('its progress goes with it', sql(`SELECT count(*) FROM progress WHERE user='${P.idle.id}'`) === '0');
    expect('not one that is DACE\'s, or that reads the feedback', kept.judge && kept.reader, JSON.stringify(kept));
    expect('nor an instructor\'s with a version', await standing(I1.id));
    const left = sql(`SELECT group_concat(message, '|') FROM feedback WHERE id IN ('${F.dealt}','${F.lately}','${F.open}')`);
    expect('a message goes a year after it is dealt with, and one that is not stays', !/with$|with\|/.test(left.replace('not dealt with', '')) && /lately/.test(left) && /not dealt with/.test(left), left);
    r = await req('PATCH', `/api/collections/users/records/${AID}`, { token: TS, body: { feedback_admin: true } });
    await req('PATCH', '/api/compose/feedback/' + F.open, { token: TA, body: { state: 'done' } });
    expect('marking a message done starts its year', sql(`SELECT done_at FROM feedback WHERE id='${F.open}'`).startsWith(today));
    await req('PATCH', '/api/compose/feedback/' + F.open, { token: TA, body: { state: 'planned' } });
    expect('and opening it again stops it', sql(`SELECT done_at FROM feedback WHERE id='${F.open}'`) === '');
    await req('PATCH', `/api/collections/users/records/${AID}`, { token: TS, body: { feedback_admin: false } });
    sql(`DELETE FROM feedback WHERE id IN ('${F.lately}','${F.open}')`);
    for (const n of Object.keys(P)) if (kept[n]) await req('DELETE', '/api/collections/users/records/' + P[n].id, { token: TS });
  }

  r = await goes(I1.token, { password: 'firstpassword' });
  expect('an instructor with a version keeps the account', r.status === 409 && r.json.reason === 'versions' && r.json.versions === 1 && await standing(I1.id), r.text);
  r = await req('DELETE', '/api/collections/versions/records/' + KV, { token: I1.token });
  r = await goes(I1.token, { password: 'firstpassword' });
  expect('and can delete it once the version is gone', r.status === 200 && !(await standing(I1.id)), r.text);
  // the ordinary limit is five a minute; four tries are spent
  const JD = await req('POST', '/api/collections/users/impersonate/' + J2ID, { token: TS, body: {} });
  await req('PATCH', '/api/collections/users/records/' + J2ID, { token: TS, body: { judge: false, password: 'judgepassword', passwordConfirm: 'judgepassword' } });
  const JT = await req('POST', '/api/collections/users/impersonate/' + J2ID, { token: TS, body: {} });
  r = await goes(JT.json.token, { password: 'judgepassword' });
  const evs = await req('GET', '/api/collections/dace_events/records?perPage=1&filter=' + encodeURIComponent("user='" + J2ID + "'"), { token: TS });
  expect('an account with DACE judgements is left to the administrator', JD.status === 200 && r.status === 409 && r.json.reason === 'judge' && evs.json.totalItems > 0, r.text);
  r = await goes(JT.json.token, { password: 'judgepassword' });
  expect('the tries at deleting are limited', r.status === 429, r.status);

  // S122 — the check deploy.sh ends with: an answer passes, silence is an error
  if (process.platform !== 'win32') {
    const health = (url) => { try { execFileSync('bash', [path.join(ROOT, 'deploy', 'health.sh'), url, '1'], { stdio: 'ignore' }); return 0; } catch (e) { return e.status; } };
    expect('deploy/health.sh passes a server that answers', health(B) === 0);
    expect('deploy/health.sh fails where nothing answers', health('http://127.0.0.1:1') === 1);
    expect('deploy/health.sh fails on a page that is no health answer', health(B + '/nowhere') === 1);
  }

  // S149 — deploy.sh puts up the commit it is given, and never an earlier one than the live
  if (process.platform !== 'win32') {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compose-deploy-')), bin = path.join(dir, 'bin'), up = path.join(dir, 'up'), srv = path.join(dir, 'srv');
    const git = (at, ...a) => execFileSync('git', ['-c', 'user.name=Suite', '-c', 'user.email=suite@compose.test', '-c', 'init.defaultBranch=main', ...a], { cwd: at, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    fs.mkdirSync(path.join(up, 'deploy'), { recursive: true }); fs.mkdirSync(path.join(up, 'server')); fs.mkdirSync(bin);
    git(up, 'init', '-q');
    // what the server would do for real is written down: `restarted` holds the version it restarted with
    fs.writeFileSync(path.join(up, 'deploy', 'health.sh'), 'test ! -e "' + path.join(dir, 'down') + '"\n');
    fs.writeFileSync(path.join(up, 'server', 'get-pocketbase.sh'), 'PB_VERSION="1.2.3"\nexit 0\n');
    for (const [name, does] of [['npm', 'exit 0'], ['node', 'exit 0'], ['sleep', 'exit 0'], ['sudo', 'cat version > "' + path.join(dir, 'restarted') + '"']]) fs.writeFileSync(path.join(bin, name), '#!/bin/bash\n' + does + '\n', { mode: 0o755 });
    const commit = (v) => { fs.writeFileSync(path.join(up, 'version'), v); git(up, 'add', '-A'); git(up, 'commit', '-q', '-m', v); return git(up, 'rev-parse', 'HEAD'); };
    const one = commit('one');
    git(dir, 'clone', '-q', up, srv);
    const deploy = (...a) => {
      fs.rmSync(path.join(dir, 'restarted'), { force: true });
      let out = '', code = 0;
      try { out = execFileSync('bash', [path.join(ROOT, 'deploy', 'deploy.sh'), ...a], { env: { ...process.env, COMPOSE_REPO: srv, PATH: bin + ':' + process.env.PATH }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { code = e.status; out = String(e.stdout); }
      const m = /^COMPOSE-LIVE (\w+)$/m.exec(out), at = path.join(dir, 'restarted');
      return { code, live: m && m[1], with: fs.existsSync(at) ? fs.readFileSync(at, 'utf8') : '' };
    };
    const is = (what, got, code, live, w) => expect(what, got.code === code && got.live === live && got.with === w, JSON.stringify(got));
    const two = commit('two'), three = commit('three');
    is('deploy.sh puts up the commit it is given, though main has moved on', deploy(two), 0, two, 'two');
    is('then the next', deploy(three), 0, three, 'three');
    is('never an earlier one over it', deploy(two), 0, three, '');
    is('the same one again, as after a run that was started anew', deploy(three), 0, three, 'three');
    const four = commit('four');
    fs.writeFileSync(path.join(dir, 'down'), '');
    is('a server that does not come back is an error', deploy(four), 1, null, 'four');
    fs.rmSync(path.join(dir, 'down'));
    is('and that one can be tried again', deploy(four), 0, four, 'four');
    const five = commit('five');
    is('by hand, with no commit, the newest on main', deploy(), 0, five, 'five');
    // S219 — going back by hand, when what is live is broken
    is('--back puts an earlier one up over a later', deploy('--back', three), 0, three, 'three');
    is('and the newest goes up again after it', deploy(five), 0, five, 'five');
    is('--back without a commit changes nothing', deploy('--back'), 1, null, '');
    git(up, 'checkout', '-q', '-b', 'aside', one);
    const aside = commit('aside');
    git(srv, 'fetch', '-q', 'origin', 'aside');
    is('a commit that is not on main is refused', deploy(aside), 1, null, '');
    is('and so is one that does not exist', deploy('0'.repeat(40)), 1, null, '');
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // S152 — sign-ins are counted for each visitor's address, as Caddy passes
  // it on, and apart from the session check a signed-in page makes. Each
  // check below is made from an address of its own.
  {
    const from = (ip, p, body, token) => fetch(B + p, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', 'X-Forwarded-For': ip }, token ? { Authorization: token } : {}), body: JSON.stringify(body || {}) }).then((x) => x.status);
    const many = async (n, ip, p, body, token) => { const out = []; for (let i = 0; i < n; i++) out.push(await from(ip, p, body, token)); return out; };
    r = await req('GET', '/api/settings', { token: TS });
    const lim = {}; for (const x of (r.json && r.json.rateLimits.rules) || []) lim[x.label] = x.maxRequests;
    expect('sign-ins and session checks have budgets of their own', lim['users:authWithPassword'] === 40 && lim['users:authRefresh'] === 120 && lim['*:auth'] === 8, JSON.stringify(lim));
    expect('a class makes its accounts together, and an instructor\'s stays at 5', lim['POST /api/compose/register'] === 5 && lim['POST /api/compose/register-student'] === 40 && lim['POST /api/compose/redeem'] === 40, JSON.stringify(lim));
    expect('the visitor\'s address is read from Caddy\'s header, last entry', r.json && r.json.trustedProxy.headers.join() === 'X-Forwarded-For' && r.json.trustedProxy.useLeftmostIP === false, JSON.stringify(r.json && r.json.trustedProxy));
    const wrong = { identity: 'nobody@suite.org', password: 'not-the-password' };
    let got = await many(43, '10.48.0.1', '/api/collections/users/auth-with-password', wrong);
    expect('40 sign-ins a minute from one address, then 429', got.slice(0, 40).every((c) => c === 400) && got.slice(40).every((c) => c === 429), got.join(' '));
    got = await many(2, '10.48.0.2', '/api/collections/users/auth-with-password', wrong);
    expect('another address is not held up by the first', got.every((c) => c === 400), got.join(' '));
    got = await many(2, '203.0.113.9, 10.48.0.1', '/api/collections/users/auth-with-password', wrong);
    expect('an address a visitor writes in front of the header does not count', got.every((c) => c === 429), got.join(' '));
    // S223
    got = await Promise.all(Array.from({ length: 43 }, (_, i) => from('10.48.0.4', '/api/compose/register-student', { email: 'class' + i + '@suite.org', password: 'classpassword1' })));
    expect('40 students of a class make accounts at the same moment, and more wait', got.filter((c) => c === 200).length === 40 && got.filter((c) => c === 429).length === 3, got.join(' '));
    got = await many(42, '10.48.0.5', '/api/collections/versions/records', { title: 'x', bundle: {} }, TA);
    expect('40 versions in ten minutes from one address, then 429', got.slice(0, 40).every((c) => c === 400) && got.slice(40).every((c) => c === 429), got.join(' '));
    got = await many(12, '10.48.0.1', '/api/collections/users/auth-refresh', null, 'not-a-token');
    expect('session checks are not held up by the sign-ins', got.every((c) => c === 401), got.join(' '));
    got = await many(10, '10.48.0.3', '/api/collections/_superusers/auth-with-password', wrong);
    expect('the administrator\'s sign-in keeps the 8 a minute', got.slice(0, 8).every((c) => c === 400) && got.slice(8).every((c) => c === 429), got.join(' '));
  }

  // W6 — rate limiting LAST (burns the register budget on purpose)
  const codes = [];
  for (let i = 0; i < 7; i++) {
    const rr = await req('POST', '/api/compose/register', { body: { email: `rl${i}@suite.org`, password: 'x', inviteCode: 'nope' } });
    codes.push(rr.status);
  }
  expect('rapid registrations hit the rate limit (429)', codes.includes(429), codes.join(' '));

  console.log(fail === 0
    ? `✓ server suite OK — ${pass} checks against the live PocketBase API`
    : `✗ server suite: ${fail} failed, ${pass} passed`);
  cleanup(fail === 0 ? 0 : 1);
}

main().catch((e) => { console.error('✗ server suite crashed:', e); cleanup(1); });
