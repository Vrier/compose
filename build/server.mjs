/* ===========================================================================
   COMPOSE — server build (S1/W1, extended S4/W4)

   Emits, via the same assembler the offline builds use:

   server/template.html        student app shell with the comment-token
                               placeholders __COMPOSE_IDENTITY__ and
                               __COMPOSE_LIBRARY__ (each wrapped in a JS
                               block comment in the emitted HTML)
   server/library.json         the built-in LC_FILES map (kept for tooling;
                               no server route reads it since S13.4/S40)
   server/pb_public/index.html the hosted root instance (full C&C companion)
   server/pb_public/dash/index.html
                               a stub: the old dashboard is My versions in the app (S192)

   Substitution notes for hooks: use split/join (never String.replace with a
   string 2nd arg — `$`-sequences in bundle JSON get mangled), and escape the
   payload with `</script` → `<\/script`.

   Usage: npm run build:server
   =========================================================================== */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';
import { buildParts, assemblePage, inlineLibraryJS, libraryMap, safe, IDENTITY_TOKEN, LIBRARY_TOKEN, ownFonts, lookHead } from './assemble.mjs';
import { CC_CHAPTERS, HK_CHAPTERS, APS_CHAPTERS, VFH_CHAPTERS, PAPERS_PREFIXES, RENAMED, curatedTable, HELD, isHeld, publishedText } from './curated-map.mjs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
const { COMPOSE_VERSION, COMPOSE_DATE } = createRequire(import.meta.url)('../compose/version.js');

const SRC = process.env.COMPOSE_SRC || 'compose';
const OUT = process.env.COMPOSE_SERVER_OUT || 'server';

export { IDENTITY_TOKEN, LIBRARY_TOKEN };

const parts = buildParts(SRC);

/* qrcode ships no prebuilt browser bundle — bundle it here at build time
   (no CDN, zero runtime deps; S5/W5). Exposes window.QRCode. */
const qrLib = esbuild.buildSync({
  entryPoints: ['node_modules/qrcode/lib/browser.js'],
  bundle: true, format: 'iife', globalName: 'QRCode',
  platform: 'browser', minify: true, write: false,
}).outputFiles[0].text;

/* ---- 1 · The student substitution template ----------------------------- */
const fonts = ownFonts();
const template = assemblePage(parts, {
  fonts: fonts.head,
  title: 'COMPOSE',
  identityJS: IDENTITY_TOKEN,
  libraryJS: LIBRARY_TOKEN, // truthy ⇒ the <script> block exists for substitution
});

/* (The /edit/:id instructor template was retired in S40 — hosted worksheets
   are edited in the in-app editor; edit.pb.js serves a "moved" page.) */

/* ---- 3 · The hosted root instance (full C&C companion) ----------------- */
// S13: the root is the bare starter — just the bundled "Getting Started"
// sample (injected client-side by exercise-files.js when preload==='none'),
// nothing preloaded, normal file loading. The full libraries live at the
// curated /cc, /hk and /papers entry points below.
/* S15: shared head metadata for hosted pages — description, canonical,
   OpenGraph, favicon. The TEMPLATE deliberately gets none of this
   (/v/:slug pages must not carry a wrong canonical). */
const metaFor = (title, desc, urlPath) => [
  '<meta name="description" content="' + desc + '" />',
  '<link rel="canonical" href="https://compose.tstephen.com' + urlPath + '" />',
  '<link rel="icon" href="/icon.svg" type="image/svg+xml" />',
  '<meta property="og:site_name" content="COMPOSE" />',
  '<meta property="og:type" content="website" />',
  '<meta property="og:title" content="' + title + '" />',
  '<meta property="og:description" content="' + desc + '" />',
  '<meta property="og:url" content="https://compose.tstephen.com' + urlPath + '" />',
  // S223: the picture beside a link; scripts/capture-preview.mjs makes it
  '<meta property="og:image" content="https://compose.tstephen.com/preview.png" />',
  '<meta property="og:image:width" content="1200" />',
  '<meta property="og:image:height" content="630" />',
  '<meta property="og:image:alt" content="The name COMPOSE beside a finished derivation, a tree with a meaning at each node" />',
  '<meta name="twitter:card" content="summary_large_image" />',
].join('\n');

const rootIdentityJS =
  'window.COMPOSE_BUILD = ' + JSON.stringify({
    id: 'hosted-root', role: 'student', preload: 'none', sample: true,
    label: 'COMPOSE', version: COMPOSE_VERSION, date: COMPOSE_DATE,
  }) + ';\n' +
  'window.COMPOSE_CONFIG = ' + JSON.stringify({ role: 'student', assignment: null }) + ';';

// N2 (S30): site pages vendor the QR lib so the in-app "My versions" Share
// modal can render codes (window.QRCode). /v/ pages don't get it.
const rootPage = assemblePage(parts, {
  fonts: fonts.head,
  title: 'COMPOSE',
  identityJS: rootIdentityJS,
  libraryJS: '',
  extraHeadJS: qrLib,
  headMeta: metaFor('COMPOSE: compositional semantics practice',
    'Practise compositional formal semantics in the browser: build derivations tree by tree with Function Application, Predicate Modification, type-shifting and more. Free, no login.', '/'),
});

/* ---- 3a · Redirect stubs (S44) -------------------------------------------
   The curated library and the editor sandbox live IN the root app now. The
   old entry points (/cc, /hk, /papers, 22 chapter pages, /editor) become
   tiny redirect stubs — same pattern as the S40 /edit "moved" page — so
   every old link, bookmark and printed QR still lands on the content, in
   the app, with no account. The <!--compose-stub--> marker lets
   scripts/check-links.mjs exclude stubs from the sitemap two-way check. */
const stubPage = (title, dest) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="robots" content="noindex" />
<meta http-equiv="refresh" content="0; url=${dest}" />
<title>${title} · COMPOSE</title>
<script>location.replace(${JSON.stringify(dest)});</script>
</head>
<body>
<!--compose-stub-->
<p>This page moved into the app. <a href="${dest}">Continue to COMPOSE</a>.</p>
</body>
</html>
`;
const sandboxPage = stubPage('Editor sandbox', '/?editor=1');
// S121: a short address for the feedback form, for print and for the page footers
const feedbackPage = stubPage('Send feedback', '/?feedback=1');
// S192: the instructor dashboard. All it did is on My versions in the app.
const dashPage = stubPage('My versions', '/?versions=1');

/* ---- 3b · Curated library entry points (S13) ----------------------------
   Stable, linkable, static pages: whole textbook bundles and per-chapter
   pages, each family sharing ONE progress island so /cc and /cc/ch7 keep
   the same ticks. Generated from the table below — adding an entry point
   is one line. */
const LIB = libraryMap(SRC);
const pick = (prefixes) => {
  const ks = Object.keys(LIB).filter((k) => prefixes.some((p) => k === p || k.startsWith(p + '.') || k.startsWith(p + '-')));
  return ks.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
};

/* S43: the chapter tables + CURATED table live in build/curated-map.mjs,
   shared with scripts/gen-curated-codes.mjs (unlock-code registry) and
   test/server.mjs. S44: each curated path now yields a redirect stub into
   the app at /?code=<its fixed unlock code>. */
const CURATED = curatedTable(Object.keys(LIB)).filter((e) => !isHeld(e.path));
const CODE_BY_KEY = {};
try {
  for (const e of JSON.parse(fs.readFileSync(path.join(SRC, 'curated-codes.json'), 'utf8')).entries || []) CODE_BY_KEY[e.key] = e.code;
} catch (e) {}

function curatedPage(entry) {
  const code = CODE_BY_KEY[entry.path];
  if (!code) throw new Error('no curated code for ' + entry.path + ' — run scripts/gen-curated-codes.mjs');
  return stubPage(entry.title, '/?code=' + code);
}



/* ---- 4b · About / citation page (static) ------------------------------- */
const aboutPage = `<!DOCTYPE html>
<html lang="en" data-theme="parchment">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>About COMPOSE</title>
${lookHead}
${metaFor('About COMPOSE', 'What COMPOSE is, how to cite it, and the full library of hosted formal-semantics problem sets.', '/about/')}
${fonts.head}
<style>
${safe(parts.css)}
/* doc pages are normal scrolling documents — undo the app's fixed-viewport
   body (themes.css sets html,body{height:100%} + body{overflow:hidden},
   which made long doc pages unscrollable — S17.2) */
html, body { height: auto !important; overflow: auto !important; }
.about-wrap { position: relative; z-index: 1; max-width: 680px; margin: 0 auto; padding: 40px 22px 60px; line-height: 1.65; }
.about-wrap h1 { font-size: 32px; letter-spacing: .03em; margin-bottom: 4px; }
.about-sub { color: var(--ink-soft); margin-bottom: 28px; }
.about-wrap h2 { font-size: 19px; margin: 30px 0 8px; }
.about-wrap p, .about-wrap li { font-size: 15.5px; color: var(--ink); }
.about-cite { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; font-family: 'IBM Plex Mono', monospace; font-size: 12.5px; white-space: pre-wrap; margin: 10px 0; }
.about-foot { margin-top: 40px; font-size: 12.5px; color: var(--ink-soft); }
/* S81: was a hard-coded #b5532f at 4.41:1 on the page ground. */
.about-wrap a { color: var(--accent-ink); }
</style>
</head>
<body>
<div class="app-grain"></div>
<main class="about-wrap">
<h1>COMPOSE</h1>
<div class="about-sub">COmpositional Meaning Practice · Online Semantics Engine · version ${COMPOSE_VERSION}</div>
<p>COMPOSE is a browser-based companion for learning compositional formal
semantics in the Heim &amp; Kratzer / Coppock &amp; Champollion tradition. Students
compose a sentence's meaning bottom-up over a syntactic tree, choosing
composition rules at each node; denotations are genuine typed λ-terms, so
answers are graded by <em>meaning</em> (α/β/η-equivalence), not surface form.
The Altshuler, Parsons &amp; Schwarzschild worksheets keep that book's own
system: rules of translation into its symbolic logic, graded the same way.</p>
<h2>How to cite</h2>
<p>If COMPOSE plays a role in your teaching or research, please cite it:</p>
<div class="about-cite">Stephen, Thomas (${COMPOSE_DATE}). COMPOSE: Compositional Meaning Practice, an online semantics engine (version ${COMPOSE_VERSION}). https://compose.tstephen.com</div>
<div class="about-cite">@misc{stephen${COMPOSE_DATE}compose,
  author = {Stephen, Thomas},
  title  = {{COMPOSE}: Compositional Meaning Practice, an online semantics engine},
  year   = {${COMPOSE_DATE}},
  note   = {Version ${COMPOSE_VERSION}},
  url    = {https://compose.tstephen.com}
}</div>
<h2>The library</h2>
<p>Everything lives in one app at <a href="/">compose.tstephen.com</a>. The
starter page opens with a sample worksheet; the built-in library loads on
demand through fixed six-character <b>unlock codes</b>. Enter one in the app
(<b>Unlock with a code</b>), or open its <code>/?code=…</code> link or QR, and
the collection joins your sidebar. A single worksheet can also be found by
searching for its title, chapter or book in the app. No account needed:</p>
<ul>
<li><a href="/?code=${CODE_BY_KEY.cc}">Coppock &amp; Champollion companion</a> (§6–§13, all worksheets), code <code>${CODE_BY_KEY.cc}</code></li>
<li><a href="/?code=${CODE_BY_KEY.hk}">Heim &amp; Kratzer companion</a>, code <code>${CODE_BY_KEY.hk}</code></li>
<li><a href="/?code=${CODE_BY_KEY.aps}">Altshuler, Parsons &amp; Schwarzschild companion</a> (chapters 3–5), code <code>${CODE_BY_KEY.aps}</code></li>
<!--if:vfh--><li><a href="/?code=${CODE_BY_KEY.vfh}">von Fintel &amp; Heim companion</a> (<em>Intensional Semantics</em>, chapters 1–6 and 8), code <code>${CODE_BY_KEY.vfh}</code></li><!--end:vfh-->
<li><a href="/?code=${CODE_BY_KEY.papers}">Classic papers</a> (Partee 1986, Partee &amp; Rooth 1983, Montague's PTQ, Davidson 1967, Stalnaker 1975, Carlson 1977, Karttunen 1977, Barwise &amp; Cooper 1981, Kratzer 1981, Link 1983, Bach 1986, Krifka 1989 and 1998), code <code>${CODE_BY_KEY.papers}</code></li>
<li><a href="/editor/">/editor</a>: the worksheet editor: write and export .compose.json worksheets without an account. Signed-in instructors also find it under <b>For instructors</b>, with the pages for hosting worksheets for a class; see the <a href="/guide/">guide</a></li>
<li><a href="/files/">/files</a>: download every worksheet and bundle as .compose.json, plus the full site map</li>
<li><a href="/guide/">/guide</a>: the instructor guide: what students see, authoring, sharing codes, and hosting your own course (per-chapter codes are listed there)</li>
<li><a href="/help/">/help</a>: student help: rules, symbols, grading, and worked derivation guides</li>
</ul>
<p>Older links (<code>/cc</code>, <code>/hk</code>, <code>/papers</code>, the
chapter pages, <code>/editor</code>) still work: they forward into the app,
unlocking the right content as they land. <code>/aps</code><!--if:vfh-->, <code>/vfh</code><!--end:vfh--> and
<!--if:vfh-->their<!--end:vfh--><!--unless:vfh-->its<!--end:vfh--> chapter pages forward the same way.</p>
<h2 id="accounts">Accounts</h2>
<p>Everything above works without an account, the library's own
unlock codes included: every built-in worksheet, chapter and collection has a fixed
six-character code (shown on its page in the app) that adds it to the
sidebar of whoever enters it, account or not. An optional account (created from
the app's sign-in page) stores: your email address, a password hash, your
exercise progress and, for class codes you redeem, which versions you are
enrolled in. Instructor accounts additionally own the versions they host. The
server sends no email of any kind: there is no address verification, and a
forgotten password is reset by the administrator.</p>
<p>Signed in, you can change your password and delete your account from the
account menu. Deleting it removes the address, the password hash, the progress
and the enrolments from the server at once, and from its nightly backups within
two weeks. An instructor deletes the hosted versions first, since their students
lose the class with them. An account that is also used for
<a href="https://dace.tstephen.com/">DACE</a> is deleted on request. An account
that has not been used for three years, and hosts no version, is deleted.</p>
<p>The <a href="/privacy/">privacy page</a> says all of this in full: who is
responsible, what is kept, why, for how long, and what you can ask for.</p>
<p>The server keeps a log of the requests it answers, for about five days: the
time, the address of the page, the browser, the account if there is one, and
the network address the request came from. It is used to find faults and abuse.
There are no analytics and no advertising. The app loads its fonts and
everything else from this server.</p>
<p>The same server keeps the games that players of
<a href="https://www.tstephen.com/whos-on-my-head/">Who's on my head?</a>
choose to share. They have nothing to do with COMPOSE or its accounts, and that
page says what is kept.</p>
<h2 id="feedback">Feedback</h2>
<p>Anyone can <a href="/feedback/">send feedback</a>: a problem, a feature
request or a question, with no account. The form is also under <b>Help</b> in the
app and, on a phone, in the <b>Menu</b>. The server keeps your message, your email
address if you give one, and the details the form lists (the worksheet and exercise
open, the version, the layout and your browser), which you can leave out. Only Thomas
Stephen reads them, and keeps a note of what is to be done. A message is deleted a
year after it has been dealt with. Problems can also be reported on
<a href="https://github.com/Vrier/compose/issues">GitHub</a>.</p>
<h2>Credits and lineage</h2>
<p>The bundled worksheet library tracks Elizabeth Coppock &amp; Lucas
Champollion's <em>Invitation to Formal Semantics</em> (§6–§13), Irene Heim &amp;
Angelika Kratzer's <em>Semantics in Generative Grammar</em><!--if:vfh-->,<!--end:vfh--><!--unless:vfh--> and<!--end:vfh--> chapters 3–5 of
Daniel Altshuler, Terence Parsons &amp; Roger Schwarzschild's <em>A Course in
Semantics</em> (2019)<!--if:vfh--> and Kai von Fintel &amp; Irene Heim's lecture notes
<a href="https://github.com/fintelkai/fintel-heim-intensional-notes"><em>Intensional
Semantics</em></a> (MIT, 1997–2023)<!--end:vfh-->, plus a classic-papers shelf: Partee (1986), Partee &amp; Rooth (1983), Montague's PTQ (1973), Davidson
(1967), Stalnaker (1975), Carlson (1977), Karttunen (1977), Barwise &amp;
Cooper (1981), Kratzer (1981), Link (1983), Bach (1986) and Krifka (1989, 1998). The textbook
companions follow the books in their own words and quote them briefly, with
section references. The exercises are marked with the sections they practise.
<!--if:vfh-->The von Fintel &amp; Heim worksheets take their structures, lexical entries and
rules from the notes, with sentences and instructions of their own.
<!--end:vfh-->Paper companions quote sparingly and with attribution: their notes contain only
short attributed quotes (from the papers or published presentations of them),
the papers' own numbered definitions, and explicitly flagged notes on how this
implementation renders them.</p>
<p id="unofficial"><b>The companions are unofficial.</b> The worksheets and notes on these
textbooks and papers are COMPOSE's own. The authors and publishers of the books and
papers have not endorsed them, and any mistake in them is COMPOSE's.</p>
<p>COMPOSE is inspired by the <a href="http://lambdacalculator.com/">Lambda
Calculator</a> (Champollion, Tauberer &amp; Romero), the classic teaching tool of
this tradition.</p>
<h2>Source</h2>
<p>COMPOSE is open source: <a href="https://github.com/Vrier/compose">github.com/Vrier/compose</a> (MIT).
It runs on <a href="https://pocketbase.io">PocketBase</a> behind
<a href="https://caddyserver.com">Caddy</a>. Its navigation icons are from
<a href="https://feathericons.com">Feather</a> (MIT, © Cole Bemis), and its fonts are
IBM Plex Mono (<a href="/fonts/ibm-plex-mono-LICENSE.txt">licence</a>) and
Spectral (<a href="/fonts/spectral-LICENSE.txt">licence</a>).</p>
<div class="about-foot">© ${COMPOSE_DATE} Thomas Stephen · <a href="/">Open the app</a> · <a href="/feedback/">Send feedback</a> · <a href="/?versions=1">My versions (instructors)</a> · <a href="/privacy/">Privacy</a></div>
</main>
</body>
</html>`;

/* ---- 4c · PWA: service worker, manifest, icon (S11/W16) ---------------- */
// Cache name carries the version: every deploy activates a fresh cache and
// deletes the old ones. Strategy is NETWORK-FIRST with cache fallback for
// student-facing pages only — live edits always propagate when online;
// previously visited versions keep working offline. /dash, /edit, /_ and
// /api are NEVER touched by the worker.
const swJs = `/* COMPOSE service worker — generated by build/server.mjs (v${COMPOSE_VERSION}) */
const CACHE = 'compose-v${COMPOSE_VERSION}';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// S219: a copy is kept once the whole of it is here. Put in as it arrives, one cut
// off half way took the copy from before with it.
const keep = (e, cache, res) => e.waitUntil(res.arrayBuffer()
  .then((body) => cache.put(e.request, new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers })))
  .catch(() => {}));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  if (p.startsWith('/dash') || p.startsWith('/edit') || p.startsWith('/_') || p.startsWith('/api')) return;
  // S124: a font file never changes under its name
  if (p.startsWith('/fonts/')) {
    e.respondWith(caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(e.request, { ignoreVary: true }); // S205: kept by a fetch, asked for by a stylesheet
      if (hit) return hit;
      const net = await fetch(e.request);
      if (net && net.ok) keep(e, cache, net.clone());
      return net;
    }));
    return;
  }
  const cacheable = p === '/' || p === '/index.html' || p.startsWith('/v/') || p.startsWith('/about') || p.startsWith('/files/worksheets/') || p === '/manifest.json' || p === '/icon.svg';
  if (!cacheable) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      // S219: asked of the server each time. The pages carry no word on how long they
      // hold, so a browser would answer from its own store for a tenth of their age,
      // and a visitor would have the app from before a release for hours or days.
      const net = await fetch(e.request, { cache: 'no-cache' });
      if (net && net.ok) keep(e, cache, net.clone());
      // S220: while the server restarts, Caddy answers for it that it is away, and the copy serves
      return (net.status >= 502 && net.status <= 504 && await cache.match(e.request, { ignoreVary: true })) || net;
    } catch (err) {
      const hit = await cache.match(e.request, { ignoreSearch: false, ignoreVary: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
`;

const manifestJson = JSON.stringify({
  name: 'COMPOSE: Compositional Meaning Practice',
  short_name: 'COMPOSE',
  description: 'Compose sentence meanings bottom-up over syntactic trees. Typed λ-calculus, graded by meaning.',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  background_color: '#efe7d6',
  theme_color: '#efe7d6',
  icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
}, null, 2);

const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="18" fill="#efe7d6"/>
  <text x="50" y="68" font-family="Georgia, serif" font-size="56" fill="#b5532f" text-anchor="middle">&#955;</text>
</svg>`;

/* ---- 5 · Write ---------------------------------------------------------- */
fs.mkdirSync(path.join(OUT, 'pb_public', 'dash'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'pb_public', 'about'), { recursive: true });
/* S208: what a page may load. Its own scripts are admitted by their hashes, so that
   one put into the page by other means does not run; the two that the server fills
   (template.html) carry the number it makes for each page. Everything else comes from
   this site. Styles stand in the elements, so they are allowed as they are. It is a
   meta element and no header, since the hashes are the page's own and /_/ is
   PocketBase's. X-Frame-Options is Caddy's (deploy/Caddyfile). */
const NONCE = '__COMPOSE_NONCE__';
const policed = (html) => {
  const hashes = new Set();
  let filled = false;
  html = html.replace(/<script>([\s\S]*?)<\/script>/g, (all, js) => {
    if (/\/\*__COMPOSE_(IDENTITY|LIBRARY)__\*\//.test(js)) { filled = true; return '<script nonce="' + NONCE + '">' + js + '</script>'; }
    hashes.add("'sha256-" + createHash('sha256').update(js.replace(/\r\n?/g, '\n')).digest('base64') + "'");
    return all;
  });
  const scripts = [...hashes, ...(filled ? ["'nonce-" + NONCE + "'"] : [])].join(' ') || "'none'";
  const policy = "default-src 'self'; script-src " + scripts + "; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; "
    + "worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'";
  const charset = html.match(/<meta charset="[^"]*"\s*\/?>/i);
  if (!charset) throw new Error('a page with no charset');
  return html.replace(charset[0], () => charset[0] + '\n<meta http-equiv="Content-Security-Policy" content="' + policy + '" />\n<meta name="referrer" content="strict-origin-when-cross-origin" />');
};
const write = (rel, html) => {
  if (rel.endsWith('.html')) html = policed(publishedText(html)); // S175, S208
  fs.mkdirSync(path.dirname(path.join(OUT, rel)), { recursive: true });
  fs.writeFileSync(path.join(OUT, rel), html);
  console.log('  ' + rel.padEnd(32) + ' ' + (Buffer.byteLength(html) / 1024).toFixed(0) + ' KB');
};
/* Engine files for the validation hook (goja runs them via the W13 module
   footers). Generated copies — gitignored; source of truth stays compose/. */
fs.mkdirSync(path.join(OUT, 'pb_hooks', 'vendor'), { recursive: true });
for (const f of ['version.js', 'engine.js', 'lcformat.js', 'ticks.js']) {
  fs.copyFileSync(path.join(SRC, f), path.join(OUT, 'pb_hooks', 'vendor', f));
  console.log('  ' + ('pb_hooks/vendor/' + f).padEnd(32) + ' (vendored for the hooks)');
}
/* ---- 4c · /files — downloads + human site map (S14.1) ------------------- */
const wsMeta = (key) => {
  try {
    const obj = JSON.parse(LIB[key].text);
    const n = (obj.exercises || []).reduce((a, g) => a + ((g.derivations || g.items || g.trees || []).length), 0);
    return { title: obj.title || LIB[key].title, n };
  } catch (e) { return { title: LIB[key].title, n: '?' }; }
};
const filesRows = (keys) => keys.map((k) => {
  const m = wsMeta(k);
  return '<tr><td><a href="/files/worksheets/' + k + '.compose.json" download>' + k + '.compose.json</a></td><td>' + safe(m.title) + '</td><td class="fnum">' + m.n + '</td></tr>';
}).join('\n');
const filesSection = (label, keys) =>
  '<h3>' + label + '</h3>\n<table class="files-table"><thead><tr><th>File</th><th>Worksheet</th><th class="fnum">Derivations</th></tr></thead><tbody>' + filesRows(keys) + '</tbody></table>';

const ALL_KEYS = Object.keys(LIB).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
const CC_KEYS = pick(CC_CHAPTERS.map(([p2]) => p2));
const HK_KEYS = pick(HK_CHAPTERS.map(([p2]) => p2));
const APS_KEYS = pick(APS_CHAPTERS.map(([p2]) => p2));
const VFH_KEYS = pick(VFH_CHAPTERS.map(([p2]) => p2));
const PAPER_KEYS = pick(PAPERS_PREFIXES);
const OTHER_KEYS = ALL_KEYS.filter((k) => !CC_KEYS.includes(k) && !HK_KEYS.includes(k) && !APS_KEYS.includes(k) && !VFH_KEYS.includes(k) && !PAPER_KEYS.includes(k));

const filesPage = `<!DOCTYPE html>
<html lang="en" data-theme="parchment">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${metaFor('Files &amp; site map · COMPOSE', 'Download COMPOSE worksheets and textbook bundles (.compose.json), and find every page on the site.', '/files/')}
<title>Files &amp; site map · COMPOSE</title>
${lookHead}
${fonts.head}
<style>
${safe(parts.css)}
/* doc pages are normal scrolling documents — undo the app's fixed-viewport
   body (themes.css sets html,body{height:100%} + body{overflow:hidden},
   which made long doc pages unscrollable — S17.2) */
html, body { height: auto !important; overflow: auto !important; }
.about-wrap { max-width: 760px; margin: 0 auto; padding: 40px 22px 60px; line-height: 1.65; }
.about-wrap h1 { font-size: 32px; letter-spacing: .03em; margin-bottom: 4px; }
.about-sub { color: var(--ink-soft); margin-bottom: 28px; }
.about-wrap h2 { font-size: 19px; margin: 30px 0 8px; }
.about-wrap h3 { font-size: 16px; margin: 22px 0 6px; }
.about-wrap p, .about-wrap li, .about-wrap td, .about-wrap th { font-size: 14.5px; color: var(--ink); }
/* S81: was a hard-coded #b5532f at 4.41:1 on the page ground. */
.about-wrap a { color: var(--accent-ink); }
.files-table { width: 100%; border-collapse: collapse; margin: 6px 0 14px; }
.files-table th, .files-table td { text-align: left; padding: 5px 10px 5px 0; border-bottom: 1px solid var(--line); }
.files-table th { font-size: 12px; text-transform: uppercase; letter-spacing: .05em; color: var(--ink-soft); }
.files-table .fnum { text-align: right; padding-right: 0; }
.about-foot { margin-top: 40px; font-size: 12.5px; color: var(--ink-soft); }
</style>
</head>
<body>
<main class="about-wrap">
<h1>Files &amp; site map</h1>
<p class="about-sub">Everything COMPOSE publishes, in one place.</p>

<h2>Worksheet files</h2>
<p>Every built-in worksheet is a plain <code>.compose.json</code> file, a
self-contained problem set (domain, lexicon, rules, trees, targets, and the
reading notes). These same files are what <a href="/">the app</a> loads when
you unlock a collection with a code. Load one by hand on the starter page,
adapt it in the <a href="/editor/">worksheet editor</a> (no account needed), or
use it as the template for your own set. The format is documented in
<a href="https://github.com/Vrier/compose/blob/main/compose/FORMAT.md">FORMAT.md</a>.</p>

<p>The worksheets on textbooks and papers are unofficial companions. The authors and
publishers have not endorsed them (<a href="/about/#unofficial">more</a>).</p>

<h3>Whole-book bundles</h3>
<table class="files-table"><thead><tr><th>File</th><th>Contents</th></tr></thead><tbody>
<tr><td><a href="/files/coppock-champollion.compose-bundle.json" download>coppock-champollion.compose-bundle.json</a></td><td>All Coppock &amp; Champollion worksheets (§6–§13) in one bundle</td></tr>
<tr><td><a href="/files/heim-kratzer.compose-bundle.json" download>heim-kratzer.compose-bundle.json</a></td><td>All Heim &amp; Kratzer worksheets in one bundle</td></tr>
<tr><td><a href="/files/altshuler-parsons-schwarzschild.compose-bundle.json" download>altshuler-parsons-schwarzschild.compose-bundle.json</a></td><td>All Altshuler, Parsons &amp; Schwarzschild worksheets (chapters 3–5) in one bundle</td></tr>
<!--if:vfh--><tr><td><a href="/files/von-fintel-heim.compose-bundle.json" download>von-fintel-heim.compose-bundle.json</a></td><td>All von Fintel &amp; Heim worksheets (chapters 1–6 and 8) in one bundle</td></tr>
<!--end:vfh--></tbody></table>

${filesSection('Coppock &amp; Champollion, <em>Invitation to Formal Semantics</em>', CC_KEYS)}
${filesSection('Heim &amp; Kratzer, <em>Semantics in Generative Grammar</em>', HK_KEYS)}
${filesSection('Altshuler, Parsons &amp; Schwarzschild, <em>A Course in Semantics</em>', APS_KEYS)}
<!--if:vfh-->${filesSection('von Fintel &amp; Heim, <em>Intensional Semantics</em>', VFH_KEYS)}<!--end:vfh-->
${filesSection('Classic papers', PAPER_KEYS)}
${OTHER_KEYS.length ? filesSection('Other worksheets', OTHER_KEYS) : ''}

<h2>Site map</h2>
<ul>
<li><a href="/">/</a>: the app: sample worksheet, unlock codes, the whole library on demand</li>
<li><a href="/?code=${CODE_BY_KEY.cc}">Coppock &amp; Champollion in the app</a> (code <code>${CODE_BY_KEY.cc}</code>) · <a href="/?code=${CODE_BY_KEY.hk}">Heim &amp; Kratzer</a> (code <code>${CODE_BY_KEY.hk}</code>) · <a href="/?code=${CODE_BY_KEY.aps}">Altshuler, Parsons &amp; Schwarzschild</a> (code <code>${CODE_BY_KEY.aps}</code>)<!--if:vfh--> · <a href="/?code=${CODE_BY_KEY.vfh}">von Fintel &amp; Heim</a> (code <code>${CODE_BY_KEY.vfh}</code>)<!--end:vfh--> · <a href="/?code=${CODE_BY_KEY.papers}">Classic papers</a> (code <code>${CODE_BY_KEY.papers}</code>)</li>
<li><a href="/guide/">/guide</a>: instructor guide with screenshots: navigation, authoring, sharing codes, hosting</li>
<li><a href="/help/">/help</a>: student reference: rules, symbols, grading · <a href="/help/guides/">/help/guides</a>: worked walkthroughs</li>
<li><a href="/about/">/about</a>: citation, credits, and how COMPOSE works</li>
<li><a href="/feedback/">/feedback</a>: send a problem, a feature request or a question</li>
<li><a href="/privacy/">/privacy</a>: what is kept about you, why and for how long</li>
<li><a href="/files/">/files</a>: this page</li>
</ul>
<p>Old bookmarks to /cc, /hk, /papers, their chapter pages and /editor
redirect into the app and open the same content there, as do /aps<!--if:vfh-->, /vfh<!--end:vfh--> and
<!--if:vfh-->their<!--end:vfh--><!--unless:vfh-->its<!--end:vfh--> chapter pages.</p>

<p class="about-foot">COMPOSE v${COMPOSE_VERSION} · <a href="/about/">how to cite</a> ·
<a href="https://github.com/Vrier/compose">source on GitHub</a> ·
<a href="/privacy/">privacy</a></p>
</main>
</body>
</html>`;

/* ---- 4d · /guide — instructor guide with live screenshots (S17) -------- */
const inWords = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six'][n] || String(n);
const guideBody = fs.readFileSync(path.join('build', 'guide-body.html'), 'utf8')
  .split('<!--n:worksheets-->').join(String([CC_KEYS, HK_KEYS, APS_KEYS, PAPER_KEYS, isHeld('vfh') ? [] : VFH_KEYS].flat().length)) // S190: counted
  .split('<!--n:bundles-->').join(inWords(isHeld('vfh') ? 3 : 4));
// S142: the glossary of the help page is the definitions the cards give (compose/cards.js)
// S154: the cards' definitions and the one wording of each rule are read out of the
// app's own files, so that Help says what the app says
const wording = (() => {
  const ctx = { window: {} };
  for (const f of ['engine.js', 'lcformat.js', 'cards.js']) vm.runInNewContext(fs.readFileSync(path.join('compose', f), 'utf8'), ctx);
  return { C: ctx.window.ComposeCards, F: ctx.window.LCFormat };
})();
const escWords = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const linkedWords = (t) => wording.C.pieces(t).map((p) => (p.term ? '<a href="#g-' + p.term + '">' + escWords(p.text) + '</a>' : escWords(p.text))).join('');
function glossaryHTML() {
  const C = wording.C;
  const keys = Object.keys(C.TERMS).sort((a, b) => C.TERMS[a].title.localeCompare(C.TERMS[b].title));
  return '<h2 id="glossary">Glossary</h2>\n<p>The terms the cards in the tree define, in one place.</p>\n<dl class="glossary">\n'
    + keys.map((k) => '<dt id="g-' + k + '">' + escWords(C.TERMS[k].title) + '</dt>\n<dd>' + linkedWords(C.TERMS[k].text) + '</dd>').join('\n') + '\n</dl>';
}
// the rows of Help's table of rules, in the one wording
function rulesHTML() {
  const R = wording.F.RULE_SAYS;
  return ['fa', 'nn', 'pm', 'pa', 'ifa', ...(isHeld('vfh') ? [] : ['efa']), 'fc'].map((k) => '<tr><td><b>' + R[k].abbr + '</b>: ' + escWords(R[k].name) + '</td><td>' + linkedWords(wording.F.ruleSays(k)) + '</td></tr>').join('\n');
}
// S205: Help's table of type shifts, from the app's own list: a shift's description is
// its name and type, a colon, and what it does
function shiftsHTML() {
  return wording.F.SHIFTERS.map((s) => {
    const cut = s.desc.indexOf(': '), head = s.desc.slice(0, cut), at = head.search(/⟨|\be →/);
    if (cut < 0 || at < 0) throw new Error('Help: the description of the shift ' + s.key + ' is not in the form expected');
    return '<tr><td>' + escWords(s.name) + '</td><td>' + escWords(head.slice(at).replace(/ for any .*$/, '')) + '</td><td>' + escWords(s.desc.slice(cut + 2)) + '</td></tr>';
  }).join('\n');
}
const helpBody = fs.readFileSync(path.join('build', 'help-body.html'), 'utf8')
  .split('<!--glossary-->').join(glossaryHTML())
  .split('<!--rules-->').join(rulesHTML())
  .split('<!--shifts-->').join(shiftsHTML())
  .split('<!--rule-qr-->').join(linkedWords(wording.F.ruleSays('qr')));
const helpGuidesBody = fs.readFileSync(path.join('build', 'help-guides-body.html'), 'utf8');
// one wrapper for all long-form doc pages (guide + the /help pages, S23)
const docPage = (meta, body) => `<!DOCTYPE html>
<html lang="en" data-theme="parchment">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${metaFor(meta.title, meta.desc, meta.path)}
<title>${meta.title} · COMPOSE</title>
${lookHead}
${fonts.head}
<style>
${safe(parts.css)}
/* doc pages are normal scrolling documents — undo the app's fixed-viewport
   body (themes.css sets html,body{height:100%} + body{overflow:hidden},
   which made long doc pages unscrollable — S17.2) */
html, body { height: auto !important; overflow: auto !important; }
.about-wrap { max-width: 820px; margin: 0 auto; padding: 40px 22px 60px; line-height: 1.65; }
.about-wrap h1 { font-size: 32px; letter-spacing: .03em; margin-bottom: 4px; }
.about-sub { color: var(--ink-soft); margin-bottom: 20px; }
.about-wrap h2 { font-size: 20px; margin: 38px 0 10px; padding-top: 8px; border-top: 1px solid var(--line); }
.about-wrap p, .about-wrap td, .about-wrap th { font-size: 15px; color: var(--ink); }
/* S81: was a hard-coded #b5532f at 4.41:1 on the page ground. */
.about-wrap a { color: var(--accent-ink); }
html { scroll-behavior: smooth; }
.guide-wrap { max-width: 1080px; }
.guide-wrap h2 { scroll-margin-top: 24px; }
.guide-wrap h3 { font-size: 16.5px; margin: 26px 0 8px; }
.guide-layout { display: grid; grid-template-columns: 190px minmax(0, 1fr); gap: 34px; align-items: start; }
.guide-side { position: sticky; top: 18px; }
.guide-toc { display: flex; flex-direction: column; gap: 7px; font-size: 13.5px; line-height: 1.35; border-left: 2px solid var(--line); padding-left: 14px; }
.guide-toc-head { font-size: 11px; text-transform: uppercase; letter-spacing: .07em; color: var(--ink-soft); margin-bottom: 2px; }
.guide-toc a { text-decoration: none; }
.guide-toc a:hover { text-decoration: underline; }
.guide-toc .guide-top { margin-top: 10px; color: var(--ink-soft); }
@media (max-width: 860px) {
  .guide-layout { display: block; }
  .guide-side { position: static; margin-bottom: 18px; }
  .guide-toc { flex-direction: row; flex-wrap: wrap; gap: 6px 14px; border-left: 0; padding-left: 0; }
  .guide-toc .guide-top { display: none; }
}
.files-table { width: 100%; border-collapse: collapse; margin: 6px 0 14px; }
.files-table th, .files-table td { text-align: left; padding: 6px 12px 6px 0; border-bottom: 1px solid var(--line); vertical-align: top; }
.files-table th { font-size: 12px; text-transform: uppercase; letter-spacing: .05em; color: var(--ink-soft); }
.to-confirm { background: #ffe58a; color: #3a2a00; padding: 0 3px; border-radius: 3px; }
.guide-fig { margin: 18px 0 26px; }
.guide-fig img, .guide-fig video { width: 100%; border: 1px solid var(--line); border-radius: 8px; box-shadow: 0 2px 10px rgba(60,40,20,.07); }
.guide-fig figcaption { font-size: 13px; color: var(--ink-soft); margin-top: 8px; line-height: 1.5; }
.guide-fig-narrow { max-width: 340px; }
.guide-fig-mid { max-width: 560px; }
.guide-pre { background: var(--panel, rgba(0,0,0,.03)); border: 1px solid var(--line); border-radius: 8px; padding: 10px 14px; font-size: 13px; line-height: 1.55; overflow-x: auto; }
.about-foot { margin-top: 40px; font-size: 12.5px; color: var(--ink-soft); }
</style>
</head>
<body>
${body}
</body>
</html>`;
const guidePage = docPage({ title: 'Instructor guide', path: '/guide/',
  desc: 'Instructor guide to COMPOSE: what students see, authoring worksheets, and hosting your own course versions with QR handouts.' }, guideBody);
const helpPage = docPage({ title: 'Help with derivations', path: '/help/',
  desc: 'Student reference for COMPOSE: the composition rules, type-shifts, symbol entry, grading, and how to read the feedback.' }, helpBody);
const helpGuidesPage = docPage({ title: 'Derivation guides', path: '/help/guides/',
  desc: 'Worked step-by-step COMPOSE derivations: a first tree, a transitive verb, and Predicate Modification.' }, helpGuidesBody);
/* S81: the accessibility statement. Conformance target, what is tested and
   when, known gaps, and where to report a problem. */
const a11yBody = fs.readFileSync(path.join('build', 'a11y-body.html'), 'utf8')
  .split('__VERSION__').join(COMPOSE_VERSION);
const a11yPage = docPage({ title: 'Accessibility', path: '/accessibility/',
  desc: 'How COMPOSE is tested for accessibility, what conforms to WCAG 2.2 AA, what does not, and how to report a problem.' }, a11yBody);

/* S189: the privacy notice. What it says about keeping and deleting is done by
   server/pb_hooks/retention.pb.js; the two are changed together. What only
   Thomas can confirm is marked in it, and the build says so until it is gone. */
const privacyBody = fs.readFileSync(path.join('build', 'privacy-body.html'), 'utf8')
  .split('__VERSION__').join(COMPOSE_VERSION);
const privacyPage = docPage({ title: 'Privacy', path: '/privacy/',
  desc: 'What COMPOSE keeps about the people who use it, why, for how long, who can see it, and how to have it corrected or deleted.' }, privacyBody);
const toConfirm = (privacyBody.match(/class="to-confirm"/g) || []).length;
if (toConfirm) console.log('  ⚠ /privacy/ still has ' + toConfirm + ' marked gaps to confirm (build/privacy-body.html)');

/* machine sitemap + robots (S14.1) */
const SITE = 'https://compose.tstephen.com';
// S44: the curated paths and /editor are noindex redirect stubs — only the
// real documents stay in the sitemap.
const sitemapUrls = ['/', '/about/', '/accessibility/', '/files/', '/guide/', '/help/', '/help/guides/', '/privacy/'];
const sitemapXml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + sitemapUrls.map((u) => '  <url><loc>' + SITE + u + '</loc></url>').join('\n') + '\n</urlset>\n';
const robotsTxt = 'User-agent: *\nAllow: /\nDisallow: /edit/\nDisallow: /_/\nDisallow: /whos/\nSitemap: ' + SITE + '/sitemap.xml\n';

write('template.html', template);
write('library.json', JSON.stringify(libraryMap(SRC)));
write(path.join('pb_public', 'index.html'), rootPage);
write(path.join('pb_public', 'dash', 'index.html'), dashPage);
write(path.join('pb_public', 'about', 'index.html'), aboutPage);
write(path.join('pb_public', 'editor', 'index.html'), sandboxPage);
write(path.join('pb_public', 'feedback', 'index.html'), feedbackPage);
write(path.join('pb_public', 'files', 'index.html'), filesPage);
write(path.join('pb_public', 'guide', 'index.html'), guidePage);
write(path.join('pb_public', 'help', 'index.html'), helpPage);
write(path.join('pb_public', 'help', 'guides', 'index.html'), helpGuidesPage);
write(path.join('pb_public', 'accessibility', 'index.html'), a11yPage);
write(path.join('pb_public', 'privacy', 'index.html'), privacyPage);
// S222: the totals of the daily game of Who's on my head?, for the owner
write(path.join('pb_public', 'whos', 'index.html'), fs.readFileSync(path.join('server', 'whos-daily.html'), 'utf8'));
for (const img of fs.readdirSync(path.join('server', 'guide-assets')).filter((f) => f.endsWith('.jpg') || f.endsWith('.mp4'))) {
  fs.copyFileSync(path.join('server', 'guide-assets', img), path.join(OUT, 'pb_public', 'guide', img));
}
console.log('  pb_public/guide/                    (guide + screenshots)');
write(path.join('pb_public', 'sitemap.xml'), sitemapXml);
write(path.join('pb_public', 'robots.txt'), robotsTxt);
for (const b of ['coppock-champollion', 'heim-kratzer', 'altshuler-parsons-schwarzschild', ...(isHeld('vfh') ? [] : ['von-fintel-heim'])]) {
  fs.copyFileSync(path.join(SRC, 'bundles', b + '.compose-bundle.json'), path.join(OUT, 'pb_public', 'files', b + '.compose-bundle.json'));
  console.log('  ' + ('pb_public/files/' + b + '.compose-bundle.json').padEnd(32));
}
fs.mkdirSync(path.join(OUT, 'pb_public', 'files', 'worksheets'), { recursive: true });
for (const k of Object.keys(LIB)) {
  // S177: a renumbered worksheet is at its old address too, for a link to the file
  // and for an app that a browser kept from before
  for (const name of [k, RENAMED[k]]) if (name) fs.copyFileSync(path.join(SRC, 'exercises', k + '.compose.json'), path.join(OUT, 'pb_public', 'files', 'worksheets', name + '.compose.json'));
}
// S175: pb_public is built over the last build, on the server too, so what is no
// longer published has to be taken away: a file left there would still be served
for (const f of fs.readdirSync(path.join(OUT, 'pb_public', 'files', 'worksheets'))) {
  const k = f.replace('.compose.json', '');
  if (!LIB[k] && !Object.keys(RENAMED).some((now) => RENAMED[now] === k && LIB[now])) fs.rmSync(path.join(OUT, 'pb_public', 'files', 'worksheets', f));
}
for (const fam of HELD) fs.rmSync(path.join(OUT, 'pb_public', fam), { recursive: true, force: true });
if (isHeld('vfh')) fs.rmSync(path.join(OUT, 'pb_public', 'files', 'von-fintel-heim.compose-bundle.json'), { force: true });
console.log('  pb_public/files/worksheets/          (' + Object.keys(LIB).length + ' worksheets)');
// --only <prefix>: rebuild just the curated pages whose path starts with the
// prefix (e.g. --only papers). Everything else is still built; this only
// filters the heavyweight curated-page loop, for quick partial rebuilds.
const onlyIdx = process.argv.indexOf('--only');
const ONLY = onlyIdx >= 0 ? process.argv[onlyIdx + 1] : null;
for (const entry of CURATED) {
  if (ONLY && !(entry.path === ONLY || entry.path.startsWith(ONLY + '/'))) continue;
  fs.mkdirSync(path.join(OUT, 'pb_public', ...entry.path.split('/')), { recursive: true });
  write(path.join('pb_public', ...entry.path.split('/'), 'index.html'), curatedPage(entry));
}
// notes renderer assets for the standalone reading export (S23):
// reading-editor.jsx fetches these from the site root.
for (const asset of ['lingdown.css', 'lingdown.js']) {
  fs.copyFileSync(path.join(SRC, asset), path.join(OUT, 'pb_public', asset));
}
console.log('  pb_public/lingdown.{css,js}         (reading-export assets)');
write(path.join('pb_public', 'sw.js'), swJs);
fs.mkdirSync(path.join(OUT, 'pb_public', 'fonts'), { recursive: true });
for (const [name, from] of fonts.files) fs.copyFileSync(from, path.join(OUT, 'pb_public', 'fonts', name));
// S205: their licence goes with them
for (const f of ['ibm-plex-mono', 'spectral']) fs.copyFileSync(path.join('node_modules', '@fontsource', f, 'LICENSE'), path.join(OUT, 'pb_public', 'fonts', f + '-LICENSE.txt'));
write(path.join('pb_public', 'manifest.json'), manifestJson);
write(path.join('pb_public', 'icon.svg'), iconSvg);
fs.copyFileSync(path.join('build', 'preview.png'), path.join(OUT, 'pb_public', 'preview.png'));
console.log('\nServer templates + root instance + dash built into ' + OUT + '/');
