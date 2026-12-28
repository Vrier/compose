/* ===========================================================================
   COMPOSE — application shell
   ========================================================================= */
// S86: the symbols of the book's logic SL, for an aps worksheet.
const SL_REF_KEYS = [
  { g: '∀', k: 'forall', n: 'every' }, { g: '∃', k: 'exists', n: 'some' },
  { g: '⊓', k: '^', n: 'PredCon' }, { g: '&', k: '&', n: 'and' },
  { g: '¬', k: '~', n: 'not' }, { g: 'λ', k: 'lambda', n: 'lambda' },
];
const REF_KEYS = [
  { g: 'λ', k: 'L', n: 'lambda' }, { g: '∀', k: 'A', n: 'for all' },
  { g: '∃', k: 'E', n: 'exists' }, { g: 'ι', k: 'I', n: 'iota' },
  { g: '∧', k: '&', n: 'and' }, { g: '∨', k: 'V', n: 'or' },
  { g: '¬', k: '~', n: 'not' }, { g: '→', k: '->', n: 'implies' },
  { g: 'x₁', k: 'x_1', n: 'subscript' },
];


/* ---------------------------------------------------------------------------
   Sanitize a persisted teacher rule-override map (lc2-allowed).

   Older builds keyed overrides by set.id (e.g. "ch7-adj") and, through a
   "select all" path, seeded some entries with EVERY type-shifter switched on
   (plus a now-removed legacy "ec" key). The current allowKey is set.key
   ("ch7.1-adj"), so those id-keyed entries are dead weight and the loose
   key-keyed ones (e.g. ch7.1-adj with all 14 shifters) leak shifters an
   exercise never needs into teacher view.

   This prunes each override so its enabled shifters can never exceed the
   exercise's own defaultAllowed set, and drops orphan keys that match no
   current set. defaultAllowed is the single source of truth for which
   mechanisms an exercise requires; the override may turn things OFF, not
   invent new shifters. Idempotent — safe to run on every load.
--------------------------------------------------------------------------- */
function sanitizeAllowedMap(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const D = window.LCData;
  const SETS = (D && D.SETS) || {};
  const out = {};
  for (const key of Object.keys(raw)) {
    const entry = raw[key];
    if (!entry || typeof entry !== 'object') continue;
    const isEditorKey = key === 'custom' || key === 'editor';
    const set = SETS[key];
    if (!set && !isEditorKey) continue; // drop stale id-keyed / unknown entries
    if (set && entry.shift) {
      const def = D.defaultAllowed(set);
      const okShift = def.shift || {};
      const shift = {};
      for (const sk of Object.keys(entry.shift)) shift[sk] = !!entry.shift[sk] && !!okShift[sk];
      out[key] = Object.assign({}, entry, { shift });
    } else {
      out[key] = entry;
    }
  }
  return out;
}

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "notation": 1,
  "spacing": "regular",
  "leaves": true
}/*EDITMODE-END*/;

/* ===========================================================================
   W11 (S9) — student-side resilience: progress export/import, completion
   summary, phone interstitial. All storage goes through the island-namespaced
   load/save helpers (LC_NS, components.jsx).
   =========================================================================== */
function composeExportProgress() {
  const entries = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (LC_NS ? k.indexOf(LC_NS) === 0 : k.indexOf('lc2-') === 0) {
        entries[LC_NS ? k.slice(LC_NS.length) : k] = localStorage.getItem(k);
      }
    }
  } catch (e) {}
  const a = (window.COMPOSE_CONFIG && window.COMPOSE_CONFIG.assignment) || {};
  const payload = { composeProgress: 1, island: a.island || null, title: a.title || (window.COMPOSE_BUILD && window.COMPOSE_BUILD.label) || 'COMPOSE', exportedAt: new Date().toISOString(), entries };
  const name = 'compose-progress-' + (a.island || 'local') + '-' + new Date().toISOString().slice(0, 10) + '.json';
  window.composeDownload(name, JSON.stringify(payload, null, 2), 'application/json');
}

function composeImportProgress(file, onDone) {
  file.text().then((text) => {
    let obj = null;
    try { obj = JSON.parse(text); } catch (e) { window.alert('That file is not valid JSON.'); return; }
    if (!obj || obj.composeProgress !== 1 || !obj.entries || typeof obj.entries !== 'object') {
      window.alert('That file is not a COMPOSE progress export.'); return;
    }
    const n = Object.keys(obj.entries).length;
    if (!window.confirm('Restore ' + n + ' saved item(s) from ' + (obj.exportedAt || 'an earlier export') + '? Current progress on this page will be overwritten.')) return;
    try {
      const T = window.ComposeTicks, put = Object.assign({}, obj.entries);
      // ticks and steps from the file hold over a reset made since (S198)
      const ticks = T.restored(JSON.parse(put['lc2-progress'] || 'null'), JSON.parse(localStorage.getItem(LC_NS + 'lc2-progress') || 'null'));
      put['lc2-progress'] = JSON.stringify(ticks);
      const work = JSON.parse(put['lc2-work'] || 'null');
      if (work && typeof work === 'object') { for (const k in work) if (work[k] && T.resets(ticks[k])) work[k].resets = T.resets(ticks[k]); put['lc2-work'] = JSON.stringify(work); }
      for (const k in put) localStorage.setItem(LC_NS + k, put[k]);
    } catch (e) {}
    onDone && onDone();
    window.location.reload();
  });
}

// S104: the icon set (ICONS, Icon, ico, icoL) lives in components.jsx, loaded first

/* ===========================================================================
   N2 (S30) — sign-in page, tier state UI, and the in-app "My versions" page.
   Site builds only (hosted-root / hosted-sandbox / hosted-lib-*): the account
   tier is derived from a persisted auth token (localStorage `lc2-auth`,
   deliberately UN-namespaced so /, /cc, /hk and /papers share one session).
   The API is plain JSON, so these talk to PocketBase with fetch() — the main
   bundle does not carry PocketBase's own client.
   =========================================================================== */
/* S133: the palette in its light form, as [property, value], for a part of the
   page that is to be light on a dark screen. The page is turned light and back
   before the browser draws anything. */
// S151: how long the pointer rests before a card opens (cards.js reads it off
// the root), and the three times a visit may state in its address to try them
const CARD_WAITS = { short: 350, medium: 900, long: 2000 };
function cardTimesAsked() {
  try {
    const q = new URLSearchParams(location.search).get('cardtimes');
    const v = q ? q.split(',').map(Number) : [];
    return v.length === 3 && v.every((n) => isFinite(n) && n >= 0 && n <= 10000) ? v : null;
  } catch (e) { return null; }
}
function lightColours() {
  const html = document.documentElement, was = html.getAttribute('data-dark');
  if (was !== 'true') return [];
  const names = new Set();
  const read = (rules) => { for (const r of rules) { if (r.cssRules && !r.selectorText) read(r.cssRules); else if (r.selectorText && r.selectorText.startsWith(':root')) for (const p of r.style) if (p.startsWith('--')) names.add(p); } };
  for (const sheet of document.styleSheets) { try { read(sheet.cssRules); } catch (e) { /* another site's sheet */ } }
  html.setAttribute('data-dark', 'false');
  const cs = getComputedStyle(html), out = [...names].filter((n) => !html.style.getPropertyValue(n)).map((n) => [n, cs.getPropertyValue(n)]);
  html.setAttribute('data-dark', was);
  return out.concat([['color', (out.find(([n]) => n === '--ink') || [])[1] || '#000']]);
}
function composeReadAuth() {
  try {
    const a = JSON.parse(window.localStorage.getItem('lc2-auth') || 'null');
    return a && a.token && a.record ? a : null;
  } catch (e) { return null; }
}
function composeWriteAuth(a) {
  try {
    if (a) window.localStorage.setItem('lc2-auth', JSON.stringify(a));
    else window.localStorage.removeItem('lc2-auth');
  } catch (e) {}
}

/* Structural bundle validation for create-from-bundle (mirrors schemas/; the server runs the full semantic pass on save anyway). */
function composeValidateBundleStruct(obj, byteSize) {
  const errs = [];
  if (byteSize > 2 * 1024 * 1024) errs.push('bundle is larger than the 2 MB limit');
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return ['not a JSON object'];
  if (obj.compose_bundle !== 1) errs.push('missing or unsupported "compose_bundle" version (expected 1)');
  const list = obj.worksheets !== undefined ? obj.worksheets : obj.exercises;
  if (!Array.isArray(list)) { errs.push('missing "worksheets" array'); return errs; }
  if (list.length > 40) errs.push('more than 40 worksheets');
  list.forEach((w, i) => {
    const pth = 'worksheets[' + i + ']';
    if (!w || typeof w !== 'object') { errs.push(pth + ' is not an object'); return; }
    if (typeof w.key !== 'string' || !w.key.trim()) errs.push(pth + ' is missing a "key"');
    if (w.content === undefined && w.text === undefined) errs.push(pth + ' needs "content" (object) or "text" (JSON string)');
  });
  return errs;
}

/* ---- Sign-in page (spec: centred 392px card, λ mark, two flows) ---------- */
// Seconds between tries of a sign-in the server turned away: a minute in all.
const SIGNIN_WAITS = [4, 8, 12, 16, 20];
function SigninPage({ initialMode, classCode, onBack, onAuthed }) {
  const [mode, setMode] = useState(initialMode === 'register' ? 'register' : 'login');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [given, setGiven] = useState(null); // S214: the code for anyone who teaches; null until the server has said, '' where there is none
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const here = useRef(true);
  const made = useRef('');
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const wantInvite = mode === 'register' && showCode;
  function teaches() {
    setShowCode(true); setErr(null);
    if (given) return;
    fetch('/api/compose/instructor-code').then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((j) => {
      if (!here.current) return;
      setGiven((j && j.code) || '');
      if (j && j.code) setCode((c) => c || j.code);
    });
  }

  async function submit(ev) {
    ev.preventDefault();
    setErr(null); setBusy(true);
    // S205: a server that is away is no fault of the email or the password
    const ask = async (url, body) => {
      let r;
      try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
      catch (e) { throw new Error('The server could not be reached. Check your connection and try again.'); }
      if (r.status >= 500) throw new Error('The server is not answering at the moment. Try again in a few minutes.');
      return r;
    };
    // S152: the server takes only so many a minute from one network, and a class
    // comes together. What is turned away for that is tried again here, over the
    // minute the server counts in. S223: so is making the account. Null when the
    // page has been left meanwhile.
    const patient = async (url, body) => {
      for (let n = 0; ; n++) {
        const r = await ask(url, body);
        if (r.status !== 429 || n >= SIGNIN_WAITS.length) { setWaiting(false); return r; }
        setWaiting(true);
        await new Promise((go) => setTimeout(go, SIGNIN_WAITS[n] * 1000));
        if (!here.current) return null;
      }
    };
    try {
      // S152: an account made a moment ago is not made twice when the
      // sign-in after it was turned away and the form is sent again.
      if (mode === 'register' && made.current !== email) {
        if (pw.length < 10) throw new Error('Password must be at least 10 characters.');
        const r = await patient(wantInvite ? '/api/compose/register' : '/api/compose/register-student',
          wantInvite ? { email: email, password: pw, inviteCode: code.trim() } : { email: email, password: pw });
        if (!r) return;
        const j = await r.json().catch(() => ({}));
        if (r.status === 429) throw new Error('Many accounts are being made from this network at once. Wait a minute and try again.');
        if (!r.ok) throw new Error(j.error || j.message || 'Registration failed.');
        made.current = email;
      }
      const r2 = await patient('/api/collections/users/auth-with-password', { identity: email, password: pw });
      if (!r2) return;
      const j2 = await r2.json().catch(() => ({}));
      if (r2.status === 429) throw new Error('The server is still turning sign-ins away. Wait a minute and try again.');
      if (!r2.ok || !j2.token || !j2.record) throw new Error('Could not sign in. Check the email and password.');
      onAuthed({ token: j2.token, record: j2.record });
    } catch (e) { setWaiting(false); setErr(e.message || String(e)); }
    setBusy(false);
  }

  const tierRows = [
    { mark: '✓', cls: 'good', title: 'No account: everything works',
      body: 'Derive, use the rules and notes, enter library codes, work through any worksheet. Nothing is saved server-side; progress and unlocks stay in this browser.' },
    { mark: '＋', cls: 'accent', title: 'Practice account',
      body: 'Opens the classes your instructor gives you a code for. Your classes and progress are kept and follow you to any device you sign in on.' },
    { mark: '⌗', cls: 'accent', title: 'Instructor account: for anyone who teaches',
      body: 'Author worksheets, host versions, share links, QR codes and exports, and have a step worked out when you choose its rule (View, above the tree).' },
  ];

  return (
    <div className="page-view si-wrap">
      <div className="si-col">
        <div className="page-crumb-row si-crumb">
          <button type="button" className="page-back" onClick={onBack} title="Back to practice" aria-label="Back to practice">‹</button>
          <h1 className="page-crumb">{mode === 'register' ? 'Account · Register' : 'Account · Sign in'}</h1>
        </div>
        <div className="si-mark">
          <div className="si-lambda" aria-hidden="true">λ</div>
          <div className="si-wordmark">Compose</div>
        </div>
        <div className="si-card">
          <div className="si-tabs" role="tablist" aria-label="Sign-in mode">
            <button type="button" role="tab" aria-selected={mode === 'login'} className={'si-tab' + (mode === 'login' ? ' on' : '')} onClick={() => { setMode('login'); setErr(null); }}>Log in</button>
            <button type="button" role="tab" aria-selected={mode === 'register'} className={'si-tab' + (mode === 'register' ? ' on' : '')} onClick={() => { setMode('register'); setErr(null); }}>Register</button>
          </div>
          {classCode && <div className="si-class" role="status">Your class code <b className="mono">{classCode}</b> is kept. The class opens once {mode === 'register' ? 'your account is made' : 'you are logged in'}.</div>}
          <form onSubmit={submit}>
            <label className="si-label">Email
              <input className="si-input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@university.edu" required autoFocus />
            </label>
            <label className="si-label">Password{mode === 'register' ? <span className="si-hint-inline"> (at least 10 characters)</span> : null}
              <input className="si-input" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••••" required minLength={mode === 'register' ? 10 : undefined} />
            </label>
            {/* S118: not beside a class code, which a student would take it for */}
            {mode === 'register' && !showCode && !classCode && (
              <button type="button" className="si-code-link" onClick={teaches}>I teach: make an instructor account</button>
            )}
            {mode === 'register' && showCode && (
              <React.Fragment>
                <label className="si-label">Instructor code
                  <input className="si-input si-code-input mono" value={code} onChange={(e) => setCode(e.target.value)} required aria-describedby="si-code-says" />
                </label>
                <span className="si-hint si-code-says" id="si-code-says" role="status">{given
                  ? 'This is the code for anyone who teaches. An instructor account writes worksheets, puts them online for a class, and shares them by link, code and QR code.'
                  : given === '' ? <>An instructor account needs a code. To ask for one, write to <a href="mailto:tom.stephen64@gmail.com">tom.stephen64@gmail.com</a>.</> : 'Looking for the code…'}</span>
                <button type="button" className="si-code-link" onClick={() => { setShowCode(false); setErr(null); }}>I am a student: make a practice account</button>
              </React.Fragment>
            )}
            {err && <div className="si-err" role="alert">{err}</div>}
            {waiting && <div className="si-wait" role="status">Many people are signing in from this network at once. This page is trying again and should get you in within a minute.</div>}
            <button className="btn btn-primary si-submit" disabled={busy}>
              {waiting ? 'Trying again…' : busy ? '…' : mode === 'login' ? 'Log in' : (wantInvite ? 'Create instructor account' : 'Create practice account')}
            </button>
          </form>
          {mode === 'login' && (
            <div className="si-note"><b>Forgotten your password?</b> The server sends no email, so the administrator resets it. Write to <a href="mailto:tom.stephen64@gmail.com?subject=COMPOSE%20password">tom.stephen64@gmail.com</a> from the address of your account.</div>
          )}
          {mode === 'register' && (
            <div className="si-note">The server sends no email at all, for verification or for a reset, so remember your password. If you forget it, only the administrator can reset it.{' '}The account keeps your email address, a hash of your password, which exercises you have solved and the classes you join, until you delete it. <a href="/privacy/" target="_blank" rel="noopener">Privacy: what is kept and why</a>.</div>
          )}
        </div>
        <div className="si-tiers">
          <div className="si-tiers-kicker">What an account changes</div>
          {tierRows.map((t) => (
            <div className="si-tier" key={t.title}>
              <span className={'si-tier-mark ' + t.cls} aria-hidden="true">{t.mark}</span>
              <div className="si-tier-main">
                <div className="si-tier-title">{t.title}</div>
                <div className="si-tier-body">{t.body}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---- Share modal (S41; QR renders when the vendored
   window.QRCode is present — build/server.mjs adds it to site pages) ------- */
function VersionShareModal({ v, onClose, token, onCode }) {
  const canvasRef = useRef(null);
  const [copied, setCopied] = useState(false);
  // S41: the share dialog is the one place instructors reach a version's
  // unlock code + QR in one click from their own worksheet. Code is shown
  // big and copyable; regenerate is available when a token is passed.
  const [code, setCode] = useState(v.unlockCode || '');
  // S138: the link and the QR are one of two. With an account (the one shown
  // first) they carry the code, /?code=CODE: the student signs in and is in
  // the class, as if the code had been typed. Without one they are the /v/
  // page, where progress stays in that browser. A version with no code has
  // only the second.
  const [how, setHow] = useState('account');
  const withAccount = how === 'account' && !!code;
  const url = window.location.origin + (withAccount ? '/?code=' + code : '/v/' + v.slug);
  const [copiedCode, setCopiedCode] = useState(false);
  const [busyCode, setBusyCode] = useState(false);
  async function newCode() {
    if (!token) return;
    if (!window.confirm('Generate a new unlock code for "' + v.title + '"? The old code stops working immediately; students already enrolled keep their access.')) return;
    setBusyCode(true);
    try {
      const r = await fetch('/api/compose/new-code', { method: 'POST', headers: { Authorization: token, 'Content-Type': 'application/json' }, body: JSON.stringify({ version: v.id }) });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || !j.unlockCode) throw new Error((j && j.message) || 'request failed');
      setCode(j.unlockCode); if (onCode) onCode(v.id, j.unlockCode);
    } catch (e) { window.alert('New code failed: ' + (e.message || 'unknown error')); }
    setBusyCode(false);
  }
  function copyCode() {
    navigator.clipboard.writeText(code || '').then(() => { setCopiedCode(true); setTimeout(() => setCopiedCode(false), 1500); });
  }
  useEffect(() => {
    if (canvasRef.current && window.QRCode) {
      window.QRCode.toCanvas(canvasRef.current, url, { width: 300, margin: 2 }, () => {});
    }
  }, [url]);
  function copy() {
    navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  }
  function downloadPng() {
    if (!canvasRef.current) return;
    const a = document.createElement('a');
    a.href = canvasRef.current.toDataURL('image/png');
    a.download = 'compose-' + v.slug + (withAccount ? '-class' : '') + '-qr.png';
    a.click();
  }
  function printHandout() {
    if (!canvasRef.current) return;
    const png = canvasRef.current.toDataURL('image/png');
    const w = window.open('', '_blank');
    if (!w) { window.alert('Pop-up blocked. Allow pop-ups to print the handout.'); return; }
    w.document.write('<!DOCTYPE html><html><head><title></title><style>' +
      '@page { size: A4; margin: 25mm; }' +
      'body { font-family: Georgia, serif; color: #222; text-align: center; margin: 0; }' +
      'h1 { font-size: 28pt; margin: 22mm 0 4mm; font-weight: 600; }' +
      '.url { font-family: monospace; font-size: 15pt; margin: 0 0 14mm; word-break: break-all; }' +
      'img { width: 100mm; height: 100mm; }' +
      '.foot { margin-top: 14mm; font-size: 11pt; color: #666; }' +
      '</style></head><body>' +
      '<h1></h1><div class="url"></div>' +
      '<img src="' + png + '" alt="QR code" />' +
      '<div class="foot">' + (withAccount
        ? 'Scan the code or type the address, then sign in or create a free account. Your progress is kept on your account and follows you to any device.'
        : 'Scan the code or type the address. Your progress is saved in your own browser. Use the same device and browser to continue.') + '</div>' +
      '</body></html>');
    const doc = w.document;
    doc.title = 'COMPOSE: ' + v.title;
    doc.querySelector('h1').textContent = v.title;
    doc.querySelector('.url').textContent = url;
    doc.close();
    w.focus();
    setTimeout(() => w.print(), 250);
  }
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal vd-share" onClick={(e) => e.stopPropagation()}>
        <h2 className="vd-share-title">{v.title}</h2>
        <div className="vd-share-code">
          <span className="vd-share-code-kicker">Unlock code: students sign in and enter this</span>
          <div className="vd-share-code-row">
            <span className="vd-share-code-big mono">{code || '—'}</span>
            <button type="button" className="btn btn-primary" onClick={copyCode} disabled={!code}>{copiedCode ? '✓ Copied' : <>{icoL('copy')}Copy code</>}</button>
            {token ? <button type="button" className="btn-ghost" onClick={newCode} disabled={busyCode} title="Generate a new code. The old one stops working">{busyCode ? '…' : <>{icoL('refresh-cw')}New code</>}</button> : null}
          </div>
        </div>
        <div className="vd-share-how">
          <span className="vd-share-or" id="vd-share-how-label">Link and QR code open the class</span>
          <div className="seg-mini" role="group" aria-labelledby="vd-share-how-label">
            <button type="button" className={'seg-mini-btn' + (withAccount ? ' on' : '')} aria-pressed={withAccount} disabled={!code} onClick={() => setHow('account')}>With an account</button>
            <button type="button" className={'seg-mini-btn' + (withAccount ? '' : ' on')} aria-pressed={!withAccount} onClick={() => setHow('open')}>Without an account</button>
          </div>
        </div>
        {window.QRCode ? <canvas ref={canvasRef} className="vd-qr" width={300} height={300} role="img" aria-label={'QR code for ' + url} /> : null}
        <div className="vd-share-url mono">{url}</div>
        <div className="vd-share-what" role="status">{withAccount
          ? 'Students scan or open this, sign in, and the class is on their account. Their progress follows them to any device.'
          : 'Opens the worksheets with no sign-in. Progress stays in that one browser, and the student is not counted in the class.'}</div>
        <div className="vd-share-actions">
          <button className="btn btn-primary" onClick={copy}>{copied ? '✓ Copied' : <>{icoL('copy')}Copy link</>}</button>
          {window.QRCode ? <button className="btn-ghost" onClick={downloadPng}>{icoL('download')}QR as PNG</button> : null}
          {window.QRCode ? <button className="btn-ghost" onClick={printHandout}>{icoL('printer')}Print A4 handout</button> : null}
          <button className="btn-ghost" onClick={onClose}>Close</button>
        </div>
        <div className="vd-share-note">{withAccount
          ? 'What you change in the version reaches students through this same link. A new code stops this link and its QR code; students already in the class stay in it.'
          : 'What you change in the version reaches students at this same address, so a printed QR code stays good.'}</div>
      </div>
    </div>
  );
}

/* ===========================================================================
   S43 — curated unlock codes.
   compose/curated-codes.json (generated by scripts/gen-curated-codes.mjs) is
   embedded at build time as window.COMPOSE_CURATED (build/assemble.mjs).
   Codes resolve entirely client-side — anonymous users can redeem them — and
   the unlock dialog checks this registry BEFORE the server redeem API, so
   curated codes shadow instructor version codes. The unlocked list lives in
   localStorage 'lc2-unlocked' (deliberately UN-namespaced, like lc2-auth, so
   /, /cc, /hk and /papers share one list).
   =========================================================================== */
function composeCuratedRegistry() {
  return (typeof window !== 'undefined' && Array.isArray(window.COMPOSE_CURATED)) ? window.COMPOSE_CURATED : [];
}
function composeCuratedByCode(code) {
  const c = String(code || '').trim().toUpperCase();
  if (!c) return null;
  return composeCuratedRegistry().find((e) => e.code === c) || null;
}
function composeCuratedByKey(key) {
  return composeCuratedRegistry().find((e) => e.key === key) || null;
}
function composeCuratedForWorksheet(key) {
  return composeCuratedRegistry().find((e) => e.kind === 'worksheet' && e.key === key) || null;
}
function composeCuratedForPrefix(prefix) {
  return composeCuratedRegistry().find((e) => e.kind === 'chapter' && e.prefix === prefix) || null;
}
/* S177: chapters 9 to 12 of Coppock & Champollion were renumbered, and the
   registry says what a worksheet or a chapter was called before (`was`, from
   RENAMED in build/curated-map.mjs). composeKeyNow gives the key of today for a
   key of then, and composeKeyWas the reverse. No worksheet has a key that another
   had, so a worksheet's key can be read either way at any time; a chapter's
   cannot, since cc/ch10 was Coordination and is Event Semantics. The page of a
   hosted version goes by the version's own keys, which nothing has renamed. */
const COMPOSE_KEYS = { now: {}, was: {} };
if (!(typeof window !== 'undefined' && window.COMPOSE_CONFIG && window.COMPOSE_CONFIG.assignment)) composeCuratedRegistry().forEach((e) => { if (e.was) { COMPOSE_KEYS.now[e.was] = e.key; COMPOSE_KEYS.was[e.key] = e.was; } });
const composeKeyNow = (key) => { const e = typeof key === 'string' && COMPOSE_KEYS.now[key]; return e && e.indexOf('/') === -1 ? e : key; };
const composeKeyWas = (key) => COMPOSE_KEYS.was[key] || null;
/* a store whose names begin with a worksheet's key ("ch10-coord/g0/g0p1"): what
   is under an old key goes under the new one, unless there is something there */
function composeKeysNow(store) {
  if (!store || typeof store !== 'object' || Array.isArray(store)) return store;
  let out = store;
  for (const k of Object.keys(store)) {
    const at = k.indexOf('/'), ws = at > 0 ? k.slice(0, at) : k, now = composeKeyNow(ws);
    if (now === ws) continue;
    if (out === store) out = { ...store };
    const to = now + k.slice(ws.length);
    if (!(to in store)) out[to] = store[k];
    delete out[k];
  }
  return out;
}
/* What a visitor has unlocked is kept as codes since S177, because a code goes on
   meaning the same chapter. A key in the list is from before, and is read as the
   key it was then. */
function composeReadUnlocked() {
  try {
    const a = JSON.parse(window.localStorage.getItem('lc2-unlocked') || '[]');
    if (!Array.isArray(a)) return [];
    const keys = a.filter((k) => typeof k === 'string').map((k) => {
      if (/^[A-Z0-9]{6}$/.test(k)) { const e = composeCuratedByCode(k); return e ? e.key : k; }
      return COMPOSE_KEYS.now[k] || k;
    });
    return keys.filter((k, i) => keys.indexOf(k) === i);
  } catch (e) { return []; }
}
function composeWriteUnlocked(list) {
  try { window.localStorage.setItem('lc2-unlocked', JSON.stringify(list.map((k) => { const e = composeCuratedByKey(k); return e ? e.code : k; }))); } catch (e) {}
}

/* ===========================================================================
   S44 — single app entry: the curated library is loaded ON DEMAND.
   window.COMPOSE_LIBRARY (build/assemble.mjs) is the manifest: families →
   chapters → worksheet keys+titles. Worksheet content is fetched from
   /files/worksheets/<key>.compose.json (byte-identical to compose/exercises,
   served static) and parsed through the same LCData.loadText path user files
   and class bundles use. The old /cc /hk /papers pages are redirect stubs.
   =========================================================================== */
function composeLibraryFamilies() {
  return (typeof window !== 'undefined' && window.COMPOSE_LIBRARY && Array.isArray(window.COMPOSE_LIBRARY.families))
    ? window.COMPOSE_LIBRARY.families : [];
}
/* Worksheet keys covered by a registry entry (worksheet | chapter | family). */
function composeCuratedScopeKeys(entry) {
  if (!entry) return [];
  if (entry.kind === 'worksheet') return [entry.key];
  const fams = composeLibraryFamilies();
  if (entry.kind === 'chapter') {
    for (const f of fams) {
      const ch = (f.chapters || []).find((c) => c.key === entry.key);
      if (ch) return (ch.worksheets || []).map((w) => w.key);
    }
    return [];
  }
  const f = fams.find((x) => x.key === entry.key);
  return f ? (f.chapters || []).flatMap((c) => (c.worksheets || []).map((w) => w.key)) : [];
}
function composePapersKeySet() {
  const f = composeLibraryFamilies().find((x) => x.key === 'papers');
  return new Set(f ? (f.chapters || []).flatMap((c) => (c.worksheets || []).map((w) => w.key)) : []);
}

/* S181: each textbook, and the classic papers as a group, has a colour (--bk-*
   in themes.css) and a short name. In the library's list the colour is a spine
   beside the title; in a search the short name stands before each result. */
const COMPOSE_BOOKS = {
  cc: { name: 'Coppock & Champollion', tag: 'C&C' },
  hk: { name: 'Heim & Kratzer', tag: 'H&K' },
  aps: { name: 'Altshuler, Parsons & Schwarzschild', tag: 'AP&S' },
  /*if:vfh*/vfh: { name: 'von Fintel & Heim', tag: 'vF&H' },/*end:vfh*/
  papers: { name: 'Classic papers', tag: 'paper' },
};
// S224: said under the books wherever the app lists them
const COMPOSE_UNOFFICIAL = 'Unofficial companions: the authors and publishers of these books and papers have not endorsed them.';
let composeBookByKey = null;
function composeBookOf(key) {
  if (!composeBookByKey) {
    composeBookByKey = {};
    composeLibraryFamilies().forEach((f) => (f.chapters || []).forEach((c) => (c.worksheets || []).forEach((w) => { composeBookByKey[w.key] = f.key; })));
  }
  return COMPOSE_BOOKS[composeBookByKey[key]] ? composeBookByKey[key] : null;
}
/* S216: what an instructor may give a version of theirs (--own-* in themes.css), by the
   name its record holds. Its headings then stand as a textbook's do. */
const COMPOSE_COLOURS = { red: 'Red', pink: 'Pink', brown: 'Brown', olive: 'Olive', green: 'Green', violet: 'Violet', slate: 'Slate' };
const composeColourClass = (c) => (typeof c === 'string' && Object.prototype.hasOwnProperty.call(COMPOSE_COLOURS, c) ? 'bk-own-' + c : '');
function BookTag({ book }) {
  const b = COMPOSE_BOOKS[book];
  if (!b) return null;
  return <React.Fragment><span className={'bk-tag bk-' + book} title={b.name} aria-hidden="true">{b.tag}</span><span className="sr-only">{b.name}: </span></React.Fragment>;
}

/* ---------------------------------------------------------------------------
   S44 — one-time progress migration. Before consolidation the curated pages
   kept ISOLATED island stores (localStorage prefixes lib-cc: / lib-hk: /
   lib-papers:, see curated-map.mjs); the root app now hosts that content, so
   on first load we copy each island's per-derivation progress (and saved
   work) into the root store — only where the root store has NO entry — then
   set an un-namespaced flag. Old stores are left in place (harmless; /?code
   stubs no longer serve them). Signed-in sync and /v islands are untouched.
--------------------------------------------------------------------------- */
(function composeMigrateIslands() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const bid = (window.COMPOSE_BUILD && window.COMPOSE_BUILD.id) || '';
    if (bid !== 'hosted-root') return;
    if (localStorage.getItem('lc2-migrated-islands')) return;
    const islands = ['lib-cc', 'lib-hk', 'lib-papers'];
    ['lc2-progress', 'lc2-work'].forEach((what) => {
      let root = {};
      try { root = JSON.parse(localStorage.getItem(LC_NS + what) || 'null') || {}; } catch (e) { root = {}; }
      if (typeof root !== 'object' || Array.isArray(root)) root = {};
      let changed = false;
      islands.forEach((isl) => {
        let old = null;
        try { old = JSON.parse(localStorage.getItem(isl + ':' + what) || 'null'); } catch (e) {}
        if (!old || typeof old !== 'object' || Array.isArray(old)) return;
        Object.keys(old).forEach((k) => {
          if (!(k in root)) { root[k] = old[k]; changed = true; }
        });
      });
      if (changed) localStorage.setItem(LC_NS + what, JSON.stringify(root));
    });
    localStorage.setItem('lc2-migrated-islands', '1');
  } catch (e) {}
})();

/* S150: the steps of an exercise carry the mark of its tree (treeMark, ticks.js).
   They hang on the nodes of the tree, so once the tree is edited they are on
   nodes that are no longer there, or on others: they go. */
const composeHasSteps = (w) => !!w && !!((w.meanings && Object.keys(w.meanings).length) || (w.lf && Object.keys(w.lf).length));
/* The saved work with each exercise's steps on the tree it has now: work with
   no mark takes the mark of the tree it meets, and work marked for another
   tree is left out. So is work from before a reset (S198), which may have been
   made in another browser: a finished tree that is opened counts as solved, and
   would bring the tick back. The same object comes back when nothing changes. */
const composeBeforeReset = (w, tick) => !!w && typeof w === 'object' && (w.resets || 0) < window.ComposeTicks.resets(tick);
function composeWorkOnTrees(work, marks, ticks) {
  let out = work;
  for (const k of Object.keys(work)) {
    const mark = marks[k], w = work[k];
    if (composeBeforeReset(w, ticks[k])) { if (out === work) out = { ...work }; delete out[k]; continue; }
    if (!mark || !w || typeof w !== 'object' || w.treeMark === mark) continue;
    if (out === work) out = { ...work };
    if (w.treeMark === undefined) out[k] = { ...w, treeMark: mark }; else delete out[k];
  }
  return out;
}

/* S134: the library's exercises were given ids in the form of the keys they had
   ("g0p2"), which this app reads as those keys. A page left open from before
   reads such an id in a worksheet it fetches as "i-g0p2" and saves there, so
   what is found under that key goes to the right one, unless there is something
   already. Can go once no such page can be open. */
function composePlaceKeys(store) {
  if (!store || typeof store !== 'object') return store;
  let out = store;
  for (const k of Object.keys(store)) {
    const m = /^(.*\/)([^/]+)\/i-(\2p\d+)$/.exec(k);
    if (!m || (m[1] + m[2] + '/' + m[3]) in store) continue;
    if (out === store) out = { ...store };
    out[m[1] + m[2] + '/' + m[3]] = store[k]; delete out[k];
  }
  return out;
}

/* progress or work as it was stored, under the keys of today */
const composeSaved = (store) => composeKeysNow(composePlaceKeys(store));

/* ---- Curated code + QR dialog (S43) ---------------------------------------
   One dialog for every registry entry — a worksheet's footer buttons, a
   chapter's ⌗ on the collection heading, a family's ⌗ on the Full-library
   rows. The QR encodes /?code=CODE: scanning (or typing the code, or opening
   the link) adds the set to the visitor's sidebar and navigates to it. */
function CuratedCodeModal({ entry, onClose }) {
  const url = window.location.origin + '/?code=' + entry.code;
  const canvasRef = useRef(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  useEffect(() => {
    if (canvasRef.current && window.QRCode) {
      window.QRCode.toCanvas(canvasRef.current, url, { width: 300, margin: 2 }, () => {});
    }
  }, [url]);
  const kindLabel = entry.kind === 'family' ? 'whole collection' : entry.kind === 'chapter' ? 'chapter set' : 'worksheet';
  function copy(text, setFlag) {
    navigator.clipboard.writeText(text).then(() => { setFlag(true); setTimeout(() => setFlag(false), 1500); });
  }
  function downloadPng() {
    if (!canvasRef.current) return;
    const a = document.createElement('a');
    a.href = canvasRef.current.toDataURL('image/png');
    a.download = 'compose-' + String(entry.key).replace(/[^a-z0-9]+/gi, '-') + '-qr.png';
    a.click();
  }
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal vd-share" onClick={(e) => e.stopPropagation()}>
        <h2 className="vd-share-title">{entry.title}</h2>
        <div className="vd-share-code">
          <span className="vd-share-code-kicker">Unlock code: adds this {kindLabel} to the worksheet list; no account needed</span>
          <div className="vd-share-code-row">
            <span className="vd-share-code-big mono">{entry.code}</span>
            <button type="button" className="btn btn-primary" onClick={() => copy(entry.code, setCopiedCode)}>{copiedCode ? '\u2713 Copied' : '\u29c9 Copy code'}</button>
          </div>
        </div>
        <div className="vd-share-or">or scan / share the link</div>
        {window.QRCode ? <canvas ref={canvasRef} className="vd-qr" width={300} height={300} /> : null}
        <div className="vd-share-url mono">{url}</div>
        <div className="vd-share-actions">
          <button className="btn btn-primary" onClick={() => copy(url, setCopiedUrl)}>{copiedUrl ? '\u2713 Copied' : <>{icoL('copy')}Copy link</>}</button>
          {window.QRCode ? <button className="btn-ghost" onClick={downloadPng}>{icoL('download')}QR as PNG</button> : null}
          <button className="btn-ghost" onClick={onClose}>Close</button>
        </div>
        <div className="vd-share-note">Students can also type the code into “Unlock with a code” on any COMPOSE page. The {kindLabel} then appears in their sidebar, and their progress in it is kept.</div>
      </div>
    </div>
  );
}

/* S192: the notes of a hosted version, which its students read in the Notes tab. They
   were edited at /dash until then. Saving looks at the server's copy first: notes that
   have been changed elsewhere since they were opened here are not written over unasked.
   A student who joins the class changes the record too, so only the notes are compared. */
function VersionNotes({ v, api, onClose, onSaved }) {
  const Editor = window.ReadingEditor;
  const [md, setMd] = useState(v.notes || '');
  const [base, setBase] = useState(v.notes || '');
  const [state, setState] = useState(null); // { kind: 'busy' | 'ok' | 'err' | 'theirs', msg, theirs }
  const dirty = md !== base, busy = !!state && state.kind === 'busy';
  useEffect(() => {
    if (!dirty) return undefined;
    const ask = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [dirty]);
  async function save(over) {
    setState({ kind: 'busy' });
    const at = '/api/collections/versions/records/' + v.id;
    try {
      const now = await api('GET', at), theirs = now.notes || '';
      if (!over && theirs !== base && theirs !== md) { setState({ kind: 'theirs', theirs, msg: 'These notes have been changed somewhere else since you opened them.' }); return; }
      await api('PATCH', at, { notes: md, basedOn: now.updated });
      setBase(md); setState({ kind: 'ok', msg: 'Saved. Students see it the next time they open the class.' });
      onSaved();
    } catch (e) { setState({ kind: 'err', msg: 'Not saved: ' + e.message + ' The text is still here.' }); }
  }
  const close = () => { if (!dirty || window.confirm('Close without saving? What you changed in these notes is lost.')) onClose(); };
  const said = state && state.msg ? state.msg : dirty ? 'Not saved yet.' : 'Students see these notes with every worksheet that has none of its own.';
  return (
    <Editor version markdown={md} title={v.title} onClose={close}
      onChange={(t) => { setMd(t); if (state && state.kind !== 'busy') setState(null); }}
      foot={<div className="re-foot">
        <span className={'re-state' + (state && (state.kind === 'err' || state.kind === 'theirs') ? ' err' : '')} role="status">{busy ? 'Saving…' : said}</span>
        <span style={{ flex: 1 }} />
        {state && state.kind === 'theirs' && <button type="button" className="btn-ghost" onClick={() => { setMd(state.theirs); setBase(state.theirs); setState(null); }}>Open the saved ones</button>}
        {state && state.kind === 'theirs' && <button type="button" className="btn-ghost" onClick={() => save(true)}>Save mine over them</button>}
        <button type="button" className="btn-ghost" onClick={close}>Close</button>
        <button type="button" className="btn btn-primary" disabled={!dirty || busy || (!!state && state.kind === 'theirs')} onClick={() => save(false)}>{icoL('upload-cloud')}Save notes</button>
      </div>} />
  );
}

/* ---- My versions page (instructor tier; spec: max-width 940px rows) ------ */
function VersionsPage({ token, onBack, onAssign, onEdit, onAuthGone, onChanged }) {
  const [versions, setVersions] = useState(null);
  const [err, setErr] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [sharing, setSharing] = useState(null);
  const [noting, setNoting] = useState(null); // the version whose notes are open
  const [copiedWhat, setCopiedWhat] = useState(null);
  const bundleNewRef = useRef(null);
  const bundleReplaceRef = useRef(null);
  const importForRef = useRef(null);

  async function api(method, path, body) {
    const headers = { Authorization: token };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const r = await fetch(path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body) });
    if (r.status === 401) { onAuthGone(); throw new Error('Signed out. Please sign in again.'); }
    const text = await r.text();
    let j = null; try { j = JSON.parse(text); } catch (e) {}
    if (!r.ok) throw new Error(window.ComposeAuthoring.saveRefusal(r.status, j));
    return j;
  }
  async function refresh() {
    try {
      const j = await api('GET', '/api/collections/versions/records?sort=-updated&perPage=200');
      setVersions((j && j.items) || []);
      if (onChanged) onChanged(); // S58: keep the App's My-versions sidebar rows fresh
    }
    catch (e) { setErr('Could not load your versions: ' + e.message); }
  }
  useEffect(() => { refresh(); }, []);

  function sheetsOf(v) {
    const b = v.bundle || {};
    const list = b.worksheets || b.exercises || [];
    return list.map((w) => {
      let obj = w.content;
      if (!obj && typeof w.text === 'string') { try { obj = JSON.parse(w.text); } catch (e) { obj = null; } }
      const n = obj && Array.isArray(obj.exercises)
        ? obj.exercises.reduce((a, g) => a + ((g.items || g.derivations || g.trees || []).length), 0) : 0;
      return { key: w.key, title: (obj && obj.title) || w.title || w.key, n: n };
    });
  }
  function copy(what, text) {
    navigator.clipboard.writeText(text).then(() => { setCopiedWhat(what); setTimeout(() => setCopiedWhat(null), 1500); });
  }
  async function patch(v, data) {
    try { await api('PATCH', '/api/collections/versions/records/' + v.id, data); await refresh(); }
    catch (e) { setErr('Update failed: ' + e.message); }
  }
  async function del(v) {
    if (!window.confirm('Delete "' + v.title + '"? The student link /v/' + v.slug + ' and its unlock code stop working. This cannot be undone.')) return;
    try { await api('DELETE', '/api/collections/versions/records/' + v.id); await refresh(); }
    catch (e) { setErr('Delete failed: ' + e.message); }
  }
  function rename(v) {
    const title = window.prompt('The name of this version, which its students see:', v.title);
    if (title && title.trim() && title.trim() !== v.title) patch(v, { title: title.trim() });
  }
  // S216: the version whose colours are shown, a row under its name
  const [colouring, setColouring] = useState(null);
  function closeNotes() {
    const id = noting.id; setNoting(null);
    requestAnimationFrame(() => { const b = document.querySelector('[data-notes-of="' + id + '"]'); if (b) b.focus(); });
  }
  async function newCode(v) {
    if (!window.confirm('Generate a new unlock code for "' + v.title + '"? The old code stops working immediately.')) return;
    setBusyId(v.id);
    try {
      const j = await api('POST', '/api/compose/new-code', { version: v.id });
      setVersions((list) => (list || []).map((x) => x.id === v.id ? Object.assign({}, x, { unlockCode: j.unlockCode }) : x));
    } catch (e) { setErr('New code failed: ' + e.message); }
    setBusyId(null);
  }
  async function create() {
    const title = window.prompt('Name for the new version (students will see this):', 'My course');
    if (!title || !title.trim()) return;
    try {
      const v = await api('POST', '/api/collections/versions/records', {
        title: title.trim(),
        bundle: { compose_bundle: 1, title: title.trim(), chapters: [], worksheets: [] },
        mode: 'practice',
      });
      setErr(null); await refresh(); setOpenId(v.id);
    } catch (e) { setErr('Create failed: ' + e.message); }
  }
  function readBundleFile(f, cb) {
    f.text().then((text) => {
      let obj;
      try { obj = JSON.parse(text); } catch (e) { setErr('Import failed: not valid JSON. ' + e.message); return; }
      const errs = composeValidateBundleStruct(obj, text.length);
      if (errs.length) { setErr('Import rejected:\n• ' + errs.slice(0, 8).join('\n• ')); return; }
      cb(obj);
    });
  }
  function createFromBundle(ev) {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    readBundleFile(f, async (obj) => {
      try {
        const v = await api('POST', '/api/collections/versions/records', {
          title: obj.title || f.name.replace(/\.compose-bundle\.json$/i, ''),
          bundle: obj, mode: 'practice',
        });
        setErr(null); await refresh(); setOpenId(v.id);
      } catch (e) { setErr('Create from bundle failed: ' + e.message); }
    });
  }
  function replaceBundle(ev) {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    const v = importForRef.current;
    importForRef.current = null;
    if (!f || !v) return;
    readBundleFile(f, (obj) => {
      const n = ((obj.worksheets || obj.exercises) || []).length;
      if (!window.confirm('Replace the worksheets of "' + v.title + '" with the imported bundle (' + n + ' worksheets)?')) return;
      patch(v, { bundle: obj });
    });
  }

  return (
    <div className="page-view vd-wrap">
      <div className="vd-inner">
        <div className="page-crumb-row">
          <button type="button" className="page-back" onClick={onBack} title="Back to practice" aria-label="Back to practice">‹</button>
          <span className="page-crumb">Account home</span>
        </div>
        <div className="vd-head">
          <div className="vd-head-main">
            <h1 className="vd-title">My versions</h1>
            <div className="vd-sub">A version is a hosted collection of worksheets with its own student link and unlock code. Open one to see what's inside it. Edits go live at the same address.</div>
          </div>
          <div className="vd-head-actions">
            <button type="button" className="btn btn-primary" onClick={create}>+ New version</button>
            <button type="button" className="btn-ghost" title="Start a version from a .compose-bundle.json file" onClick={() => { if (bundleNewRef.current) bundleNewRef.current.click(); }}>{icoL('upload')}New from bundle…</button>
          </div>
        </div>
        {err && <div className="vd-err" onClick={() => setErr(null)} title="Click to dismiss">{err}</div>}
        {versions === null ? <div className="vd-empty">Loading…</div>
          : versions.length === 0 ? (
            <div className="vd-none">
              <div className="vd-none-glyph" aria-hidden="true">◈</div>
              <div className="vd-none-title">No versions yet</div>
              <div className="vd-none-sub">A version bundles the worksheets one class sees and gives them a single link. Make one now, or start from a colleague's bundle.</div>
            </div>
          ) : versions.map((v) => {
            const sheets = sheetsOf(v);
            const derivN = sheets.reduce((a, w) => a + w.n, 0);
            const isOpen = openId === v.id;
            return (
              <div className={['vd-row', composeColourClass(v.colour)].filter(Boolean).join(' ')} key={v.id}>
                <div className="vd-row-head" onClick={() => setOpenId(isOpen ? null : v.id)}>
                  <button type="button" className="vd-caret" aria-expanded={isOpen} aria-label={'Worksheets and unlock code of ' + v.title}
                    onClick={(e) => { e.stopPropagation(); setOpenId(isOpen ? null : v.id); }}><span aria-hidden="true">{isOpen ? '▾' : '▸'}</span></button>
                  <div className="vd-row-main">
                    <div className="vd-row-titleline">
                      <span className="vd-row-title">{v.title}</span>
                      <button type="button" className={'vd-state' + (v.published ? '' : ' off')}
                        title={v.published ? 'Published: students can open the link and redeem the code. Click to unpublish.' : 'Unpublished: the student link returns 404. Click to publish.'}
                        onClick={(e) => { e.stopPropagation(); patch(v, { published: !v.published }); }}>
                        {v.published ? '● live' : '○ hidden'}
                      </button>
                    </div>
                    <div className="vd-row-meta">
                      <a className="vd-slug mono" href={'/v/' + v.slug} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()}>/v/{v.slug}</a>
                      <button type="button" className="vd-link-btn" onClick={(e) => { e.stopPropagation(); copy(v.id + ':url', window.location.origin + '/v/' + v.slug); }}>{copiedWhat === v.id + ':url' ? '✓ copied' : <>{icoL('copy', 12)}copy link</>}</button>
                      <span className="vd-sep" aria-hidden="true">·</span>
                      <button type="button" className="vd-link-btn" title="Give this version another name" onClick={(e) => { e.stopPropagation(); rename(v); }}>rename</button>
                      <span className="vd-sep" aria-hidden="true">·</span>
                      <button type="button" className="vd-link-btn" data-colour-of={v.id} aria-expanded={colouring === v.id} title="The colour of this version's headings, which its students see"
                        aria-label={'Colour of ' + v.title + ': ' + (COMPOSE_COLOURS[v.colour] || 'none')} onClick={(e) => { e.stopPropagation(); setColouring(colouring === v.id ? null : v.id); }}><span className="vd-swatch" aria-hidden="true" />colour</button>
                      <span className="vd-sep" aria-hidden="true">·</span>
                      <span>{sheets.length} worksheet{sheets.length === 1 ? '' : 's'}, {derivN} derivation{derivN === 1 ? '' : 's'}</span>
                      <span className="vd-sep" aria-hidden="true">·</span>
                      <span title="Times the student link has been opened">{v.opens || 0} opens</span>
                      <span className="vd-sep" aria-hidden="true">·</span>
                      <span>updated {String(v.updated || '').slice(0, 10)}</span>
                    </div>
                  </div>
                  <div className="vd-row-actions" onClick={(e) => e.stopPropagation()}>
                    {onEdit && <button type="button" className="vd-btn" title="Open this version's worksheets in the in-app editor" onClick={() => onEdit(v)}>{icoL('edit-3', 13)}Edit</button>}
                    {onAssign && <button type="button" className="vd-btn" title="Choose which worksheets this class sees (Assign & share)" onClick={() => onAssign(v.id)}>{icoL('users', 13)}Assign</button>}
                    <button type="button" className="vd-btn" title="Share: QR code, link, printable handout" onClick={() => setSharing(v)}>{icoL('share', 13)}Share</button>
                    <button type="button" className="vd-btn vd-del" title="Delete this version" onClick={() => del(v)}>✕</button>
                  </div>
                </div>
                {colouring === v.id && (
                  <fieldset className="vd-colours" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setColouring(null); const b = document.querySelector('[data-colour-of="' + v.id + '"]'); if (b) b.focus(); } }}>
                    <legend>Colour</legend>
                    {[['', 'None']].concat(Object.entries(COMPOSE_COLOURS)).map(([k, name]) => {
                      const on = k ? v.colour === k : !composeColourClass(v.colour);
                      return (
                        <label key={k || 'none'} className={['vd-colour', composeColourClass(k), on ? 'on' : ''].filter(Boolean).join(' ')}>
                          <input type="radio" name={'colour-' + v.id} checked={on} onChange={() => patch(v, { colour: k })} />
                          <span className="vd-swatch" aria-hidden="true" />{name}
                        </label>
                      );
                    })}
                  </fieldset>
                )}
                {isOpen && (
                  <div className="vd-row-body">
                    {sheets.map((w) => (
                      <div className="vd-ws" key={w.key}>
                        <div className="vd-ws-main">
                          <div className="vd-ws-title">{w.title}</div>
                          <div className="vd-ws-meta"><span className="mono">{w.key}</span><span className="vd-sep" aria-hidden="true">·</span><span>{w.n} derivation{w.n === 1 ? '' : 's'}</span></div>
                        </div>
                        {onEdit && <button type="button" className="vd-btn" title="Edit this worksheet in the app editor" onClick={() => onEdit(v, w.key)}>{icoL('edit-3', 13)}Edit</button>}
                      </div>
                    ))}
                    {sheets.length === 0 && <div className="vd-ws-none">No worksheets yet. Open the editor and choose Save, or import a bundle below.</div>}
                    <div className="vd-row-foot">
                      <div className="vd-code-box">
                        <span className="vd-code-kicker">Unlock code</span>
                        <span className="vd-code mono">{v.unlockCode || '—'}</span>
                        <button type="button" className="vd-btn" title="Copy the unlock code" onClick={() => copy(v.id + ':code', v.unlockCode || '')}>{copiedWhat === v.id + ':code' ? '✓ copied' : <>{icoL('copy', 13)}Copy</>}</button>
                        <button type="button" className="vd-btn" disabled={busyId === v.id} title="Generate a new code. The old one stops working" onClick={() => newCode(v)}>{busyId === v.id ? '…' : <>{icoL('refresh-cw', 13)}New code</>}</button>
                      </div>
                      <span className="vd-flex" />
                      <button type="button" className="vd-btn" data-notes-of={v.id} title="The notes its students read in the Notes tab" onClick={() => setNoting(v)}>{icoL('file-text', 13)}{(v.notes || '').trim() ? 'Edit notes' : 'Add notes'}</button>
                      <button type="button" className="vd-btn" title="Download the companion bundle as a file" onClick={() => window.composeDownload((v.slug || 'version') + '.compose-bundle.json', JSON.stringify(v.bundle, null, 2), 'application/json')}>{icoL('download', 13)}bundle.json</button>
                      <button type="button" className="vd-btn" title="Import a bundle file (replaces this version's worksheets)" onClick={() => { importForRef.current = v; if (bundleReplaceRef.current) bundleReplaceRef.current.click(); }}>{icoL('upload', 13)}Replace bundle…</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        <input ref={bundleNewRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={createFromBundle} />
        <input ref={bundleReplaceRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={replaceBundle} />
        {sharing && <VersionShareModal v={sharing} token={token} onClose={() => setSharing(null)}
          onCode={(id, uc) => { setVersions((list) => (list || []).map((x) => x.id === id ? Object.assign({}, x, { unlockCode: uc }) : x)); setSharing((sh) => sh && sh.id === id ? Object.assign({}, sh, { unlockCode: uc }) : sh); }} />}
        {noting && <VersionNotes key={noting.id} v={noting} api={api} onSaved={refresh} onClose={closeNotes} />}
      </div>
    </div>
  );
}

/* ===========================================================================
   N5 (S33) — the sharing pivot: unlock dialog (students enter a code),
   "My classes" (enrolled versions fetched via /api/compose/my-classes) and
   the instructor Assign & share page. Prototype metrics: 392px dialog,
   assign columns 1 1 420px / 1 1 400px (right sunken).
   =========================================================================== */
/* S129: Tab stays inside an open dialog, round from the last control to the first. */
function keepTabIn(e, box) {
  if (e.key !== 'Tab' || !box) return;
  const f = [...box.querySelectorAll('button, textarea, select, input:not([tabindex="-1"]), a[href]')].filter((x) => !x.disabled && x.offsetParent !== null);
  if (!f.length) return;
  const at = document.activeElement, inside = box.contains(at);
  if (e.shiftKey && (at === f[0] || !inside)) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && (at === f[f.length - 1] || !inside)) { e.preventDefault(); f[0].focus(); }
}

window.composeKeepTabIn = keepTabIn;

function UnlockDialog({ token, initialCode, initialError, auto, onClose, onSignin, onRedeem, onCurated }) {
  const [code, setCode] = useState(initialCode || '');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(initialError ? { kind: 'err', msg: initialError } : null); // { kind: 'ok' | 'err', msg }
  const [needSignin, setNeedSignin] = useState(false);
  const inputRef = useRef(null);
  useEffect(() => {
    const opener = document.activeElement;
    if (inputRef.current) inputRef.current.focus();
    return () => { try { if (opener && opener.focus) opener.focus(); } catch (e) {} };
  }, []);
  // S118: a code that came with a link needs no second press
  useEffect(() => { if (auto && initialCode) submit(); }, []);
  async function submit(ev) {
    if (ev) ev.preventDefault();
    const c = code.trim().toUpperCase();
    if (!c || busy) return;
    // S43: curated library codes resolve client-side FIRST (they shadow
    // server codes) and work with no account at all.
    const entry = composeCuratedByCode(c);
    if (entry) {
      setResult({ kind: 'ok', msg: 'Unlocked: “' + entry.title + '” is joining your worksheet list…' });
      if (onCurated) onCurated(entry);
      return;
    }
    // Class codes (instructor-hosted versions) need an account: the unlock
    // sticks to it and follows the student between devices.
    if (!token) { setNeedSignin(true); return; }
    setBusy(true); setResult(null);
    try {
      const got = await onRedeem(c, token);
      if (got.opened) return;   // the class is on the stage, and the dialog closed
      setResult({ kind: 'ok', msg: '“' + got.title + '” is in My classes. It has no worksheets yet.' });
    } catch (e) { setResult({ kind: 'err', msg: e.message || String(e) }); }
    setBusy(false);
  }
  return (
    <div className="pal-scrim ul-scrim" onClick={onClose}>
      <div className="ul-dialog" role="dialog" aria-modal="true" aria-label="Unlock a worksheet" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => keepTabIn(e, e.currentTarget)}>
        <div className="ul-head">
          <div className="ul-title">Unlock a worksheet</div>
          <button type="button" className="ul-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={submit}>
          <div className="ul-sub">Enter the code word from your instructor, a worksheet page, or a handout. Library codes work without an account; class codes need you to be signed in.</div>
          <input ref={inputRef} className="ul-input" value={code}
            onChange={(e) => { setCode(e.target.value); if (result) setResult(null); if (needSignin) setNeedSignin(false); }}
            placeholder="e.g. Q7TPKX" aria-label="Unlock code" autoComplete="off" spellCheck="false" />
          {result && <div className={'ul-msg ' + result.kind} role={result.kind === 'err' ? 'alert' : 'status'}>{result.msg}</div>}
          {needSignin && !result && <div className="ul-msg" role="alert">This is no library code. If your instructor gave it to you for a class, create an account or log in, and the class opens. Otherwise check the spelling.</div>}
          {result && result.kind === 'ok'
            ? <button type="button" className="btn btn-primary ul-submit" onClick={onClose}>Done</button>
            : needSignin
              ? <><button type="button" className="btn btn-primary ul-submit" onClick={() => onSignin('register', code.trim().toUpperCase())}>Create an account</button>
                <button type="button" className="btn-ghost ul-submit ul-login" onClick={() => onSignin('login', code.trim().toUpperCase())}>Log in</button></>
              : <button type="submit" className="btn btn-primary ul-submit" disabled={busy || !code.trim()}>{busy ? '…' : 'Unlock'}</button>}
        </form>
      </div>
    </div>
  );
}

/* ---- Send feedback (S121) --------------------------------------------------
   For anyone, with no account. What goes with the message is listed in full
   and can be left out. An unsent message is kept while the page is open, so
   closing the form to look something up loses nothing. */
let feedbackDraft = { kind: 'problem', message: '', email: '', attach: true };
function FeedbackDialog({ context, onClose }) {
  const [d, setD] = useState(feedbackDraft);
  const [state, setState] = useState({ busy: false, err: '', sent: false });
  const boxRef = useRef(null), textRef = useRef(null), doneRef = useRef(null), trapRef = useRef(null);
  const put = (x) => { feedbackDraft = Object.assign({}, feedbackDraft, x); setD(feedbackDraft); if (state.err) setState({ busy: false, err: '', sent: false }); };
  useEffect(() => {
    const opener = document.activeElement;
    if (textRef.current) textRef.current.focus();
    return () => { try { if (opener && opener.focus) opener.focus(); } catch (e) {} };
  }, []);
  useEffect(() => { if (state.sent && doneRef.current) doneRef.current.focus(); }, [state.sent]);
  async function send(ev) {
    ev.preventDefault();
    if (state.busy) return;
    if (!d.message.trim()) { setState({ busy: false, err: 'Write a message first.', sent: false }); if (textRef.current) textRef.current.focus(); return; }
    setState({ busy: true, err: '', sent: false });
    try {
      const body = { kind: d.kind, message: d.message, email: d.email.trim(), website: trapRef.current ? trapRef.current.value : '' };
      if (d.attach) body.context = context;
      const r = await fetch('/api/compose/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .catch(() => { throw new Error('The server could not be reached. Your message is still here: check your connection and send it again.'); });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(r.status === 429 ? 'Many messages are arriving at once. Your message is still here: send it again in a minute.' : j.error || 'The message was not sent. It is still here: try again in a minute.');
      feedbackDraft = { kind: 'problem', message: '', email: d.email, attach: d.attach };
      setState({ busy: false, err: '', sent: true });
    } catch (e) { setState({ busy: false, err: e.message || String(e), sent: false }); }
  }
  function onKeyDown(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    keepTabIn(e, boxRef.current);
  }
  const rows = [['Worksheet', context.sheet], ['Exercise', context.exercise], ['COMPOSE version', context.version], ['Layout', context.layout], ['Browser', context.browser]].filter(([, v]) => v);
  return (
    <div className="pal-scrim ul-scrim" onClick={onClose}>
      <div className="ul-dialog fbk-dialog" ref={boxRef} role="dialog" aria-modal="true" aria-label="Send feedback" onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
        <div className="ul-head">
          <div className="ul-title">Send feedback</div>
          <button type="button" className="ul-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        {state.sent ? (
          <div>
            <div className="ul-msg ok" role="status">Your message has been sent. Thank you.</div>
            <button type="button" ref={doneRef} className="btn btn-primary ul-submit" onClick={onClose}>Done</button>
          </div>
        ) : (
          <form onSubmit={send} noValidate>
            <div className="ul-sub">For Thomas Stephen, who runs COMPOSE. No account is needed.</div>
            <fieldset className="fbk-kinds"><legend className="sr-only">What it is about</legend>
              {[['problem', 'A problem'], ['idea', 'A feature request'], ['other', 'Other feedback']].map(([k, label]) => (
                <label key={k} className={'fbk-kind' + (d.kind === k ? ' on' : '')}><input type="radio" name="fbk-kind" checked={d.kind === k} onChange={() => put({ kind: k })} /> {label}</label>
              ))}
            </fieldset>
            <label className="fbk-label" htmlFor="fbk-text">Message</label>
            <textarea id="fbk-text" ref={textRef} className="fbk-text" rows={5} maxLength={4000} value={d.message} onChange={(e) => put({ message: e.target.value })}
              placeholder={d.kind === 'problem' ? 'What you did, what happened, and what you expected' : d.kind === 'idea' ? 'What you would like to be able to do, and what it would help with' : ''} />
            <label className="fbk-label" htmlFor="fbk-email">Your email, if you would like a reply</label>
            <input id="fbk-email" className="ul-input fbk-email" type="email" autoComplete="email" maxLength={200} value={d.email} onChange={(e) => put({ email: e.target.value })} />
            <div className="fbk-trap" aria-hidden="true"><input ref={trapRef} type="text" name="website" tabIndex={-1} autoComplete="off" /></div>
            <label className="fbk-attach"><input type="checkbox" checked={d.attach} onChange={(e) => put({ attach: e.target.checked })} /> Send these details with it</label>
            <dl className={'fbk-details' + (d.attach ? '' : ' off')}>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            {state.err && <div className="ul-msg err" role="alert">{state.err}</div>}
            <button type="submit" className="btn btn-primary ul-submit" disabled={state.busy}>{state.busy ? 'Sending…' : 'Send'}</button>
            <div className="fbk-foot">Your account, if you have one, is not sent. Problems can also be reported on <a href="https://github.com/Vrier/compose/issues" target="_blank" rel="noopener noreferrer">GitHub</a>. <a href="/privacy/" target="_blank" rel="noopener">What is kept, and for how long</a>.</div>
          </form>
        )}
      </div>
    </div>
  );
}

/* ---- Feedback received (S145) ----------------------------------------------
   What the form above brought in, for the account that runs COMPOSE
   (users.feedback_admin; the routes are in pb_hooks/feedback.pb.js). A message
   is new, planned or done, and may have a note. */
const FBK_STATES = [['new', 'New'], ['planned', 'Planned'], ['done', 'Done']];
const FBK_KINDS = [['', 'Everything'], ['problem', 'Problems'], ['idea', 'Requests'], ['other', 'Other']];
const FBK_KIND = { problem: 'Problem', idea: 'Feature request', other: 'Other' };
// the reader's own mail program, with the message quoted under an empty line
function feedbackReply(m) {
  const said = m.message.length > 1200 ? m.message.slice(0, 1200) + ' …' : m.message;
  const body = '\n\nOn ' + feedbackDay(m.created) + ' you wrote:\n' + said.split('\n').map((l) => '> ' + l).join('\n');
  return 'mailto:' + encodeURIComponent(m.email).replace(/%40/g, '@') + '?subject=' + encodeURIComponent('Your message about COMPOSE') + '&body=' + encodeURIComponent(body.replace(/\n/g, '\r\n'));
}
function feedbackDay(created) {
  const d = new Date(String(created).replace(' ', 'T'));
  return isNaN(d) ? '' : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric', hour: '2-digit', minute: '2-digit' });
}
function FeedbackMessage({ m, onState, onNote }) {
  const [note, setNote] = useState(null); // the draft while it is being written
  const [saving, setSaving] = useState(false);
  const c = m.context || {};
  const sent = [c.version && 'version ' + c.version, c.layout].filter(Boolean).join(', ');
  const noteId = 'fbr-note-' + m.id;
  return (
    <article className={'fbr' + (m.fresh ? ' fresh' : '')} aria-label={(FBK_KIND[m.kind] || 'Message') + ', ' + feedbackDay(m.created)}>
      <div className="fbr-top">
        <span className={'fbr-kind ' + m.kind}>{FBK_KIND[m.kind] || m.kind}</span>
        <span className="fbr-day">{feedbackDay(m.created)}</span>
        {m.fresh && <span className="fbr-fresh">Unread</span>}
      </div>
      <p className="fbr-text">{m.message}</p>
      {(c.sheet || c.exercise || sent || m.email) && (
        <dl className="fbr-details">
          {m.email && <div><dt>From</dt><dd>{m.email}</dd></div>}
          {c.sheet && <div><dt>Worksheet</dt><dd>{c.sheet}</dd></div>}
          {c.exercise && <div><dt>Exercise</dt><dd>{c.exercise}</dd></div>}
          {(sent || c.browser) && <div><dt>Sent with</dt><dd>{sent}{c.browser && <details><summary>Browser</summary>{c.browser}</details>}</dd></div>}
        </dl>
      )}
      {note === null ? (m.note && <div className="fbr-note"><b>Note</b> {m.note}</div>) : (
        <form className="fbr-write" onSubmit={(e) => { e.preventDefault(); setSaving(true); onNote(m, note).then((ok) => { setSaving(false); if (ok) setNote(null); }); }}>
          <label className="fbk-label" htmlFor={noteId}>Note, which only you see</label>
          <textarea id={noteId} className="fbk-text" rows={2} maxLength={2000} value={note} autoFocus onChange={(e) => setNote(e.target.value)} />
          <div className="fbr-acts">
            <button type="submit" className="btn-ghost pg-btn" disabled={saving}>{saving ? 'Saving…' : 'Save note'}</button>
            <button type="button" className="btn-ghost pg-btn" onClick={() => setNote(null)}>Cancel</button>
          </div>
        </form>
      )}
      <div className="fbr-acts">
        <span className="seg-mini" role="group" aria-label="What becomes of it">
          {FBK_STATES.map(([k, label]) => <button type="button" key={k} className={'seg-mini-btn' + (m.state === k ? ' on' : '')} aria-pressed={m.state === k} onClick={() => { if (m.state !== k) onState(m, k); }}>{label}</button>)}
        </span>
        {m.email && <a className="btn-ghost pg-btn" href={feedbackReply(m)}>{icoL('mail')}Reply</a>}
        {note === null && <button type="button" className="btn-ghost pg-btn" onClick={() => setNote(m.note || '')}>{icoL('edit-3')}{m.note ? 'Change note' : 'Add a note'}</button>}
      </div>
    </article>
  );
}
function FeedbackPage({ token, onBack, onAuthGone, onCount }) {
  const [state, setState] = useState('new');
  const [kind, setKind] = useState('');
  const [got, setGot] = useState(null);   // null | { items, more, counts }
  const [err, setErr] = useState('');
  const [moved, setMoved] = useState(null); // the last change of state, to take back
  const ask = useRef(0);
  const saidRef = useRef(null);
  async function api(method, path, body) {
    const r = await fetch('/api/compose/feedback' + path, { method, headers: Object.assign({ Authorization: token }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined })
      .catch(() => { throw new Error('The server could not be reached. Check your connection and try again.'); });
    if (r.status === 401) { onAuthGone(); throw new Error('Signed out. Sign in again.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'The server did not answer as it should (' + r.status + ').');
    return j;
  }
  function took(counts) { if (onCount) onCount(counts.new); }
  async function load(skip) {
    const mine = ++ask.current;
    try {
      const j = await api('GET', '?state=' + state + '&kind=' + kind + '&skip=' + skip);
      if (mine !== ask.current) return;
      const items = j.items.map((m) => Object.assign({}, m, { fresh: !m.seen }));
      setErr('');
      setGot((g) => ({ items: skip && g ? g.items.concat(items.filter((m) => !g.items.some((x) => x.id === m.id))) : items, more: j.more, counts: j.counts }));
      took(j.counts);
      const ids = items.filter((m) => m.fresh).map((m) => m.id);
      if (ids.length) api('POST', '/seen', { ids }).catch(() => {});
    } catch (e) { if (mine === ask.current) setErr(e.message); }
  }
  useEffect(() => { setGot((g) => g && { items: null, more: false, counts: g.counts }); load(0); }, [state, kind]);
  async function change(m, body) {
    const j = await api('PATCH', '/' + m.id, body);
    setErr(''); took(j.counts);
    return j;
  }
  function moveTo(m, to) {
    const from = m.state;
    change(m, { state: to }).then((j) => {
      setGot((g) => ({ items: g.items.filter((x) => x.id !== m.id), more: g.more, counts: j.counts }));
      setMoved({ m: Object.assign({}, m, { state: to }), from });
      if (saidRef.current) saidRef.current.focus();
    }).catch((e) => setErr(e.message));
  }
  function takeBack() {
    const { m, from } = moved;
    change(m, { state: from }).then(() => { setMoved(null); load(0); }).catch((e) => setErr(e.message));
  }
  function write(m, note) {
    return change(m, { note }).then((j) => {
      setGot((g) => Object.assign({}, g, { items: g.items.map((x) => (x.id === m.id ? Object.assign({}, x, { note: j.item.note }) : x)) }));
      return true;
    }).catch((e) => { setErr(e.message); return false; });
  }
  const label = (k) => FBK_STATES.find((x) => x[0] === k)[1];
  const n = got && got.counts;
  return (
    <div className="page-view pg-wrap">
      <div className="pg-inner fbr-page">
        <div className="page-crumb-row">
          <button type="button" className="page-back" onClick={onBack} title="Back to practice" aria-label="Back to practice">‹</button>
          <span className="page-crumb">Worksheets · Feedback received</span>
        </div>
        <h1 className="pg-title">Feedback received</h1>
        <div className="pg-sub">What the Send feedback form has brought in. Only your account opens this page.</div>
        <div className="fbr-filters">
          <span className="seg-mini" role="group" aria-label="Which messages">
            {FBK_STATES.map(([k, l]) => <button type="button" key={k} className={'seg-mini-btn' + (state === k ? ' on' : '')} aria-pressed={state === k} onClick={() => { setMoved(null); setState(k); }}>{l}{n ? ' ' + n[k] : ''}</button>)}
          </span>
          <select className="fbr-kinds" aria-label="Which kind" value={kind} onChange={(e) => { setMoved(null); setKind(e.target.value); }}>
            {FBK_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        {err && <div className="ul-msg err" role="alert">{err} <button type="button" className="btn-ghost pg-btn" onClick={() => load(0)}>Try again</button></div>}
        {moved && <div className="fbr-moved" ref={saidRef} tabIndex={-1} role="status">Moved to {label(moved.m.state)}. <button type="button" className="btn-ghost pg-btn" onClick={takeBack}>{icoL('rotate-ccw')}Undo</button></div>}
        {!got || !got.items ? (!err && <div className="fbr-none">Loading…</div>)
          : got.items.length ? got.items.map((m) => <FeedbackMessage key={m.id} m={m} onState={moveTo} onNote={write} />)
          : <div className="fbr-none">{(state === 'new' ? 'Nothing new' : state === 'planned' ? 'Nothing planned' : 'Nothing done yet') + (kind ? ' of this kind.' : '.')}</div>}
        {got && got.items && got.more && <button type="button" className="btn-ghost pg-btn fbr-more" onClick={() => load(got.items.length)}>Show more</button>}
      </div>
    </div>
  );
}

/* ---- Change password and delete account (S132) -----------------------------
   The server asks for the password in both, and decides what may be deleted
   (pb_hooks/own_account.pb.js); the reasons it can give are also said here
   beforehand, so that nobody fills in a form that will be refused. */
function AccountDialog({ kind, auth, versions, onClose, onChanged, onDeleted, onVersions, onAuthGone }) {
  const rec = auth.record || {};
  const [cur, setCur] = useState(''), [next, setNext] = useState(''), [again, setAgain] = useState('');
  const [state, setState] = useState({ busy: false, err: '', at: '', done: false, reason: '' });
  const boxRef = useRef(null), curRef = useRef(null), nextRef = useRef(null), againRef = useRef(null), doneRef = useRef(null);
  const del = kind === 'delete';
  const own = (versions || []).length;
  const stop = !del ? '' : (rec.judge || rec.dace_admin || state.reason === 'judge') ? 'judge' : (own > 0 || state.reason === 'versions') ? 'versions' : '';
  useEffect(() => {
    const opener = document.activeElement;
    const first = curRef.current || (boxRef.current && boxRef.current.querySelector('.ul-submit'));
    if (first) first.focus();
    return () => { try { if (opener && opener.isConnected && opener.focus) opener.focus(); } catch (e) {} };
  }, []);
  useEffect(() => { if ((state.done || stop) && doneRef.current) doneRef.current.focus(); }, [state.done, stop]);
  const says = (err, at) => { setState({ busy: false, err, at, done: false, reason: '' }); const r = { current: curRef, password: del ? curRef : nextRef, again: againRef }[at]; if (r && r.current) r.current.focus(); };
  const typing = (set) => (e) => { set(e.target.value); if (state.err) setState((s) => ({ ...s, err: '', at: '' })); };
  async function send(ev) {
    ev.preventDefault();
    if (state.busy) return;
    if (!cur) return says(del ? 'Enter your password.' : 'Enter your current password.', 'current');
    if (!del && next.length < 10) return says('The new password needs at least 10 characters.', 'password');
    if (!del && next !== again) return says('The new password and its repeat are different.', 'again');
    setState({ busy: true, err: '', at: '', done: false, reason: '' });
    let r, j;
    try {
      r = await fetch(del ? '/api/compose/delete-account' : '/api/compose/change-password', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: auth.token },
        body: JSON.stringify(del ? { password: cur } : { current: cur, password: next }) });
      j = await r.json().catch(() => ({}));
    } catch (e) { return says('The server could not be reached. ' + (del ? 'The account has not been deleted.' : 'The password has not been changed.') + ' Check your connection and try again.', ''); }
    if (r.status === 401) { onAuthGone(); return; }
    if (r.status === 429) return says('Too many tries. Wait a minute and try again.', '');
    if (r.status === 409) { setState({ busy: false, err: '', at: '', done: false, reason: j.reason || 'versions' }); return; }
    if (!r.ok) return says(j.error || 'That did not work. Try again in a minute.', j.field || '');
    if (del) { onDeleted(); setState({ busy: false, err: '', at: '', done: true, reason: '' }); return; }
    onChanged(j.token);
    setState({ busy: false, err: '', at: '', done: true, reason: '' });
  }
  const title = del ? 'Delete account' : 'Change password';
  const field = (id, label, ref, value, set, at, auto) => (
    <React.Fragment>
      <label className="fbk-label" htmlFor={id}>{label}</label>
      <input id={id} ref={ref} className="ul-input fbk-email" type="password" autoComplete={auto} value={value} onChange={typing(set)}
        aria-invalid={state.at === at || undefined} aria-describedby={state.at === at && state.err ? 'acct-err' : undefined} />
    </React.Fragment>
  );
  return (
    <div className="pal-scrim ul-scrim" onClick={onClose}>
      <div className="ul-dialog fbk-dialog" ref={boxRef} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; } keepTabIn(e, boxRef.current); }}>
        <div className="ul-head">
          <div className="ul-title">{title}</div>
          <button type="button" className="ul-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        {state.done ? (
          <div>
            <div className="ul-msg ok" role="status">{del ? 'Your account has been deleted.' : 'Your password has been changed. Other devices signed in to this account are signed out.'}</div>
            {del && <div className="ul-sub">What you have solved in this browser is still here.</div>}
            <button type="button" ref={doneRef} className="btn btn-primary ul-submit" onClick={onClose}>Done</button>
          </div>
        ) : stop === 'versions' ? (
          <div role="status">
            <div className="ul-sub acct-text">This account has versions of worksheets that classes may be using. Delete them under My versions first. Their students then lose the class. To keep a copy, save it there with <b>bundle.json</b> before you delete it.</div>
            <button type="button" ref={doneRef} className="btn btn-primary ul-submit" onClick={onVersions}>Open My versions</button>
          </div>
        ) : stop === 'judge' ? (
          <div role="status">
            <div className="ul-sub acct-text">This account is also used for DACE, whose judgements are kept with it. To have it deleted, write to <a href="mailto:tom.stephen64@gmail.com">tom.stephen64@gmail.com</a>.</div>
            <button type="button" ref={doneRef} className="btn btn-primary ul-submit" onClick={onClose}>Close</button>
          </div>
        ) : (
          <form onSubmit={send} noValidate>
            {del ? (
              <div className="ul-sub acct-text">This deletes <b>{rec.email || 'your account'}</b> from the server, with the progress saved there and your place in any class. It cannot be undone. What you have solved in this browser stays in it.</div>
            ) : (
              <div className="ul-sub acct-text">For <b>{rec.email || 'your account'}</b>. The server sends no email, so a forgotten password can only be reset by the administrator.</div>
            )}
            <input className="sr-only" type="text" name="username" autoComplete="username" value={rec.email || ''} readOnly tabIndex={-1} aria-hidden="true" />
            {field('acct-cur', del ? 'Your password' : 'Current password', curRef, cur, setCur, del ? 'password' : 'current', 'current-password')}
            {!del && field('acct-next', 'New password, at least 10 characters', nextRef, next, setNext, 'password', 'new-password')}
            {!del && field('acct-again', 'New password again', againRef, again, setAgain, 'again', 'new-password')}
            {state.err && <div className="ul-msg err" id="acct-err" role="alert">{state.err}</div>}
            <button type="submit" className={'btn btn-primary ul-submit' + (del ? ' acct-del' : '')} disabled={state.busy}>{state.busy ? '…' : del ? 'Delete my account' : 'Change password'}</button>
            {del && <button type="button" className="btn-ghost ul-submit ul-login" onClick={onClose}>Keep the account</button>}
          </form>
        )}
      </div>
    </div>
  );
}

/* ---- Assign & share page (instructor tier) --------------------------------
   Left column: checkboxes over every worksheet the instructor can reach
   (the same catalogue the app itself shows — built-ins + user worksheets).
   Right sunken column: the running selection, the unlock code (large,
   copyable, regenerable) and the published toggle. Saving REPLACES the
   version's worksheet list via the normal versions PATCH — the server
   re-validates the bundle with the real engine. */
function AssignPage({ token, initialVersionId, catalogue: library, onBack, onAuthGone }) {
  const [versions, setVersions] = useState(null);
  const [err, setErr] = useState(null);
  const [vid, setVid] = useState(initialVersionId || null);
  // S177: a worksheet the version took in before it was renumbered is listed under
  // the key the version has it by, so that it shows as chosen and is not added twice
  const catalogue = React.useMemo(() => {
    const of = (versions || []).find((x) => x.id === vid), has = new Set(of ? window.ComposeAuthoring.assignedRows(of.bundle).map((r) => r.key) : []);
    return library.map((c) => { const was = c.mine ? null : composeKeyWas(c.key); return was && has.has(was) && !has.has(c.key) ? { ...c, key: was } : c; });
  }, [library, versions, vid]);
  const vidRef = useRef(vid); vidRef.current = vid;
  const [sel, setSel] = useState(null); // ordered [{ key, title, text, n, extra }]
  const [filter, setFilter] = useState('');
  const [saveState, setSaveState] = useState(null); // null | 'saving' | 'saved'
  const [copied, setCopied] = useState(false);
  const [busyCode, setBusyCode] = useState(false);

  async function api(method, path, body) {
    const headers = { Authorization: token };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const r = await fetch(path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body) });
    if (r.status === 401) { onAuthGone(); throw new Error('Signed out. Please sign in again.'); }
    const text = await r.text();
    let j = null; try { j = JSON.parse(text); } catch (e) {}
    if (!r.ok) throw new Error(window.ComposeAuthoring.saveRefusal(r.status, j));
    return j;
  }
  function derivCountOf(text) {
    try {
      const obj = JSON.parse(text);
      return Array.isArray(obj.exercises) ? obj.exercises.reduce((a, g) => a + ((g.items || g.derivations || g.trees || []).length), 0) : 0;
    } catch (e) { return 0; }
  }
  function selectionFrom(version) {
    // S115: always the version's own copy (it may have been edited); `extra` only
    // says that the catalogue has no worksheet of that key to list it under
    return window.ComposeAuthoring.assignedRows(version.bundle)
      .map((r) => ({ ...r, n: derivCountOf(r.text), extra: !library.some((c) => c.key === r.key || (!c.mine && composeKeyWas(c.key) === r.key)) }));
  }
  function pick(version) { setVid(version.id); setSel(selectionFrom(version)); setSaveState(null); setErr(null); }
  useEffect(() => {
    api('GET', '/api/collections/versions/records?sort=-updated&perPage=200')
      .then((j) => setVersions((j && j.items) || []))
      .catch((e) => setErr('Could not load your versions: ' + e.message));
  }, []);
  useEffect(() => {
    if (!versions) return;
    if (!vid && versions.length === 1) { pick(versions[0]); return; }
    if (vid && sel === null) { const vv = versions.find((x) => x.id === vid); if (vv) pick(vv); }
  }, [versions]);
  const v = (versions || []).find((x) => x.id === vid) || null;
  const selKeys = new Set((sel || []).map((x) => x.key));
  const [fetching, setFetching] = useState(null); // the key of a library worksheet on its way
  async function toggle(item) {
    setSaveState(null);
    // ticking a worksheet again brings back the version's own copy
    const own = v && selectionFrom(v).find((x) => x.key === item.key);
    if (selKeys.has(item.key)) { setSel((s) => (s || []).filter((x) => x.key !== item.key)); return; }
    let row = own || item;
    if (!row.text) {
      const at = vid;
      setFetching(item.key); setErr(null);
      try {
        const r = await fetch('/files/worksheets/' + item.key + '.compose.json', { credentials: 'same-origin' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        row = { ...item, text: await r.text() };
      } catch (e) { setErr('“' + item.title + '” could not be fetched. Check your connection and tick it again.'); setFetching(null); return; }
      setFetching((k) => (k === item.key ? null : k));
      if (vidRef.current !== at) return; // another version was opened meanwhile
    }
    setSel((s) => ((s || []).some((x) => x.key === row.key) ? s : [...(s || []), row]));
  }
  async function save() {
    if (!v || !sel) return;
    setSaveState('saving'); setErr(null);
    try {
      // the version as it is now: it may have been edited since the page opened
      const now = await api('GET', '/api/collections/versions/records/' + v.id);
      const bundle = window.ComposeAuthoring.assignedBundle(now.bundle, v.bundle, sel, v.title);
      bundle.engineVersion = (window.LC && window.LC.VERSION) || undefined;
      const j = await api('PATCH', '/api/collections/versions/records/' + v.id, { bundle: bundle, basedOn: now.updated });
      setVersions((list) => (list || []).map((x) => x.id === v.id ? j : x));
      setSel(selectionFrom(j));
      setSaveState('saved');
    } catch (e) { setSaveState(null); setErr('Save failed: ' + e.message); }
  }
  async function togglePublished() {
    if (!v) return;
    try {
      const j = await api('PATCH', '/api/collections/versions/records/' + v.id, { published: !v.published });
      setVersions((list) => (list || []).map((x) => x.id === v.id ? j : x));
    } catch (e) { setErr('Update failed: ' + e.message); }
  }
  async function newCode() {
    if (!v) return;
    if (!window.confirm('Generate a new unlock code for "' + v.title + '"? The old code stops working immediately; students already enrolled keep their access.')) return;
    setBusyCode(true);
    try {
      const j = await api('POST', '/api/compose/new-code', { version: v.id });
      setVersions((list) => (list || []).map((x) => x.id === v.id ? Object.assign({}, x, { unlockCode: j.unlockCode }) : x));
    } catch (e) { setErr('New code failed: ' + e.message); }
    setBusyCode(false);
  }

  if (!v) {
    return (
      <div className="page-view as-wrap">
        <div className="as-inner">
          <div className="page-crumb-row">
            <button type="button" className="page-back" onClick={onBack} title="Back to practice" aria-label="Back to practice">‹</button>
            <span className="page-crumb">Assign &amp; share</span>
          </div>
          <h1 className="as-title">Choose what a class sees</h1>
          <div className="as-sub">Pick one of your versions. Each version is one class's worksheet list, student link and unlock code.</div>
          {err && <div className="vd-err" onClick={() => setErr(null)} title="Click to dismiss">{err}</div>}
          {versions === null ? <div className="vd-empty">Loading…</div>
            : versions.length === 0 ? (
              <div className="vd-none">
                <div className="vd-none-glyph" aria-hidden="true">◈</div>
                <div className="vd-none-title">No versions yet</div>
                <div className="vd-none-sub">Create one on the My versions page first, then choose here what its students see.</div>
              </div>
            ) : versions.map((x) => (
              <button type="button" className="as-pick-row" key={x.id} onClick={() => pick(x)}>
                <span className="as-pick-title">{x.title}</span>
                <span className="as-pick-meta">{(((x.bundle && (x.bundle.worksheets || x.bundle.exercises)) || []).length)} worksheets · code <span className="mono">{x.unlockCode || '—'}</span> · {x.published ? 'live' : 'hidden'}</span>
                <span className="as-pick-go" aria-hidden="true">›</span>
              </button>
            ))}
        </div>
      </div>
    );
  }

  const q = filter.trim().toLowerCase();
  const groups = [];
  catalogue.forEach((c) => {
    if (q && !(c.title + ' ' + c.coll + ' ' + c.key).toLowerCase().includes(q)) return;
    let g = groups.find((x) => x.label === c.coll);
    if (!g) { g = { label: c.coll, items: [] }; groups.push(g); }
    g.items.push(c);
  });
  const extras = (sel || []).filter((x) => x.extra && (!q || x.title.toLowerCase().includes(q)));
  const total = catalogue.length + (sel || []).filter((x) => x.extra).length;
  const derivTotal = (sel || []).reduce((a, x) => a + (x.n || 0), 0);
  const savedKeys = ((v.bundle && (v.bundle.worksheets || v.bundle.exercises)) || []).map((w) => w && w.key).join('\n');
  const dirty = sel !== null && sel.map((x) => x.key).join('\n') !== savedKeys;

  return (
    <div className="page-view as-wrap">
      <div className="as-inner">
        <div className="as-head">
          <div className="as-head-main">
            <div className="page-crumb-row">
              <button type="button" className="page-back" onClick={onBack} title="Back to practice" aria-label="Back to practice">‹</button>
              <span className="page-crumb">Assign &amp; share · {v.title}</span>
            </div>
            <h1 className="as-title">Choose what this class sees</h1>
            <div className="as-sub">Pick from the whole library and your own worksheets. Students at the link see only your selection, in this order, and nothing else from the library.</div>
          </div>
          <div className="as-head-actions">
            {versions && versions.length > 1 && (
              <select className="as-switch" aria-label="Switch version" value={vid}
                onChange={(e) => { const vv = versions.find((x) => x.id === e.target.value); if (vv) pick(vv); }}>
                {versions.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
              </select>
            )}
            <span className="as-count">{(sel || []).length} of {total} selected</span>
            <a className="btn-ghost as-open" href={'/v/' + v.slug} target="_blank" rel="noopener">Open as a student</a>
            <button type="button" className="btn btn-primary as-save" disabled={!dirty || saveState === 'saving'} onClick={save}>
              {saveState === 'saving' ? 'Saving…' : (saveState === 'saved' && !dirty) ? '✓ Saved' : 'Save changes'}</button>
          </div>
        </div>
        {err && <div className="vd-err" onClick={() => setErr(null)} title="Click to dismiss">{err}</div>}
        <div className="as-cols">
          <div className="as-left">
            <div className="as-col-head">
              <span className="as-col-title">The library and your worksheets</span>
              <div className="as-filter">
                <span aria-hidden="true">⌕</span>
                <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter…" aria-label="Filter worksheets" />
              </div>
            </div>
            <div className="as-left-scroll">
              {groups.map((g) => (
                <div key={g.label}>
                  <div className="as-group"><span className="as-group-label">{g.label}</span><span className="as-group-note">{g.items.length}</span></div>
                  {g.items.map((c) => {
                    const on = selKeys.has(c.key);
                    return (
                      <button type="button" key={c.key} className={'as-item' + (on ? ' on' : '')} role="checkbox" aria-checked={on} onClick={() => toggle(c)}>
                        <span className={'as-box' + (on ? ' on' : '')} aria-hidden="true">{on ? '✓' : fetching === c.key ? '…' : ''}</span>
                        <span className="as-item-main">
                          <span className="as-item-title">{c.title}</span>
                          <span className="as-item-meta mono">{c.key}</span>
                        </span>
                        <span className="as-badge">{c.n} derivation{c.n === 1 ? '' : 's'}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
              {extras.length > 0 && (
                <div>
                  <div className="as-group"><span className="as-group-label">Already in this version</span><span className="as-group-note">saved on the server</span></div>
                  {extras.map((x) => (
                    <button type="button" key={x.key} className="as-item on" role="checkbox" aria-checked="true" onClick={() => toggle(x)}>
                      <span className="as-box on" aria-hidden="true">✓</span>
                      <span className="as-item-main"><span className="as-item-title">{x.title}</span><span className="as-item-meta mono">{x.key}</span></span>
                      <span className="as-badge">{x.n} derivation{x.n === 1 ? '' : 's'}</span>
                    </button>
                  ))}
                </div>
              )}
              {groups.length === 0 && extras.length === 0 && <div className="as-none">Nothing matches “{filter.trim()}”.</div>}
            </div>
          </div>
          <div className="as-right">
            <div className="as-col-head"><span className="as-col-title">What students get</span><span className="as-col-note">in this order</span></div>
            <div className="as-right-scroll">
              <div className="as-card">
                <div className="as-card-head">Their sidebar will show</div>
                {(sel || []).length > 0 ? (
                  <div className="as-picked">
                    {(sel || []).map((x) => (
                      <div className="as-picked-row" key={x.key}>
                        <span className="as-picked-ring" aria-hidden="true" />
                        <span className="as-picked-main">
                          <span className="as-picked-title">{x.title}</span>
                          <span className="as-picked-key mono">{x.key}</span>
                        </span>
                        <span className="as-picked-n">{x.n} derivation{x.n === 1 ? '' : 's'}</span>
                        <button type="button" className="as-picked-x" title="Remove from this class" aria-label={'Remove ' + x.title} onClick={() => toggle(x)}>✕</button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="as-none">Nothing selected: students would see an empty worksheet list.</div>
                )}
                <div className="as-card-foot">Nothing else in the library is visible to them. {derivTotal} derivation{derivTotal === 1 ? '' : 's'} in total.{dirty ? ' Unsaved changes: students still see the last saved list.' : ''}</div>
              </div>
              <div className="as-card as-code-card">
                <div className="as-card-head">Unlock code</div>
                <div className="as-code-row">
                  <span className="as-code mono">{v.unlockCode || '—'}</span>
                  <button type="button" className="vd-btn" title="Copy the unlock code"
                    onClick={() => { navigator.clipboard.writeText(v.unlockCode || '').then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); }}>{copied ? '✓ copied' : <>{icoL('copy', 13)}Copy</>}</button>
                  <button type="button" className="vd-btn" disabled={busyCode} title="Generate a new code. The old one stops working" onClick={newCode}>{busyCode ? '…' : <>{icoL('refresh-cw')}New code</>}</button>
                </div>
                <div className="as-code-note">Students sign in and enter this code, and the class appears in their “My classes”. The student link keeps working too:</div>
                <div className="as-link-row">
                  <a className="vd-slug mono" href={'/v/' + v.slug} target="_blank" rel="noopener">/v/{v.slug}</a>
                  <button type="button" className={'vd-state' + (v.published ? '' : ' off')} onClick={togglePublished}
                    title={v.published ? 'Published: students can open the link and redeem the code. Click to unpublish.' : 'Unpublished: the link 404s and the code is refused. Click to publish.'}>
                    {v.published ? '● live' : '○ hidden'}</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function App() {
  const ROLE = (window.COMPOSE_CONFIG && window.COMPOSE_CONFIG.role) || 'instructor';
  const ASSIGNMENT = (window.COMPOSE_CONFIG && window.COMPOSE_CONFIG.assignment) || null;
  const BUILD = window.COMPOSE_BUILD || {};
  const isStudentBuild = ROLE === 'student';
  const BUILTIN = React.useMemo(() => {
    const all = window.LCData.LIBRARY;
    if (isStudentBuild && ASSIGNMENT && Array.isArray(ASSIGNMENT.sets)) {
      const order = ASSIGNMENT.sets;
      return all.filter(b => order.includes(b.key))
                .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    }
    return all;
  }, []);
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  // S83: parchment is the only student palette (twilight dropped); a stored
  // lc2-theme from an older build is overwritten by the effect below.
  const theme = 'parchment';
  // S81: the high-contrast palette, honouring the OS setting the first time.
  const [highContrast, setHighContrast] = useState(() => {
    const saved = load('lc2-hc', null);
    if (saved !== null) return !!saved;
    try { return window.matchMedia('(prefers-contrast: more)').matches; } catch (e) { return false; }
  });
  const [userFiles, setUserFiles] = useState(() => load('lc2-userfiles', [])); // [{key,title,text}]
  const [bundles, setBundles] = useState(() => load('lc2-bundles', [])); // [{id,title,chapters,sets:[{key,title,text}]}]
  // S44: remember what lc2-file held BEFORE this render — the save effect
  // overwrites it with the fallback on mount, but a curated worksheet that
  // is fetched on demand needs the original value to restore after reload.
  const initialSavedFile = useRef(null);
  const [fileKey, setFileKey] = useState(() => {
    const first = BUILTIN[0] ? BUILTIN[0].key : null;
    const saved = composeKeyNow(load('lc2-file', first));
    initialSavedFile.current = saved;
    return BUILTIN.find(b => b.key === saved) ? saved : first;
  });
  const [sel, setSel] = useState(() => load('lc2-sel', { gi: 0, pi: 0 }));
  const initialSavedSel = useRef(sel);
  // S196: the ticks and the steps as they are kept. What is shown is read from
  // `progress` and `work`, further down: those that are of the trees as they are now.
  const [ticks, setTicks] = useState(() => composeSaved(load('lc2-progress', {})));
  const [savedWork, setWork] = useState(() => composeSaved(load('lc2-work', {})));
  const [modal, setModal] = useState(null); // 'files' | 'editor' | 'rules' | null
  const [custom, setCustom] = useState(null); // {set, problem}
  const [allowedMap, setAllowedMap] = useState(() => sanitizeAllowedMap(load('lc2-allowed', {})));
  // The /editor sandbox opens IN teacher mode — that's what its visitors
  // came for; the toggle preference still persists per build. (The old
  // hosted-teacher /edit/:id build id is retired — S40.)
  const [teacherMode, setTeacherMode] = useState(() => isStudentBuild ? false : load('lc2-teacher', ['hosted-sandbox'].includes(String((window.COMPOSE_BUILD || {}).id || ''))));
  // S133: light, dark, or as the device has it. The page is painted by composeLook
  // (lookJS in build/assemble.mjs), which also follows the device; before S133 a
  // switch was stored as lc2-dark, and only `true` was a choice.
  const [look, setLook] = useState(() => load('lc2-look', null) || (load('lc2-dark', false) ? 'dark' : 'device'));
  // ---- N3 (S31): right reference panel (Lexicon / Rules / Notes) --------
  // Open by default at viewports >=1180px, closed below; once the user
  // opens or closes it the choice is remembered (island-namespaced
  // localStorage, like every other pref) — the README's panel/panelTouched.
  // refTab picks the visible tab and is remembered too.
  const [panelTouched, setPanelTouched] = useState(() => !!load('lc2-panel-touched', false));
  const [panelOpen, setPanelOpen] = useState(() => load('lc2-panel-touched', false)
    ? !!load('lc2-panel', true)
    : (typeof window !== 'undefined' && window.innerWidth >= 1360));
  const [refTab, setRefTab] = useState(() => load('lc2-ref-tab', 'lexicon')); // 'lexicon' | 'rules' | 'notes'
  useEffect(() => { if (panelTouched) { save('lc2-panel-touched', true); save('lc2-panel', panelOpen); } }, [panelOpen, panelTouched]);
  useEffect(() => { save('lc2-ref-tab', refTab); }, [refTab]);
  // Switching tabs records the user's choice. (S46: the old first-visit
  // Rules auto-open — and its lc2-seen-sets memory — is retired; the panel
  // keeps whatever tab was last chosen, defaulting to Lexicon.)
  const openPanelTab = useCallback((tab) => { setRefTab(tab); setPanelOpen(true); setPanelTouched(true); }, []);
  const touchPanel = useCallback((open) => { setPanelTouched(true); setPanelOpen(open); }, []);
  // S55: three-way responsive mode. phone (<760) keeps the bottom-tab layout;
  // tablet (760–1180) is the new adaptive-drawer layout (full-width stage +
  // slim app-bar + two slide-over drawers); desktop (>=1180) is the unchanged
  // three-column shell. `isMobile` still gates the phone-only chrome.
  const layoutMode = useLayoutMode(760, 1180);
  const isMobile = layoutMode === 'phone';
  const isTablet = layoutMode === 'tablet';
  // ---- N6 (S34): mobile chrome — bottom tabs + sheets ---------------------
  // S135: the phone has three levels, each inside the one before: 'home' (every
  // worksheet), 'sheet' (one worksheet and its exercises) and 'derive' (one
  // exercise). 'menu' stands beside home. mtab says which is on the screen while
  // `page` is 'practice'. A visit starts at home; a reload stays where it was.
  // sheet: 'settings' | 'reference' | 'view' (these two over the exercise) | null; the unlock sheet
  // reuses the N5 unlockOpen state (same dialog, restyled as a sheet).
  const MB_AT = ((window.COMPOSE_BUILD && window.COMPOSE_BUILD.id) || 'compose') + ':lc2-mb-at';
  const [mtab, setMtab] = useState(() => {
    try {
      const nav = performance.getEntriesByType('navigation')[0];
      const was = nav && nav.type !== 'navigate' ? sessionStorage.getItem(MB_AT) : null;
      if (['home', 'sheet', 'derive', 'menu'].indexOf(was) !== -1) return was;
    } catch (e) { /* private mode */ }
    return 'home';
  });
  useEffect(() => { if (isMobile) { try { sessionStorage.setItem(MB_AT, mtab); } catch (e) { /* private mode */ } } }, [isMobile, mtab]);
  // a window made narrow keeps the exercise that is on the screen
  const wasMobile = useRef(isMobile);
  useEffect(() => { if (isMobile && !wasMobile.current) setMtab('derive'); wasMobile.current = isMobile; }, [isMobile]);
  const [sheet, setSheet] = useState(null);
  // S55: tablet slide-over drawers — 'nav' | 'ref' | null. Neither pushes the
  // stage; both overlay with a backdrop and close on close/backdrop/Escape.
  const [drawer, setDrawer] = useState(null);
  // Close any open mobile sheet when we grow back to desktop
  React.useEffect(() => { if (!isMobile) setSheet(null); }, [isMobile]);
  // Close tablet drawers whenever we leave the tablet band
  React.useEffect(() => { if (!isTablet) setDrawer(null); }, [isTablet]);
  const [collapseResolved, setCollapseResolved] = useState(() => load('lc2-collapse', false));
  const [autoNN, setAutoNN] = useState(() => load('lc2-auto-nn', false));
  // S105: off, a scroll moves the tree and a pinch zooms it; on, the wheel zooms
  const [wheelZoom, setWheelZoom] = useState(() => load('lc2-wheel-zoom', false));
  useEffect(() => { save('lc2-wheel-zoom', wheelZoom); }, [wheelZoom]);
  // S93: answer tiles under the answer field. Kept per device ('on'/'off',
  // un-namespaced like lc2-force-layout); unset means on for a phone, off
  // elsewhere, so the default follows the layout until a choice is made.
  const [answerTilesPref, setAnswerTilesPref] = useState(() => { try { return localStorage.getItem('lc2-answer-tiles'); } catch (e) { return null; } });
  const answerTiles = answerTilesPref ? answerTilesPref === 'on' : isMobile;
  function toggleAnswerTiles() {
    const next = answerTiles ? 'off' : 'on';
    setAnswerTilesPref(next);
    try { localStorage.setItem('lc2-answer-tiles', next); } catch (e) { /* private mode */ }
  }
  // S89: on by default; the steady emphasis and the three-ripple beacon on
  // nodes that are ready to compose (themes.css, .tree-wrap.hl-ready)
  const [highlightReady, setHighlightReady] = useState(() => load('lc2-highlight-ready', true));
  // S114: pointing at a part of a formula lights what goes with it (links.js);
  // the attribute is what the formulas outside the tree go by (Notation)
  const [showLinks, setShowLinks] = useState(() => load('lc2-links', true));
  // S151: the cards have a switch of their own, and the rest before one opens is a setting
  const [showCards, setShowCards] = useState(() => load('lc2-cards', true));
  const [cardWait, setCardWait] = useState(() => { const v = load('lc2-card-wait', 'short'); return CARD_WAITS[v] ? v : 'short'; });
  const [cardKeep, setCardKeep] = useState(() => load('lc2-card-keep', false));
  const [autoCompose, setAutoCompose] = useState(() => load('lc2-auto-compose', false));
  const [exporting, setExporting] = useState(false);
  const stageApi = useRef(null);     // S136: the tree on the screen, for what Settings does with it
  const [said, setSaid] = useState(null);   // a line said for a moment
  useEffect(() => { if (!said || said.stay) return; const id = setTimeout(() => setSaid(null), 3200); return () => clearTimeout(id); }, [said]);
  const [editorInit, setEditorInit] = useState(null); // { text, key, fresh? } | null
  // S110: a worksheet opened while the editor is on screen needs a new editor
  const [editorSeq, setEditorSeq] = useState(0);
  function openInEditor(init) { setEditorInit(init); setEditorSeq((n) => n + 1); openEditorSurface(); }
  // S40: hosted editing context — set when the in-app editor opens on a
  // hosted version's worksheet (My versions ✎ Edit, or a /?edit=<id> link
  // from a retired /edit/:id bookmark). Cleared when a local edit starts or
  // the editor is closed outright; survives leaving by the arrow, so that Test still knows the class.
  const [hosted, setHosted] = useState(null); // { versionId, slug, mode, title, base } | null; base: the copy on the server the draft goes back to (S124)
  const [editorMin, setEditorMin] = useState(null); // minimized editor: { title, key } | null
  // S41: one-click Share (code + QR) from an instructor's own worksheet.
  // shareVersion holds the version record whose code/QR the share dialog shows;
  // shareBusy guards the Host-&-get-code create path. Both only ever set for
  // an instructor tier — students/anon never reach these.
  const [shareVersion, setShareVersion] = useState(null);
  const [shareBusy, setShareBusy] = useState(false);
  // S43: curated unlock codes. `unlocked` mirrors the un-namespaced
  // localStorage list (lc2-unlocked); codeEntry drives the code+QR dialog;
  // unlockPrefill carries a /?code= value into the unlock dialog when it is
  // not a curated code (curated ones auto-apply); footCopied is the brief
  // "copied" feedback on the footer code button.
  const [unlocked, setUnlocked] = useState(() => composeReadUnlocked());
  const [codeEntry, setCodeEntry] = useState(null);
  const [unlockPrefill, setUnlockPrefill] = useState('');
  const [footCopied, setFootCopied] = useState(false);
  // S59: phone-only UI state -- the switch sheet's local search query (kept
  // apart from the desktop navQuery on purpose), the Exercises-foot code-copy
  // feedback.
  const [mbQuery, setMbQuery] = useState('');
  const [mbFootCopied, setMbFootCopied] = useState(false);
  const mbScrolls = useRef({});      // how far each phone page was scrolled
  // S100: where a pushed phone page's back control goes: a tab, or a parent
  // page (a help page opened from Help & about goes back there).
  const MB_TO_MENU = { tab: 'menu', label: 'Menu' };
  const [mbBackTo, setMbBackTo] = useState(MB_TO_MENU);
  // S46: right-click context menu on sidebar worksheet/chapter rows —
  // { x, y, items: [{ glyph, label, act }] } | null. Escape / click-away
  // closes it; rows with no items keep the browser's own menu.
  const [ctxMenu, setCtxMenu] = useState(null);
  // S89: the settings cog in the top-right corner (desktop: fixed to the
  // window's corner; tablet and phone: the right end of the top bar). One
  // cog is mounted at a time, so one pair of refs serves every layout.
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsBtnRef = useRef(null);
  const settingsPopRef = useRef(null);
  useEffect(() => {
    if (!settingsOpen) return;
    const pop = settingsPopRef.current;
    if (pop) { const first = pop.querySelector('button:not([disabled])'); if (first) first.focus(); }
    const inside = (el) => !!el && ((settingsPopRef.current && settingsPopRef.current.contains(el)) || (settingsBtnRef.current && settingsBtnRef.current.contains(el)));
    function onDown(e) { if (!inside(e.target)) setSettingsOpen(false); }
    function onKey(e) {
      if (e.key !== 'Escape') return;
      e.preventDefault(); e.stopPropagation();
      setSettingsOpen(false);
      if (settingsBtnRef.current) settingsBtnRef.current.focus();
    }
    function onFocusIn(e) { if (!inside(e.target)) setSettingsOpen(false); }
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [settingsOpen]);
  // S44: on-demand curated library — fetched worksheet files (key → {title,
  // text}), the per-key fetch status, and a worksheet key waiting to open
  // once its fetch lands in LIB.
  const [libFiles, setLibFiles] = useState({});
  const libFetchRef = useRef({}); // key -> 'pending' | 'done' | 'error'
  const [pendingOpen, setPendingOpen] = useState(null);
  const [libTries, setLibTries] = useState(0);    // a worksheet that did not arrive (S135)
  function ensureLibKeys(keys) {
    if (!isFullBuild) return;
    const need = (keys || []).filter((k) =>
      k && (!libFetchRef.current[k] || libFetchRef.current[k] === 'error') && !(window.LC_FILES && window.LC_FILES[k]));
    need.forEach((k) => { libFetchRef.current[k] = 'pending'; });
    need.forEach((k) => {
      fetch('/files/worksheets/' + k + '.compose.json', { credentials: 'same-origin' })
        .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
        .then((text) => {
          let title = k;
          try { title = JSON.parse(text).title || k; } catch (e) {}
          libFetchRef.current[k] = 'done';
          setLibFiles((m) => Object.assign({}, m, { [k]: { title: title, text: text } }));
        })
        .catch(() => { libFetchRef.current[k] = 'error'; setLibTries((n) => n + 1); });
    });
  }
  useEffect(() => { save('lc2-collapse', collapseResolved); }, [collapseResolved]);
  useEffect(() => { save('lc2-auto-nn', autoNN); }, [autoNN]);
  useEffect(() => { save('lc2-highlight-ready', highlightReady); }, [highlightReady]);
  useEffect(() => { document.documentElement.setAttribute('data-links', showLinks ? 'on' : 'off'); save('lc2-links', showLinks); }, [showLinks]);
  useEffect(() => { document.documentElement.setAttribute('data-cards', showCards ? 'on' : 'off'); save('lc2-cards', showCards); }, [showCards]);
  // `?cardtimes=350,1200,450` states all three times for one visit (the rest, the ring, the stay), to try them
  useEffect(() => {
    const root = document.documentElement, tried = cardTimesAsked();
    root.setAttribute('data-card-wait', tried ? tried[0] : CARD_WAITS[cardWait]);
    if (tried) { root.setAttribute('data-card-hold', tried[1]); root.setAttribute('data-card-grace', tried[2]); }
    else if (cardKeep) root.setAttribute('data-card-hold', '0');       // kept from the start: no ring
    else root.removeAttribute('data-card-hold');
    save('lc2-card-wait', cardWait); save('lc2-card-keep', cardKeep);
  }, [cardWait, cardKeep]);
  // S142: a card anywhere on the page leads to the Rules and the Notes, wherever the layout keeps them
  const refGo = useRef(null);
  refGo.current = (tab) => { setRefTab(tab); if (isMobile) setSheet('reference'); else if (isTablet) setDrawer('ref'); else { setPanelOpen(true); setPanelTouched(true); } };
  useEffect(() => { const go = (e) => refGo.current(e.detail); window.addEventListener('compose-reference', go); return () => window.removeEventListener('compose-reference', go); }, []);
  useEffect(() => { save('lc2-auto-compose', autoCompose); }, [autoCompose]);
  const [loadErr, setLoadErr] = useState(null);
  const fileInput = useRef(null);
  const progressFileInput = useRef(null);            // W11: restore-progress picker
  // ---- N1 (S29): left-sidebar navigation state ---------------------------
  const BID = String(BUILD.id || '');
  const isFullBuild = BID === 'hosted-root' || BID === 'hosted-sandbox' || BID.indexOf('hosted-lib') === 0;
  const [railCollapsed, setRailCollapsed] = useState(() => load('lc2-rail', false));
  const [navSection, setNavSection] = useState(() => load('lc2-nav-section', 'library'));
  const [exOpen, setExOpen] = useState(true); // drilled into the current worksheet's exercises
  // S160: the exercises column folds to a strip of numbers, and stays as it was left
  const [exSlim, setExSlim] = useState(() => load('lc2-ex-slim', false));
  useEffect(() => { save('lc2-ex-slim', exSlim); }, [exSlim]);
  const [recents, setRecents] = useState(() => { const r = load('lc2-recents', []); return Array.isArray(r) ? r.map((x) => (x && x.ws ? { ...x, ws: composeKeyNow(x.ws) } : x)) : r; });
  const [navQuery, setNavQuery] = useState('');
  const [openColl, setOpenColl] = useState(null);
  const [codesOpen, setCodesOpen] = useState(false); // S170: Codes you have used, in the sidebar
  // S215: what the reader has folded (true) or opened (false), kept in the browser: a
  // textbook in the lists of worksheets (`bk:cc`) and a group of exercises in a worksheet
  // (`<worksheet>/<group>`). What is not in it stands as the list has it to begin with.
  const [folds, setFolds] = useState(() => { const f = load('lc2-folds', {}); return f && typeof f === 'object' && !Array.isArray(f) ? f : {}; });
  useEffect(() => { save('lc2-folds', Object.fromEntries(Object.entries(folds).filter(([k]) => k.indexOf('custom') !== 0))); }, [folds]);
  const isFolded = (id, first) => (typeof folds[id] === 'boolean' ? folds[id] : !!first);
  const setFold = (id, to) => setFolds((f) => ({ ...f, [id]: to }));
  const searchRef = useRef(null);
  useEffect(() => { save('lc2-rail', railCollapsed); }, [railCollapsed]);
  useEffect(() => { save('lc2-nav-section', navSection); }, [navSection]);
  useEffect(() => { save('lc2-recents', recents); }, [recents]);
  // ---- N2 (S30): auth tier + in-app pages ---------------------------------
  // page: 'practice' | 'signin' | 'editor' | 'dash' | 'assign' | 'progress' | 'doc'.
  // Desktop renders non-practice pages in the centre column; mobile (N6)
  // renders them as pushed views with a title + back row (back -> Menu tab).
  const [page, setPage] = useState('practice');
  // S55: selecting a worksheet or exercise (or navigating to a page) from the
  // nav drawer reveals it on the stage — close the drawer so the tree shows.
  const drawerSelRef = React.useRef({ fileKey: fileKey, gi: sel.gi, pi: sel.pi, page: page });
  React.useEffect(() => {
    const prev = drawerSelRef.current;
    const changed = prev.fileKey !== fileKey || prev.gi !== sel.gi || prev.pi !== sel.pi || prev.page !== page;
    drawerSelRef.current = { fileKey: fileKey, gi: sel.gi, pi: sel.pi, page: page };
    if (changed) setDrawer((d) => (d === 'nav' ? null : d));
  }, [fileKey, sel.gi, sel.pi, page]);
  // N7/A1: in-app doc pages. The standalone /guide /help /files /about pages
  // keep serving (SEO, deep links, /v users) — but the sidebar's Guide & help
  // rows and the palette's page rows render them INSIDE the shell: fetch the
  // same-origin page, extract its <main>, cache per session, and show it in
  // the centre column with a breadcrumb, back button and an
  // "open standalone" affordance.
  const DOC_PAGES = [
    { path: '/help/', title: 'Student help', glyph: ico('life-buoy'), hay: 'help student rules symbols grading' },
    { path: '/guide/', title: 'Instructor guide', glyph: ico('map'), hay: 'guide instructor hosting authoring' },
    { path: '/help/guides/', title: 'Worked walkthroughs', glyph: ico('play-circle'), hay: 'help videos walkthrough derivation guides' },
    { path: '/files/', title: 'Downloads & site map', glyph: ico('download'), hay: 'files downloads site map worksheets json' },
    { path: '/about/', title: 'About & how to cite', glyph: ico('info'), hay: 'about cite citation credits accounts' },
    { path: '/accessibility/', title: 'Accessibility', glyph: ico('accessibility'), hay: 'accessibility wcag screen reader keyboard contrast conformance' },
    { path: '/privacy/', title: 'Privacy', glyph: ico('lock'), hay: 'privacy gdpr data protection cookies account delete stored rights' },
  ];
  const [docPath, setDocPath] = useState(null);
  const [, setDocTick] = useState(0); // bump when a fetch settles
  const docCache = useRef({});        // path -> { status, html } for this session
  function openDoc(path) {
    setPage('doc'); setDocPath(path);
    const cache = docCache.current;
    if (cache[path] && cache[path].status !== 'error') return;
    cache[path] = { status: 'loading' };
    fetch(path, { credentials: 'same-origin' })
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then((t) => {
        const dom = new DOMParser().parseFromString(t, 'text/html');
        const main = dom.querySelector('main');
        // S170: the app has a main landmark of its own, so the page's comes in as a plain box
        const box = dom.createElement('div');
        if (main) { Array.from(main.attributes).forEach((a) => box.setAttribute(a.name, a.value)); box.innerHTML = main.innerHTML; }
        cache[path] = main ? { status: 'ready', html: box.outerHTML } : { status: 'error' };
        setDocTick((n) => n + 1);
      })
      .catch(() => { cache[path] = { status: 'error' }; setDocTick((n) => n + 1); });
  }
  const [signinMode, setSigninMode] = useState('login');
  const [auth, setAuthState] = useState(() => composeReadAuth());
  const setAuth = useCallback((a) => { setAuthState(a); composeWriteAuth(a); }, []);
  // Tier only ever leaves 'anon' on site builds — /v/, /edit and exports
  // never show sign-in and never read the token.
  const tier = (!isFullBuild || !auth) ? 'anon'
    : (auth.record && auth.record.role === 'instructor' ? 'instructor' : 'account');
  // S44: the root app doubles as the account-less editor sandbox (the old
  // standalone /editor page is a redirect stub) — authoring surfaces are
  // open to everyone on the root; saving to the server stays instructor-only.
  const canAuthor = !isStudentBuild || tier === 'instructor' || BID === 'hosted-root';
  // S100: the instructor tools (authoring, classes, the Instructor guide) are
  // shown on the site only to a signed-in instructor; the offline builds, which
  // have no accounts, keep them. canAuthor still decides whether the editor
  // works, so the /?editor=1 sandbox stays open.
  const showInstr = canAuthor && (!isFullBuild || tier === 'instructor');
  const GUIDE_PAGE = DOC_PAGES.find((d) => d.path === '/guide/');
  const HELP_PAGES = DOC_PAGES.filter((d) => d !== GUIDE_PAGE);
  // S121: the feedback form, on every page the server serves
  const canSendFeedback = BID.indexOf('hosted') === 0 && /^https?:$/.test(window.location.protocol);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [acctDialog, setAcctDialog] = useState(null); // S132: null | { kind: 'password' | 'delete', auth }
  // S145: what the form brings in, for the account that runs COMPOSE
  const seesFeedback = tier !== 'anon' && !!(auth.record && auth.record.feedback_admin);
  const [newFeedback, setNewFeedback] = useState(0);
  const newNote = newFeedback ? newFeedback + ' new' : null;
  useEffect(() => {
    if (!seesFeedback) { setNewFeedback(0); return; }
    fetch('/api/compose/feedback/count', { headers: { Authorization: auth.token } })
      .then((r) => (r.ok ? r.json() : null)).then((j) => { if (j) setNewFeedback(j.new); }).catch(() => {});
    // eslint-disable-next-line
  }, [seesFeedback, auth && auth.record && auth.record.id]);
  function openAcct(kind) { setFootPop(null); setDrawer(null); if (kind === 'delete') refreshOwnVersions(); setAcctDialog({ kind, auth }); }
  function openFeedback() { setFootPop(null); setDrawer(null); setFeedbackOpen(true); }
  // S100: the sidebar foot's pop-ups (Help, For instructors, Account): one
  // open at a time, beside the sidebar on desktop and above the foot in the
  // tablet drawer. Outside press, focus leaving and Escape close it.
  const [footPop, setFootPop] = useState(null);
  useEffect(() => {
    if (!footPop) return;
    const inside = (el) => !!el && !!el.closest && !!(el.closest('.foot-pop') || el.closest('[data-foot-pop="' + footPop.id + '"]'));
    function onDown(e) { if (!inside(e.target)) setFootPop(null); }
    function onFocusIn(e) { if (!inside(e.target)) setFootPop(null); }
    function onKey(e) {
      if (e.key !== 'Escape') return;
      e.preventDefault(); e.stopPropagation();
      const id = footPop.id; setFootPop(null);
      const b = document.querySelector('[data-foot-pop="' + id + '"]'); if (b) b.focus();
    }
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [footPop]);
  useEffect(() => {
    // Validate the persisted token ONCE on boot. Every signed-in page that
    // loads spends one of the session checks the server allows an address
    // (S152: 120 a minute), so never call it anywhere else.
    if (!isFullBuild || !auth || !auth.token) return;
    fetch('/api/collections/users/auth-refresh', { method: 'POST', headers: { Authorization: auth.token } })
      .then(async (r) => {
        if (r.status === 401 || r.status === 403 || r.status === 404) { setAuth(null); return; }
        if (r.ok) { const j = await r.json().catch(() => null); if (j && j.token && j.record) setAuth({ token: j.token, record: j.record }); }
      })
      .catch(() => {}); // offline: keep the stored identity; server calls will fail loudly
  }, []);
  // The editor is the one page without a mobile variant: its three-column
  // internals cannot stack at 390px, so shrinking to mobile converts the
  // editor PAGE into the existing full-screen editor modal (N2 mobile path).
  useEffect(() => { if (isMobile && page === 'editor') { setPage('practice'); setModal('editor'); } }, [isMobile]);
  // S37: and growing back to desktop converts the editor modal back into the
  // page — desktop has no editor modal in the sidebar shell.
  useEffect(() => { if (!isMobile && modal === 'editor') { setModal(null); setPage('editor'); } }, [isMobile]);
  // ---- N4 (S32): command palette + shortcuts dialog + server progress sync
  const [palette, setPalette] = useState(false);
  const [paletteQ, setPaletteQ] = useState('');
  const [paletteIdx, setPaletteIdx] = useState(0);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const paletteRef = useRef(null);
  function openPalette() { setPaletteQ(''); setPaletteIdx(0); setPalette(true); }
  function closePalette() { setPalette(false); setPaletteQ(''); setPaletteIdx(0); }
  useEffect(() => { if (palette && paletteRef.current) paletteRef.current.focus(); }, [palette]);
  useEffect(() => {
    if (!palette) return;
    const el = document.querySelector('.pal-row.on');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }, [palette, paletteIdx, paletteQ]);
  // Server progress sync (signed-in, site builds only): pull ONCE per
  // identity on boot/sign-in and merge per island. The two are joined tick by
  // tick with their marks and resets (ticks.js).
  // After the pull, local changes debounce-push (~2s) to the user's own
  // `progress` record (create, or update after a duplicate-create 400).
  // S198: the server joins what is sent with what it holds (limits.pb.js) and
  // answers with the two joined, which this browser takes in; "known" is what
  // the account is known to hold, and nothing goes that adds nothing to it.
  // S208: what does not get there is said once and shown on the account's row, and is
  // sent again after half a minute, then a minute, up to five, or when the connection
  // is back. The work itself is in this browser all the while.
  const ISLAND = LC_NS ? LC_NS.slice(0, -1) : 'local';
  const authId = auth && auth.record && auth.record.id;
  const canSync = isFullBuild && tier !== 'anon' && !!(auth && auth.token);
  const syncRef = useRef({ recordId: null, pulledFor: null, missed: false, known: {} });
  const [pullDone, setPullDone] = useState(false);
  const [syncState, setSyncState] = useState(null); // null | 'synced' | 'error'
  const [syncTry, setSyncTry] = useState(0); // counts up to look and send again
  const syncWait = useRef(30000);
  const synced = () => { syncWait.current = 30000; setSyncState('synced'); };
  useEffect(() => {
    if (syncState !== 'error') return;
    const again = () => { syncWait.current = Math.min(syncWait.current * 2, 300000); setSyncTry((n) => n + 1); };
    const back = () => { syncWait.current = 30000; setSyncTry((n) => n + 1); };
    const timer = setTimeout(again, syncWait.current);
    window.addEventListener('online', back);
    return () => { clearTimeout(timer); window.removeEventListener('online', back); };
  }, [syncState, syncTry]);
  const takeSynced = (data) => {
    const held = composeKeysNow(window.ComposeTicks.shared(data && typeof data === 'object' && !Array.isArray(data) ? data : {}));
    syncRef.current.known = held;
    setTicks((loc) => window.ComposeTicks.joinAll(loc, held));
  };
  useEffect(() => {
    if (!canSync || !authId) { setSyncState(null); return; }
    if (syncRef.current.pulledFor === authId && !syncRef.current.missed) return;
    syncRef.current.pulledFor = authId;
    syncRef.current.missed = false;
    syncRef.current.recordId = null;
    syncRef.current.known = {};
    setPullDone(false);
    fetch('/api/collections/progress/records?perPage=200', { headers: { Authorization: auth.token } })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((j) => {
        if (syncRef.current.pulledFor !== authId) return;
        const rec = j && Array.isArray(j.items) && j.items.find((x) => x.island === ISLAND);
        if (rec) {
          syncRef.current.recordId = rec.id;
          takeSynced(rec.data);
        }
        if (rec || syncState === 'error') synced();
        setPullDone(true);
      })
      .catch(() => {
        if (syncRef.current.pulledFor !== authId) return;
        syncRef.current.missed = true; // so that the next try looks again
        setSyncState('error'); setPullDone(true);
      });
  }, [canSync, authId, syncTry]);
  useEffect(() => {
    if (!canSync || !authId || !pullDone) return;
    const mine = window.ComposeTicks.shared(ticks);
    if (window.ComposeTicks.joinAll(syncRef.current.known, mine) === syncRef.current.known) {
      if (syncState === 'error' && !syncRef.current.missed) synced();
      return;
    }
    const body = JSON.stringify({ user: authId, island: ISLAND, data: mine });
    const timer = setTimeout(async () => {
      const H = { 'Content-Type': 'application/json', Authorization: auth.token };
      const send = (method, url) => fetch(url, { method, headers: H, body });
      try {
        // another browser may have made the record since the pull, or between
        // the look for it and the POST, which the server then refuses
        let r = null;
        for (let i = 0; i < 2 && !(r && r.ok); i++) {
          if (!syncRef.current.recordId) {
            const l = await fetch('/api/collections/progress/records?perPage=200', { headers: { Authorization: auth.token } }).then((x) => (x.ok ? x.json() : null));
            const rec = l && Array.isArray(l.items) && l.items.find((x) => x.island === ISLAND);
            if (rec) syncRef.current.recordId = rec.id;
          }
          const at = syncRef.current.recordId;
          r = at ? await send('PATCH', '/api/collections/progress/records/' + at) : await send('POST', '/api/collections/progress/records');
          if (at) break;
        }
        if (r && r.ok) {
          const j = await r.json().catch(() => null);
          if (syncRef.current.pulledFor !== authId) return; // another account has signed in meanwhile
          if (j && j.id) { syncRef.current.recordId = j.id; takeSynced(j.data); }
          synced();
        } else setSyncState('error');
      } catch (e) { setSyncState('error'); }
    }, 2000);
    return () => clearTimeout(timer);
  }, [ticks, canSync, authId, pullDone, syncTry]);
  // ---- N5 (S33): unlock dialog, My classes, assign & share ---------------
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [classes, setClasses] = useState(null); // [{id,slug,title,notes,mode,enrollment,bundle}]
  const [assignFor, setAssignFor] = useState(null); // version id the assign page opens on
  const classesFor = useRef(null);
  // slug → true (island write-back armed) | [keys] (import scheduled, not yet applied)
  const classIslandsIn = useRef({});
  // S118: signing in with a class code asks twice, before the code is redeemed
  // and after, and an answer overtaken by a later one is dropped.
  const classesAsk = useRef({ n: 0, got: 0 });
  const loadClasses = useCallback(async (token) => {
    const n = ++classesAsk.current.n;
    try {
      const r = await fetch('/api/compose/my-classes', { headers: { Authorization: token } });
      const j = r.ok ? await r.json() : null;
      if (!j || !Array.isArray(j.classes)) return null;
      if (n > classesAsk.current.got) { classesAsk.current.got = n; setClasses(j.classes); }
      return j.classes;
    } catch (e) { return null; } // offline: keep whatever we have
  }, []);
  const refreshClasses = useCallback(() => { if (canSync) loadClasses(auth.token); }, [canSync, auth && auth.token]);
  // S118: the class code a student arrived with, kept while they register or log
  // in, and over a reload of this tab
  const [classCode, setClassCodeState] = useState(() => { try { return (isFullBuild && sessionStorage.getItem('lc2-class-code')) || ''; } catch (e) { return ''; } });
  const setClassCode = useCallback((c) => {
    setClassCodeState(c || '');
    try { if (c) sessionStorage.setItem('lc2-class-code', c); else sessionStorage.removeItem('lc2-class-code'); } catch (e) {}
  }, []);
  const [unlockError, setUnlockError] = useState('');
  const [unlockAuto, setUnlockAuto] = useState(false);
  const [unlockSays, setUnlockSays] = useState('');
  // Redeem a class code and open the first worksheet of the class, as a library
  // code opens its own. Throws the server's reason when the code is refused.
  async function redeemClass(code, token) {
    const r = await fetch('/api/compose/redeem', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: token },
      body: JSON.stringify({ code }),
    }).catch(() => { throw new Error('The server could not be reached. Check your connection and press Unlock again.'); });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 404 ? 'No class has the code ' + code + '. Check it with your instructor.' : r.status === 429 ? 'Many codes are being entered from this network at once. Wait a minute and press Unlock again.' : j.error || j.message || 'That code did not work. Check it with your instructor.');
    setClassCode('');
    const v = j.version || {}, title = v.title || 'the class';
    const mine = ((await loadClasses(token)) || []).find((c) => c.slug === v.slug);
    const list = (mine && mine.bundle && (mine.bundle.worksheets || mine.bundle.exercises)) || [];
    const first = list.find((w) => w && w.key);
    setNavSection('library'); if (v.slug) setOpenColl('class:' + v.slug);
    if (!first) return { title, opened: false };
    closeUnlock(); setDrawer(null);
    setPendingOpen({ key: 'class:' + v.slug + ':' + first.key, force: true, home: true });
    setUnlockSays('Unlocked ' + title + (isMobile ? '.' : '. Its first worksheet is open.'));
    return { title, opened: true };
  }
  function closeUnlock() { setUnlockOpen(false); setUnlockPrefill(''); setUnlockError(''); setUnlockAuto(false); }
  function openUnlockWith(code, opts) {
    setUnlockPrefill(code); setUnlockError((opts && opts.error) || ''); setUnlockAuto(!!(opts && opts.auto)); setUnlockOpen(true);
  }
  function signedIn(a) {
    setAuth(a); setPage('practice'); setNavSection('account'); setMtab('menu');
    if (!classCode) return;
    redeemClass(classCode, a.token).then((got) => {
      // a class with no worksheets yet: the dialog says so (redeeming twice is harmless)
      if (!got.opened) openUnlockWith(classCode, { auto: true });
    }).catch((e) => { setClassCode(''); openUnlockWith(classCode, { error: e.message || String(e) }); });
  }
  useEffect(() => {
    if (!canSync || !authId) { setClasses(null); classesFor.current = null; classIslandsIn.current = {}; return; }
    if (classesFor.current === authId) return;
    classesFor.current = authId;
    classIslandsIn.current = {};
    refreshClasses();
  }, [canSync, authId]);
  // S58: the instructor's OWN hosted versions, surfaced as sidebar rows so
  // the S46 right-click share/edit menu reaches them (until S58 they shared
  // only via the ⇗ buttons and the drill-in foot).
  const [ownVersions, setOwnVersions] = useState(null); // null | version records
  const ownVersionsFor = useRef(null);
  const refreshOwnVersions = useCallback(() => {
    if (tier !== 'instructor' || !canSync) return;
    fetch('/api/collections/versions/records?sort=-updated&perPage=200', { headers: { Authorization: auth.token } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j && Array.isArray(j.items)) setOwnVersions(j.items); })
      .catch(() => {}); // offline: keep whatever we have (mirrors refreshClasses)
  }, [tier, canSync, auth && auth.token]);
  useEffect(() => {
    if (tier !== 'instructor' || !canSync || !authId) { setOwnVersions(null); ownVersionsFor.current = null; return; }
    if (ownVersionsFor.current === authId) return;
    ownVersionsFor.current = authId;
    refreshOwnVersions();
  }, [tier, canSync, authId]);
  function openEditorSurface() {
    // Desktop: the editor is a page (N2). Mobile keeps the modal path.
    if (isMobile) { setModal('editor'); }
    else { setModal(null); setPage('editor'); }
  }
  function closeEditorSurface() {
    setModal(null);
    setPage((pg) => pg === 'editor' ? 'practice' : pg);
  }
  // S37: the scratchpad is a page in the shell on every layout — desktop
  // renders it in the centre column, mobile as a pushed view. (It was a
  // modal until S37; the wrapper had no CSS left, so it rendered as a bare
  // in-flow card — the "odd popup".)
  function openScratchpad() {
    setModal(null); setSheet(null); closeUnlock(); setPage('scratch');
  }
  // user-loaded files compiled into library entries
  const userLib = React.useMemo(() => userFiles.map((f) => {
    try {
      const { set } = window.LCData.loadText(f.text, f.title);
      return { key: f.key, title: f.title, set, user: true, group: f.group || '', text: f.text, created: f.created };
    }
    catch (e) { return null; }
  }).filter(Boolean), [userFiles]);

  const bundleLib = React.useMemo(() => bundles.flatMap(b =>
    b.sets.map(s => {
      try { const { set } = window.LCData.loadText(s.text, s.title); return { key: s.key, title: s.title, set, bundleId: b.id, bundleTitle: b.title, user: true, text: s.text }; }
      catch (e) { return null; }
    }).filter(Boolean)
  ), [bundles]);
  // N5: enrolled versions ("My classes") load their worksheets from the
  // fetched bundle through the same loadText path user files use. Lib key
  // AND set.key are 'class:<slug>:<wsKey>' — on /v/<slug> the same worksheet
  // keys progress as '<wsKey>/…' under the slug island, so the bridge below
  // can share one progress store with the /v/ page.
  const classLib = React.useMemo(() => (classes || []).flatMap((c) => {
    const list = (c.bundle && (c.bundle.worksheets || c.bundle.exercises)) || [];
    return list.map((w) => {
      if (!w || !w.key) return null;
      const text = typeof w.text === 'string' ? w.text : JSON.stringify(w.content);
      try {
        const { set } = window.LCData.loadText(text, w.title || w.key);
        set.key = 'class:' + c.slug + ':' + w.key;
        return { key: set.key, title: w.title || set.title || w.key, set,
                 classSlug: c.slug, classTitle: c.title, classNotes: c.notes, text };
      } catch (e) { return null; }
    }).filter(Boolean);
  }), [classes]);
  // S58: worksheets of the instructor's own hosted versions load exactly
  // like classes — same loadText path, same 'class:<slug>:<wsKey>' keys, so
  // the /v-island progress bridge below lines up. A version this account is
  // ALSO enrolled in stays a class (dedupe guard: no duplicate LIB keys).
  const ownedLib = React.useMemo(() => {
    const enrolled = new Set((classes || []).map((c) => c.slug));
    return (ownVersions || []).filter((v) => v && v.slug && !enrolled.has(v.slug)).flatMap((v) => {
      const list = (v.bundle && (v.bundle.worksheets || v.bundle.exercises)) || [];
      return list.map((w) => {
        if (!w || !w.key) return null;
        const text = typeof w.text === 'string' ? w.text : JSON.stringify(w.content);
        try {
          const { set } = window.LCData.loadText(text, w.title || w.key);
          set.key = 'class:' + v.slug + ':' + w.key;
          return { key: set.key, title: w.title || set.title || w.key, set,
                   ownSlug: v.slug, ownTitle: v.title, versionId: v.id, text };
        } catch (e) { return null; }
      }).filter(Boolean);
    });
  }, [ownVersions, classes]);
  // S44: fetched curated worksheets — same loadText path as user files and
  // class bundles; set.key is the canonical worksheet key, so progress keys
  // ('<key>/<group>/<derivation>') match what the old curated-page islands
  // used (the migration above copies those into this store). Keys already
  // embedded in the page (BUILTIN) never duplicate.
  const curatedLib = React.useMemo(() => {
    const have = new Set(BUILTIN.map((b) => b.key));
    const order = composeLibraryFamilies().flatMap((f) => (f.chapters || []).flatMap((c) => (c.worksheets || []).map((w) => w.key)));
    return Object.keys(libFiles)
      .filter((k) => !have.has(k))
      .sort((a, b) => order.indexOf(a) - order.indexOf(b))
      .map((k) => {
        try {
          const { set } = window.LCData.loadText(libFiles[k].text, libFiles[k].title);
          set.key = k;
          return { key: k, title: libFiles[k].title, set, curated: true, text: libFiles[k].text };
        } catch (e) { return null; }
      }).filter(Boolean);
  }, [libFiles]);
  const LIB = React.useMemo(() => [...BUILTIN, ...curatedLib, ...userLib, ...bundleLib, ...classLib, ...ownedLib], [curatedLib, userLib, bundleLib, classLib, ownedLib]);
  // S150: steps written on a tree that has since been edited are cleared, and
  // a line says so. S196: a tick earned on another tree is kept and does not count.
  const treeMarks = React.useMemo(() => {
    const out = {};
    for (const l of LIB) {
      const at = (l.set && l.set.key) || l.key;
      for (const g of (l.set && l.set.groups) || []) for (const pb of g.problems || []) {
        const mark = window.ComposeTicks.treeMark(pb.tree);
        if (mark) out[at + '/' + g.id + '/' + pb.id] = mark;
      }
    }
    return out;
  }, [LIB]);
  const work = React.useMemo(() => composeWorkOnTrees(savedWork, treeMarks, ticks), [savedWork, treeMarks, ticks]);
  const progress = React.useMemo(() => window.ComposeTicks.counting(ticks, treeMarks), [ticks, treeMarks]);
  useEffect(() => {
    if (work === savedWork) return;
    const left = Object.keys(savedWork).filter((k) => !(k in work) && composeHasSteps(savedWork[k]));
    const back = left.filter((k) => composeBeforeReset(savedWork[k], ticks[k])).length, gone = left.length - back;
    setWork((w) => composeWorkOnTrees(w, treeMarks, ticks));
    if (back) setSaid({ text: 'You reset ' + (back === 1 ? 'an exercise' : back + ' exercises') + ' in another browser. Your steps on ' + (back === 1 ? 'it' : 'them') + ' are cleared here too.' });
    if (gone) setSaid({ text: gone === 1 ? 'An exercise was changed since you worked on it. Your steps on it are cleared.' : gone + ' exercises were changed since you worked on them. Your steps on them are cleared.' });
  }, [savedWork, treeMarks, ticks]);

  // N5: class progress lives in the version's OWN island — localStorage
  // `<slug>:lc2-progress`, exactly where /v/<slug> keeps it — so solving in
  // the app and at /v/ share one store. Import once per class on arrival
  // (union into the app map under the class:<slug>: prefix); the write-back
  // below only ARMS once the import is visibly applied, so it can never
  // clobber an island with a pre-import snapshot.
  // S58: the bridge covers enrolled classes AND the instructor's own hosted
  // versions — previewing an own version shares its /v island exactly like
  // an enrolled student's browser would.
  const islandSlugs = React.useMemo(() => {
    const seen = {}; const out = [];
    (classes || []).concat(ownVersions || []).forEach((x) => {
      if (x && x.slug && !seen[x.slug]) { seen[x.slug] = true; out.push(x.slug); }
    });
    return out;
  }, [classes, ownVersions]);
  useEffect(() => {
    if (!islandSlugs.length) return;
    const found = {};
    islandSlugs.forEach((slug) => {
      if (classIslandsIn.current[slug]) return;
      let ext = null;
      try { ext = JSON.parse(localStorage.getItem(slug + ':lc2-progress') || 'null'); } catch (e) {}
      const keys = (ext && typeof ext === 'object' && !Array.isArray(ext)) ? Object.keys(ext).filter((k) => ext[k]) : [];
      if (keys.length) { keys.forEach((k) => { found['class:' + slug + ':' + k] = ext[k]; }); classIslandsIn.current[slug] = keys; }
      else classIslandsIn.current[slug] = true; // nothing stored — safe at once
    });
    if (!Object.keys(found).length) return;
    setTicks((pr) => window.ComposeTicks.joinAll(pr, found));
  }, [islandSlugs]);
  // S196: a tick from before takes the mark of the tree it meets, once the ticks
  // of the account and of the class are in: one of them may say which tree it was.
  useEffect(() => {
    if (canSync && !pullDone) return;
    setTicks((pr) => window.ComposeTicks.marked(pr, treeMarks));
  }, [ticks, treeMarks, canSync, pullDone]);
  useEffect(() => {
    islandSlugs.forEach((slug) => {
      const st = classIslandsIn.current[slug];
      if (!st) return;
      const pre = 'class:' + slug + ':';
      if (st !== true) {
        if (!st.every((k) => ticks[pre + k])) return; // import not applied yet
        classIslandsIn.current[slug] = true;
      }
      const mine = {};
      Object.keys(ticks).forEach((k) => { if (ticks[k] && k.indexOf(pre) === 0) mine[k.slice(pre.length)] = ticks[k]; });
      try {
        // S198: joined with what is there, since the class's own page may be open too
        const was = localStorage.getItem(slug + ':lc2-progress'), there = JSON.parse(was || 'null');
        const next = JSON.stringify(window.ComposeTicks.joinAll(there && typeof there === 'object' && !Array.isArray(there) ? there : {}, mine));
        if (was !== next) localStorage.setItem(slug + ':lc2-progress', next);
      } catch (e) {}
    });
  }, [ticks, islandSlugs]);

  useEffect(() => {
    try { localStorage.setItem(LC_NS + 'lc2-userfiles', JSON.stringify(userFiles)); window.__lcUserFilesQuotaWarned = false; }
    catch (e) {
      if (!window.__lcUserFilesQuotaWarned) {
        window.__lcUserFilesQuotaWarned = true;
        window.alert('Heads up: your created exercises are too large to save in this browser, so they may not persist after a reload. They still work now and will be included when you export to HTML or JSON.');
      }
    }
  }, [userFiles]);
  useEffect(() => { save('lc2-bundles', bundles); }, [bundles]);

  useEffect(() => {
    // S81: high contrast overrides the teacher-mode palette as well.
    document.documentElement.setAttribute('data-theme', highContrast ? 'hc' : (teacherMode ? 'studio' : theme));
    save('lc2-theme', theme); save('lc2-hc', highContrast); save('lc2-look', look);
    if (window.composeLook) window.composeLook();
  }, [theme, teacherMode, highContrast, look]);
  useEffect(() => { document.documentElement.style.setProperty('--lx-scale', t.notation); }, [t.notation]);
  useEffect(() => { save('lc2-file', fileKey); }, [fileKey]);
  useEffect(() => { save('lc2-sel', sel); }, [sel]);
  useEffect(() => { save('lc2-progress', ticks); }, [ticks]);
  useEffect(() => { save('lc2-work', savedWork); }, [savedWork]);
  useEffect(() => { save('lc2-allowed', allowedMap); }, [allowedMap]);
  useEffect(() => { save('lc2-teacher', teacherMode); }, [teacherMode]);

  // ---- S11/W16: PWA — register the service worker on hosted STUDENT pages
  // only (root + /v/*; never the editor), inject the manifest link, and show
  // a notice when running from the offline cache.
  const [netNotice, setNetNotice] = useState(null);
  useEffect(() => {
    const b = window.COMPOSE_BUILD || {};
    const hosted = String(b.id || '').indexOf('hosted') === 0 && b.id !== 'hosted-sandbox'; // (hosted-teacher retired S40)
    if (!hosted || !('serviceWorker' in navigator) || !(window.location.protocol === 'https:' || window.location.hostname === 'localhost')) return;
    try {
      // S122: the worker starts after the first page has loaded, and a new
      // version's empties the store, so what the visit opened is asked for once
      // more, through the worker, and kept for offline use
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        // S219: a code may be a chapter's or a book's, which is no file; what such a
        // visit has opened is among what the page has loaded, or is on its way
        const asked = new Set(), ask = (u) => { if (!asked.has(u)) { asked.add(u); fetch(u).catch(() => {}); } };
        const take = (list) => list.forEach((r) => { try { const u = new URL(r.name); if (u.origin === window.location.origin && (u.pathname.startsWith('/fonts/') || u.pathname.startsWith('/files/worksheets/'))) ask(u.pathname); } catch (e) {} });
        ask(window.location.pathname);
        composeReadUnlocked().filter((k) => { const e = composeCuratedByKey(k); return !e || e.kind === 'worksheet'; }).forEach((k) => ask('/files/worksheets/' + k + '.compose.json'));
        take(performance.getEntriesByType('resource'));
        try { const late = new PerformanceObserver((l) => take(l.getEntries())); late.observe({ type: 'resource' }); setTimeout(() => late.disconnect(), 10000); } catch (e) {}
      }, { once: true });
      navigator.serviceWorker.register('/sw.js').catch(() => {});
      const link = document.createElement('link');
      link.rel = 'manifest'; link.href = '/manifest.json';
      document.head.appendChild(link);
    } catch (e) {}
    const onOffline = () => setNetNotice('Offline: you are working from your saved copy. Progress still saves on this device.');
    const onOnline = () => { setNetNotice('Back online.'); setTimeout(() => setNetNotice(null), 3000); };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    if (navigator.onLine === false) onOffline();
    return () => { window.removeEventListener('offline', onOffline); window.removeEventListener('online', onOnline); };
  }, []);

  // S208: said once when progress stops reaching the account; the offline notice says it already
  useEffect(() => {
    if (syncState !== 'error' || navigator.onLine === false) return;
    const says = 'Your progress has not reached your account. It is kept in this browser and will be sent again.';
    setNetNotice(says);
    const timer = setTimeout(() => setNetNotice((n) => (n === says ? null : n)), 8000);
    return () => { clearTimeout(timer); setNetNotice((n) => (n === says ? null : n)); };
  }, [syncState]);

  const lib = LIB.find((l) => l.key === fileKey) || LIB[0] || null;
  const set = custom ? custom.set : (lib ? lib.set : null);
  const hasContent = !!set;
  // Notation mode: H&K sets render partial functions in colon notation (and never
  // revert to the C&C ∂∧ form); everything else uses the default. Set synchronously
  // so child renders (Lambda → toHTML) read the right mode this paint.
  if (window.LC && window.LC.setNotation) window.LC.setNotation((set && set.notation) || 'cc');

  // The Reading panel (LaTeX notes) provides in-app readings. Available whenever the
  // current set carries an embedded reading.
  // W10: a hosted version can carry instructor notes (window.COMPOSE_NOTES).
  // When the current worksheet has no embedded reading of its own, render the
  // version notes through the same ReaderPanel via a synthetic set.
  const readingSet = React.useMemo(() => {
    if (set && set.reading && set.reading.markdown && set.reading.markdown.trim()) return set;
    // N5: a class (enrolled version) can carry instructor notes — render them
    // through the same synthetic-set path the /v/ page uses for its notes.
    const cn = lib && lib.classNotes;
    if (cn && String(cn).trim()) {
      return { key: '__class-notes-' + lib.classSlug, title: lib.classTitle || 'Notes', reading: { format: 'latex', markdown: String(cn) } };
    }
    const vn = typeof window !== 'undefined' && window.COMPOSE_NOTES;
    if (vn && String(vn).trim()) {
      const title = (window.COMPOSE_CONFIG && window.COMPOSE_CONFIG.assignment && window.COMPOSE_CONFIG.assignment.title) || 'Notes';
      return { key: '__version-notes', title, reading: { format: 'latex', markdown: String(vn) } };
    }
    return null;
  }, [set, lib]);
  const hasReading = !!readingSet;
  // S158: the reader keeps its highlights in its own state, read once from the store
  // of the worksheet it opened with. Without a key of the worksheet it kept that
  // list when another worksheet was opened beside it: the new worksheet's highlights
  // were not shown, and a new highlight was saved with the old list over them.
  const readerKey = readingSet ? String(readingSet.key || readingSet.id || 'set') : 'none';

  // (S46: the S14.1/N3/N6 first-visit rules surfacing is retired — opening
  // a worksheet never switches the reference panel or the mobile tab.)

  // ---- load exercise files from disk ------------------------------------
  async function importBundle(file) {
    setLoadErr(null);
    const text = await file.text();
    let bundle;
    try { bundle = JSON.parse(text); } catch(e) { setLoadErr('Not valid JSON: ' + e.message); return; }
    if (!bundle.compose_bundle) { setLoadErr('Not a COMPOSE bundle: missing compose_bundle field.'); return; }
    if (bundle.compose_bundle !== 1 && typeof console !== 'undefined' && console.warn) console.warn('COMPOSE: unsupported bundle version compose_bundle: ' + JSON.stringify(bundle.compose_bundle) + ' (this app understands version 1)');
    // resolve exercise text: either inline or via URL relative to nothing (user must provide inline)
    const id = 'bundle-' + Date.now();
    const sets = [];
    for (const s of (bundle.worksheets || bundle.exercises || [])) {
      const exerciseText = s.text || (s.content ? JSON.stringify(s.content) : null);
      if (!exerciseText) { setLoadErr('Exercise "' + (s.title||s.key) + '" has no inline text. A bundle must include the content.'); return; }
      sets.push({ key: id + '-' + (s.key||sets.length), title: s.title || s.key || 'Exercise', text: exerciseText });
    }
    if (!sets.length) { setLoadErr('Bundle has no exercises.'); return; }
    const newBundle = {
      id, title: bundle.title || 'Loaded textbook',
      authors: bundle.authors || '',
      chapters: bundle.chapters || [{ prefix: id, label: '', title: bundle.title || 'Loaded textbook' }],
      sets
    };
    setBundles(prev => [...prev, newBundle]);
    const firstKey = sets[0].key;
    setCustom(null); setFileKey(firstKey); setSel({ gi: 0, pi: 0 }); setModal(null); if (isMobile) { setPage('practice'); setMtab('home'); setOpenColl(null); }
  }

  function removeBundle(bundleId, e) {
    e.stopPropagation();
    setBundles(prev => prev.filter(b => b.id !== bundleId));
    if (bundles.find(b => b.id === bundleId)?.sets.some(s => s.key === fileKey))
      setFileKey(BUILTIN[0] ? BUILTIN[0].key : null);
  }

  function importFiles(fileList) {
    setLoadErr(null);
    const all = [...fileList];
    // Detect bundles first
    const bundleFiles = all.filter(f => f.name.endsWith('.compose-bundle.json'));
    const exerciseFiles = all.filter(f => !bundleFiles.includes(f));
    bundleFiles.forEach(f => importBundle(f));
    if (!exerciseFiles.length) return;
    const files = exerciseFiles.filter((f) => /\.(json|txt|lbd|lc)$/i.test(f.name) || f.type.startsWith('text') || f.type === 'application/json');
    if (files.length === 0) { setLoadErr('Please choose .compose.json, .txt or .lbd files.'); return; }
    let added = null, pending = files.length;
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '');
        const title = file.name.replace(/\.(compose\.)?(json|txt|lbd|lc)$/i, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
        let ok = false, empty = false;
        try { const { summary } = window.LCData.loadText(text, title); ok = summary.problems > 0 || summary.lex > 0; empty = !ok; } catch (e) { ok = false; }
        if (!ok) {
          // Surface the parser's own diagnostics (S26) instead of a generic
          // failure: worksheet-shaped JSON gets per-field errors from
          // parseFile's collect mode; anything else gets the old message.
          let msg = empty
            ? '“' + file.name + '” parsed, but contains no exercises or lexicon.'
            : 'Could not parse “' + file.name + '” as a COMPOSE exercise file.';
          try {
            if (!empty && window.LCFormat && window.LCFormat.parseFile) {
              const d = window.LCFormat.parseFile(text, title, { collect: true });
              const errs = ((d && d.diagnostics) || []).filter((x) => x.level === 'error').slice(0, 2);
              if (errs.length) msg = 'Could not load “' + file.name + '”: '
                + errs.map((x) => (x.path ? x.path + ': ' : '') + x.message).join('; ')
                + (errs.length > 1 ? ' …' : '');
            }
          } catch (e) {}
          setLoadErr(msg);
        }
        else {
          const key = 'user-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
          added = key;
          setUserFiles((prev) => [...prev, { key, title, text, group: '', created: Date.now() }]);
        }
        if (--pending === 0 && added) { setCustom(null); setFileKey(added); setSel({ gi: 0, pi: 0 }); setModal(null); if (isMobile) { setPage('practice'); setMtab('sheet'); } }
      };
      reader.readAsText(file);
    });
  }
  function removeUserFile(key, e) {
    if (e && e.stopPropagation) e.stopPropagation();
    setUserFiles((prev) => prev.filter((f) => f.key !== key));
    if (fileKey === key) { setFileKey(BUILTIN[0] ? BUILTIN[0].key : null); setSel({ gi: 0, pi: 0 }); }
  }

  // ---- created / loaded exercise management -----------------------------
  // Commit a created worksheet into the library. If a DIFFERENT entry already
  // carries the same title, warn and overwrite it (so re-loading the same set
  // replaces it instead of piling up duplicates).
  function commitUserExercise({ title, text, editKey }) {
    const t = (title || '').trim() || 'Untitled exercise';
    const norm = (s) => (s || '').trim().toLowerCase();
    let targetKey = editKey || null;
    const clash = userFiles.find((f) => f.key !== editKey && norm(f.title) === norm(t));
    if (clash) {
      if (!window.confirm('A worksheet titled “' + t + '” is already loaded.\n\nReplace it with this version?')) return null;
      targetKey = clash.key;
    }
    const key = targetKey || ('user-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6));
    setUserFiles((prev) => {
      let next = prev.some((f) => f.key === key)
        ? prev.map((f) => f.key === key ? { ...f, title: t, text } : f)
        : [...prev, { key, title: t, text, group: '', created: Date.now() }];
      // If we overwrote a same-title entry while editing a different draft, drop the stale draft entry.
      if (editKey && key !== editKey) next = next.filter((f) => f.key !== editKey);
      return next;
    });
    return key;
  }
  function saveUserExercise({ title, text, editKey }) {
    return commitUserExercise({ title, text, editKey });
  }
  function renameUserFile(key, title) {
    setUserFiles((prev) => prev.map((f) => f.key === key ? { ...f, title } : f));
  }
  function setUserFileGroup(key, group) {
    setUserFiles((prev) => prev.map((f) => f.key === key ? { ...f, group } : f));
  }
  function clearAllUserExercises() {
    if (!userFiles.length) return;
    if (!window.confirm('Remove all ' + userFiles.length + ' created/loaded worksheet' + (userFiles.length !== 1 ? 's' : '') + '? This cannot be undone.')) return;
    const keys = new Set(userFiles.map((f) => f.key));
    setUserFiles([]);
    if (keys.has(fileKey)) { setFileKey(BUILTIN[0] ? BUILTIN[0].key : null); setSel({ gi: 0, pi: 0 }); }
  }
  function newUserExercise() { setHosted(null); openInEditor({ text: null, key: null, fresh: true }); }
  // ---- hosted instructor actions (S40; formerly the /edit/:id page) ------
  // ✎ Edit on My versions opens one of the version's worksheets in the
  // IN-APP editor page with the hosted context set; the editor's
  // "☁ Save to server" upserts into the version's bundle with the account
  // token. The standalone /edit/:id editor page is retired (the route now
  // serves a "moved" page linking to /?edit=<id>).
  function openHostedEditor(v, wsKey) {
    const bundle = (v.bundle && v.bundle.compose_bundle) ? v.bundle : { compose_bundle: 1, title: v.title, chapters: [], worksheets: [] };
    const list = bundle.worksheets || bundle.exercises || [];
    const w = (wsKey ? list.find((x) => x && x.key === wsKey) : list[0]) || null;
    const text = w ? (typeof w.text === 'string' ? w.text : JSON.stringify(w.content)) : null;
    setHosted({ versionId: v.id, slug: v.slug, mode: v.mode || 'practice', title: v.title, base: w ? { key: w.key, stamp: window.ComposeAuthoring.contentStamp(w) } : null });
    openInEditor({ text, key: w ? w.key : null, fresh: text === null });
  }
  function editUserExercise(key) {
    const f = userFiles.find((x) => x.key === key);
    setHosted(null);
    openInEditor({ text: f ? f.text : null, key });
  }

  // S207: the version whose code goes with the worksheet on the stage: the
  // instructor's own version it was opened from (S58), or under Test the one that
  // the editor saves to. A draft waiting in the editor says nothing about another
  // worksheet that is open.
  const shareVid = tier !== 'instructor' ? null : custom ? (custom.test && hosted ? hosted.versionId : null) : (lib && lib.versionId) || null;

  // S41: open the Share dialog (code + QR) for a hosted version the instructor
  // owns — fetch the fresh record so the unlock code is current.
  async function shareVersionById(versionId) {
    if (tier !== 'instructor' || !auth || !auth.token) return;
    setShareBusy(true);
    try {
      const r = await fetch('/api/collections/versions/records/' + versionId, { headers: { Authorization: auth.token } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const v = await r.json();
      setShareVersion(v);
    } catch (e) { window.alert('Could not load the version to share: ' + (e.message || 'unknown error')); }
    setShareBusy(false);
  }

  // S41: one-click "Host & get code" from a worksheet the instructor authored
  // but hasn't hosted yet. Creates a version from the current worksheet bundle
  // (same versions-create path as My versions), sets the hosted context so a
  // later ☁ Save keeps working, and opens the Share dialog straight on the
  // new code + QR. `text` is the worksheet's generated .compose.json. Returns
  // the key the worksheet has in the version, which the editor keeps so that a
  // later save finds it (S116).
  async function hostAndShare({ text, title, editKey }) {
    if (tier !== 'instructor' || !auth || !auth.token) return;
    let obj = null;
    try { obj = JSON.parse(text); } catch (e) { window.alert('This worksheet is not ready to host yet. Finish it and try again.'); return; }
    const wsTitle = (obj && obj.title) || title || 'My worksheet';
    const key = editKey || window.composeSlug(wsTitle) + '-' + Math.random().toString(36).slice(2, 6);
    let done = null;
    const bundle = { compose_bundle: 1, title: wsTitle, chapters: [], worksheets: [{ key, title: wsTitle, content: obj }] };
    setShareBusy(true);
    try {
      const r = await fetch('/api/collections/versions/records', {
        method: 'POST', headers: { Authorization: auth.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: wsTitle, bundle, mode: 'practice' }),
      });
      const v = await r.json().catch(() => null);
      if (!r.ok || !v || !v.id) throw new Error(window.ComposeAuthoring.saveRefusal(r.status, v));
      setHosted({ versionId: v.id, slug: v.slug, mode: v.mode || 'practice', title: v.title, base: { key, stamp: window.ComposeAuthoring.contentStamp({ content: obj }) } });
      setShareVersion(v);
      done = key;
      refreshOwnVersions(); // S58: the fresh version appears under My versions
    } catch (e) { window.alert('Host & get code failed: ' + (e.message || 'unknown error')); }
    setShareBusy(false);
    return done;
  }

  // S43: curated unlocks — write-through to the shared localStorage list so
  // navigation right after an unlock can never lose it.
  function addUnlocked(key) {
    const cur = composeReadUnlocked();
    if (cur.indexOf(key) === -1) composeWriteUnlocked(cur.concat([key]));
    setUnlocked(composeReadUnlocked());
  }
  function removeUnlocked(key) {
    composeWriteUnlocked(composeReadUnlocked().filter((k) => k !== key));
    setUnlocked(composeReadUnlocked());
  }
  // S44: opening a curated entry never navigates away — the app fetches the
  // scope's worksheets and opens the first one (a worksheet entry opens
  // itself). openOrQueue defers the open until the fetch lands in LIB.
  // S135: `home`: a chapter or a book; on a phone Home shows all it holds
  function openOrQueue(key, home) {
    if (LIB.some((l) => l.key === key)) { openWorksheetKey(key, { home }); setPendingOpen(null); }
    else setPendingOpen({ key: key, force: true, home });
  }
  function openCuratedEntry(entry) {
    const keys = composeCuratedScopeKeys(entry);
    ensureLibKeys(keys);
    setNavSection('library');
    const first = entry.kind === 'worksheet' ? entry.key : keys[0];
    if (first) openOrQueue(first, entry.kind !== 'worksheet');
  }
  // Redeeming a curated code = remember the key + open the content in THIS
  // app (until S44 this navigated to the set's static page).
  function applyCuratedEntry(entry) {
    addUnlocked(entry.key);
    closeUnlock();
    if (isMobile && entry.kind !== 'worksheet') setUnlockSays('Unlocked ' + entry.title + '.');
    openCuratedEntry(entry);
  }
  const unlockedEntries = React.useMemo(
    () => unlocked.map((k) => composeCuratedByKey(k)).filter(Boolean), [unlocked]);
  // S138: the library is public (its codes are on About and its titles are in
  // the page's manifest), so a search finds its worksheets for anyone, in the
  // list or out of it. Opening one found this way does what its code does. A
  // class and an instructor's version are found only by those who have them:
  // they reach the search through LIB and nowhere else.
  const libraryIndex = React.useMemo(() => {
    const out = [];
    if (!isFullBuild) return out;
    composeLibraryFamilies().forEach((f) => (f.chapters || []).forEach((c) => (c.worksheets || []).forEach((w) => {
      const entry = composeCuratedForWorksheet(w.key);
      if (entry) out.push({ key: w.key, title: w.title, n: w.n, chapter: c.title, book: f.key, entry, hay: (w.title + ' ' + c.title + ' ' + f.title).toLowerCase() });
    })));
    return out;
  }, []);
  const libraryHay = React.useMemo(() => { const m = {}; libraryIndex.forEach((w) => { m[w.key] = w.hay; }); return m; }, [libraryIndex]);
  // what a search of the worksheets gives: `mine` are in the list already,
  // `library` are the library's that are not
  function searchWorksheets(q) {
    const have = {};
    const mine = LIB.filter((l) => { have[l.key] = true; return ((l.title || '') + ' ' + (collectionOf(l) || '') + ' ' + (libraryHay[l.key] || '')).toLowerCase().includes(q); });
    // a match in the worksheet's own title comes before one in its chapter's or its book's
    const found = libraryIndex.filter((w) => !have[w.key] && w.hay.includes(q));
    const own = (w) => w.title.toLowerCase().includes(q);
    return { mine, library: found.filter(own).concat(found.filter((w) => !own(w))) };
  }
  // S44: keep every unlocked scope loaded (fetches are cached per key), and
  // restore the last-open curated worksheet after a reload (lc2-file points
  // at a key that is no longer embedded in the page).
  useEffect(() => {
    if (!isFullBuild) return;
    const keys = [];
    unlockedEntries.forEach((e) => composeCuratedScopeKeys(e).forEach((k) => { if (keys.indexOf(k) === -1) keys.push(k); }));
    if (keys.length) ensureLibKeys(keys);
    const saved = initialSavedFile.current;
    if (saved && keys.indexOf(saved) !== -1 && !LIB.some((l) => l.key === saved) && !pendingOpen) {
      // passive restore: force=false — it never yanks the user off another
      // page (e.g. the editor opened via /?editor=1) when the fetch lands
      setPendingOpen({ key: saved, force: false, keepSel: true });
    }
    // eslint-disable-next-line
  }, [unlockedEntries]);
  // S118: and the last-open worksheet of a class, which arrives with the
  // classes: only while the page still shows what it fell back to, and never
  // ahead of a class code that is about to open its own.
  useEffect(() => {
    const saved = initialSavedFile.current;
    if (typeof saved !== 'string' || saved.indexOf('class:') !== 0 || classCode || pendingOpen) return;
    if (!LIB.some((l) => l.key === saved)) return;
    initialSavedFile.current = null;
    if (page === 'practice' && !custom && fileKey === (BUILTIN[0] ? BUILTIN[0].key : null)) { openWorksheetKey(saved, { keepSel: true }); setSel(initialSavedSel.current); }
    // eslint-disable-next-line
  }, [LIB]);
  // A queued open fires as soon as its worksheet lands in LIB. Forced opens
  // (codes, ?ws, sidebar clicks) always switch to practice; the passive
  // reload-restore only applies while the user is still on the stage.
  useEffect(() => {
    if (!pendingOpen) return;
    // S205: one that was asked for and did not arrive (a phone says so on its page)
    if (!isMobile && pendingOpen.force && libFetchRef.current[pendingOpen.key] === 'error') {
      const w = libraryIndex.find((x) => x.key === pendingOpen.key);
      setNetNotice((w ? '“' + w.title + '”' : 'The worksheet') + ' did not arrive. Check your connection and open it again.');
      setPendingOpen(null);
      return;
    }
    if (!LIB.some((l) => l.key === pendingOpen.key)) return;
    if (pendingOpen.force || page === 'practice') openWorksheetKey(pendingOpen.key, { keepSel: pendingOpen.keepSel, passive: !pendingOpen.force, home: pendingOpen.home });
    setPendingOpen(null);
  }, [pendingOpen, LIB, libTries]);

  // S43: /?code=XXXXXX — apply an unlock code from the URL exactly as if it
  // had been typed into the dialog (QR codes encode this URL). Curated codes
  // auto-apply (works for anonymous visitors); anything else opens the
  // unlock dialog prefilled, which routes into the sign-in/redeem flow.
  // S49: ?code takes precedence over ?ws when both are present. This effect
  // runs (and strips the code param) before the ?ws effect below, so record
  // that a code was seen and have ?ws yield to it.
  const urlCodeSeenRef = useRef(false);
  useEffect(() => {
    if (!isFullBuild) return;
    const m = /[?&]code=([A-Za-z0-9]+)/.exec(window.location.search || '');
    if (!m) return;
    urlCodeSeenRef.current = true;
    try { const u = new URL(window.location.href); u.searchParams.delete('code'); window.history.replaceState(window.history.state, '', u.pathname + (u.search || '') + u.hash); } catch (e) {}
    const entry = composeCuratedByCode(m[1]);
    if (entry) { applyCuratedEntry(entry); return; }
    openUnlockWith(m[1].toUpperCase(), { auto: true });
    // eslint-disable-next-line
  }, []);
  // S118: a reload in the middle of signing in: the code is still to be used
  useEffect(() => {
    if (classCode && !urlCodeSeenRef.current) openUnlockWith(classCode, { auto: true });
    // eslint-disable-next-line
  }, []);
  // S43/S44: ?ws=<key> — open a specific worksheet. Embedded sets open at
  // once; library sets (manifest) are fetched, then opened.
  useEffect(() => {
    if (urlCodeSeenRef.current) return; // S49: ?code wins over ?ws
    const m = /[?&]ws=([A-Za-z0-9_.\-]+)/.exec(window.location.search || '');
    if (!m) return;
    try { const u = new URL(window.location.href); u.searchParams.delete('ws'); window.history.replaceState(window.history.state, '', u.pathname + (u.search || '') + u.hash); } catch (e) {}
    if ((window.LCData.SETS || {})[m[1]]) { openWorksheetKey(m[1]); return; }
    const ws = composeKeyNow(m[1]);
    if (isFullBuild && composeCuratedForWorksheet(ws)) { ensureLibKeys([ws]); setPendingOpen({ key: ws, force: true }); }
    // eslint-disable-next-line
  }, []);

  // S121: /?feedback=1, where /feedback/ and the footers of the pages lead
  useEffect(() => {
    if (!canSendFeedback || !/[?&]feedback=1/.test(window.location.search || '')) return;
    try { const u = new URL(window.location.href); u.searchParams.delete('feedback'); window.history.replaceState(window.history.state, '', u.pathname + (u.search || '') + u.hash); } catch (e) {}
    setFeedbackOpen(true);
    // eslint-disable-next-line
  }, []);

  // S145: /?received=1, where the morning's issue on GitHub leads
  useEffect(() => {
    if (!isFullBuild || !/[?&]received=1/.test(window.location.search || '')) return;
    try { const u = new URL(window.location.href); u.searchParams.delete('received'); window.history.replaceState(window.history.state, '', u.pathname + (u.search || '') + u.hash); } catch (e) {}
    if (isMobile) mbPush('received'); else setPage('received');
    // eslint-disable-next-line
  }, []);

  // S192: /?versions=1, where the old dashboard at /dash leads
  useEffect(() => {
    if (!isFullBuild || !/[?&]versions=1/.test(window.location.search || '')) return;
    try { const u = new URL(window.location.href); u.searchParams.delete('versions'); window.history.replaceState(window.history.state, '', u.pathname + (u.search || '') + u.hash); } catch (e) {}
    if (isMobile) mbPush('dash', MB_TO_INSTR); else setPage('dash');
    // eslint-disable-next-line
  }, []);

  // S44: /?editor=1 — where the retired standalone /editor sandbox redirects.
  // Opens the in-app editor for anyone, no account (the authoring surfaces
  // are open on the root; server hosting stays instructor-only).
  useEffect(() => {
    if (!isFullBuild) return;
    if (!/[?&]editor=1/.test(window.location.search || '')) return;
    // S210: with #ws=… the link has a worksheet of its own, which opens as a draft
    const linked = window.ComposeAuthoring.fromLink(window.location.hash);
    try { const u = new URL(window.location.href); u.searchParams.delete('editor'); window.history.replaceState(window.history.state, '', u.pathname + (u.search || '') + (linked === null ? u.hash : '')); } catch (e) {}
    if (linked === '') setSaid({ text: 'The worksheet in this link could not be read, so the editor has opened without it.' });
    setHosted(null); setEditorInit({ text: linked || null, key: null });
    openEditorSurface();
    // eslint-disable-next-line
  }, []);

  // S40: /?edit=<versionId> — where retired /edit/:id bookmarks land. A
  // signed-in instructor goes straight into the hosted editor; anyone else
  // gets the sign-in page. The param is stripped from the URL either way.
  useEffect(() => {
    if (!isFullBuild) return;
    const m = /[?&]edit=([A-Za-z0-9_-]+)/.exec(window.location.search || '');
    if (!m) return;
    try { const u = new URL(window.location.href); u.searchParams.delete('edit'); window.history.replaceState(window.history.state, '', u.pathname + (u.search || '') + u.hash); } catch (e) {}
    if (tier !== 'instructor' || !auth) { setSigninMode('login'); setPage('signin'); return; }
    fetch('/api/collections/versions/records/' + m[1], { headers: { Authorization: auth.token } })
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then((v) => openHostedEditor(v))
      .catch(() => setPage('dash'));
    // eslint-disable-next-line
  }, []);

  // A custom set is one the library does not hold: the scratchpad's one tree, or
  // the editor's worksheet under Test (S110), which keeps its exercises and is
  // shown as a student gets it. Each launch starts with no work done.
  const customRun = useRef(0);
  const customName = custom ? (custom.title || 'Custom exercise') : null;
  const single = !!(custom && custom.problem);      // the scratchpad's one tree
  const leaveCustom = () => { setCustom(null); setSel({ gi: 0, pi: 0 }); };
  const asTeacher = teacherMode && !(custom && custom.test);
  function launchCustom(c, at) {
    const drop = (m) => Object.fromEntries(Object.entries(m).filter(([k]) => !/^custom\d*\//.test(k)));
    setWork(drop); setTicks(drop);
    customRun.current += 1;
    setCustom({ ...c, run: customRun.current });
    setSel(at);
  }
  const groups = (single ? [{ id: 'custom', kind: 'tree', title: 'Custom', problems: [custom.problem] }] : (set ? set.groups : [])).filter(isShownGroup);

  // ---- S10/W15: deep links — #gid.pid (optionally #setKey/gid.pid) --------
  const applyHash = useCallback((hash) => {
    const stripHash = () => { try { window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search); } catch (e) {} };
    if (hash === '#scratchpad') { openScratchpad(); stripHash(); return; }
    const m = /^#(?:([^\/]+)\/)?([^.\/]+)\.(.+)$/.exec(hash || '');
    if (!m) return;
    const [, hkey, gid, pid] = m;
    const entry = hkey ? LIB.find((l) => l.key === hkey) : (LIB.find((l) => l.key === fileKey) || LIB[0]);
    if (!entry) return;
    const gs = entry.set.groups.filter(isShownGroup);
    const gi = gs.findIndex((g) => g.id === gid);
    if (gi < 0) return;
    // S191: an id as the file has it, d2, or as the app keeps it, i-d2
    const at = (id) => gs[gi].problems.findIndex((pb) => pb.id === id);
    const pi = at(pid) >= 0 ? at(pid) : at('i-' + pid);
    if (pi < 0) return;
    setCustom(null);
    if (entry.key !== fileKey) setFileKey(entry.key);
    setSel({ gi, pi }); setMtab('derive');
    stripHash(); // S62: deep links still open the exercise, but the bar stays clean
  }, [LIB, fileKey]);
  useEffect(() => {
    if (window.location.hash) applyHash(window.location.hash);
    const onHash = () => applyHash(window.location.hash);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [applyHash]);
  // S62: the app no longer WRITES the #gid.pid position hash (owner ask: a
  // clean address bar). Incoming #gid.pid / #ws/gid.pid / #scratchpad links
  // still apply above — they open the target, then strip themselves.
  // Reload-position restore never needed the hash (lc2-file + lc2-sel).
  const group = groups[sel.gi] || groups[0] || null;
  const problem = group ? (group.problems[sel.pi] || group.problems[0]) : null;

  // ---- export the current derivation tree as a PNG ----------------------
  // S136: from Settings and ⌘K. A phone's Settings may stand over the Menu: the
  // exercise in hand is then opened first.
  function treeInHand() {
    if (!stageApi.current && isMobile) ReactDOM.flushSync(() => mbShow('derive'));
    else { setSettingsOpen(false); setSheet(null); }
    return stageApi.current;
  }
  function saveDerivation() {
    const tree = treeInHand();
    if (tree) tree.whole(exportDerivation);
  }
  function copyDerivation() {
    const tree = treeInHand();
    if (!tree) return;
    if (!tree.latex) { setSaid({ text: 'The LaTeX is for a finished derivation.' }); return; }
    let tex = '';
    try { tex = tree.latex(); } catch (err) { window.alert('LaTeX export failed: ' + (err && err.message)); return; }
    const no = () => setSaid({ text: 'The browser did not allow copying.' });
    if (navigator.clipboard) navigator.clipboard.writeText(tex).then(() => setSaid({ text: 'The LaTeX is copied.' }), no); else no();
  }
  async function exportDerivation(el) {
    if (!el || !window.htmlToImage) { window.alert('The picture could not be made.'); return; }
    setExporting(true);
    setSaid({ text: 'Saving the picture…', stay: true });
    let paper = [];
    try {
      el.classList.add('png-export');
      // S133: a picture for a handout is on light paper, whatever the screen has:
      // the tree alone takes the light colours while it is drawn
      paper = lightColours();
      for (const [k, v] of paper) el.style.setProperty(k, v);
      const w = parseFloat(el.style.width) || el.scrollWidth;
      const h = parseFloat(el.style.height) || el.scrollHeight;
      const bg = getComputedStyle(el).getPropertyValue('--bg').trim() || '#ffffff';
      const pad = 40;
      const dataUrl = await window.htmlToImage.toPng(el, {
        backgroundColor: bg,
        pixelRatio: 2,
        width: w + pad * 2,
        height: h + pad * 2,
        cacheBust: true,
        style: { transform: 'none', transformOrigin: 'top left', margin: pad + 'px', overflow: 'visible' },
      });
      const base = (problem && problemSummary(problem, set)) || 'derivation';
      const safe = String(base).replace(/[^a-z0-9]+/gi, '-').toLowerCase().replace(/^-+|-+$/g, '') || 'derivation';
      const a = document.createElement('a');
      a.href = dataUrl; a.download = 'compose-' + safe + '.png';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setSaid({ text: 'The picture is saved.' });
    } catch (e) {
      setSaid(null);
      window.alert('Could not export image: ' + (e.message || String(e)));
    } finally {
      for (const [k] of paper) el.style.removeProperty(k);
      el.classList.remove('png-export');
      setExporting(false);
    }
  }

  const scopeKey = custom ? 'custom' + (custom.run || '') : (set ? set.key : 'none');
  const keyOf = (g, p) => scopeKey + '/' + g.id + '/' + p.id;
  // S215: the groups of a worksheet fold, unless there is only one. Going on to an
  // exercise opens the group and the textbook it is in; a page that is loaded again
  // stands as it was left.
  const canFold = !single && groups.length > 1;
  const groupFold = (g) => scopeKey + '/' + g.id;
  const groupFolded = (g) => canFold && isFolded(groupFold(g));
  const bookHere = !custom && lib ? composeBookOf(lib.key) : null, classHere = custom || !lib ? null : lib.classSlug ? (classes || []).find((c) => c.slug === lib.classSlug) : lib.ownSlug ? (ownVersions || []).find((v) => v.slug === lib.ownSlug) : isStudentBuild ? ASSIGNMENT : null;
  // a worksheet in a class has the colour of the class (S216), and any other that of its book
  const colourHere = classHere ? composeColourClass(classHere.colour) : '';
  const bookTint = colourHere ? ' bk-tint ' + colourHere : bookHere ? ' bk-tint bk-' + bookHere : '';
  const foldedAt = useRef(null), acted = useRef(false);   // a worksheet that arrives while the page loads is no move of the reader's
  useEffect(() => {
    const on = () => { acted.current = true; }, off = () => { window.removeEventListener('pointerdown', on, true); window.removeEventListener('keydown', on, true); };
    window.addEventListener('pointerdown', on, true); window.addEventListener('keydown', on, true);
    return off;
  }, []);
  useEffect(() => {
    const g = groups[sel.gi], at = scopeKey + '|' + sel.gi + '|' + sel.pi, was = foldedAt.current;
    foldedAt.current = at;
    if (was === null || was === at || !acted.current) return;
    const open = [g && groupFold(g), was.split('|')[0] !== scopeKey && bookHere && 'bk:' + bookHere].filter((id) => id && folds[id] === true);
    if (open.length) setFolds((f) => ({ ...f, ...Object.fromEntries(open.map((id) => [id, false])) }));
  }, [scopeKey, sel.gi, sel.pi]);
  const curKey = (group && problem) ? keyOf(group, problem) : null;
  // S164: the attempt log is told which exercise is on the stage and how it is shown.
  // studylog.js records nothing unless this browser takes part in the study; `off`
  // says why this page is never recorded at all.
  const studySheet = lib && lib.classSlug && String(set ? set.key : '').indexOf('class:' + lib.classSlug + ':') === 0 ? String(set.key).slice(('class:' + lib.classSlug + ':').length) : (set ? String(set.key || '') : '');
  const studyMark = React.useMemo(() => (window.ComposeStudyLog && lib ? window.ComposeStudyLog.mark(typeof lib.text === 'string' ? lib.text : ((window.LC_FILES && window.LC_FILES[lib.key]) || lib.key)) : ''), [lib && lib.key, lib && lib.text]);
  const studyOff = custom ? (custom.test ? 'test' : 'custom') : (lib && lib.user) ? 'custom' : teacherMode ? 'teacher' : tier === 'instructor' ? 'instructor' : (ASSIGNMENT && ASSIGNMENT.mode === 'assessment') ? 'assess' : '';
  const studyCohort = (lib && lib.classSlug) || (ASSIGNMENT && ASSIGNMENT.island) || '';
  const studyItem = page === 'practice' && group && problem && studySheet ? group.id + '.' + problem.id : '';
  useEffect(() => {
    if (!window.StudyLog) return;
    window.StudyLog.context(studyItem ? { sheet: studySheet, sheet_h: studyMark, item: studyItem, cohort: studyCohort, band: isMobile ? 'phone' : isTablet ? 'tablet' : 'desktop',
      focus: false, tiles: !!answerTiles, assess: !!(ASSIGNMENT && ASSIGNMENT.mode === 'assessment'), off: studyOff } : null);
  }, [studySheet, studyMark, studyItem, studyCohort, studyOff, isMobile, isTablet, answerTiles]);
  // a Reference tab is opened: the tab chosen in the panel, the drawer or the sheet that holds it
  const studyRef = (!isMobile && !isTablet ? panelOpen : isMobile ? sheet === 'reference' : drawer === 'ref') ? refTab : '';
  const studyRefSeen = useRef(null);
  useEffect(() => {
    const was = studyRefSeen.current; studyRefSeen.current = studyRef;
    if (window.StudyLog && was !== null && studyRef && studyRef !== was) window.StudyLog.record('ref', { x: { tab: studyRef } });
  }, [studyRef]);
  const markDone = useCallback((g, p) => setTicks((pr) => window.ComposeTicks.solve(pr, keyOf(g, p), window.ComposeTicks.treeMark(p.tree))), [custom, fileKey]);
  const ticksNow = useRef(ticks); ticksNow.current = ticks;
  // work says how often its exercise had been reset (composeWorkOnTrees)
  const updWork = useCallback((k, patch) => setWork((w) => { const tick = ticksNow.current[k], n = window.ComposeTicks.resets(tick); return { ...w, [k]: { ...(composeBeforeReset(w[k], tick) ? {} : w[k] || {}), ...patch, ...(n ? { resets: n } : {}) } }; }), []);
  // S109: the entries a student writes serve the whole worksheet, so they are
  // kept beside its derivations, under a key no exercise can have.
  const entriesKey = scopeKey + '/__lex';
  const studentEntries = useStudentEntries({ set, storeKey: entriesKey, saved: work[entriesKey] && work[entriesKey].entries, onSave: (entries) => updWork(entriesKey, { entries }) });
  // a word chosen in the tree brings up its row in the Lexicon tab (on a
  // desktop, where the panel sits beside the tree)
  const entryCueN = studentEntries ? studentEntries.cue.n : 0;
  const entryCueRef = useRef(entryCueN);
  useEffect(() => {
    if (entryCueN === entryCueRef.current) return;
    entryCueRef.current = entryCueN;
    if (!entryCueN || isMobile || isTablet) return;
    setRefTab('lexicon'); setPanelOpen(true);
  }, [entryCueN]);

  const doneCount = groups.reduce((a, g) => a + g.problems.filter((p) => progress[keyOf(g, p)]).length, 0);
  const probCount = groups.reduce((a, g) => a + g.problems.length, 0);
  // N4: island-wide solved count (progress keys are set-key/group/problem;
  // scratch derivations land under custom/ and stay out of the tally)
  // S195: a tick on an exercise that a worksheet no longer has is kept and not counted;
  // of a worksheet that is not open here every tick counts
  const stillThere = (k) => {
    const [sheetKey, g, p] = [k.split('/').slice(0, -2).join('/')].concat(k.split('/').slice(-2)), l = LIB.find((x) => x.key === sheetKey);
    return !l || (l.set.groups || []).some((x) => x.id === g && (x.problems || []).some((y) => y.id === p));
  };
  const grandSolved = Object.keys(progress).filter((k) => progress[k] && !/^custom\d*\//.test(k) && stillThere(k)).length;

  // Flattened exercise order for one-tap prev/next on mobile
  const flatNav = [];
  groups.forEach((g, gi) => g.problems.forEach((p, pi) => flatNav.push({ gi, pi })));
  const flatIdx = flatNav.findIndex((n) => n.gi === sel.gi && n.pi === sel.pi);
  const gotoFlat = (delta) => {
    if (flatIdx < 0) return;
    const n = flatNav[flatIdx + delta];
    if (n) setSel({ gi: n.gi, pi: n.pi });
  };

  // S123: which exercise this is, and how many are solved
  const exPlace = flatIdx >= 0 ? { at: flatIdx + 1, of: flatNav.length, solved: doneCount, done: !!(curKey && progress[curKey]), changed: !!(curKey && window.ComposeTicks.has(ticks[curKey]) && !progress[curKey]), go: gotoFlat } : null;
  // S135: on a phone the finished exercise leads to the next one, and the last back to the worksheet
  const exNav = isMobile && exPlace ? Object.assign({ list: single || (custom && custom.test) ? null : () => mbShow('sheet') }, exPlace) : null;

  // ---- N1: recents (Continue) + rail state + J/K + Ctrl+\ ----------------
  // S135: on a phone an exercise counts as visited once it is on the screen
  const onStage = !isMobile || (page === 'practice' && mtab === 'derive');
  useEffect(() => {
    if (custom || !set || !group || !problem || !onStage) return;
    const wsKey = set.key, ex = group.id + '.' + problem.id;
    setRecents((prev) => [{ ws: wsKey, ex, at: Date.now() }]
      .concat((Array.isArray(prev) ? prev : []).filter((r) => !(r.ws === wsKey && r.ex === ex)))
      .slice(0, 8));
  }, [curKey, custom, onStage]);
  // S46: selecting a worksheet/exercise no longer minimises the sidebar —
  // the expanded sidebar and the drill-in exercises column coexist. Only an
  // explicit collapse (« / Ctrl+\) shows the 58px icon rail.
  const railShown = !isMobile && railCollapsed;
  function toggleRail() { setRailCollapsed((v) => !v); }
  useEffect(() => {
    if (isMobile) return;
    function onNavKey(e) {
      const tg = e.target;
      const typing = !!(tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable));
      const inPalette = !!(tg && paletteRef.current && tg === paletteRef.current);
      // N4: ⌘K/Ctrl+K toggles the palette ANYWHERE, even mid-typing; Esc
      // unwinds palette → shortcuts (README order). Everything else keeps the
      // N1 typing suppression — the palette's own input handles its keys in
      // onPaletteKey, so it is exempt by construction.
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if (palette) closePalette(); else openPalette();
        return;
      }
      if (e.key === 'Escape' && !inPalette) {
        // README order: context menu → palette → unlock modal → shortcuts.
        if (ctxMenu) { e.preventDefault(); setCtxMenu(null); return; }
        if (palette) { e.preventDefault(); closePalette(); return; }
        if (feedbackOpen) { e.preventDefault(); setFeedbackOpen(false); return; }
        if (unlockOpen) { e.preventDefault(); setClassCode(''); closeUnlock(); return; }
        if (shortcutsOpen) { e.preventDefault(); setShortcutsOpen(false); return; }
        // S37: the remaining desktop modals (worksheet-file picker, export
        // assignment, notes editor) dismiss on Esc like the newer dialogs —
        // but only when focus is outside a field, so a field-level Escape
        // (e.g. cancelling a rename) keeps its own meaning. The notes
        // editor autosaves to localStorage, so closing loses nothing.
        if (!typing && (modal === 'files' || modal === 'reading')) { e.preventDefault(); setModal(null); return; }
      }
      if (typing) return;
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        setRailCollapsed((v) => !v);
        return;
      }
      // S100: the shortcut still opens the editor sandbox; it is listed only for an instructor
      if ((e.metaKey || e.ctrlKey) && (e.key === 'e' || e.key === 'E') && canAuthor) {
        e.preventDefault(); closePalette(); setShortcutsOpen(false); openEditorSurface(); return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || modal || palette || shortcutsOpen || unlockOpen || page !== 'practice') return;
      if (e.key === 'j' || e.key === 'J') { e.preventDefault(); gotoFlat(-1); }
      else if (e.key === 'k' || e.key === 'K') { e.preventDefault(); gotoFlat(1); }
      else if ((e.key === 't' || e.key === 'T') && focusTree()) { e.preventDefault(); }
    }
    window.addEventListener('keydown', onNavKey);
    return () => window.removeEventListener('keydown', onNavKey);
  });

  // S182: Auto-apply composition rules is for an instructor: signed in on the
  // site, or in the offline builds that are theirs. What a browser has kept of
  // it does nothing for anyone else, nor in Test, which is the student's view.
  const mayAutoCompose = (!isStudentBuild || tier === 'instructor') && !(custom && custom.test);
  const allowKey = custom ? 'custom' : (set ? set.key : 'none');
  const exerciseDefaults = set ? window.LCData.defaultAllowed(set) : {};
  const _baseAllowed = asTeacher ? (allowedMap[allowKey] || exerciseDefaults) : exerciseDefaults;
  // In teacher mode: if no custom settings yet, enable all base composition rules by default.
  // IFA follows the exercise default (only ch13 has it on by default).
  // If the teacher HAS saved custom settings (allowedMap[allowKey] exists), use those exactly.
  const _teacherDefault = asTeacher && !allowedMap[allowKey]
    ? { fa: true, pm: true, nn: true, pa: true }
    : {};
  const allowed = Object.assign({}, _baseAllowed, _teacherDefault, { showSpans: true, collapseResolved, autoNN: autoNN || !!(set && set.config && set.config.autoNN), autoCompose: autoCompose && mayAutoCompose, highlightReady }, _baseAllowed.qr ? { pa: true } : {});
  function setAllowed(next) { if (asTeacher) setAllowedMap((m) => ({ ...m, [allowKey]: next })); }
  // S91: the trees of this worksheet that do not compose under the rules in
  // force; a solved one is marked in red in the exercise list.
  const noComposeKeys = React.useMemo(() => {
    const out = {};
    if (!set || set.idiom || !window.LCData.compositionReach) return out;
    for (const g of groups) if (g.kind === 'tree') for (const p of g.problems) {
      try { if (window.LCData.compositionReach(window.LCFormat.parseTree(p.tree), set, allowed).failures.length) out[keyOf(g, p)] = true; } catch (e) {}
    }
    return out;
    // eslint-disable-next-line
  }, [set, custom, fileKey, JSON.stringify([allowed.fa, allowed.pm, allowed.nn, allowed.pa, allowed.ifa, allowed.fc, allowed.efa, allowed.qr, allowed.shift])]);
  function toggleRule(key) { const a = { ...allowed }; a[key] = !a[key]; setAllowed(a); }
  function toggleShift(key) { const sh = { ...allowed.shift, [key]: !allowed.shift[key] }; setAllowed({ ...allowed, shift: sh }); }
  const shiftOnCount = window.LCFormat.shiftersOf(set).filter((s) => allowed.shift && allowed.shift[s.key]).length;

  function renderCenter() {
    if (!group || !problem) {
      return (
        <div className="empty-stage">
          <div className="empty-stage-card">
            <div className="empty-stage-glyph">λ</div>
            <h2>{isStudentBuild ? 'No worksheet loaded yet' : 'No worksheet open'}</h2>
            <p>{isStudentBuild
              ? 'Load the worksheet your instructor shared with you to begin: a .compose.json worksheet or a .compose-bundle.json bundle.'
              : 'Author a worksheet in the exercise editor, or import one to begin.'}</p>
            <div className="empty-stage-actions">
              <button className="btn btn-primary" onClick={() => { setLoadErr(null); if (fileInput.current) fileInput.current.click(); }}>{icoL('folder')}Load a worksheet</button>
              {!isStudentBuild && <button className="btn-ghost" onClick={newUserExercise}>{icoL('plus')}New worksheet</button>}
            </div>
            <div className="empty-stage-hint">You can also drag a file anywhere onto this window.</div>
          </div>
        </div>
      );
    }
    const k = curKey;
    if (group.kind === 'tree') {
      const meanings = (work[k] && work[k].meanings) || {};
      const lf = (work[k] && work[k].lf) || {};
      const openRef = (tab) => refGo.current(tab);   // S139: a card on the tree leads to the Rules and the Notes
      return <TreeView key={k} set={set} problem={problem} meanings={meanings} allowed={allowed} teacherMode={asTeacher} phone={isMobile} exNav={exNav} answerTiles={answerTiles} onToggleAnswerTiles={toggleAnswerTiles} links={showLinks} cards={showCards}
        hasNotes={hasReading} onReference={openRef}
        viewSwitches={viewSwitches()} stageApi={stageApi} wheelZoom={wheelZoom}
        viewSheet={isMobile ? { on: sheet === 'view', set: (v) => setSheet(v ? 'view' : null), more: () => setSheet('settings') } : null}
        density={t.spacing} showLeaves={t.leaves}
        onSetMeanings={(obj) => updWork(k, { meanings: obj })}
        entries={studentEntries}
        lf={lf}
        onLfChange={(nextLf) => updWork(k, { lf: nextLf })}
        onComplete={() => markDone(group, problem)}
        onResetExercise={() => updWork(k, { meanings: {}, lf: {} })} />;
    }
    // S91: the Lambda Calculator's type and conversion exercises
    if (group.kind === 'types' || group.kind === 'conversion') {
      const View = group.kind === 'types' ? TypesView : ConversionView;
      return <View exNav={exNav} key={k} set={set} group={group} problem={problem} work={work[k] || {}} teacherMode={asTeacher}
        onWork={(patch) => updWork(k, patch)}
        onComplete={() => markDone(group, problem)} />;
    }
  }

  function navLabel(g, p) { return problemSummary(p, set); }
  // S113: how many of a sentence's readings are found, in the exercise lists,
  // from when it is open or begun until it is solved
  function readingTally(p, k, active) {
    const n = !progress[k] && window.ComposeReadings.tally(p, work[k]);
    if (!n || (!active && !n.got)) return null;
    return (
      <span className="colx-tally"><span className="colx-tally-bar" aria-hidden="true"><span style={{ width: (100 * n.got / n.of) + '%' }} /></span>{n.got} of {n.of} {window.ComposeReadings.byBoth(p) ? 'lines filled' : 'readings found'}</span>
    );
  }

  // Lexicon filtered to the words present in the current tree (shared by the
  // desktop right column and the mobile Lexicon sheet).
  const filteredLex = React.useMemo(() => {
    if (!set) return [];
    if (!(problem && problem.tree)) return set.lexList;
    const treeWords = new Set();
    (function walk(n){ if((!n.children||!n.children.length)&&n.word) { treeWords.add(n.word.toLowerCase()); const ix = window.LCFormat.slIndexed(set, n.word); if (ix) treeWords.add(ix.word.toLowerCase()); } (n.children||[]).forEach(walk); })(window.LCFormat.parseTree(problem.tree));
    return set.lexList.filter(e => e.words.some(w => treeWords.has(w.toLowerCase())));
  }, [set, problem]);

  // S110: a worksheet under Test, at the head of its list of exercises
  function testRows() {
    return (
      <div className="test-rows">
        <span className="test-rows-note">This is the worksheet as a student gets it. Nothing done here is kept.</span>
        <button type="button" className="btn-ghost" onClick={() => openEditorSurface()}>{icoL('edit-3', 13)}Back to the editor</button>
        <button type="button" className="btn-ghost" onClick={leaveCustom}>Leave the test</button>
      </div>
    );
  }
  // S109: entries of this tree the student has still to write
  const lexTodo = studentEntries ? filteredLex.filter((e) => e.studentWrites && e.term && e.type && !studentEntries.written[window.LCFormat.entryKey(e)]).length : 0;
  const lexCount = lexTodo
    ? <span className="todo-pill" key={curKey}>{lexTodo} to write</span>
    : <span className="rp-count">{filteredLex.length}</span>;
  function renderLexiconScroll() {
    return (
      <div className="col-scroll">
        {filteredLex.length === 0 && <div className="empty-note">No entries for the current tree.</div>}
        {filteredLex.map((e, i) => {
          if (!studentEntries || !e.studentWrites || !e.term || !e.type) return renderLexEntry(e, i);
          const k = window.LCFormat.entryKey(e);
          if (studentEntries.isOpen(k)) return <LexiconWriteRow key={curKey + '|' + k} set={set} entry={e} entries={studentEntries} answerKey={asTeacher} />;
          const w = studentEntries.written[k];
          return renderLexEntry({ words: e.words, term: w.term, type: w.type }, i,
            <button type="button" className="lex-change" onClick={() => { studentEntries.open(k); studentEntries.ask(k, true); }} aria-label={'Change your entry for ' + e.words.join(', ')}>Your entry · Change</button>);
        })}
        {renderLexKeys()}
      </div>
    );
  }
  function renderLexEntry(e, i, foot) {
    // S187: one of several entries for a word says which it is
    const several = (e.words || []).filter((w) => set.lexAlts && set.lexAlts[w] && set.lexAlts[w].length > 1 && set.lexAlts[w].includes(e));
    const placeOf = (w) => set.lexAlts[w].filter((a) => a.term && a.type).indexOf(e);
    return (
          <div className="lex-item" key={i} data-lexrow={JSON.stringify(e.words || [])} data-lexalt={several.length ? JSON.stringify(Object.fromEntries(several.map((w) => [w.toLowerCase(), placeOf(w)]))) : undefined}>
            <div className="lex-word">{e.words.map((w) => window.LCFormat.leafText(set, w)).join(', ')}
              {several.length > 0 && <span className="lex-one-of">{placeOf(several[0]) + 1} of {set.lexAlts[several[0]].length}</span>}
              {e.type && <span className="lex-type" data-card={catOf(e) ? 'cat:' + catOf(e) : 'type:' + (typeof e.type === 'string' ? e.type : E.typeToStr(e.type))} {...cardStop}><TypeBadge type={e.type} m={e} /></span>}</div>
            {e.term && <div className="lex-den"><Notation ast={e.term} /></div>}
            {!e.term && e.kind && <div className="lex-den" style={{ fontSize: 13, color: 'var(--muted)' }}>{
              e.kind === 'pronoun' ? 'Pronoun: translates as its index'
              : e.kind === 'relative' ? 'Relative pronoun: read by RelPro'
              : 'Read by Conjunction'}</div>}
            {foot}
          </div>
    );
  }
  function renderLexKeys() {
    return (
        <div className="lex-kbd-ref">
          <div className="panel-head" style={{ marginTop: 8 }}>Entering symbols</div>
          <div className="ref-row">
            {(set && set.idiom === 'aps' ? SL_REF_KEYS : REF_KEYS).map((r) => (<div className="ref-key" key={r.g}><span className="g">{r.g}</span>{r.n}<span className="k">{r.k}</span></div>))}
          </div>
          <div style={{ padding: '0 18px 22px', fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.5 }}>
            {set && set.idiom === 'aps'
              ? <>Write a quantifier as <span className="mono">[exists x: Dish(x)]</span>; <span className="mono">^</span>, <span className="mono">&amp;</span>, <span className="mono">~</span> and the words <span className="mono">forall</span>, <span className="mono">exists</span>, <span className="mono">lambda</span> convert as you type. LaTeX works too, as in <span className="mono">\exists</span> and <span className="mono">\sqcap</span>.</>
              : <>Type binder letters before a variable (<span className="mono">Lx</span> → λx). <span className="mono">&amp;</span>, <span className="mono">~</span>, <span className="mono">-&gt;</span> convert as you type. LaTeX works too, as in <span className="mono">\forall</span> and <span className="mono">\land</span>.</>}
          </div>
        </div>
    );
  }

  /* =========================================================================
     N1 (S29) — left sidebar navigation: helpers + renderers (desktop only).
     Values (sizes, copy) follow the design handoff prototype; gating mirrors
     the S23 lib-links rule (full sidebar only on hosted-root / hosted-sandbox
     / hosted-lib-*; /v/, /edit and exports get the reduced sidebar).
     ========================================================================= */
  function relTime(t0) {
    const sec = (Date.now() - t0) / 1000;
    if (!(sec >= 0) || sec < 60) return 'just now';
    const m = sec / 60; if (m < 60) return Math.round(m) + ' min ago';
    const h = m / 60; if (h < 24) return Math.round(h) + ' h ago';
    const d = h / 24; if (d < 2) return 'yesterday';
    if (d < 30) return Math.round(d) + ' d ago';
    try { return new Date(t0).toLocaleDateString(); } catch (e) { return ''; }
  }
  // The chapters worksheets are listed under. S135: the page of a class has its
  // own list, in the order the instructor gave it: the chapters of that list,
  // and neither the textbooks' nor the one each worksheet makes for itself
  // (every worksheet stood on the page twice).
  function listedChapters() {
    const all = (window.LCData && window.LCData.CHAPTERS) || [];
    if (!ASSIGNMENT) return all;
    return all.filter((c) => (window.COMPOSE_CHAPTERS_EXTRA || []).some((x) => x && x.prefix === c.prefix) && !LIB.some((l) => l.key === c.prefix));
  }
  function collectionOf(l) {
    if (!l) return null;
    if (l.classTitle) return l.classTitle;
    if (l.ownTitle) return l.ownTitle; // S58: own hosted version's title
    if (l.bundleTitle) return l.bundleTitle;
    if (l.user) return 'My worksheets';
    const ch = listedChapters().find((c) => l.key === c.prefix || l.key.startsWith(c.prefix + '.') || l.key.startsWith(c.prefix + '-'));
    return ch ? ch.title : ((ASSIGNMENT && ASSIGNMENT.title) || BUILD.label || 'COMPOSE');
  }
  async function leaveClass(c) {
    if (!window.confirm('Leave “' + c.title + '”? Its worksheets disappear from your list; your progress stays saved, and the code unlocks it again any time.')) return;
    try {
      await fetch('/api/collections/enrollments/records/' + c.enrollment, { method: 'DELETE', headers: { Authorization: auth.token } });
    } catch (e) {}
    setClasses((cs) => (cs || []).filter((x) => x.id !== c.id));
    if (lib && lib.classSlug === c.slug) { setFileKey(BUILTIN[0] ? BUILTIN[0].key : null); setSel({ gi: 0, pi: 0 }); }
  }
  // N5: the assign page's catalogue — every worksheet this instructor can
  // reach here (built-ins + their own worksheets; enrolled classes are other
  // people's versions and stay out). Raw text comes from the entry itself
  // (user/bundle files) or the page's inline file map (built-ins).
  // S129: and the whole library, whose worksheets are fetched when one is ticked
  // (`text` is null until then), under the library's own chapters.
  const assignCatalogue = React.useMemo(() => {
    const open = LIB.map((l) => {
    if (l.classSlug || l.ownSlug) return null; // S58: hosted-version copies stay out too
    const text = l.text || (window.LC_FILES && window.LC_FILES[l.key] && window.LC_FILES[l.key].text) || null;
    if (!text) return null;
    return { key: l.key, title: l.title, coll: collectionOf(l) || 'Worksheets',
             n: l.set.groups.reduce((a, g) => a + g.problems.length, 0), text: text, mine: !!(l.user || l.bundleTitle) };
    }).filter(Boolean);
    const library = composeLibraryFamilies().flatMap((f) => (f.chapters || []).flatMap((c) => (c.worksheets || []).map((w) => ({ key: w.key, title: w.title, n: w.n, coll: c.title, text: null }))));
    const listed = new Set(library.map((w) => w.key));
    return open.filter((w) => w.mine || !listed.has(w.key))
      .concat(library.filter((w) => !open.some((o) => o.mine && o.key === w.key)).map((w) => { const o = open.find((x) => x.key === w.key); return o ? { ...o, coll: w.coll } : w; }));
  }, [LIB]);
  // S186: whose entries the editor can take: the author's own worksheets first
  const editorSources = React.useMemo(() => assignCatalogue.filter((w) => w.mine).concat(assignCatalogue.filter((w) => !w.mine)), [assignCatalogue]);
  function openWorksheetKey(key, opts) {
    // S124: the worksheet restored on loading leaves the page alone, which an
    // /?edit= link may have turned to the editor at the same moment
    if (!(opts && opts.passive)) {
      setPage('practice');
      if (isMobile) { setMtab(opts && opts.home ? 'home' : 'sheet'); setMbQuery(''); if (opts && opts.home) { setOpenColl(null); delete mbScrolls.current.home; } }
    }
    setCustom(null); setFileKey(key); setExOpen(true); setNavQuery('');
    // S62: the passive reload-restore keeps the saved lc2-sel position (the
    // hash used to re-apply it; the bar is clean now). Fresh opens reset.
    if (!(opts && opts.keepSel)) setSel({ gi: 0, pi: 0 });
  }
  function openRecent(r) {
    const l = LIB.find((x) => x.key === r.ws);
    if (!l) return;
    const gs = l.set.groups.filter(isShownGroup);
    const dot = String(r.ex || '').indexOf('.');
    const gid = dot > 0 ? r.ex.slice(0, dot) : '', pid = dot > 0 ? r.ex.slice(dot + 1) : '';
    let gi = gs.findIndex((g) => g.id === gid); if (gi < 0) gi = 0;
    let pi = gs[gi] ? gs[gi].problems.findIndex((pb) => pb.id === pid) : 0; if (pi < 0) pi = 0;
    setPage('practice'); setMtab('derive');
    setCustom(null); setFileKey(r.ws); setSel({ gi, pi }); setExOpen(true);
  }
  function resetAllProgress() {
    if (!window.confirm('Reset all derivation progress for this worksheet?' + (studentEntries && Object.keys(studentEntries.written).length ? ' The entries you wrote go too.' : '') + (canSync && !custom ? ' It is cleared on your account too, so in every browser you sign in with.' : ''))) return;
    const exercises = groups.flatMap((g) => g.problems.map((p) => keyOf(g, p))), keys = new Set([entriesKey].concat(exercises));
    setWork((w) => Object.fromEntries(Object.entries(w).filter(([k]) => !keys.has(k))));
    setTicks((pr) => window.ComposeTicks.reset(pr, exercises));
  }
  const sidebarExpanded = !railShown;
  function drillOut(section) {
    setExOpen(false); setRailCollapsed(false);
    if (section) setNavSection(section);
  }
  // S100: the sidebar is two zones. Top, scrolling: Resume, search and the
  // library. Foot, pinned: Progress, For instructors, Help, Settings and the
  // account, each opening a page or a pop-up and never closing the library.
  function toggleFootPop(id, e) {
    if (footPop && footPop.id === id) { setFootPop(null); return; }
    setSettingsOpen(false);
    if (isTablet) { setFootPop({ id, inline: true }); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const sb = e.currentTarget.closest('.sidebar');
    const left = Math.round((sb ? sb.getBoundingClientRect().right : r.right) + 8);
    const bottom = Math.max(8, Math.round(window.innerHeight - r.bottom - 4));
    setFootPop({ id, left, bottom });
  }
  function footRow(id, glyph, title, extra, onClick, o) {
    const opts = o || {};
    const open = !!(opts.pop && footPop && footPop.id === id);
    return (
      <button type="button" key={id} className={'sb-nav-row' + (open ? ' open' : '') + (opts.current ? ' on' : '')}
        data-foot-pop={opts.pop ? id : undefined}
        aria-expanded={opts.pop ? open : undefined}
        aria-controls={open ? 'foot-pop-' + id : undefined}
        aria-current={opts.current ? 'page' : undefined}
        onClick={onClick}>
        <span className="sb-nav-glyph" aria-hidden="true">{glyph}</span>
        <span className="sb-nav-title">{title}</span>
        {extra ? <span className="sb-nav-extra">{extra}</span> : null}
        <span className="sb-nav-caret" aria-hidden="true">›</span>
      </button>
    );
  }
  function footItem(key, glyph, label, act, on) {
    return (
      <button type="button" key={key} className={'sb-row' + (on ? ' on' : '')} aria-current={on ? 'page' : undefined}
        onClick={() => { setFootPop(null); if (isTablet) setDrawer(null); act(); }}>
        <span className="sb-ico" aria-hidden="true">{glyph}</span>
        <span className="sb-row-label">{label}</span>
      </button>
    );
  }
  function renderFootPop(id, title, body) {
    if (!footPop || footPop.id !== id) return null;
    const style = footPop.inline ? undefined
      : { left: footPop.left + 'px', bottom: footPop.bottom + 'px', maxHeight: 'calc(100vh - ' + (footPop.bottom + 12) + 'px)' };
    return (
      <div className={'foot-pop' + (footPop.inline ? ' inline' : '')} id={'foot-pop-' + id} role="group" aria-label={title} style={style}>
        <div className="foot-pop-title">{title}</div>
        {body}
      </div>
    );
  }
  function renderFootPops() {
    return (
      <React.Fragment>
        {renderFootPop('help', 'Help', HELP_PAGES.map((d) => footItem(d.path, d.glyph, d.title, () => openDoc(d.path), page === 'doc' && docPath === d.path)).concat(canSendFeedback ? [footItem('feedback', ico('message-square'), 'Send feedback', () => openFeedback())] : []))}
        {showInstr && renderFootPop('instr', 'For instructors', (
          <React.Fragment>
            <div className="foot-pop-kicker">Author</div>
            {footItem('editor', ico('edit-3'), 'Worksheet editor', () => openEditorSurface(), page === 'editor')}
            {footItem('scratch', ico('edit'), 'Scratchpad', () => openScratchpad(), page === 'scratch')}
            {footItem('reading', ico('align-left'), 'Reading editor', () => setModal('reading'))}
            {footItem('import', ico('upload'), 'Import worksheet…', () => { setLoadErr(null); if (fileInput.current) fileInput.current.click(); })}
            {isFullBuild && tier === 'instructor' && (
              <React.Fragment>
                <div className="foot-pop-kicker">Classes</div>
                {footItem('assign', ico('users'), 'Assign & share', () => setPage('assign'), page === 'assign')}
                {footItem('dash', ico('globe'), 'My versions', () => setPage('dash'), page === 'dash')}
              </React.Fragment>
            )}
            {isFullBuild && GUIDE_PAGE && (
              <React.Fragment>
                <div className="foot-pop-sep" />
                {footItem('guide', GUIDE_PAGE.glyph, GUIDE_PAGE.title, () => openDoc(GUIDE_PAGE.path), page === 'doc' && docPath === GUIDE_PAGE.path)}
              </React.Fragment>
            )}
          </React.Fragment>
        ))}
        {isFullBuild && renderFootPop('account', 'Account', tier === 'anon' ? (
          <div>
            <div className="sb-empty-note">Everything works without an account. An account keeps your classes and progress on every device. Anyone who teaches can make an instructor account.</div>
            <div className="sb-account-btns">
              <button type="button" className="btn btn-primary sb-signin-btn" onClick={() => { setFootPop(null); setDrawer(null); setSigninMode('login'); setPage('signin'); }}>Sign in</button>
              <button type="button" className="btn-ghost sb-signin-btn" onClick={() => { setFootPop(null); setDrawer(null); setSigninMode('register'); setPage('signin'); }}>Create an account</button>
            </div>
          </div>
        ) : (
          <div>
            <div className="sb-id-card">
              <div className="sb-id-email">{(auth.record && auth.record.email) || 'Signed in'}</div>
              <div className="sb-id-meta">
                <span className="sb-tier-badge">{tier === 'instructor' ? 'instructor' : 'student'}</span>
              </div>
            </div>
            {footItem('password', ico('key'), 'Change password', () => openAcct('password'))}
            {footItem('signout', ico('log-out'), 'Sign out', () => { setAuth(null); setPage('practice'); })}
            {footItem('delete-account', ico('trash-2'), 'Delete account', () => openAcct('delete'))}
          </div>
        ))}
      </React.Fragment>
    );
  }
  function accountIdent() {
    const anon = tier === 'anon';
    const email = (auth && auth.record && auth.record.email) || '';
    const name = (auth && auth.record && auth.record.name) || '';
    return {
      anon,
      initial: anon ? '' : ((name || email || '?').trim().charAt(0).toUpperCase() || '?'),
      main: anon ? 'Not signed in' : (name || email || 'Signed in'),
      sub: anon ? 'Sign in to sync your progress' : syncState === 'error' ? 'Progress not saved to the account yet' : (tier === 'instructor' ? 'Instructor' : 'Student') + ' · signed in',
    };
  }
  function renderAccountRow() {
    const id = accountIdent();
    const open = !!(footPop && footPop.id === 'account');
    return (
      <button type="button" className={'sb-acct' + (open ? ' open' : '')} data-foot-pop="account"
        aria-expanded={open} aria-controls={open ? 'foot-pop-account' : undefined}
        onClick={(e) => toggleFootPop('account', e)}>
        <span className={'sb-acct-av' + (id.anon ? ' anon' : '')} aria-hidden="true">{id.anon ? ico('user', 15) : id.initial}</span>
        <span className="sb-acct-main">
          <span className="sb-acct-name">{id.main}</span>
          <span className="sb-acct-sub">{id.sub}</span>
        </span>
        <span className="sb-nav-caret" aria-hidden="true">›</span>
      </button>
    );
  }
  // S100: the one Resume row (it replaces the Continue list): the most recent
  // exercise, with its worksheet and its place in it.
  function resumeTarget() {
    for (const r of (Array.isArray(recents) ? recents : [])) {
      const l = LIB.find((x) => x.key === r.ws);
      if (!l) continue;
      const gs = l.set.groups.filter(isShownGroup);
      const dot = String(r.ex || '').indexOf('.');
      const gid = dot > 0 ? r.ex.slice(0, dot) : '', pid = dot > 0 ? r.ex.slice(dot + 1) : '';
      let n = 0, count = 0, g = null, p = null;
      gs.forEach((x) => x.problems.forEach((y) => { count++; if (x.id === gid && y.id === pid) { g = x; p = y; n = count; } }));
      return { r, l, g, p, n, count };
    }
    return null;
  }
  function resumeNow(t) {
    const isOpen = !custom && page === 'practice' && t.l.key === fileKey && group && problem && t.g && t.g.id === group.id && t.p && t.p.id === problem.id;
    if (isOpen) { if (!focusTree()) setExOpen(true); return; }
    openRecent(t.r);
  }
  function renderResumeRow() {
    const t = resumeTarget();
    if (!t) return null;
    return (
      <div className="sb-resume-wrap">
        <button type="button" className="sb-resume" onClick={() => resumeNow(t)}>
          <span className="sb-resume-main">
            <span className="sb-resume-kicker">Resume</span>
            <span className="sb-resume-label lx">{t.p ? navLabel(t.g, t.p) : t.l.title}</span>
            <span className="sb-resume-sub">{t.l.title}{t.p ? ' · ' + t.n + ' of ' + t.count : ''}</span>
          </span>
          <span className="sb-resume-caret" aria-hidden="true">›</span>
        </button>
      </div>
    );
  }
  function sidebarCollections() {
    const CH = listedChapters();
    const inCh = (l, ch) => l.key === ch.prefix || l.key.startsWith(ch.prefix + '.') || l.key.startsWith(ch.prefix + '-');
    // S44: the classic-papers shelf groups under ONE collection (matching the
    // old /papers page) instead of scattering across per-paper prefixes.
    const paperKeys = composePapersKeySet();
    const cols = [];
    const loose = LIB.filter((l) => !l.user && !l.classSlug && !l.ownSlug && !paperKeys.has(l.key) && !CH.some((ch) => inCh(l, ch)));
    // S108 (§13 P4): the demo on its own is named for what it is
    const onlyDemo = loose.length && loose.every((l) => /^sample-getting-started/.test(l.key || ''));
    if (loose.length) cols.push({ id: '__loose', label: (ASSIGNMENT && ASSIGNMENT.title) || (onlyDemo ? 'Getting started' : 'Other worksheets'), items: loose });
    CH.forEach((ch) => {
      const items = LIB.filter((l) => !l.user && !paperKeys.has(l.key) && inCh(l, ch));
      if (items.length) cols.push({ id: ch.prefix, label: ch.title, items, family: ch.family || null });
    });
    const papers = LIB.filter((l) => !l.user && !l.classSlug && paperKeys.has(l.key));
    if (papers.length) cols.push({ id: 'papers', label: 'Classic papers', items: papers });
    // S217: on a class's own page (/v/…) what stands here so far is the class, in its colour
    if (isStudentBuild && ASSIGNMENT) cols.forEach((c) => { c.colour = ASSIGNMENT.colour; });
    bundles.forEach((b) => {
      const items = bundleLib.filter((l) => l.bundleId === b.id);
      if (items.length) cols.push({ id: b.id, label: b.title, items });
    });
    if (userLib.length) cols.push({ id: '__mine', label: 'My worksheets', items: userLib });
    return cols;
  }
  // ---- S46: right-click context menu on worksheet/chapter rows ----------
  function openCtxMenu(e, items) {
    const its = (items || []).filter(Boolean);
    if (!its.length || isMobile) return;
    e.preventDefault(); e.stopPropagation();
    const w = 210, h = its.length * 34 + 12;
    const x = Math.min(e.clientX, Math.max(8, window.innerWidth - w - 8));
    const y = Math.min(e.clientY, Math.max(8, window.innerHeight - h - 8));
    setCtxMenu({ x: x, y: y, items: its });
  }
  // Share-code / QR items for a curated registry entry. One dialog carries
  // both the code and the QR — two labels, same modal (owner's ask).
  function ctxCodeItems(entry) {
    if (!entry) return [];
    return [
      { glyph: ico('hash', 14), label: 'Share code', act: () => setCodeEntry(entry) },
      { glyph: ico('grid', 14), label: 'QR & link', act: () => setCodeEntry(entry) },
    ];
  }
  // "Copy to editor": load the worksheet's JSON, retitle it "… (copy)" and
  // open it in the in-app editor — the same editorInit path imports and the
  // S38 duplicate flow use. Works for anon: the editor is the open sandbox.
  function ctxCopyToEditor(key, fallbackTitle) {
    const l = LIB.find((x) => x.key === key);
    const text = (l && l.text)
      || (window.LC_FILES && window.LC_FILES[key] && window.LC_FILES[key].text)
      || (libFiles[key] && libFiles[key].text) || null;
    const finish = (t) => { setHosted(null); openInEditor({ text: window.ComposeAuthoring.copyText(t, fallbackTitle || key), key: null }); };
    if (text) { finish(text); return; }
    fetch('/files/worksheets/' + key + '.compose.json', { credentials: 'same-origin' })
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(finish)
      .catch(() => window.alert('Could not load this worksheet to copy.'));
  }
  function ctxItemsForWs(l) {
    // S58: a worksheet row of the instructor's OWN hosted version — share
    // the version's unlock code / QR, and jump straight into the hosted
    // editor on THIS worksheet (no 'Copy to editor': the hosted original is
    // the thing to edit; raw bundle key = strip the 'class:<slug>:' prefix).
    if (l.versionId) {
      const v = (ownVersions || []).find((x) => x.id === l.versionId);
      if (!v) return [];
      const rawKey = l.key.split(':').slice(2).join(':');
      return [
        { glyph: ico('hash', 14), label: 'Share code', act: () => shareVersionById(l.versionId) },
        { glyph: ico('grid', 14), label: 'QR & link', act: () => shareVersionById(l.versionId) },
        { glyph: ico('edit-3', 14), label: 'Edit this worksheet', act: () => openHostedEditor(v, rawKey) },
      ];
    }
    // class worksheets carry no code a student may share — omit those items
    const entry = isFullBuild && !l.classSlug ? composeCuratedForWorksheet(l.key) : null;
    return ctxCodeItems(entry).concat(showInstr
      ? [{ glyph: ico('edit-3', 14), label: 'Copy to editor', act: () => ctxCopyToEditor(l.key, l.title) }]
      : []);
  }
  function renderWsRow(l, found) {
    const book = found ? composeBookOf(l.key) : null;
    const active = !custom && l.key === fileKey;
    const n = l.set.groups.reduce((acc, g) => acc + g.problems.length, 0);
    return (
      <button type="button" key={l.key} className={'sb-row sb-ws-row' + (book ? ' sb-found' : '') + (active ? ' on' : '')}
        aria-current={active ? 'true' : undefined}
        onContextMenu={(e) => openCtxMenu(e, ctxItemsForWs(l))}
        onClick={() => openWorksheetKey(l.key)}>
        {book ? <BookTag book={book} /> : <span className="sb-ws-dot" aria-hidden="true" />}
        <span className="sb-row-label">{l.title}</span>
        <span className="sb-row-note">{n}</span>
        <span className="sb-ws-caret" aria-hidden="true">›</span>
      </button>
    );
  }
  function renderLibrary() {
    const cols = sidebarCollections();
    const activeCol = cols.find((c) => c.items.some((l) => !custom && l.key === fileKey));
    const openId = openColl != null ? openColl : (activeCol ? activeCol.id : (cols[0] && cols[0].id));
    return (
            <div>
              {(() => {
                // one chapter/collection block — used at top level and
                // nested inside a family (S53)
                const renderColl = (c) => {
                  const ce = isFullBuild
                    ? (composeCuratedForPrefix(c.id)
                      || (['cc', 'hk', 'papers'].indexOf(c.id) !== -1 ? composeCuratedByKey(c.id) : null))
                    : null;
                  const papers = c.id === 'papers', tone = composeColourClass(c.colour) || (papers ? 'bk-papers' : '');
                  const rows = openId === c.id ? c.items.map((l) => renderWsRow(l)) : null;
                  return (
                    <div key={c.id} className={tone || undefined}>
                      <div className={'sb-coll-row' + (tone ? ' bk-tint' : '')}>
                        <button type="button" className={'sb-coll-head' + (papers ? ' sb-fam-head' : '')} aria-expanded={openId === c.id}
                          onContextMenu={(e) => openCtxMenu(e, ctxCodeItems(ce))}
                          onClick={() => setOpenColl(openId === c.id ? '' : c.id)}>
                          <span className="sb-coll-caret" aria-hidden="true">{openId === c.id ? '▾' : '▸'}</span>
                          {tone && <span className="bk-spine" aria-hidden="true" />}
                          <span className="sb-coll-label">{c.label}</span>
                          <span className="sb-coll-count">{c.items.length}</span>
                        </button>
                        {ce && <button type="button" className="sb-code-btn" title={'Unlock code for “' + c.label + '”: code and QR'}
                          aria-label={'Unlock code for ' + c.label} onClick={() => setCodeEntry(ce)}>{ico('hash', 13)}</button>}
                      </div>
                      {tone && rows ? <div className="sb-fam-body">{rows}</div> : rows}
                    </div>
                  );
                };
                // S53: chapter collections in a textbook family (cc, hk, aps, vfh) nest
                // under one family dropdown; the loose demo, Classic papers,
                // bundles and My worksheets stay top-level.
                const activeFam = activeCol ? activeCol.family : null;
                const out = []; const seenFam = {};
                // S98: a lone loose collection lists its worksheets directly,
                // without a second "Worksheets" header under Worksheets
                if (cols.length === 1 && cols[0].id === '__loose' && !(ASSIGNMENT && ASSIGNMENT.title)) return cols[0].items.map((l) => renderWsRow(l));
                cols.forEach((c) => {
                  if (!c.family) { out.push(renderColl(c)); return; }
                  if (seenFam[c.family]) return;
                  seenFam[c.family] = true;
                  const fk = c.family;
                  const famCols = cols.filter((x) => x.family === fk);
                  const famOpen = !isFolded('bk:' + fk, activeFam !== fk);
                  const total = famCols.reduce((a, x) => a + x.items.length, 0);
                  const fce = isFullBuild ? composeCuratedByKey(fk) : null;
                  const fLabel = COMPOSE_BOOKS[fk] ? COMPOSE_BOOKS[fk].name : fk;
                  out.push(
                    <div key={'fam:' + fk} className={'bk-' + fk}>
                      <div className="sb-coll-row bk-tint">
                        <button type="button" className="sb-coll-head sb-fam-head" aria-expanded={famOpen}
                          onContextMenu={(e) => openCtxMenu(e, ctxCodeItems(fce))}
                          onClick={() => setFold('bk:' + fk, famOpen)}>
                          <span className="sb-coll-caret" aria-hidden="true">{famOpen ? '▾' : '▸'}</span>
                          <span className="bk-spine" aria-hidden="true" />
                          <span className="sb-coll-label">{fLabel}</span>
                          <span className="sb-coll-count">{total}</span>
                        </button>
                        {fce && <button type="button" className="sb-code-btn" title={'Unlock code for “' + fLabel + '”: code and QR'}
                          aria-label={'Unlock code for ' + fLabel} onClick={() => setCodeEntry(fce)}>{ico('hash', 13)}</button>}
                      </div>
                      {famOpen && <div className="sb-fam-body">{famCols.map(renderColl)}</div>}
                    </div>
                  );
                });
                if (cols.some((c) => c.family || c.id === 'papers')) out.push(<div key="unofficial" className="sb-empty-note sb-unofficial">{COMPOSE_UNOFFICIAL}</div>);
                return out;
              })()}
              {isFullBuild && tier !== 'anon' && classes && classes.length > 0 && (
                <div>
                  <div className="sb-kicker">My classes</div>
                  {classes.map((c) => {
                    const items = classLib.filter((l) => l.classSlug === c.slug);
                    const cid = 'class:' + c.slug, col = composeColourClass(c.colour);
                    return (
                      <div key={cid} className={col || undefined}>
                        <div className={'sb-coll-row' + (col ? ' bk-tint' : '')}>
                        <button type="button" className="sb-coll-head" aria-expanded={openId === cid}
                          onClick={() => setOpenColl(openId === cid ? '' : cid)}>
                          <span className="sb-coll-caret" aria-hidden="true">{openId === cid ? '▾' : '▸'}</span>
                          {col && <span className="bk-spine" aria-hidden="true" />}
                          <span className="sb-coll-label">{c.title}</span>
                          <span className="sb-coll-count">{items.length}</span>
                        </button>
                        </div>
                        {openId === cid && items.length > 0 && (col ? <div className="sb-fam-body">{items.map((l) => renderWsRow(l))}</div> : items.map((l) => renderWsRow(l)))}
                        {openId === cid && items.length === 0 && <div className="sb-empty-note">This class has no worksheets yet.</div>}
                        {openId === cid && (
                          <button type="button" className="sb-row sb-leave-row" title="Remove this class from your list" onClick={() => leaveClass(c)}>
                            <span className="sb-ico" aria-hidden="true">{ico('x', 14)}</span>
                            <span className="sb-row-label">Leave this class…</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {isFullBuild && tier === 'instructor' && ownVersions && ownVersions.length > 0 && (
                <div>
                  {/* S58: the instructor's own hosted versions as
                      collapsible sidebar rows — right-click a heading or
                      a worksheet row for share code / QR / edit */}
                  <div className="sb-kicker">My versions</div>
                  {ownVersions.map((v) => {
                    const items = ownedLib.filter((l) => l.ownSlug === v.slug);
                    const oid = 'own:' + v.slug, col = composeColourClass(v.colour);
                    return (
                      <div key={oid} className={col || undefined}>
                        <div className={'sb-coll-row' + (col ? ' bk-tint' : '')}>
                          <button type="button" className="sb-coll-head" aria-expanded={openId === oid}
                            onContextMenu={(e) => openCtxMenu(e, [
                              { glyph: ico('hash', 14), label: 'Share code', act: () => shareVersionById(v.id) },
                              { glyph: ico('grid', 14), label: 'QR & link', act: () => shareVersionById(v.id) },
                              { glyph: ico('edit-3', 14), label: 'Edit in worksheet editor', act: () => openHostedEditor(v) },
                            ])}
                            onClick={() => setOpenColl(openId === oid ? '' : oid)}>
                            <span className="sb-coll-caret" aria-hidden="true">{openId === oid ? '▾' : '▸'}</span>
                            {col && <span className="bk-spine" aria-hidden="true" />}
                            <span className="sb-coll-label">{v.title}</span>
                            <span className="sb-coll-count">{items.length}</span>
                          </button>
                          <button type="button" className="sb-code-btn" title={'Unlock code for “' + v.title + '”: code and QR'}
                            aria-label={'Unlock code for ' + v.title} onClick={() => shareVersionById(v.id)}>{ico('hash', 13)}</button>
                        </div>
                        {openId === oid && items.length > 0 && (col ? <div className="sb-fam-body">{items.map((l) => renderWsRow(l))}</div> : items.map((l) => renderWsRow(l)))}
                        {openId === oid && items.length === 0 && <div className="sb-empty-note">This version has no worksheets yet.</div>}
                      </div>
                    );
                  })}
                </div>
              )}
              {isFullBuild && (
                <div className="sb-unlock-wrap">
                  <button type="button" className="sb-unlock-btn" onClick={() => setUnlockOpen(true)}>{ico('unlock', 14)}<span>Unlock with a code</span></button>
                </div>
              )}
              {isFullBuild && unlockedEntries.length > 0 && (
                <div>
                  {/* S43: sets this visitor unlocked with a curated code. S170: their
                      worksheets stand in the library above, so the codes are one
                      closed row, as on the phone, open to take one off the list */}
                  <button type="button" className="sb-coll-head sb-codes-head" aria-expanded={codesOpen}
                    onClick={() => setCodesOpen(!codesOpen)}>
                    <span className="sb-coll-caret" aria-hidden="true">{codesOpen ? '▾' : '▸'}</span>
                    <span className="sb-coll-label">Codes you have used</span>
                    <span className="sb-coll-count">{unlockedEntries.length}</span>
                  </button>
                  {codesOpen && unlockedEntries.map((e) => (
                    <div className="sb-row-split" key={e.key}>
                      <button type="button" className="sb-row"
                        onContextMenu={(ev) => openCtxMenu(ev, ctxCodeItems(e).concat(e.kind === 'worksheet' && showInstr ? [{ glyph: ico('edit-3', 14), label: 'Copy to editor', act: () => ctxCopyToEditor(e.key, e.title) }] : []))}
                        onClick={() => openCuratedEntry(e)}><span className="sb-ico" aria-hidden="true">{ico('unlock', 14)}</span><span className="sb-row-label">{e.title}</span></button>
                      <button type="button" className="sb-code-x" title="Remove from your list (the code unlocks it again any time)"
                        aria-label={'Remove ' + e.title + ' from your list'} onClick={() => removeUnlocked(e.key)}>{ico('x', 14)}</button>
                    </div>
                  ))}
                </div>
              )}
              {isFullBuild && tier === 'instructor' && (
                <div>
                  {/* S43/S44: the always-visible library rows are
                      instructor-only; since S44 they load the collection
                      IN-APP (adding it to Unlocked) — the /cc /hk /papers
                      pages are redirect stubs now */}
                  <div className="sb-kicker">Full library</div>
                  {Object.keys(COMPOSE_BOOKS).map((fk) => {
                    const label = COMPOSE_BOOKS[fk].name;
                    const fe = composeCuratedByKey(fk);
                    if (!fe) return null; // a family the site does not publish (S175)
                    return (
                      <div className={'sb-row-split bk-' + fk} key={fk}>
                        <button type="button" className="sb-row"
                          onContextMenu={(ev) => openCtxMenu(ev, ctxCodeItems(fe))}
                          onClick={() => { if (fe) applyCuratedEntry(fe); }}><span className="sb-ico bk-ico" aria-hidden="true">{ico('book', 14)}</span><span className="sb-row-label">{label}</span></button>
                        {fe && <button type="button" className="sb-code-btn" title={'Unlock code for the whole ' + label + ' collection: code and QR'}
                          aria-label={'Unlock code for ' + label} onClick={() => setCodeEntry(fe)}>{ico('hash', 13)}</button>}
                      </div>
                    );
                  })}
                </div>
              )}
              <button type="button" className="sb-row" onClick={() => { setLoadErr(null); setModal('files'); }}>
                <span className="sb-ico" aria-hidden="true">{ico('folder', 14)}</span>
                <span className="sb-row-label">Open a file…</span>
              </button>
            </div>
    );
  }
  function renderSidebarBody() {
    const q = navQuery.trim().toLowerCase();
    const results = q ? searchWorksheets(q) : null;
    const instrOpen = !!(footPop && footPop.id === 'instr');
    const instrOn = ['editor', 'scratch', 'assign', 'dash'].indexOf(page) !== -1 || (page === 'doc' && GUIDE_PAGE && docPath === GUIDE_PAGE.path);
    const helpOn = page === 'doc' && !(GUIDE_PAGE && docPath === GUIDE_PAGE.path);
    return (
      <div className="sb-body">
        {renderResumeRow()}
        {isFullBuild && (
          <div className="sb-search-wrap">
            <div className="sb-search">
              <span className="sb-search-glyph" aria-hidden="true">{ico('search', 14)}</span>
              <input ref={searchRef} value={navQuery} onChange={(e) => setNavQuery(e.target.value)}
                aria-label="Search worksheets" placeholder="Search worksheets…" />
              <button type="button" className="sb-kbd" title="Command palette (⌘K)" aria-label="⌘K, command palette" onClick={() => openPalette()}>⌘K</button>
            </div>
          </div>
        )}
        <div className="sb-scroll">
          {results ? (
            <div>
              {(results.mine.length > 0 || results.library.length === 0) && <div className="sb-kicker">{results.mine.length} {results.mine.length === 1 ? 'result' : 'results'}</div>}
              {results.mine.map((l) => renderWsRow(l, true))}
              {results.library.length > 0 && <div className="sb-kicker">Library · {results.library.length}</div>}
              {results.library.length > 0 && <div className="sb-empty-note">Open to everyone. Opening one adds it to your list.</div>}
              {results.library.map((w) => (
                <button type="button" key={'lib:' + w.key} className="sb-row sb-ws-row sb-found"
                  onClick={() => applyCuratedEntry(w.entry)}>
                  <BookTag book={w.book} />
                  <span className="ws-lib-label"><span className="sb-row-label">{w.title}</span><span className="ws-lib-ch">{w.chapter}</span></span>
                  <span className="sb-row-note">{w.n}</span>
                  <span className="sb-ws-caret" aria-hidden="true">›</span>
                </button>
              ))}
              {results.mine.length + results.library.length === 0 && <div className="sb-empty-note">Nothing matches “{navQuery.trim()}”. Try a chapter number, or a phrase from a worksheet title.</div>}
            </div>
          ) : (
            <div>
              <div className="sb-kicker">Library</div>
              {renderLibrary()}
            </div>
          )}
        </div>
        {renderEditorTab()}
        <div className="sb-nav">
          {footRow('progress', ico('check-circle'), 'Progress', grandSolved + ' solved', () => { setFootPop(null); setDrawer(null); setPage('progress'); }, { current: page === 'progress' })}
          {showInstr && footRow('instr', ico('briefcase'), 'For instructors', null, (e) => toggleFootPop('instr', e), { pop: true, current: instrOn && !instrOpen })}
          {seesFeedback && footRow('received', ico('inbox'), 'Feedback received', newNote, () => { setFootPop(null); setDrawer(null); setPage('received'); }, { current: page === 'received' })}
          {isFullBuild && footRow('help', ico('help-circle'), 'Help', null, (e) => toggleFootPop('help', e), { pop: true, current: helpOn })}
          {!isTablet && renderSettingsCog({ up: true, label: 'Settings' })}
          {isFullBuild && renderAccountRow()}
          {renderFootPops()}
        </div>
        {(!isStudentBuild || BUILD.version) && (
          <div className="sb-foot">
            {!isStudentBuild && (
              <button className={'mode-toggle' + (teacherMode ? ' teacher' : ' student')}
                title={teacherMode ? 'Teacher mode: click to switch to student view' : 'Student mode: click to enable teacher mode'}
                onClick={() => setTeacherMode((m) => {
                  const next = !m;
                  if (next) {
                    const cur = allowedMap[allowKey] || exerciseDefaults;
                    setAllowedMap((am) => ({ ...am, [allowKey]: Object.assign({}, cur, {}) }));
                  }
                  return next;
                })}>
                <span className="mode-label">Student</span>
                <span className="mode-knob" />
                <span className="mode-label">Teacher</span>
              </button>
            )}
            <span className="sb-version" title={(BUILD.label || 'COMPOSE') + (BUILD.date ? ' · ' + BUILD.date : '')}>{BUILD.version ? 'v' + BUILD.version : ''}</span>
          </div>
        )}
      </div>
    );
  }
  // S207: the way back to a draft that is waiting in the editor: a card over the
  // sidebar's foot, and a button in the rail or in the tablet's bar. On a phone Menu
  // holds the editor, and Test has its own way back.
  const waiting = editorMin && page !== 'editor' && canAuthor && !isMobile;
  function renderEditorTab() {
    return waiting && (
      <div className="ed-tab">
        <button type="button" className="ed-tab-open" title="Back to the worksheet editor" onClick={() => { setDrawer(null); openEditorSurface(); }}>
          <span className="emp-ico">{ico('edit-3', 16)}</span>
          <span className="emp-text"><span className="emp-title">{editorMin.title}</span><span className="emp-sub">In the editor. Press to go on</span></span>
        </button>
        <button type="button" className="emp-close" aria-label="Put this away. The draft is kept" title="Put this away. The draft is kept" onClick={() => setEditorMin(null)}>{ico('x', 13)}</button>
      </div>
    );
  }
  function renderRail() {
    const t = resumeTarget();
    const railPop = (id, glyph, title) => (
      <button type="button" className={'rail-btn' + (footPop && footPop.id === id ? ' on' : '')} title={title} aria-label={title}
        data-foot-pop={id} aria-expanded={!!(footPop && footPop.id === id)} aria-controls={footPop && footPop.id === id ? 'foot-pop-' + id : undefined}
        onClick={(e) => toggleFootPop(id, e)}>{glyph}</button>
    );
    return (
      <div className="sb-rail">
        {/* one icon per destination, gated as in the expanded sidebar (S36,
            S100): every destination is reachable from the rail */}
        <button type="button" className="rail-btn" title="Search everything (⌘K)" aria-label="Search everything (⌘K)"
          onClick={() => openPalette()}>{ico('search', 18)}</button>
        <button type="button" className="rail-btn" title="All worksheets" aria-label="All worksheets"
          onClick={() => drillOut('library')}>{ico('layers', 18)}</button>
        {hasContent && <button type="button" className={'rail-btn' + (exOpen && page === 'practice' ? ' on' : '')} title="Exercises in this worksheet" aria-label="Exercises in this worksheet"
          onClick={() => { setPage('practice'); setExOpen(true); }}>{ico('list', 18)}</button>}
        {t && <button type="button" className="rail-btn" title={'Resume: ' + (t.p ? navLabel(t.g, t.p) : t.l.title)} aria-label={'Resume: ' + (t.p ? navLabel(t.g, t.p) : t.l.title)}
          onClick={() => resumeNow(t)}>{ico('play', 17)}</button>}
        <button type="button" className={'rail-btn' + (page === 'progress' ? ' on' : '')} title="Progress" aria-label="Progress"
          onClick={() => setPage('progress')}>{ico('check-circle', 18)}</button>
        {waiting && <button type="button" className="rail-btn ed-rail" title={'Back to the editor: ' + editorMin.title} aria-label={'Back to the editor: ' + editorMin.title} onClick={() => openEditorSurface()}>{ico('edit-3', 17)}</button>}
        {showInstr && railPop('instr', ico('briefcase', 18), 'For instructors')}
        {seesFeedback && <button type="button" className={'rail-btn' + (page === 'received' ? ' on' : '')} title="Feedback received" aria-label={'Feedback received' + (newNote ? ', ' + newNote : '')}
          onClick={() => setPage('received')}>{ico('inbox', 18)}</button>}
        {isFullBuild && railPop('help', ico('help-circle', 18), 'Help')}
        <div className="rail-spacer" />
        {renderSettingsCog({ up: true, rail: true })}
        {isFullBuild && railPop('account', ico('user', 18), 'Account')}
        {renderFootPops()}
      </div>
    );
  }
  function renderSidebar() {
    return (
      <nav className={'sidebar' + (sidebarExpanded ? '' : ' rail')} aria-label="Main">{/* S61: nav, not aside role=navigation (aria-allowed-role) */}
        <div className="sb-head">
          <span className="sb-glyph" aria-hidden="true">λ</span>
          {sidebarExpanded && (
            <div className="sb-brand">
              <div className="sb-wordmark">Compose</div>
              <div className="sb-domain">compose.tstephen.com</div>
            </div>
          )}
          <button type="button" className="sb-collapse" onClick={toggleRail}
            title={sidebarExpanded ? 'Collapse the sidebar (Ctrl+\\)' : 'Expand the sidebar (Ctrl+\\)'}
            aria-label={sidebarExpanded ? 'Collapse the sidebar' : 'Expand the sidebar'}>{sidebarExpanded ? '«' : '»'}</button>
        </div>
        {sidebarExpanded ? renderSidebarBody() : renderRail()}
      </nav>
    );
  }
  // S160: `slims` is the column beside the sidebar on a computer. Folded, it is a
  // strip with the exercises by number, as Exercise 3 of 18 counts them; the list
  // in a tablet's drawer does not fold.
  function renderExColumn(slims) {
    if (slims && exSlim && !single) {
      let n = 0;
      return (
        <aside className="col-ex slim" aria-label="Exercises in this worksheet">
          <button type="button" className="colx-fold" aria-expanded="false" title="Show the list of exercises" aria-label="Show the list of exercises" onClick={() => setExSlim(false)}>»</button>
          <div className="col-scroll colx-scroll">
            {groups.map((g, gi) => (
              <div key={g.id} className="colx-dots" role="group" aria-label={g.title || g.id}>
                {g.problems.map((p, pi) => {
                  const k = keyOf(g, p), active = gi === sel.gi && pi === sel.pi, at = ++n;
                  const state = progress[k] ? (noComposeKeys[k] ? ', does not compose, done' : ', solved') : '';
                  return (
                    <button type="button" key={p.id} className={'colx-dot' + (active ? ' on' : '') + (progress[k] ? ' done' : '') + (progress[k] && noComposeKeys[k] ? ' nc' : '')}
                      aria-current={active ? 'true' : undefined} title={at + '. ' + navLabel(g, p)} aria-label={'Exercise ' + at + ': ' + navLabel(g, p) + state}
                      onClick={() => setSel({ gi, pi })}>{at}</button>
                  );
                })}
              </div>
            ))}
          </div>
        </aside>
      );
    }
    return (
      <aside className="col-ex" aria-label="Exercises in this worksheet">
        <div className="colx-top">
        <button type="button" className="colx-head" onClick={() => drillOut('library')}>
          <span className="colx-back" aria-hidden="true">‹</span>
          <span className="colx-head-text">
            <span className="colx-kicker">All worksheets</span>
            <span className="colx-title">{custom ? customName : (lib ? lib.title : 'No worksheet')}</span>
          </span>
          <span className="colx-score">{doneCount}/{probCount}</span>
        </button>
        {slims && !single && <button type="button" className="colx-fold" aria-expanded="true" title="Fold the list of exercises" aria-label="Fold the list of exercises" onClick={() => setExSlim(true)}>«</button>}
        </div>
        <div className="col-scroll colx-scroll">
          {single && (
            <div>
              <button type="button" className="colx-item on" aria-current="true">
                <span className="colx-ring" aria-hidden="true">✓</span>
                <span className="colx-gloss lx">{treeSummary(custom.problem.tree) || 'Custom tree'}</span>
              </button>
              <button className="btn-ghost" style={{ margin: '8px 12px', width: 'calc(100% - 24px)' }} onClick={leaveCustom}>← Back to library</button>
            </div>
          )}
          {custom && !single && testRows()}
          {!single && groups.map((g, gi) => (
            <div key={g.id}>
              {(() => {
                const inner = <React.Fragment>
                  <span className="colx-group-title">{g.title || g.id}</span>
                  <span className="colx-group-count">{g.problems.filter((p) => progress[keyOf(g, p)]).length}/{g.problems.length}</span>
                </React.Fragment>;
                return !canFold ? <div className={'colx-group' + bookTint}>{inner}</div> : (
                  <button type="button" className={'colx-group' + bookTint + (gi === sel.gi ? ' has-on' : '')} aria-expanded={!groupFolded(g)} onClick={() => setFold(groupFold(g), !groupFolded(g))}>
                    <span className="sb-coll-caret" aria-hidden="true">{groupFolded(g) ? '▸' : '▾'}</span>{inner}
                  </button>
                );
              })()}
              {!groupFolded(g) && g.problems.map((p, pi) => {
                const k = keyOf(g, p);
                const active = gi === sel.gi && pi === sel.pi;
                return (
                  <button type="button" key={p.id} className={'colx-item' + (active ? ' on' : '') + (progress[k] ? ' done' : '') + (progress[k] && noComposeKeys[k] ? ' nc' : '')}
                    aria-current={active ? 'true' : undefined}
                    aria-label={progress[k] && noComposeKeys[k] ? navLabel(g, p) + ', does not compose, done' : undefined}
                    onClick={() => setSel({ gi, pi })}>
                    <span className="colx-ring" aria-hidden="true">{progress[k] ? (noComposeKeys[k] ? '✕' : '✓') : ''}</span>
                    <span className="ex-text"><span className="colx-gloss lx">{navLabel(g, p)}</span>{readingTally(p, k, active)}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        {!custom && (
          <div className="colx-foot">
              {/* S43: the "Rules for this worksheet" button is gone (the right
                  panel's Rules tab has it); in its place, the worksheet's
                  unlock code + QR. Curated worksheets read the embedded
                  registry; an instructor's own hosted worksheet opens the
                  version share dialog; class worksheets (students never see
                  the code) and /v pages get no code buttons at all. */}
              {(() => {
                if (!isFullBuild || !lib || custom) return null;
                const entry = composeCuratedForWorksheet(lib.key);
                if (entry) return (
                  <React.Fragment>
                    <button type="button" className="sb-row" title="Copy the unlock code. Entering it on any COMPOSE page adds this set to the sidebar"
                      onClick={() => { try { navigator.clipboard.writeText(entry.code); } catch (e) {} setFootCopied(true); setTimeout(() => setFootCopied(false), 1500); }}>
                      <span className="sb-ico" aria-hidden="true">{ico('hash', 14)}</span>
                      <span className="sb-row-label">{footCopied ? '✓ Code copied' : 'Code · '}{!footCopied && <span className="mono">{entry.code}</span>}</span>
                    </button>
                    <button type="button" className="sb-row" title="QR code that unlocks this worksheet, to scan or project"
                      onClick={() => setCodeEntry(entry)}>
                      <span className="sb-ico" aria-hidden="true">{ico('grid', 14)}</span>
                      <span className="sb-row-label">QR &amp; link</span>
                    </button>
                  </React.Fragment>
                );
                const vid = shareVid;
                if (tier === 'instructor' && vid) return (
                  <button type="button" className="sb-row" disabled={shareBusy} title="Unlock code + QR for this hosted worksheet"
                    onClick={() => shareVersionById(vid)}>
                    <span className="sb-ico" aria-hidden="true">{ico('hash', 14)}</span>
                    <span className="sb-row-label">{shareBusy ? '…' : 'Code & QR'}</span>
                  </button>
                );
                return null;
              })()}
              <button type="button" className="sb-row" onClick={resetAllProgress} title="Clear all progress for this worksheet"><span className="sb-ico" aria-hidden="true">{ico('rotate-ccw', 14)}</span><span className="sb-row-label">Reset all derivations</span></button>
            </div>
          )}
      </aside>
    );
  }
  function renderPracticeHead() {
    if (!hasContent || !group || !problem) return null;
    const gloss = problemSummary(problem, set) || 'Exercise';
    const crumb = custom ? (custom.test ? 'Test · ' : '') + customName : [collectionOf(lib), lib ? lib.title : null].filter(Boolean).join(' · ');
    return (
      <div className="practice-head">
        <div className="ph-main">
          <div className="ph-crumb">{crumb}</div>
          <h1 className={'ph-gloss lx' + (String(gloss).length > 60 ? ' is-long' : '')}>{gloss}</h1>
        </div>
        <div className="ph-controls">
          <div className="ph-step" role="group" aria-label="Exercise navigation">
            <button type="button" className="ph-arrow" disabled={flatIdx <= 0} onClick={() => gotoFlat(-1)} title="Previous exercise (J)" aria-label="Previous exercise (J)">{ico('chevron-left', 20)}</button>
            <button type="button" className="ph-arrow" disabled={flatIdx < 0 || flatIdx >= flatNav.length - 1} onClick={() => gotoFlat(1)} title="Next exercise (K)" aria-label="Next exercise (K)">{ico('chevron-right', 20)}</button>
          </div>
          {exPlace && <ExercisePlace nav={exPlace} />}
          {shareVid && (
            <button type="button" className="ph-share-btn" disabled={shareBusy}
              title="Share this hosted worksheet: unlock code and QR" aria-label="Share · code + QR"
              onClick={() => shareVersionById(shareVid)}>{shareBusy ? '⟳ …' : <>{icoL('share')}Share · code + QR</>}</button>
          )}
        </div>
      </div>
    );
  }

  // ---- S89: settings cog + popover --------------------------------------
  // The display switches (since S89 the sidebar keeps only the progress and
  // export actions; the phone's Menu tab keeps its own switches as well).
  // tab, gathered under the cog in the top-right corner. Non-modal
  // role=dialog: Esc closes and returns focus to the cog; a pointer or focus
  // outside closes it.
  function settingsSwitch(label, on, toggle, id) {
    return (
      <div className="settings-row sp-row" key={id}>
        <span className="settings-label" id={'sp-' + id}>{label}</span>
        <button type="button" className={'beh-toggle' + (on ? ' on' : '')} role="switch" aria-checked={on}
          aria-labelledby={'sp-' + id} onClick={toggle}><span className="beh-knob" /></button>
      </div>
    );
  }
  function toggleTeacherMode() {
    setTeacherMode((m) => {
      const next = !m;
      if (next) {
        const cur = allowedMap[allowKey] || exerciseDefaults;
        setAllowedMap((am) => ({ ...am, [allowKey]: Object.assign({}, cur, {}) }));
      }
      return next;
    });
  }
  // S98: the one settings body, shown by the cog's pop-up and, on a phone, by
  // the Menu's Settings row in a sheet. Layout names all three choices.
  // S136: what is done with a derivation now and then: a picture of it, and its LaTeX
  function derivationActions() {
    const tree = stageApi.current, inHand = isMobile && hasContent && group && group.kind === 'tree' && mbLast.current === curKey;
    const tex = tree ? !!tree.latex : asTeacher || !!progress[curKey];
    return (
      <>
        <div className="sp-kicker" id="sp-deriv">This derivation</div>
        {tree || inHand ? (
          <div role="group" aria-labelledby="sp-deriv">
            {!tree && <div className="sp-note sp-which gloss lx">{navLabel(group, problem)}</div>}
            <button type="button" className="sp-act" disabled={exporting} onClick={saveDerivation}>{ico('image', 18)}<span>Save as a picture</span></button>
            {!lcAssessment() && <button type="button" className="sp-act" disabled={!tex} onClick={copyDerivation}>{ico('copy', 18)}<span>Copy as LaTeX</span></button>}
            {!lcAssessment() && !tex && <div className="sp-note">The LaTeX can be copied once the derivation is finished.</div>}
          </div>
        ) : <div className="sp-note">A tree on the screen can be saved as a picture or copied as LaTeX from here.</div>}
      </>
    );
  }
  function renderSettingsBody() {
    const lay = getForceLayout();
    const layBtn = (val, label) => (
      <button type="button" className={'seg-mini-btn' + (lay === val ? ' on' : '')} aria-pressed={lay === val} onClick={() => setForceLayout(val)}>{label}</button>
    );
    return (
      <>
        <div className="sp-kicker">Appearance</div>
        <div className="settings-row sp-row">
          <span className="settings-label" id="sp-look">Colours</span>
          <div className="seg-mini" role="group" aria-labelledby="sp-look">
            {[['device', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']].map(([v, label]) => (
              <button type="button" key={v} className={'seg-mini-btn' + (look === v ? ' on' : '')} aria-pressed={look === v} onClick={() => setLook(v)}>{label}</button>
            ))}
          </div>
        </div>
        {settingsSwitch('High contrast', highContrast, () => setHighContrast((v) => !v), 'contrast')}
        <div className="settings-row sp-row">
          <span className="settings-label" id="sp-layout">Layout</span>
          <div className="seg-mini" role="group" aria-labelledby="sp-layout">
            {layBtn(null, 'Automatic')}{layBtn('mobile', 'Phone')}{layBtn('desktop', 'Desktop')}
          </div>
        </div>
        {!isStudentBuild && settingsSwitch('Teacher mode', teacherMode, toggleTeacherMode, 'teacher')}
        {!isMobile && <div className="sp-kicker">Tree</div>}
        {!isMobile && settingsSwitch('Mouse wheel zooms the tree', wheelZoom, () => setWheelZoom((v) => !v), 'wheel')}
        {!isMobile && <div className="sp-note">Otherwise a scroll moves the tree, and a pinch or ⌘/Ctrl with the wheel zooms it.</div>}
        {!isMobile && <div className="sp-kicker">Cards</div>}
        {!isMobile && (
          <div className="settings-row sp-row">
            <span className="settings-label" id="sp-card-wait">Wait for a card</span>
            <div className="seg-mini" role="group" aria-labelledby="sp-card-wait">
              {[['short', 'Short'], ['medium', 'Medium'], ['long', 'Long']].map(([v, label]) => (
                <button type="button" key={v} className={'seg-mini-btn' + (cardWait === v ? ' on' : '')} aria-pressed={cardWait === v} onClick={() => setCardWait(v)}>{label}</button>
              ))}
            </div>
          </div>
        )}
        {!isMobile && <div className="sp-note">How long the pointer rests on something before its card opens: a third of a second, about a second, or two seconds.</div>}
        {!isMobile && settingsSwitch('Keep a card open at once', cardKeep, () => setCardKeep((v) => !v), 'card-keep')}
        {!isMobile && <div className="sp-note">With this off a card is kept once the ring in its corner has closed, and until then it goes when the pointer leaves what it belongs to.</div>}
        <div className="sp-note">The switches for derivations are in the <b>View</b> menu above the tree.</div>
        {derivationActions()}
      </>
    );
  }
  // S99: the derivation switches, shown by the View menu in the tree's header
  function viewSwitches() {
    const out = [
      { id: 'hl', label: 'Highlight nodes ready to compose', says: 'Each node whose daughters all have a meaning is marked as ready to work on.', on: highlightReady, toggle: () => setHighlightReady((v) => !v) },
      { id: 'links', label: isMobile ? 'Light up linked parts on a tap' : 'Light up linked parts on hover', says: (isMobile ? 'A tap on' : 'Pointing at') + ' a part of the tree lights what belongs with it.', on: showLinks, toggle: () => setShowLinks((v) => !v) },
      { id: 'cards', label: isMobile ? 'Open a card on a tap' : 'Open a card on hover', says: (isMobile ? 'A tap on a part of the tree, or on a marked word,' : 'Pointing at a part of the tree, or at a marked word,') + ' opens a card that explains it. With this off, ' + (isMobile ? 'a finger held down still opens one.' : 'the key I still opens one.'), on: showCards, toggle: () => setShowCards((v) => !v) },
      { id: 'nn', label: 'Auto-resolve non-branching', says: 'A node with one daughter takes that daughter’s meaning without being asked for a rule.', on: autoNN, toggle: () => setAutoNN((v) => !v) },
      { id: 'tiles', label: 'Answer tiles', says: 'An answer is put together from pieces of the formula the step starts from. The rest is typed.', on: answerTiles, toggle: toggleAnswerTiles },
    ];
    if (mayAutoCompose) out.push({ id: 'compose', label: 'Auto-apply composition rules', says: 'A rule that applies gives the node its meaning at once, with no formula to write.', on: autoCompose, toggle: () => setAutoCompose((v) => !v) });
    out.push({ id: 'collapse', label: 'Collapse resolved subtrees', says: 'A node that has its meaning hides the nodes under it.', on: collapseResolved, toggle: () => setCollapseResolved((v) => !v) });
    return out;
  }
  function renderSettingsCog(opts) {
    const o = opts || {};
    return (
      <span className={'cog-wrap' + (o.up ? ' cog-up' : '') + (o.label ? ' cog-labelled' : '')}>
        <button type="button" ref={settingsBtnRef} className={'cog-btn' + (o.label ? ' with-label' : '') + (o.rail ? ' rail-btn' : '') + (settingsOpen ? ' on' : '')}
          title="Settings" aria-label="Settings" aria-haspopup="dialog" aria-expanded={settingsOpen}
          aria-controls={settingsOpen ? 'settings-pop' : undefined}
          onClick={() => setSettingsOpen((v) => !v)}>
          {ico('settings', 18)}
          {o.label && <span className="cog-label">{o.label}</span>}
        </button>
        {settingsOpen && (
          <div className="settings-pop" id="settings-pop" role="dialog" aria-label="Settings" ref={settingsPopRef}>
            <div className="sp-title">Settings</div>
            {renderSettingsBody()}
            {!isMobile && (
              <div className="sp-foot">
                <button type="button" className="sp-link" onClick={() => { setSettingsOpen(false); setShortcutsOpen(true); }}>Keyboard shortcuts</button>
              </div>
            )}
          </div>
        )}
      </span>
    );
  }

  // ---- S55: tablet adaptive-drawer chrome --------------------------------
  // A slim app-bar over a full-width stage. The menu button opens the nav
  // drawer (sidebar sections + the drill-in exercises list + foot actions);
  // the reference button opens the reference drawer (Lexicon/Rules/Notes).
  // Both overlay with a backdrop and never narrow the stage. On a pushed page
  // (editor/progress/doc) the bar shows a back-to-Derive control.
  function renderTabletBar() {
    const pushed = page !== 'practice';
    const title = pushed
      ? (page === 'doc' ? ((DOC_PAGES.find((d) => d.path === docPath) || {}).title || 'Help') : (MB_TITLES[page] || 'COMPOSE'))
      : (custom ? customName : (lib ? lib.title : 'No worksheet'));
    const crumb = pushed ? null : (custom ? (custom.test ? 'Test' : 'Scratch') : (collectionOf(lib) || null));
    return (
      <div className="tb-bar">
        <button type="button" className="tb-btn tb-menu" aria-label="Open navigation" title="Menu"
          onClick={() => setDrawer(drawer === 'nav' ? null : 'nav')}>{ico('menu', 20)}</button>
        <div className="tb-title-wrap">
          {crumb && <span className="tb-crumb">{crumb}</span>}
          <span className="tb-title lx">{title}</span>
        </div>
        {!pushed && hasContent && flatNav.length > 0 && (
          <div className="tb-step" role="group" aria-label="Exercise navigation">
            <button type="button" className="tb-arrow" disabled={flatIdx <= 0} onClick={() => gotoFlat(-1)} title="Previous exercise (J)" aria-label="Previous exercise (J)">{ico('chevron-left', 21)}</button>
            {exPlace && <ExercisePlace nav={exPlace} />}
            <button type="button" className="tb-arrow" disabled={flatIdx < 0 || flatIdx >= flatNav.length - 1} onClick={() => gotoFlat(1)} title="Next exercise (K)" aria-label="Next exercise (K)">{ico('chevron-right', 21)}</button>
          </div>
        )}
        {waiting && <button type="button" className="tb-btn ed-bar" title={'Back to the editor: ' + editorMin.title} onClick={() => openEditorSurface()}>{ico('edit-3', 17)}<span className="tb-ref-label">Editor</span></button>}
        {pushed && page !== 'editor' && (
          <button type="button" className="tb-btn tb-back" onClick={() => setPage('practice')} title="Back to derivations">{'\u2039'} Derive</button>
        )}
        <button type="button" className={'tb-btn tb-ref' + (drawer === 'ref' ? ' on' : '')} aria-label="Open reference panel"
          title="Reference: Lexicon, Rules, Notes" onClick={() => setDrawer(drawer === 'ref' ? null : 'ref')}>
          {ico('book-open', 17)}<span className="tb-ref-label">Reference</span>{lexTodo > 0 && <span className="todo-dot" key={curKey}>{lexTodo}<span className="sr-only"> to write</span></span>}</button>
        {renderSettingsCog()}
      </div>
    );
  }
  function renderTabletDrawers() {
    return (
      <React.Fragment>
        {drawer === 'nav' && (
          <Sheet title="Navigation" side="left" className="tb-drawer tb-drawer-nav" onClose={() => setDrawer(null)}>
            {hasContent && exOpen ? renderExColumn() : renderSidebarBody()}
          </Sheet>
        )}
        {drawer === 'ref' && (
          <Sheet title="Reference" side="right" className="tb-drawer tb-drawer-ref sheet-drawer-wide" onClose={() => setDrawer(null)}>
            {renderMobileReference()}
          </Sheet>
        )}
      </React.Fragment>
    );
  }

  function renderEditorSurface(asPage) {
    return (
      <ExerciseEditor key={editorSeq} asPage={asPage} onClose={() => { closeEditorSurface(); setEditorInit(null); setEditorMin(null); setHosted(null); }}
        hosted={hosted} onLeaveHosted={() => setHosted(null)} onHostedSaved={(base) => setHosted((h) => (h ? { ...h, base } : h))} onOpenHosted={openHostedEditor} hostedToken={auth && auth.token}
        onRestoreHosted={(h) => { if (tier === 'instructor' && auth) setHosted(h); }} hostedUser={auth && auth.record ? auth.record.id : null}
        canShare={tier === 'instructor' && !!auth} shareBusy={shareBusy}
        sources={editorSources} loadSource={async (w) => {
          const r = await fetch('/files/worksheets/' + w.key + '.compose.json', { credentials: 'same-origin' });
          if (!r.ok) throw new Error(String(r.status));
          return r.text();
        }}
        onShare={(w) => { if (hosted && hosted.versionId) { shareVersionById(hosted.versionId); return null; } return hostAndShare(w); }}
        initialText={editorInit && editorInit.text} initialKey={editorInit && editorInit.key} fresh={!!(editorInit && editorInit.fresh)}
        onSaveToLibrary={({ title, text, editKey }) => saveUserExercise({ title, text, editKey })}
        onMinimize={({ title, editKey }) => { setEditorMin({ title: (title || '').trim() || 'Untitled exercise', key: editKey || null }); setEditorInit({ text: null, key: editKey || null }); closeEditorSurface(); }}
        files={userFiles}
        onLoadIntoApp={({ title, text, editKey, stay }) => {
          const key = commitUserExercise({ title, text, editKey });
          if (key) {
            setCustom(null); setFileKey(key); setSel({ gi: 0, pi: 0 }); setMtab('sheet');
            // a worksheet of a class keeps the key it has there: `stay`
            const kept = stay === undefined ? key : stay;
            setEditorMin({ title: (title || '').trim() || 'Untitled exercise', key: kept });
            setEditorInit({ text: null, key: kept }); closeEditorSurface();
          }
          return key;
        }}
        onTest={({ set: cset, group: gid, problem: pid, title }) => {
          const gs = cset.groups.filter(isShownGroup), gi = Math.max(0, gs.findIndex((g) => g.id === gid));
          launchCustom({ set: cset, title, test: true }, { gi, pi: Math.max(0, gs[gi].problems.findIndex((p) => p.id === pid)) });
          closeEditorSurface(); if (isMobile) setMtab('derive');
        }} />
    );
  }

  /* =========================================================================
     N4 (S32) — ⌘K command palette, keyboard-shortcuts dialog, progress page.
     Palette index is built from in-memory structures (LIB, the current set's
     groups, recents) at render time while the palette is open — no fetches.
     Copy and metrics follow the navigation-redesign prototype/README.
     ========================================================================= */
  function paletteWorksheetRows(q) {
    const out = [];
    LIB.forEach((l) => {
      const coll = collectionOf(l) || 'Worksheets';
      if (q && !((l.title || '') + ' ' + coll + ' ' + (libraryHay[l.key] || '')).toLowerCase().includes(q)) return;
      out.push({ glyph: ico('layers', 15), book: composeBookOf(l.key), label: l.title, kicker: coll, act: () => openWorksheetKey(l.key) });
    });
    return out;
  }
  function paletteLibraryRows(q) {
    return searchWorksheets(q).library.map((w) => ({ glyph: ico('book', 15), book: w.book, label: w.title, kicker: w.chapter, act: () => applyCuratedEntry(w.entry) }));
  }
  function paletteExerciseRows(q) {
    const out = [];
    if (custom || !hasContent) return out;
    groups.forEach((g, gi) => g.problems.forEach((p, pi) => {
      const label = navLabel(g, p) || '';
      if (q && !label.toLowerCase().includes(q)) return;
      out.push({ glyph: ico('list', 15), label, kicker: 'exercise', act: () => { setPage('practice'); setSel({ gi, pi }); setExOpen(true); } });
    }));
    return out;
  }
  function palettePageRows(q) {
    const rows = [
      { glyph: ico('check-circle', 15), label: 'Progress', kicker: 'page', hay: 'progress solved score summary save restore file', act: () => setPage('progress') },
    ];
    if (showInstr) {
      rows.push({ glyph: ico('edit-3', 15), label: 'Worksheet editor', kicker: '⌘E', hay: 'editor new worksheet author', act: () => openEditorSurface() });
      rows.push({ glyph: ico('edit', 15), label: 'Scratchpad', kicker: 'page', hay: 'scratchpad free composition', act: () => openScratchpad() });
    }
    if (tier === 'instructor') {
      rows.push({ glyph: ico('users', 15), label: 'Assign & share', kicker: 'page', hay: 'assign share class students choose', act: () => setPage('assign') });
      rows.push({ glyph: ico('globe', 15), label: 'My versions', kicker: 'page', hay: 'dash versions hosting account', act: () => setPage('dash') });
    }
    if (isFullBuild) {
      // N7/A1: doc pages open in-app (the standalone URLs stay reachable from
      // the doc view's "open standalone" affordance).
      (showInstr ? DOC_PAGES : HELP_PAGES).forEach((d) => rows.push({ glyph: d.glyph, label: d.title, kicker: 'page', hay: d.hay, act: () => openDoc(d.path) }));
    }
    if (seesFeedback) rows.push({ glyph: ico('inbox', 15), label: 'Feedback received', kicker: 'page', hay: 'feedback received messages requests problems inbox', act: () => setPage('received') });
    if (canSendFeedback) rows.push({ glyph: ico('message-square'), label: 'Send feedback', kicker: 'action', hay: 'feedback report problem bug idea contact', act: () => openFeedback() });
    return q ? rows.filter((r) => (r.label + ' ' + r.hay).toLowerCase().includes(q)) : rows;
  }
  function paletteActionRows(q) {
    const rows = [
      { glyph: ico('command', 15), label: 'Keyboard shortcuts', kicker: 'action', hay: 'keyboard shortcuts keys', act: () => setShortcutsOpen(true) },
      { glyph: ico('settings', 15), label: 'Settings', kicker: 'action', hay: 'settings preferences options display dark mode contrast layout teacher', act: () => setSettingsOpen(true) },
    ];
    if (stageApi.current) {
      rows.push({ glyph: ico('image', 15), label: 'Save this derivation as a picture', kicker: 'action', hay: 'save export picture image png download tree', act: saveDerivation });
      if (stageApi.current.latex) rows.push({ glyph: ico('copy', 15), label: 'Copy this derivation as LaTeX', kicker: 'action', hay: 'copy export latex forest tree', act: copyDerivation });
    }
    if (shareVid) {
      rows.push({ glyph: ico('share', 15), label: 'Share this worksheet · code + QR', kicker: 'action', hay: 'share unlock code qr version link students', act: () => shareVersionById(shareVid) });
    }
    if (isFullBuild) {
      rows.push({ glyph: ico('unlock', 15), label: 'Unlock a worksheet set', kicker: 'action', hay: 'unlock code class enrol redeem worksheet set', act: () => setUnlockOpen(true) });
      if (tier === 'anon') rows.push({ glyph: ico('log-in', 15), label: 'Sign in or create an account', kicker: 'action', hay: 'sign in account register', act: () => { setSigninMode('login'); setPage('signin'); } });
      else {
        rows.push({ glyph: ico('log-out', 15), label: 'Sign out', kicker: 'action', hay: 'sign out log out', act: () => { setAuth(null); setPage('practice'); } });
        rows.push({ glyph: ico('key', 15), label: 'Change password', kicker: 'action', hay: 'change password account', act: () => openAcct('password') });
        rows.push({ glyph: ico('trash-2', 15), label: 'Delete account', kicker: 'action', hay: 'delete remove account close', act: () => openAcct('delete') });
      }
    }
    return q ? rows.filter((r) => (r.label + ' ' + r.hay).toLowerCase().includes(q)) : rows;
  }
  function buildPaletteRows() {
    const q = paletteQ.trim().toLowerCase();
    const rows = [];
    const push = (head, items) => { if (items.length) { rows.push({ head }); items.forEach((r) => rows.push(r)); } };
    if (!q) {
      push('Recent', recents.slice(0, 6).map((r) => {
        const l = LIB.find((x) => x.key === r.ws);
        if (!l) return null;
        const gs = l.set.groups.filter(isShownGroup);
        const dot = String(r.ex || '').indexOf('.');
        const gid = dot > 0 ? r.ex.slice(0, dot) : '', pid = dot > 0 ? r.ex.slice(dot + 1) : '';
        const g = gs.find((x) => x.id === gid);
        const pb = g && g.problems.find((x) => x.id === pid);
        return { glyph: ico('play', 14), label: pb ? navLabel(g, pb) : l.title, kicker: relTime(r.at), act: () => openRecent(r) };
      }).filter(Boolean));
      push('Go to', palettePageRows(''));
      push('Actions', paletteActionRows(''));
      return rows;
    }
    // Grouped results in the README's order:
    // Worksheets · Exercises in this worksheet · Pages · Actions.
    push('Worksheets', paletteWorksheetRows(q));
    push('Library', paletteLibraryRows(q));
    push('Exercises in this worksheet', paletteExerciseRows(q));
    push('Pages', palettePageRows(q));
    push('Actions', paletteActionRows(q));
    return rows;
  }
  const paletteRows = (!isMobile && palette) ? buildPaletteRows() : [];
  const paletteItems = paletteRows.filter((r) => !r.head);
  const palIdx = Math.max(0, Math.min(paletteItems.length - 1, paletteIdx));
  function paletteRun(r) { closePalette(); r.act(); }
  function onPaletteKey(e) {
    const n = paletteItems.length;
    if (e.key === 'ArrowDown') { e.preventDefault(); if (n) setPaletteIdx((palIdx + 1) % n); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (n) setPaletteIdx((palIdx - 1 + n) % n); }
    else if (e.key === 'Enter') { e.preventDefault(); const it = paletteItems[palIdx]; if (it) paletteRun(it); }
    else if (e.key === 'Escape') {
      // stopPropagation matters: closePalette flushes synchronously (legacy
      // ReactDOM), the window nav-key listener re-registers mid-dispatch with
      // palette=false, and the still-bubbling Escape would then close the
      // shortcuts dialog underneath in the same keystroke.
      e.preventDefault(); e.stopPropagation(); closePalette();
    }
  }
  function renderPalette() {
    if (!palette || isMobile) return null;
    const q = paletteQ.trim();
    let seen = -1;
    return (
      <div className="pal-scrim" onClick={() => closePalette()}>
        <div className="pal" role="dialog" aria-modal="true" aria-label="Search and jump to anything" onClick={(e) => e.stopPropagation()}>
          <div className="pal-search">
            <span className="pal-glyph" aria-hidden="true">{ico('search', 16)}</span>
            <input ref={paletteRef} value={paletteQ}
              onChange={(e) => { setPaletteQ(e.target.value); setPaletteIdx(0); }}
              onKeyDown={onPaletteKey}
              aria-label="Search worksheets, exercises, pages and help"
              aria-controls="pal-listbox"
              aria-activedescendant={paletteItems.length ? 'pal-opt-' + palIdx : undefined}
              placeholder="Jump to a worksheet, exercise, page or action…" />
            <span className="pal-esc" aria-hidden="true">esc</span>
          </div>
          <div className="pal-list" id="pal-listbox" role="listbox" aria-label="Results">
            {paletteRows.map((r, i) => {
              if (r.head) return <div className="pal-head" key={'h' + i}>{r.head}</div>;
              seen++;
              const my = seen;
              const on = my === palIdx;
              return (
                <button type="button" className={'pal-row' + (on ? ' on' : '')} key={'r' + i}
                  id={'pal-opt-' + my} role="option" aria-selected={on}
                  onMouseEnter={() => { if (paletteIdx !== my) setPaletteIdx(my); }}
                  onClick={() => paletteRun(r)}>
                  {r.book ? <BookTag book={r.book} /> : <span className="pal-ico" aria-hidden="true">{r.glyph}</span>}
                  <span className="pal-label lx">{r.label}</span>
                  <span className="pal-kicker">{r.kicker}</span>
                  <span className="pal-enter" aria-hidden="true">↵</span>
                </button>
              );
            })}
            {q && paletteItems.length === 0 && (
              <div className="pal-empty">
                <div className="pal-empty-main">Nothing matches “{q}”.</div>
                <div className="pal-empty-sub">Try a chapter number, a phrase from an exercise, or a page name like “editor”.</div>
              </div>
            )}
          </div>
          <div className="pal-foot">
            <span><span className="mono">↑↓</span> move</span>
            <span><span className="mono">↵</span> open</span>
            <span><span className="mono">⌘K</span> anywhere</span>
          </div>
        </div>
      </div>
    );
  }
  // S90: put focus on the tree's one Tab stop (views.jsx, rovingFocusId)
  function focusTree() {
    const el = document.querySelector('.tree-wrap [data-nodeid][tabindex="0"]');
    if (!el) return false;
    el.focus();
    return true;
  }
  function renderShortcuts() {
    if (!shortcutsOpen || isMobile) return null;
    const rows = [
      { label: 'Search / jump to anything', keys: '⌘K / Ctrl+K' },
      { label: 'Collapse or expand the sidebar', keys: '⌘\\ / Ctrl+\\' },
      ...(showInstr ? [{ label: 'Open the worksheet editor', keys: '⌘E / Ctrl+E' }, { label: 'Save, in the editor', keys: '⌘S / Ctrl+S' }, { label: 'Next field of the lexicon, or a new entry', keys: 'Enter' }] : []),
      { label: 'Previous / next exercise', keys: 'J / K' },
      { label: 'Go to the derivation tree', keys: 'T' },
      { label: 'Move between nodes in the tree', keys: '← ↑ → ↓ · Home' },
      { label: 'Next / previous node ready to compose', keys: 'N / Shift+N' },
      { label: 'Compose the focused node', keys: 'Enter / Space' },
      { label: 'Raise the focused quantifier', keys: 'R' },
      { label: 'Move, open and dismiss in the palette', keys: '↑ ↓ ↵ esc' },
      { label: 'Activate a focused sidebar row', keys: 'Enter / Space' },
    ];
    return (
      <div className="pal-scrim kbd-scrim" onClick={() => setShortcutsOpen(false)}>
        <div className="kbd-modal" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => keepTabIn(e, e.currentTarget)}>
          <div className="kbd-title">Keyboard shortcuts</div>
          <div className="kbd-sub">Display options are in the View menu above the tree and under Settings.</div>
          {rows.map((r) => (
            <div className="kbd-row" key={r.label}>
              <span className="kbd-label">{r.label}</span>
              <span className="kbd-keys">{r.keys}</span>
            </div>
          ))}
          <button type="button" className="btn btn-primary kbd-done" onClick={() => setShortcutsOpen(false)}>Done</button>
        </div>
      </div>
    );
  }
  function renderProgressPage() {
    const rows = LIB.map((l) => {
      let total = 0, solved = 0;
      (l.set.groups || []).forEach((g) => {
        if (g.kind !== 'tree') return;
        (g.problems || []).forEach((pb) => { total++; if (progress[l.key + '/' + g.id + '/' + pb.id]) solved++; });
      });
      return { key: l.key, title: l.title, coll: collectionOf(l), total, solved };
    }).filter((r) => r.total > 0);
    const grand = rows.reduce((acc, r) => ({ t: acc.t + r.total, s: acc.s + r.solved }), { t: 0, s: 0 });
    const anon = tier === 'anon';
    return (
      <div className="page-view pg-wrap">
        <div className="pg-inner">
          <div className="page-crumb-row">
            <button type="button" className="page-back" onClick={() => setPage('practice')} title="Back to practice" aria-label="Back to practice">‹</button>
            <span className="page-crumb">Worksheets · Your progress</span>
          </div>
          <div className="pg-head">
            <div className="pg-head-main">
              <div className="pg-kicker">Your progress</div>
              <h1 className="pg-title">{grand.s === 0 ? 'Nothing solved yet' : grand.s + ' of ' + grand.t + ' solved'}</h1>
              <div className="pg-sub">A derivation counts as solved once every node carries a meaning and the root matches the target. Nothing here is graded or sent to your instructor.</div>
            </div>
            <div className="pg-head-actions">
              <button type="button" className="btn-ghost pg-btn" onClick={() => composeExportProgress()}>{icoL('download')}Save to a file</button>
              <button type="button" className="btn-ghost pg-btn" onClick={() => { if (progressFileInput.current) progressFileInput.current.click(); }}>{icoL('upload')}Restore…</button>
            </div>
          </div>
          {!isMobile && <div className="pg-stats">
            <div className="pg-stat"><div className="pg-stat-label">Solved</div><div className="pg-stat-value">{doneCount} / {probCount}</div><div className="pg-stat-sub">{custom ? customName : (lib ? lib.title : 'No worksheet')}</div></div>
            <div className="pg-stat"><div className="pg-stat-label">Still open</div><div className="pg-stat-value">{Math.max(0, probCount - doneCount)}</div><div className="pg-stat-sub">in the worksheet you have open</div></div>
            <div className="pg-stat"><div className="pg-stat-label">Worksheets</div><div className="pg-stat-value">{rows.length}</div><div className="pg-stat-sub">{rows.length ? 'across all collections' : 'nothing here yet'}</div></div>
          </div>}
          <div className="pg-kicker pg-by">By worksheet</div>
          <div className={isMobile ? 'mb-card mb-pg-rows' : 'pg-rows'}>
            {rows.map((r) => {
              if (isMobile) { const l = LIB.find((x) => x.key === r.key); return mbWsRow(l, r.coll === l.title || r.coll === BUILD.label ? null : r.coll); }
              const cur = !custom && r.key === fileKey;
              const pct = r.total ? Math.round(100 * r.solved / r.total) : 0;
              return (
                <div className="pg-row" key={r.key}>
                  <div className="pg-row-main">
                    <div className="pg-row-title">{r.title}</div>
                    <div className="pg-row-sub">{(r.coll || 'Worksheets') + (cur ? ' · open now' : (r.solved ? '' : ' · not started'))}</div>
                  </div>
                  <div className="pg-bar" aria-hidden="true"><span className={'pg-bar-fill' + (r.solved ? ' has' : '')} style={{ width: pct + '%' }} /></div>
                  <span className="pg-count">{r.solved}/{r.total}</span>
                  <button type="button" className="pg-go" onClick={() => openWorksheetKey(r.key)}>{r.solved ? 'Resume' : 'Start'}</button>
                </div>
              );
            })}
            {rows.length === 0 && (
              <div className="pg-none">
                <div className="pg-none-title">No worksheets unlocked yet</div>
                <div className="pg-none-sub">Enter the code your instructor gave you and the worksheet appears here, with your progress through it.</div>
                {isFullBuild && <button type="button" className="btn-ghost pg-unlock" onClick={() => setUnlockOpen(true)}>{icoL('unlock')}Unlock with a code</button>}
              </div>
            )}
          </div>
          <div className="pg-callout">
            <span className={'pg-callout-glyph' + (anon ? ' warn' : ' ok')} aria-hidden="true">{anon ? '△' : '✓'}</span>
            <div className="pg-callout-main">
              <div className="pg-callout-title">{anon ? 'This progress lives in this browser only' : 'Progress is saved to your account'}</div>
              <div className="pg-callout-body">{anon
                ? 'Clearing site data loses it, and it will not follow you to another device. Export a file as a backup' + (isFullBuild ? ', or create an account.' : '.')
                : 'It follows you to any device you sign in on. A file export is still worth keeping as a backup.'}</div>
              {!anon && syncState === 'synced' && <div className="pg-synced">✓ Synced to your account</div>}
              {!anon && syncState === 'error' && <div className="pg-sync-err">Could not reach the server just now. Your progress is kept in this browser and will be sent again.</div>}
            </div>
            {anon && isFullBuild && <button type="button" className="btn btn-primary pg-signup" onClick={() => { setSigninMode('register'); setPage('signin'); }}>Create an account</button>}
          </div>
        </div>
      </div>
    );
  }
  // N7/A1 — the in-app doc view. Embedded links to sibling doc pages stay
  // in-app; everything else (worksheet pages, downloads, external links,
  // pure #anchors) keeps its default behaviour.
  function docLinkClick(e) {
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    const href = a.getAttribute('href') || '';
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//') || href.startsWith('#')) return;
    const clean = href.split('#')[0].split('?')[0];
    if (!clean) return;
    const norm = clean.endsWith('/') ? clean : clean + '/';
    const hit = DOC_PAGES.find((d) => d.path === norm);
    if (hit) { e.preventDefault(); openDoc(hit.path); }
  }
  // S158: in Help and the guide the terms open their cards, as they do round the
  // tree. The other pages are about the site, where "free" and "index" are words.
  const GLOSSED_DOCS = ['/help/', '/help/guides/', '/guide/'];
  const glossDoc = (el) => { if (el && window.ComposeCards) window.ComposeCards.glossDOM(el); };
  function renderDocPage() {
    const meta = DOC_PAGES.find((d) => d.path === docPath) || { title: 'Page' };
    const ent = docCache.current[docPath] || { status: 'loading' };
    return (
      <div className="page-view doc-view">
        <div className="doc-inner">
          <div className="page-crumb-row doc-crumb-row">
            <button type="button" className="page-back" onClick={() => setPage('practice')} title="Back to practice" aria-label="Back to practice">‹</button>
            <span className="page-crumb">{meta === GUIDE_PAGE ? 'For instructors' : 'Help'} · {meta.title}</span>
            <a className="doc-standalone" href={docPath} target="_blank" rel="noopener">open standalone ↗</a>
          </div>
          {ent.status === 'ready'
            ? <div className="doc-embed" key={docPath} ref={GLOSSED_DOCS.indexOf(docPath) !== -1 ? glossDoc : null} onClick={docLinkClick} dangerouslySetInnerHTML={{ __html: ent.html }} />
            : ent.status === 'error'
              ? <div className="doc-fallback">This page could not be loaded here. <a href={docPath}>Open it as its own page instead.</a></div>
              : <div className="doc-fallback">Loading…</div>}
        </div>
      </div>
    );
  }
  function renderPageView() {
    if (isMobile && page === 'codes') return renderMbCodes();
    if (isMobile && page === 'notes') { const RP = window.ReaderPanel; return hasReading && RP ? <div className="mb-page mb-notes"><RP key={readerKey} set={readingSet} embedded /></div> : null; }
    if (isMobile && page === 'help') return renderMbHelp();
    if (isMobile && page === 'instructors') return renderMbInstructors();
    if (isMobile && page === 'account') return renderMbAccount();
    if (page === 'signin' || ((page === 'dash' || page === 'assign') && tier !== 'instructor') || (page === 'received' && tier === 'anon')) {
      return <SigninPage key={signinMode} initialMode={signinMode} classCode={classCode}
        onBack={() => { setClassCode(''); setPage('practice'); }}
        onAuthed={(a) => { const to = page; signedIn(a); if (to === 'received' || (to === 'dash' && a.record && a.record.role === 'instructor')) setPage(to); }} />;
    }
    if (page === 'dash') {
      return <VersionsPage token={auth.token}
        onBack={() => setPage('practice')}
        onAssign={(id) => { setAssignFor(id); setPage('assign'); }}
        onEdit={(v, k) => openHostedEditor(v, k)}
        onChanged={refreshOwnVersions}
        onAuthGone={() => { setAuth(null); setSigninMode('login'); setPage('signin'); }} />;
    }
    if (page === 'assign') {
      return <AssignPage token={auth.token} initialVersionId={assignFor} catalogue={assignCatalogue}
        onBack={() => setPage('practice')}
        onAuthGone={() => { setAuth(null); setSigninMode('login'); setPage('signin'); }} />;
    }
    if (page === 'received') {
      if (!seesFeedback) return <div className="page-view pg-wrap"><div className="pg-inner"><h1 className="pg-title">Feedback received</h1><div className="pg-sub">This page is for the account that runs COMPOSE. To send a message, open Help and then Send feedback.</div></div></div>;
      return <FeedbackPage token={auth.token} onBack={() => setPage('practice')} onCount={setNewFeedback}
        onAuthGone={() => { setAuth(null); setSigninMode('login'); }} />;
    }
    if (page === 'progress') return renderProgressPage();
    if (page === 'doc') return renderDocPage();
    if (page === 'editor') return <div className="page-view page-editor">{renderEditorSurface(true)}</div>;
    if (page === 'scratch' && window.ScratchpadPanel) {
      const SP = window.ScratchpadPanel;
      return <SP onClose={() => setPage('practice')}
        onLaunch={({ set: cset, problem: cprob }) => {
          launchCustom({ set: cset, problem: cprob, title: 'Scratchpad' }, { gi: 0, pi: 0 });
          setPage('practice'); setMtab('derive');
        }}
        onPromote={canAuthor ? ((text) => { setHosted(null); openInEditor({ text, key: null }); }) : null} />;
    }
    return null;
  }

  /* =========================================================================
     The phone. S135: three levels, each inside the one before it:

       Home        every worksheet, under its class or chapter
       worksheet   its exercises, and what is done
       exercise    the derivation, on the whole screen

     A back arrow in the top left corner leads one level up and names the place;
     the phone's own Back does the same (mbHistory). Home, Progress and Menu are
     the tabs. An exercise has no tabs: Lexicon, Rules and Notes come up over it,
     so that nothing being written is lost.
     ========================================================================= */
  const MB_TITLES = { signin: 'Account', account: 'Account', codes: 'Codes you have used', notes: 'Notes', help: 'Help & about', instructors: 'For instructors', dash: 'My versions', assign: 'Assign & share', received: 'Feedback received', progress: 'Progress', editor: 'Worksheet editor', scratch: 'Scratchpad' };
  // S100: the phone's own pages; any other layout shows the derivation
  const MB_ONLY_PAGES = ['codes', 'notes', 'help', 'instructors', 'account'];
  React.useEffect(() => { if (!isMobile && MB_ONLY_PAGES.indexOf(page) !== -1) setPage('practice'); }, [isMobile, page]);
  function mbShow(tab) { setModal(null); setSheet(null); closeUnlock(); setPage('practice'); setMtab(tab); }
  React.useEffect(() => { if (page === 'practice') setMbBackTo(MB_TO_MENU); }, [page]);
  function mbPush(pg, back) { setSheet(null); closeUnlock(); setMbBackTo(back || MB_TO_MENU); setPage(pg); }
  function mbBack() {
    const b = mbBackTo || MB_TO_MENU;
    if (b.page) { setMbBackTo(b.parent || MB_TO_MENU); setPage(b.page); return; }
    mbShow(b.tab || 'menu');
  }
  const MB_TO_HELP = { page: 'help', label: 'Help & about', tab: 'menu' };
  const MB_TO_INSTR = { page: 'instructors', label: 'For instructors', tab: 'menu' };
  const MB_TO_HOME = { tab: 'home', label: 'Home' };

  // ---- the phone's own Back ------------------------------------------------
  // Each place is an entry of the browser's history (its state only: the
  // address stays as it is, S62). A place is `page` or `mtab`, with what stands
  // over it. Going up to the place one came from is a step back in the history,
  // so Back and the arrow on the screen never pile up.
  const mbOver = sheet || (unlockOpen ? 'unlock' : '');
  const mbHere = (page !== 'practice' ? 'p/' + page + (page === 'doc' ? docPath : '') : mtab) + (mbOver ? '+' + mbOver : '');
  // the places above this one, the nearest first
  const mbUps = () => {
    const out = [];
    if (mbOver) out.push(mbHere.slice(0, mbHere.indexOf('+')));
    if (page === 'practice') return out.concat(mtab === 'derive' ? ['sheet', 'home'] : mtab === 'sheet' ? ['home'] : []);
    if (page === 'progress') return out;
    let b = mbBackTo || MB_TO_MENU;
    if (b.page) { out.push('p/' + b.page); b = b.parent || MB_TO_MENU; }
    return out.concat(b.tab === 'sheet' ? ['sheet', 'home'] : [b.tab]);
  };
  const mbEntry = useRef(null);      // { key, prev, ups } of the entry the browser stands on
  const mbPopped = useRef(null);     // the place a step back is leading to
  const mbOwnBack = useRef(false);   // a step back made here, whose place is on the screen already
  const mbState = useRef(null);
  mbState.current = { isMobile, fileKey, custom, LIB, places: { key: mbHere, ups: mbUps(), page, mtab, doc: docPath, back: mbBackTo, ws: custom ? null : fileKey } };
  useEffect(() => {
    if (!isMobile) return;
    const here = mbState.current.places, H = window.history, from = mbEntry.current;
    const put = (how, prev) => {
      mbEntry.current = { key: here.key, prev, ups: here.ups };
      try { H[how](Object.assign({}, H.state, { mb: Object.assign({ prev }, here) }), ''); } catch (e) { /* too many entries, or not allowed here */ }
    };
    if (!from) { const was = H.state && H.state.mb; put('replaceState', was && was.key === here.key ? was.prev : null); return; }
    if (from.key === here.key) { mbPopped.current = null; put('replaceState', from.prev); return; }
    if (mbPopped.current === here.key) { mbPopped.current = null; return; }
    mbPopped.current = null;
    // what stood over a page gives its entry to the place it led to
    if (from.key.indexOf('+') !== -1 && from.prev !== here.key) { put('replaceState', from.prev); return; }
    if (from.prev === here.key) { mbOwnBack.current = true; mbEntry.current = { key: here.key, prev: null, ups: here.ups }; H.back(); return; }
    const up = from.ups.indexOf(here.key) !== -1;
    put(up ? 'replaceState' : 'pushState', up ? null : from.key);
    // eslint-disable-next-line
  }, [isMobile, mbHere, fileKey]);
  useEffect(() => {
    const onPop = (e) => {
      const to = e.state && e.state.mb, st = mbState.current;
      if (!to) return;
      mbEntry.current = { key: to.key, prev: to.prev, ups: to.ups || [] };
      if (mbOwnBack.current) { mbOwnBack.current = false; return; }
      if (!st.isMobile) return;
      mbPopped.current = to.key;
      setModal(null); closeUnlock(); setSettingsOpen(false);
      setSheet(to.key.indexOf('+') !== -1 && to.key.split('+')[1] !== 'unlock' ? to.key.split('+')[1] : null);
      if (to.key.split('+')[1] === 'unlock') setUnlockOpen(true);
      if (to.doc) setDocPath(to.doc);
      setMbBackTo(to.back || MB_TO_MENU); setMtab(to.mtab); setPage(to.page);
      if (to.ws && !st.custom && to.ws !== st.fileKey && st.LIB.some((l) => l.key === to.ws)) { setFileKey(to.ws); setSel({ gi: 0, pi: 0 }); }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line
  }, []);
  // a new place is announced by its heading, and a list comes back as it was
  // left, with the exercise one comes from in view
  const mbFirst = useRef(true);
  const mbLast = useRef(null);       // the exercise last on the screen
  React.useLayoutEffect(() => {
    if (!isMobile) return;
    const el = document.querySelector('.mb-scroll[data-keep]');
    if (el) {
      el.scrollTop = mbScrolls.current[el.getAttribute('data-keep')] || 0;
      const row = mbLast.current && el.querySelector('.mb-exrow[data-k="' + CSS.escape(mbLast.current) + '"]');
      if (row) { const r = row.getBoundingClientRect(), v = el.getBoundingClientRect(); if (r.top < v.top || r.bottom > v.bottom) el.scrollTop += r.top - v.top - (v.height - r.height) / 2; }
    }
    if (mbFirst.current) { mbFirst.current = false; return; }
    if (mbOver) return;
    const h = document.querySelector('.mb-h, .mb-push-title, .phone-stage .prob-title');
    if (h) { h.setAttribute('tabindex', '-1'); try { h.focus({ preventScroll: true }); } catch (e) { /* gone again */ } }
  }, [isMobile, page, mtab, docPath]);
  useEffect(() => {
    if (!isMobile || page !== 'practice' || mtab !== 'derive') return;
    const was = mbLast.current; mbLast.current = curKey;
    if (!was || was === curKey || document.activeElement !== document.body) return;
    const h = document.querySelector('.phone-stage .prob-title');   // Next exercise is gone, and the focus with it
    if (h) { h.setAttribute('tabindex', '-1'); try { h.focus({ preventScroll: true }); } catch (e) { /* gone again */ } }
  }, [isMobile, page, mtab, curKey]);
  // what a code unlocked is said until Home is left
  const wasHome = useRef(false);
  useEffect(() => { const on = mbHere === 'home'; if (wasHome.current && !on && !mbOver) setUnlockSays(''); if (!mbOver) wasHome.current = on; }, [mbHere]);
  const mbKeep = (k) => ({ 'data-keep': k, onScroll: (e) => { mbScrolls.current[k] = e.currentTarget.scrollTop; } });

  // ---- what is done, and what comes next -------------------------------------
  const mbFlat = (l) => l.set.groups.filter(isShownGroup).flatMap((g) => g.problems.map((p) => ({ g, p, key: l.key + '/' + g.id + '/' + p.id })));
  const mbTally = (l) => { const f = mbFlat(l); return { of: f.length, at: f.filter((x) => progress[x.key]).length }; };
  const mbBegun = (k) => { const w = !progress[k] && work[k]; return !!w && !!((w.meanings && Object.keys(w.meanings).length) || (w.lf && Object.keys(w.lf).length) || w.answer || w.steps); };
  // the exercise to go on with: the last one visited while it is unsolved, else
  // the next unsolved one after it
  function mbNext(l) {
    const flat = mbFlat(l), r = (Array.isArray(recents) ? recents : []).find((x) => x.ws === l.key);
    const i = r ? flat.findIndex((x) => x.g.id + '.' + x.p.id === r.ex) : -1;
    const open = (x) => !progress[x.key];
    const at = i >= 0 && open(flat[i]) ? i : flat.findIndex((x, j) => j > i && open(x));
    const k = at >= 0 ? at : flat.findIndex(open);
    if (k < 0) return null;
    return Object.assign({ n: k + 1, of: flat.length, visited: k === i, begun: i >= 0 || flat.some((x) => progress[x.key]), l }, flat[k]);
  }
  function mbContinue() {
    const seen = {};
    for (const r of (Array.isArray(recents) ? recents : [])) {
      if (seen[r.ws]) continue; seen[r.ws] = true;
      const l = LIB.find((x) => x.key === r.ws), t = l && mbNext(l);
      if (t) return t;
    }
    return null;
  }
  const mbOpen = (t) => openRecent({ ws: t.l.key, ex: t.g.id + '.' + t.p.id });
  function mbCollections() {
    // The sidebar's collections plus My classes — the switch sheet shows the
    // same data the desktop Worksheets section does.
    const cols = sidebarCollections().map((c) => ({ id: c.id, label: c.label, items: c.items, family: c.family || null }));
    if (isFullBuild && tier !== 'anon' && classes && classes.length) {
      classes.forEach((c) => {
        cols.push({ id: 'class:' + c.slug, label: c.title, items: classLib.filter((l) => l.classSlug === c.slug), klass: c });
      });
    }
    if (isFullBuild && tier === 'instructor' && ownVersions && ownVersions.length) {
      // S58: owned versions group in the library like classes do
      ownVersions.forEach((v) => {
        const items = ownedLib.filter((l) => l.ownSlug === v.slug);
        cols.push({ id: 'own:' + v.slug, label: v.title, items, own: v });
      });
    }
    return cols;
  }
  // the exercise's one line: back to its worksheet, and the reference panel
  function renderMobileDeriveHead() {
    const to = single ? 'Scratchpad' : custom ? customName : (lib ? lib.title : 'Home');
    const back = () => { if (single) { leaveCustom(); setMtab('home'); mbPush('scratch', MB_TO_INSTR); } else mbShow(hasContent ? 'sheet' : 'home'); };
    return (
      <div className="mb-dhead">
        <button type="button" className="mb-back" onClick={back} aria-label={'Back to ' + to} title={'Back to ' + to}>
          <span className="mb-back-ico" aria-hidden="true">{ico('chevron-left', 24)}</span>
          <span className="mb-back-to">{to}</span>
        </button>
        {custom && custom.test && <button type="button" className="mb-top-btn" onClick={() => openEditorSurface()}>{ico('edit-3', 19)}<span>Editor</span></button>}
        {hasContent && (
          <button type="button" className="mb-top-btn" aria-haspopup="dialog" onClick={() => setSheet('reference')} title="Lexicon, Rules, Notes">
            {ico('book-open', 19)}<span>Reference</span>
            {lexTodo > 0 && <span className="todo-dot" key={curKey}>{lexTodo}<span className="sr-only"> to write</span></span>}
          </button>
        )}
      </div>
    );
  }
  // One worksheet: what is done, one button to go on, and its exercises.
  function renderMobileSheet() {
    // S59: foot bar under the scroll -- mirrors the desktop drill-in column's
    // colx-foot rules EXACTLY: curated worksheet -> Code + QR & link rows; an
    // instructor's own hosted worksheet -> one Code & QR row; class worksheets
    // and /v builds -> no code rows. Reset all sits below (moved out of the
    // scroll so the order matches the desktop foot).
    const codeRows = (() => {
      if (!isFullBuild || !lib || custom) return null;
      const entry = composeCuratedForWorksheet(lib.key);
      if (entry) return (
        <React.Fragment>
          <button type="button" className="mb-row" title="Copy the unlock code. Entering it on any COMPOSE page adds this set to the worksheet list"
            onClick={() => { try { navigator.clipboard.writeText(entry.code).catch(() => {}); } catch (e) {} setMbFootCopied(true); setTimeout(() => setMbFootCopied(false), 1500); }}>
            <span className="mb-row-glyph" aria-hidden="true">{ico('hash', 18)}</span>
            <span className="mb-row-label">{mbFootCopied ? '✓ Code copied' : 'Code · '}{!mbFootCopied && <span className="mono">{entry.code}</span>}</span>
          </button>
          <button type="button" className="mb-row" title="QR code that unlocks this worksheet, to scan or project"
            onClick={() => setCodeEntry(entry)}>
            <span className="mb-row-glyph" aria-hidden="true">{ico('grid', 18)}</span>
            <span className="mb-row-label">QR &amp; link</span>
          </button>
        </React.Fragment>
      );
      const vid = shareVid;
      if (tier === 'instructor' && vid) return (
        <button type="button" className="mb-row" disabled={shareBusy} title="Unlock code + QR for this hosted worksheet"
          onClick={() => shareVersionById(vid)}>
          <span className="mb-row-glyph" aria-hidden="true">{ico('hash', 18)}</span>
          <span className="mb-row-label">{shareBusy ? '…' : 'Code & QR'}</span>
        </button>
      );
      return null;
    })();
    const waiting = pendingOpen && !LIB.some((l) => l.key === pendingOpen.key);
    const top = (
      <div className="mb-top">
        <button type="button" className="mb-back" onClick={() => mbShow('home')} aria-label="Back to Home">
          <span className="mb-back-ico" aria-hidden="true">{ico('chevron-left', 24)}</span><span className="mb-back-to">Home</span>
        </button>
      </div>
    );
    if (waiting) return <div className="mb-view">{top}<div className="mb-scroll">{libFetchRef.current[pendingOpen.key] === 'error'
      ? <div className="empty-note" role="alert">The worksheet did not arrive. Check your connection.<div><button type="button" className="btn-ghost" onClick={() => { delete libFetchRef.current[pendingOpen.key]; ensureLibKeys([pendingOpen.key]); setLibTries((n) => n + 1); }}>Try again</button></div></div>
      : <div className="empty-note" role="status">Opening the worksheet…</div>}</div></div>;
    if (!hasContent) return <div className="mb-view">{top}<div className="mb-scroll"><h1 className="mb-h sr-only">No worksheet</h1><div className="empty-note">No worksheet is open. Home lists them.</div></div></div>;
    const title = custom ? customName : lib.title, coll = custom ? (custom.test ? 'Test' : null) : collectionOf(lib);
    const next = custom ? null : mbNext(lib);
    let after = null;                  // the worksheet after this one, once all of this is solved
    if (!custom && !next) {
      const col = mbCollections().find((c) => c.items.some((l) => l.key === lib.key)), i = col ? col.items.findIndex((l) => l.key === lib.key) : -1;
      after = i >= 0 ? col.items[i + 1] || null : null;
    }
    let n = 0;
    return (
      <div className="mb-view mb-sheet">
        {top}
        <div className="mb-scroll" key={fileKey} {...mbKeep('sheet:' + fileKey)}>
          <div className="mb-sheet-head">
            {coll && coll !== title && coll !== BUILD.label && coll !== 'COMPOSE' && <div className="mb-over">{coll}</div>}
            <h1 className="mb-h mb-sheet-title">{title}</h1>
            <div className="mb-sheet-prog">
              <MbBar at={doneCount} of={probCount} />
              <span>{doneCount === 0 ? probCount + (probCount === 1 ? ' exercise' : ' exercises') : doneCount === probCount ? 'All ' + probCount + ' solved' : doneCount + ' of ' + probCount + ' solved'}</span>
            </div>
            <div className="mb-sheet-acts">
              {next && <button type="button" className="btn btn-primary mb-go" onClick={() => mbOpen(next)}>{next.begun ? 'Continue with exercise ' + next.n : 'Start with exercise 1'}</button>}
              {after && <button type="button" className="btn btn-primary mb-go" onClick={() => openWorksheetKey(after.key)}>Next worksheet: {after.title}</button>}
              {hasReading && !custom && <button type="button" className="btn-ghost mb-go" onClick={() => mbPush('notes', { tab: 'sheet', label: 'Worksheet' })}>{icoL('book-open')}Read the notes</button>}
            </div>
          </div>
          {custom && custom.test && testRows()}
          {groups.map((g, gi) => (
            <section className="mb-exs" key={g.id} aria-label={g.title || undefined}>
              {g.title && !single && (!canFold ? <h2 className={'mb-exs-title' + bookTint}>{g.title}</h2> : (
                <h2 className="mb-fold-h">
                  <button type="button" className={'mb-fold' + bookTint} aria-expanded={!groupFolded(g)} onClick={() => setFold(groupFold(g), !groupFolded(g))}>
                    <span className="mb-group-main"><span className="mb-fold-name">{g.title}</span><span className="mb-wsrow-note">{(() => { const d = g.problems.filter((p) => progress[keyOf(g, p)]).length; return g.problems.length + (g.problems.length === 1 ? ' exercise' : ' exercises') + (d ? ' · ' + (d === g.problems.length ? 'all solved' : d + ' solved') : ''); })()}</span></span>
                    <span className="mb-caret" aria-hidden="true">{ico('chevron-down', 20)}</span>
                  </button>
                </h2>
              ))}
              {groupFolded(g) ? void (n += g.problems.length) : <div className="mb-card">
                {g.problems.map((p, pi) => {
                  const k = keyOf(g, p), done = !!progress[k], nc = done && noComposeKeys[k], begun = !done && mbBegun(k), here = next && next.key === k;
                  n += 1;
                  return (
                    <button type="button" key={p.id} data-k={k} className={'mb-exrow' + (done ? ' done' : '') + (nc ? ' nc' : '') + (begun ? ' begun' : '') + (here ? ' here' : '')}
                      onClick={() => { setSel({ gi, pi }); mbShow('derive'); }}>
                      <span className="mb-exnum" aria-hidden="true">{done ? (nc ? '✕' : '✓') : n}</span>
                      <span className="sr-only">Exercise {n}: </span>
                      <span className="mb-exrow-main">
                        <span className="gloss lx">{navLabel(g, p)}</span>
                        {begun ? (readingTally(p, k, true) || <span className="mb-exnote">Started</span>) : null}
                      </span>
                      {done && <span className="sr-only">{nc ? ', does not compose, done' : ', solved'}</span>}
                      <span className="mb-caret" aria-hidden="true">{ico('chevron-right', 18)}</span>
                    </button>
                  );
                })}
              </div>}
            </section>
          ))}
          {!custom && (
            <section className="mb-exs mb-sheet-more" aria-label="This worksheet">
              <h2 className="mb-exs-title">This worksheet</h2>
              <div className="mb-card">
                {codeRows}
                <button type="button" className="mb-row" onClick={resetAllProgress}>
                  <span className="mb-row-glyph" aria-hidden="true">{ico('rotate-ccw', 18)}</span>
                  <span className="mb-row-label">Reset all derivations</span>
                </button>
              </div>
            </section>
          )}
        </div>
      </div>
    );
  }
  function renderMobileReference() {
    const tab = (refTab === 'notes' && !hasReading) ? 'lexicon' : (refTab === 'rules' || refTab === 'notes' ? refTab : 'lexicon');
    return (
      <div className="mb-view mb-ref">
        <div className="mb-ref-tabs" role="tablist" aria-label="Reference tabs">
          <button type="button" role="tab" id="mb-ref-tab-lexicon" aria-selected={tab === 'lexicon'} aria-controls="mb-ref-panel"
            className={'mb-ref-tab' + (tab === 'lexicon' ? ' on' : '')} onClick={() => setRefTab('lexicon')}>
            Lexicon {lexCount}</button>
          <button type="button" role="tab" id="mb-ref-tab-rules" aria-selected={tab === 'rules'} aria-controls="mb-ref-panel"
            className={'mb-ref-tab' + (tab === 'rules' ? ' on' : '')} onClick={() => setRefTab('rules')}>Rules</button>
          {hasReading && <button type="button" role="tab" id="mb-ref-tab-notes" aria-selected={tab === 'notes'} aria-controls="mb-ref-panel"
            className={'mb-ref-tab' + (tab === 'notes' ? ' on' : '')} onClick={() => setRefTab('notes')}>Notes</button>}
        </div>
        <div className="mb-ref-body" role="tabpanel" id="mb-ref-panel" tabIndex={0} aria-labelledby={'mb-ref-tab-' + tab}>
          {tab === 'rules' ? (
            <div className="rp-rules">
              <div className="rp-rules-intro">{asTeacher
                ? <React.Fragment>Choose which rules and type-shifts are active for <b>{custom ? customName : (lib && lib.title)}</b>.</React.Fragment>
                : 'Rules available in this exercise. Instructors can switch these on or off in the editor.'}</div>
              <RulesContent allowed={allowed} setAllowed={setAllowed} toggleRule={toggleRule} toggleShift={toggleShift} readOnly={!asTeacher} set={set} />
              {asTeacher && <div className="rp-rules-foot"><button type="button" className="btn-ghost" onClick={() => setAllowedMap((m) => { const n = { ...m }; delete n[allowKey]; return n; })}>Reset to defaults</button></div>}
            </div>
          ) : tab === 'notes' && hasReading && window.ReaderPanel
            ? (() => { const RP = window.ReaderPanel; return <RP key={readerKey} set={readingSet} section={problem && problem.section} embedded />; })()
            : renderLexiconScroll()}
        </div>
      </div>
    );
  }
  function mbRow(key, glyph, label, note, onActivate, opts) {
    const o = opts || {};
    if (o.href) {
      return (
        <a className="mb-row" key={key} href={o.href}>
          <span className="mb-row-glyph" aria-hidden="true">{glyph}</span>
          <span className="mb-row-label">{label}</span>
          {note != null && <span className="mb-row-note">{note}</span>}
          <span className="mb-caret" aria-hidden="true">{ico('chevron-right', 18)}</span>
        </a>
      );
    }
    return (
      <button type="button" className="mb-row" key={key} onClick={onActivate} disabled={o.disabled || undefined}>
        <span className="mb-row-glyph" aria-hidden="true">{glyph}</span>
        <span className="mb-row-label">{label}</span>
        {note != null && <span className="mb-row-note">{note}</span>}
        <span className="mb-caret" aria-hidden="true">{ico('chevron-right', 18)}</span>
      </button>
    );
  }
  // a worksheet on Home: how much of it is solved, and its name
  function mbWsRow(l, over, found) {
    const t = mbTally(l), book = found ? composeBookOf(l.key) : null;
    return (
      <button type="button" key={l.key} className="mb-wsrow" onClick={() => openWorksheetKey(l.key)}>
        <MbRing at={t.at} of={t.of} />
        <span className="mb-wsrow-main">
          {(book || over) && <span className="mb-over">{book && <BookTag book={book} />}{over}</span>}
          <span className="mb-wsrow-title">{l.title}</span>
          <span className="mb-wsrow-note">{t.at === 0 ? t.of + (t.of === 1 ? ' exercise' : ' exercises') : t.at === t.of ? 'All ' + t.of + ' solved' : t.at + ' of ' + t.of + ' solved'}</span>
        </span>
        <span className="mb-caret" aria-hidden="true">{ico('chevron-right', 18)}</span>
      </button>
    );
  }
  // S100, S135: the Menu holds the account, For instructors (an instructor's),
  // Help & about and Settings. Worksheets and Resume are on Home, and Progress
  // is a tab.
  function renderMobileMenu() {
    const id = accountIdent();
    return (
      <div className="mb-view mb-menu">
        <div className="mb-scroll">
          <h1 className="mb-h mb-page-h">Menu</h1>
          {isFullBuild && (
            <button type="button" className="mb-acct"
              onClick={() => { if (id.anon) { setSigninMode('login'); mbPush('signin'); } else mbPush('account'); }}>
              <span className={'mb-acct-av' + (id.anon ? ' anon' : '')} aria-hidden="true">{id.anon ? ico('user', 18) : id.initial}</span>
              <span className="mb-acct-main">
                <span className="mb-acct-name">{id.main}</span>
                <span className="mb-acct-sub">{id.sub}</span>
              </span>
              <span className="mb-caret" aria-hidden="true">{ico('chevron-right', 18)}</span>
            </button>
          )}
          <div className="mb-card mb-inset">
            {showInstr && mbRow('instr', ico('briefcase', 18), 'For instructors', null, () => mbPush('instructors'))}
            {seesFeedback && mbRow('received', ico('inbox', 18), 'Feedback received', newNote, () => mbPush('received'))}
            {isFullBuild && mbRow('help', ico('help-circle', 18), 'Help & about', null, () => mbPush('help'))}
            {mbRow('settings', ico('settings', 18), 'Settings', null, () => setSheet('settings'))}
            {canSendFeedback && mbRow('feedback', ico('message-square', 18), 'Feedback and requests', null, () => openFeedback())}
          </div>
          <div className="mb-stamp">{BUILD.label || 'COMPOSE'}{BUILD.version ? ' · v' + BUILD.version : ''}{BUILD.date ? ' · ' + BUILD.date : ''}</div>
        </div>
      </div>
    );
  }
  function renderMbHelp() {
    return (
      <div className="mb-page">
        <div className="mb-card mb-inset">
          {HELP_PAGES.map((d) => mbRow('doc' + d.path, d.glyph, d.title, null, () => { setMbBackTo(MB_TO_HELP); openDoc(d.path); }))}
          {canSendFeedback && mbRow('feedback', ico('message-square', 18), 'Send feedback', null, () => openFeedback())}
        </div>
      </div>
    );
  }
  function renderMbInstructors() {
    return (
      <div className="mb-page">
        <h2 className="mb-shelf-name">Author</h2>
        <div className="mb-card">
          {mbRow('editor', ico('edit-3', 18), 'Worksheet editor', null, () => openEditorSurface())}
          {mbRow('scratch', ico('edit', 18), 'Scratchpad', null, () => mbPush('scratch', MB_TO_INSTR))}
          {mbRow('notes', ico('align-left', 18), 'Reading editor', null, () => setModal('reading'))}
          {mbRow('import', ico('upload', 18), 'Import worksheet…', null, () => { setLoadErr(null); if (fileInput.current) fileInput.current.click(); })}
        </div>
        {isFullBuild && tier === 'instructor' && (
          <React.Fragment>
            <h2 className="mb-shelf-name">Classes</h2>
            <div className="mb-card">
              {mbRow('assign', ico('users', 18), 'Assign & share', null, () => mbPush('assign', MB_TO_INSTR))}
              {mbRow('dash', ico('globe', 18), 'My versions', null, () => mbPush('dash', MB_TO_INSTR))}
            </div>
          </React.Fragment>
        )}
        {isFullBuild && GUIDE_PAGE && (
          <React.Fragment>
            <h2 className="mb-shelf-name">Guide</h2>
            <div className="mb-card">{mbRow('guide', GUIDE_PAGE.glyph, GUIDE_PAGE.title, null, () => { setMbBackTo(MB_TO_INSTR); openDoc(GUIDE_PAGE.path); })}</div>
          </React.Fragment>
        )}
      </div>
    );
  }
  function renderMbAccount() {
    if (tier === 'anon') {
      return (
        <div className="mb-page mb-account">
          <div className="mb-account-note">Everything works without an account. An account keeps your classes and progress on every device.</div>
          <button type="button" className="btn btn-primary mb-signin-btn" onClick={() => { setSigninMode('login'); mbPush('signin'); }}>Sign in or create an account</button>
        </div>
      );
    }
    return (
      <div className="mb-page mb-account">
        <div className="mb-id">
          <span className="mb-id-avatar" aria-hidden="true">{accountIdent().initial}</span>
          <span className="mb-id-main">
            <span className="mb-id-email">{(auth.record && auth.record.email) || 'Signed in'}</span>
            <span className="mb-id-tier">{tier === 'instructor' ? 'Instructor' : 'Student'}</span>
          </span>
          <button type="button" className="mb-signout" onClick={() => { setAuth(null); mbShow('menu'); }}>Sign out</button>
        </div>
        <div className="mb-acct-rows">
          {mbRow('password', ico('key', 18), 'Change password', null, () => openAcct('password'))}
          {mbRow('delete-account', ico('trash-2', 18), 'Delete account', null, () => openAcct('delete'))}
        </div>
      </div>
    );
  }
  function mbPageTitle() {
    if (page === 'doc') return (DOC_PAGES.find((d) => d.path === docPath) || {}).title || 'Help';
    return MB_TITLES[page] || '';
  }
  // the exercise has the whole screen: no tabs under it
  const mbTabs = isMobile && !(page === 'practice' && mtab === 'derive');
  function renderMobileMain() {
    if (page === 'progress') return <div className="mb-view mb-push"><div className="mb-push-body mb-tab-page">{renderPageView()}</div></div>;
    if (page !== 'practice') {
      return (
        <div className="mb-view mb-push">
          <div className="mb-top">
            <button type="button" className="mb-back" onClick={mbBack} aria-label={'Back to ' + ((mbBackTo && mbBackTo.label) || 'Menu')}>
              <span className="mb-back-ico" aria-hidden="true">{ico('chevron-left', 24)}</span><span className="mb-back-to">{(mbBackTo && mbBackTo.label) || 'Menu'}</span>
            </button>
            {/* S221: these pages have a main heading of their own under it */}
            <span className="mb-push-title" {...(['dash', 'assign', 'received'].includes(page) || (page === 'doc' && /<h1/.test((docCache.current[docPath] || {}).html || '')) ? {} : { role: 'heading', 'aria-level': 1 })}>{mbPageTitle()}</span>
          </div>
          <div className="mb-push-body">{renderPageView()}</div>
        </div>
      );
    }
    if (mtab === 'derive') return <div className="mb-derive">{renderMobileDeriveHead()}{renderCenter()}</div>;
    if (mtab === 'sheet') return renderMobileSheet();
    if (mtab === 'menu') return renderMobileMenu();
    return renderMobileHome();
  }
  function renderMobileFoot() {
    const at = page === 'progress' ? 'progress' : page !== 'practice' ? ((mbBackTo && mbBackTo.tab) === 'menu' ? 'menu' : 'home') : mtab === 'menu' ? 'menu' : 'home';
    const tabs = [
      { id: 'home', glyph: ico('home', 21), label: 'Home', go: () => mbShow('home') },
      { id: 'progress', glyph: ico('check-circle', 21), label: 'Progress', go: () => mbPush('progress', MB_TO_HOME) },
      { id: 'menu', glyph: ico('more-horizontal', 21), label: 'Menu', go: () => mbShow('menu') },
    ];
    return (
      <div className="mb-foot">
        <nav className="mb-tabbar" aria-label="Main">
          {tabs.map((tb) => (
            <button key={tb.id} type="button" aria-current={at === tb.id ? 'page' : undefined} title={tb.label}
              className={'mb-tab' + (at === tb.id ? ' on' : '')} onClick={tb.go}>
              <span className="mb-tab-glyph" aria-hidden="true">{tb.glyph}</span>
              <span className="mb-tab-label">{tb.label}</span>
            </button>
          ))}
        </nav>
      </div>
    );
  }
  const MB_FAMS = {}; Object.keys(COMPOSE_BOOKS).forEach((k) => { MB_FAMS[k] = COMPOSE_BOOKS[k].name; });
  // Home: the way back into what was being done, the way in for a code, and
  // every worksheet under its class, book or chapter. One group is open at a
  // time; with few worksheets they are all in view.
  function renderMobileHome() {
    const q = mbQuery.trim().toLowerCase();
    const results = q ? searchWorksheets(q) : null, found = results ? results.mine.length + results.library.length : 0;
    const cols = mbCollections(), total = cols.reduce((a, c) => a + c.items.length, 0);
    const all = total <= 8;
    const activeCol = cols.find((c) => c.items.some((l) => !custom && l.key === fileKey));
    const openId = openColl != null ? openColl : (activeCol ? activeCol.id : (cols[0] && cols[0].id));
    const cont = mbContinue();
    // the first visit, with nothing on the list but the demo
    const start = !cont && grandSolved === 0 && total === 1 ? LIB[0] : null;
    const name = (ASSIGNMENT && ASSIGNMENT.title) || 'COMPOSE';
    const extras = (c) => c.klass
      ? <button type="button" className="mb-row mb-leave-row" onClick={() => leaveClass(c.klass)}><span className="mb-row-glyph" aria-hidden="true">{ico('x', 18)}</span><span className="mb-row-label">Leave this class…</span></button>
      : c.own ? (
        <React.Fragment>
          {mbRow('q:' + c.id, ico('hash', 18), 'Code & QR', null, () => shareVersionById(c.own.id))}
          {mbRow('e:' + c.id, ico('edit-3', 18), 'Edit in the worksheet editor', null, () => openHostedEditor(c.own))}
        </React.Fragment>
      ) : null;
    const group = (c) => {
      // the only group there is, named as the page is
      if (cols.length === 1 && c.id === '__loose' && c.items.length > 1) return <div className="mb-card" key={c.id}>{c.items.map((l) => mbWsRow(l))}</div>;
      // a group of one is its worksheet, unless there is something to do with the group
      if (c.items.length === 1 && !c.klass && !c.own) return <div className="mb-card" key={c.id}>{mbWsRow(c.items[0], c.label === c.items[0].title || c.id === '__loose' ? null : c.label)}</div>;
      const on = all || openId === c.id;
      const t = c.items.reduce((a, l) => { const x = mbTally(l); return { at: a.at + x.at, of: a.of + x.of }; }, { at: 0, of: 0 });
      const says = c.items.length === 0 ? 'No worksheets yet' : c.items.length + ' worksheets' + (t.at ? ' · ' + (t.at === t.of ? 'all solved' : t.at + ' of ' + t.of + ' solved') : '');
      const col = composeColourClass((c.klass || c.own || {}).colour);
      const label = <React.Fragment>{col && <span className="bk-spine" aria-hidden="true" />}<span className="mb-group-main"><span className="mb-group-name">{c.label}</span><span className="mb-wsrow-note">{says}</span></span></React.Fragment>;
      return (
        <div className={'mb-card mb-group' + (on ? ' open' : '') + (col ? ' ' + col : '')} key={c.id}>
          <h3 className={'mb-group-h' + (col ? ' bk-tint' : '')}>{all
            ? <span className="mb-group-head">{label}</span>
            : <button type="button" className="mb-group-head" aria-expanded={on} onClick={() => setOpenColl(on ? '' : c.id)}>{label}<span className="mb-caret" aria-hidden="true">{ico('chevron-down', 20)}</span></button>}</h3>
          {on && c.items.map((l) => mbWsRow(l))}
          {on && extras(c)}
        </div>
      );
    };
    const shelves = [];
    cols.forEach((c) => {
      const f = c.family || (c.klass ? 'class' : c.id === 'papers' ? c.id : '');
      const last = shelves[shelves.length - 1];
      if (last && last.f === f) last.cols.push(c); else shelves.push({ f, cols: [c] });
    });
    // S215: a textbook folds, as it does in the sidebar. The one in hand is open to begin
    // with, and so are all where the list is short or there is no other.
    const books = shelves.filter((s) => MB_FAMS[s.f]).length;
    const bookShelf = (s) => {
      const id = 'bk:' + s.f, shut = isFolded(id, !(all || books === 1 || (activeCol && (activeCol.family || activeCol.id) === s.f)));
      const t = s.cols.reduce((a, c) => { c.items.forEach((l) => { const x = mbTally(l); a.n += 1; a.at += x.at; a.of += x.of; }); return a; }, { n: 0, at: 0, of: 0 });
      return (
        <section className={'mb-shelf bk-' + s.f} key={s.f} aria-label={MB_FAMS[s.f]}>
          <h2 className="mb-fold-h">
            <button type="button" className="mb-fold bk-tint" aria-expanded={!shut} onClick={() => setFold(id, !shut)}>
              <span className="bk-spine" aria-hidden="true" />
              <span className="mb-group-main"><span className="mb-fold-name">{MB_FAMS[s.f]}</span><span className="mb-wsrow-note">{t.n + (t.n === 1 ? ' worksheet' : ' worksheets') + (t.at ? ' · ' + (t.at === t.of ? 'all solved' : t.at + ' of ' + t.of + ' solved') : '')}</span></span>
              <span className="mb-caret" aria-hidden="true">{ico('chevron-down', 20)}</span>
            </button>
          </h2>
          {!shut && (s.f === 'papers' ? <div className="mb-card">{s.cols[0].items.map((l) => mbWsRow(l))}</div> : s.cols.map(group))}
        </section>
      );
    };
    return (
      <div className="mb-view mb-home">
        <div className="mb-scroll" {...mbKeep('home')}>
          <header className="mb-home-top">
            <h1 className={['mb-h mb-home-name', isStudentBuild && ASSIGNMENT ? composeColourClass(ASSIGNMENT.colour) : ''].filter(Boolean).join(' ')}>{name}</h1>
            {isFullBuild && tier === 'anon' && <button type="button" className="mb-top-btn" onClick={() => { setSigninMode('login'); mbPush('signin', MB_TO_HOME); }}>{ico('user', 18)}<span>Sign in</span></button>}
          </header>
          {!cont && grandSolved === 0 && <p className="mb-home-says">Each exercise is a sentence with its tree. Work out what every node means, from the words up to the sentence.{ASSIGNMENT ? ' Your work is kept in this browser, so come back on this device to go on with it.' : ''}</p>}
          {unlockSays && <div className="mb-said">{ico('unlock', 17)}<span>{unlockSays}</span></div>}
          {cont && (
            <button type="button" className="mb-cont" onClick={() => mbOpen(cont)}>
              <span className="mb-cont-main">
                <span className="mb-over">{cont.visited ? 'Continue' : 'Next exercise'}</span>
                <span className="mb-cont-ex lx">{navLabel(cont.g, cont.p)}</span>
                <span className="mb-wsrow-note">{cont.l.title} · exercise {cont.n} of {cont.of}</span>
              </span>
              <span className="mb-cont-go" aria-hidden="true">{ico('chevron-right', 24)}</span>
            </button>
          )}
          {start && (
            <button type="button" className="mb-cont" onClick={() => openWorksheetKey(start.key)}>
              <span className="mb-cont-main">
                <span className="mb-over">Start here</span>
                <span className="mb-cont-ex">{start.title}</span>
                <span className="mb-wsrow-note">{mbTally(start).of} exercises</span>
              </span>
              <span className="mb-cont-go" aria-hidden="true">{ico('chevron-right', 24)}</span>
            </button>
          )}
          {isFullBuild && <button type="button" className="btn-ghost mb-unlock-btn" onClick={() => { setSheet(null); setUnlockOpen(true); }}>{ico('unlock', 17)}<span>Unlock with a code</span></button>}
          {(total > 8 || libraryIndex.length > 0) && (
            <div className="mb-search">
              <span className="mb-search-glyph" aria-hidden="true">{ico('search', 17)}</span>
              <input type="search" value={mbQuery} onChange={(e) => setMbQuery(e.target.value)} aria-label="Search worksheets" placeholder={libraryIndex.length > 0 ? 'Search worksheets and the library' : 'Search worksheets'} />
            </div>
          )}
          {results ? (
            <section className="mb-shelf" aria-label="Search results">
              <h2 className="mb-shelf-name" role="status">{found === 0 ? 'Nothing matches “' + mbQuery.trim() + '”' : found + (found === 1 ? ' worksheet' : ' worksheets')}</h2>
              {results.mine.length > 0 && <div className="mb-card">{results.mine.map((l) => mbWsRow(l, collectionOf(l) === l.title ? null : collectionOf(l), true))}</div>}
              {/* S138: the library's, which anyone may open; one opened is on Home from then on */}
              {results.library.length > 0 && (
                <React.Fragment>
                  <h2 className="mb-shelf-name">{results.mine.length > 0 ? 'In the library' : 'From the library'}</h2>
                  <p className="mb-page-says mb-lib-says">Open to everyone. Opening one adds it to your worksheets.</p>
                  <div className="mb-card">{results.library.map((w) => (
                    <button type="button" key={'lib:' + w.key} className="mb-wsrow" onClick={() => applyCuratedEntry(w.entry)}>
                      <span className="mb-wsrow-main">
                        <span className="mb-over"><BookTag book={w.book} />{w.chapter}</span>
                        <span className="mb-wsrow-title">{w.title}</span>
                        <span className="mb-wsrow-note">{w.n + (w.n === 1 ? ' exercise' : ' exercises')}</span>
                      </span>
                      <span className="mb-caret" aria-hidden="true">{ico('chevron-right', 18)}</span>
                    </button>
                  ))}</div>
                </React.Fragment>
              )}
            </section>
          ) : (
            <React.Fragment>
              {!start && shelves.map((s, i) => MB_FAMS[s.f] ? bookShelf(s) : (
                <section className="mb-shelf" key={s.f + i}>
                  <h2 className="mb-shelf-name">{s.f === 'class' ? (s.cols.length > 1 ? 'Your classes' : 'Your class') : i === 0 ? 'Worksheets' : 'More worksheets'}</h2>
                  {s.cols.map(group)}
                </section>
              ))}
              {!start && shelves.some((s) => MB_FAMS[s.f]) && <p className="mb-page-says mb-unofficial">{COMPOSE_UNOFFICIAL}</p>}
              {LIB.length === 0 && <div className="empty-note">No worksheets yet. Open a file, or unlock some with a code.</div>}
              {isFullBuild && tier === 'instructor' && (
                <section className="mb-shelf" aria-label="Full library">
                  <h2 className="mb-shelf-name">Full library</h2>
                  <div className="mb-card">
                    {Object.keys(COMPOSE_BOOKS).map((fk) => {
                      const label = COMPOSE_BOOKS[fk].name;
                      const fe = composeCuratedByKey(fk);
                      if (!fe) return null;
                      return (
                        <div className={'mb-row-split bk-row bk-' + fk} key={'lib:' + fk}>
                          {mbRow('lib:' + fk, ico('book', 18), label, null, () => { if (fe) applyCuratedEntry(fe); })}
                          {fe && <button type="button" className="mb-row-side" title={'Unlock code for the whole ' + label + ' collection: code and QR'}
                            aria-label={'Unlock code for ' + label} onClick={() => setCodeEntry(fe)}>{ico('hash', 15)}</button>}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
              <section className="mb-shelf" aria-label="Other ways in">
                <div className="mb-card">
                  {mbRow('file', ico('folder', 18), 'Open a file…', null, () => { setLoadErr(null); if (fileInput.current) fileInput.current.click(); })}
                  {isFullBuild && unlockedEntries.length > 0 && mbRow('codes', ico('unlock', 18), 'Codes you have used', unlockedEntries.length, () => mbPush('codes', MB_TO_HOME))}
                  {isFullBuild && mbRow('help', ico('help-circle', 18), 'How it works', null, () => { setMbBackTo(MB_TO_HOME); openDoc('/help/'); })}
                </div>
              </section>
            </React.Fragment>
          )}
        </div>
      </div>
    );
  }
  // what was unlocked with a library code, each to take off the list again
  function renderMbCodes() {
    return (
      <div className="mb-page">
        <p className="mb-page-says">Taking a set off removes its worksheets from Home. Your work on them is kept, and the code unlocks them again.</p>
        <div className="mb-card mb-inset">
          {unlockedEntries.map((e) => (
            <div className="mb-row-split" key={e.key}>
              <span className="mb-row"><span className="mb-row-glyph" aria-hidden="true">{ico('unlock', 18)}</span><span className="mb-row-label">{e.title}</span><span className="mb-row-note mono">{e.code}</span></span>
              <button type="button" className="mb-row-side" aria-label={'Take ' + e.title + ' off the list'} onClick={() => removeUnlocked(e.key)}>{ico('x', 17)}</button>
            </div>
          ))}
          {unlockedEntries.length === 0 && <div className="empty-note">None are left on the list.</div>}
        </div>
      </div>
    );
  }
  return (
    <div className={'app' + (isMobile ? ' is-mobile' : '') + (isTablet ? ' is-tablet' : '')}
      onDragOver={!hasContent ? (e) => { e.preventDefault(); } : undefined}
      onDrop={!hasContent ? (e) => { e.preventDefault(); importFiles(e.dataTransfer.files); } : undefined}>
      <input ref={fileInput} type="file" accept=".json,.compose.json,.compose-bundle.json,.txt,.lbd,.lc,application/json,text/plain" multiple style={{ display: 'none' }}
        onChange={(e) => { importFiles(e.target.files); e.target.value = ''; }} />
      <input ref={progressFileInput} type="file" accept=".json,application/json" style={{ display: 'none' }}
        onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) composeImportProgress(f); }} />
      {!isMobile && <a className="skip-link" href="#main">Skip to content</a>}
      {!isMobile && page === 'practice' && <a className="skip-link" href="#main" onClick={(e) => { if (focusTree()) e.preventDefault(); }}>Skip to the derivation</a>}

      {isTablet && renderTabletBar()}

      <div className={'app-main' + (isMobile ? ' app-main-mobile' : '') + (isTablet ? ' app-main-tablet' : '')}>
        {!isMobile && !isTablet && renderSidebar()}
        {!isMobile && !isTablet && page === 'practice' && hasContent && exOpen && renderExColumn(true)}

        <main id="main" className="col-center">
          {isMobile
            ? renderMobileMain()
            : isTablet
              ? (page === 'practice' ? renderCenter() : renderPageView())
              : (page === 'practice'
                ? <React.Fragment>{renderPracticeHead()}{renderCenter()}</React.Fragment>
                : renderPageView())}
        </main>

        {!isMobile && !isTablet && page === 'practice' && (panelOpen ? (() => {
          // Notes tab only exists when the worksheet carries a reading;
          // fall back to Lexicon if the current worksheet has none.
          const panelTab = (refTab === 'notes' && !hasReading) ? 'lexicon' : refTab;
          return (
          <aside className="col col-right rp-panel" aria-label="Reference panel">
            {/* S61: the collapse button is a SIBLING of the tablist — a
                role=tablist may only own tabs (axe aria-required-children) */}
            <div className="rp-tabs-row">
              <div className="rp-tabs" role="tablist" aria-label="Reference panel tabs">
                <button type="button" role="tab" id="rp-tab-lexicon" aria-selected={panelTab === 'lexicon'} aria-controls="rp-tabpanel"
                  className={'rp-tab' + (panelTab === 'lexicon' ? ' on' : '')} onClick={() => openPanelTab('lexicon')}>
                  Lexicon {lexCount}</button>
                <button type="button" role="tab" id="rp-tab-rules" aria-selected={panelTab === 'rules'} aria-controls="rp-tabpanel"
                  className={'rp-tab' + (panelTab === 'rules' ? ' on' : '')} onClick={() => openPanelTab('rules')}>Rules</button>
                {hasReading && <button type="button" role="tab" id="rp-tab-notes" aria-selected={panelTab === 'notes'} aria-controls="rp-tabpanel"
                  className={'rp-tab' + (panelTab === 'notes' ? ' on' : '')} onClick={() => openPanelTab('notes')}>Notes</button>}
              </div>
              <button type="button" className="rp-close" title="Collapse panel" aria-label="Collapse the reference panel" onClick={() => touchPanel(false)}>›</button>
            </div>
            <div className="rp-body" role="tabpanel" id="rp-tabpanel" aria-labelledby={'rp-tab-' + panelTab}>
              {panelTab === 'rules' ? (
                <div className="rp-rules">
                  <div className="rp-rules-intro">{asTeacher
                    ? <React.Fragment>Choose which rules and type-shifts are active for <b>{custom ? customName : (lib && lib.title)}</b>.</React.Fragment>
                    : 'Rules available in this exercise. Instructors can switch these on or off in the editor.'}</div>
                  <RulesContent allowed={allowed} setAllowed={setAllowed} toggleRule={toggleRule} toggleShift={toggleShift} readOnly={!asTeacher} set={set} />
                  {asTeacher && <div className="rp-rules-foot"><button type="button" className="btn-ghost" onClick={() => setAllowedMap((m) => { const n = { ...m }; delete n[allowKey]; return n; })}>Reset to defaults</button></div>}
                </div>
              ) : panelTab === 'notes' && hasReading && window.ReaderPanel
                ? (() => { const RP = window.ReaderPanel; return <RP key={readerKey} set={readingSet} section={problem && problem.section} embedded />; })()
                : renderLexiconScroll()}
            </div>
          </aside>
          );
        })() : (
          <button type="button" className="rp-reopen" title="Open the reference panel"
            aria-label="Open the reference panel (Lexicon, Rules, Notes)"
            onClick={() => touchPanel(true)}>‹ Lexicon · Rules · Notes{lexTodo > 0 && <span className="todo-pill" key={curKey}>{lexTodo} to write</span>}</button>
        ))}

      </div>

      {mbTabs && renderMobileFoot()}

      {isMobile && sheet === 'reference' && hasContent && (
        <Sheet title="Reference" side="bottom" className="mb-ref-sheet" onClose={() => setSheet(null)}>{renderMobileReference()}</Sheet>
      )}

      {isTablet && renderTabletDrawers()}

      <div className="said" role="status">{said && <span>{said.text}</span>}</div>

      {(isMobile || isTablet) && sheet === 'settings' && (
        <Sheet title="Settings" side="bottom" className="sheet-list mb-settings-sheet" onClose={() => setSheet(null)}>
          <div className="settings-pop settings-in-sheet" role="group" aria-label="Settings">{renderSettingsBody()}</div>
        </Sheet>
      )}

      {ctxMenu && !isMobile && (
        <div className="ctx-overlay" onMouseDown={() => setCtxMenu(null)}
          onContextMenu={(e) => { e.preventDefault(); setCtxMenu(null); }}>
          <div className="ctx-menu" role="menu" style={{ left: ctxMenu.x, top: ctxMenu.y }}
            onMouseDown={(e) => e.stopPropagation()}>
            {ctxMenu.items.map((it, i) => (
              <button type="button" key={i} className="ctx-item" role="menuitem"
                onClick={() => { setCtxMenu(null); it.act(); }}>
                <span className="ctx-ico" aria-hidden="true">{it.glyph}</span>{it.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {modal === 'files' && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
        <div className="modal" onClick={(e) => e.stopPropagation()}
          onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('modal-drop-over'); }}
          onDragLeave={(e) => { if (e.target === e.currentTarget) e.currentTarget.classList.remove('modal-drop-over'); }}
          onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove('modal-drop-over'); importFiles(e.dataTransfer.files); }}>
            <h3>Worksheets</h3>
            <div className="sub">Choose a worksheet to open.</div>
            <div className="list">
              {(() => {
                const CHAPTERS = window.LCData.CHAPTERS || [];
                const userItems = LIB.filter(l => l.user);
                return (<>
                  {/* built-ins that belong to no chapter grouping (e.g. the
                      injected Getting Started demo on the bare root — S23:
                      previously invisible in its own picker) */}
                  {LIB.filter(l => !l.user && !l.classSlug && !CHAPTERS.some(ch => l.key === ch.prefix || l.key.startsWith(ch.prefix + '.') || l.key.startsWith(ch.prefix + '-'))).map(l => {
                    const counts = l.set.groups.reduce((a, g) => a + g.problems.length, 0);
                    const active = !custom && l.key === fileKey;
                    return (
                      <div key={l.key} className={'file-card'+(active?' fc-active':'')}
                        onClick={() => { setCustom(null); setFileKey(l.key); setSel({ gi: 0, pi: 0 }); setModal(null); }}>
                        <span className="fc-icon">{active ? ico('book-open', 15) : ico('book', 15)}</span>
                        <div style={{ flex: 1 }}><div className="fc-title">{l.title}</div>
                          <div className="fc-meta">{counts} derivations · {l.set.lexList.length} entries</div></div>
                      </div>
                    );
                  })}
                  {CHAPTERS.map(ch => {
                    const chLibs = LIB.filter(l => !l.user && (l.key === ch.prefix || l.key.startsWith(ch.prefix + '.') || l.key.startsWith(ch.prefix + '-')));
                    if (!chLibs.length) return null;
                    const chActive = chLibs.some(l => !custom && l.key === fileKey);
                    return (
                      <details key={ch.prefix} className="fc-chapter" open={chActive || undefined}>
                        <summary className="fc-chapter-head">
                          <span className="fc-ch-label">{ch.label || ico('layers', 14)}</span>{ch.title}
                          <span className="fc-ch-count">{chLibs.length} worksheets</span>
                        </summary>
                        {chLibs.map(l => {
                          const counts = l.set.groups.reduce((a, g) => a + g.problems.length, 0);
                          const active = !custom && l.key === fileKey;
                          return (
                            <div key={l.key} className={'file-card fc-indent'+(active?' fc-active':'')}
                              onClick={() => { setCustom(null); setFileKey(l.key); setSel({ gi: 0, pi: 0 }); setModal(null); }}>
                              <span className="fc-icon">{active ? ico('book-open', 15) : ico('book', 15)}</span>
                              <div style={{ flex: 1 }}><div className="fc-title">{l.title}</div>
                                <div className="fc-meta">{counts} derivations · {l.set.lexList.length} entries</div></div>
                            </div>
                          );
                        })}
                      </details>
                    );
                  })}
                  {bundles.length > 0 && bundles.map(b => {
                    const bSets = bundleLib.filter(l => l.bundleId === b.id);
                    const bActive = bSets.some(l => !custom && l.key === fileKey);
                    return (
                      <details key={b.id} className="fc-chapter" open={bActive||undefined}>
                        <summary className="fc-chapter-head">
                          <span className="fc-ch-label">{ico('layers', 14)}</span>{b.title}
                          <span className="fc-ch-count">{bSets.length} worksheets</span>
                          <button className="fc-remove" title="Remove bundle" onClick={(e)=>removeBundle(b.id,e)}>✕</button>
                        </summary>
                        {b.authors && <div className="fc-bundle-authors">{b.authors}</div>}
                        {bSets.map(l => {
                          const counts = l.set.groups.reduce((a,g)=>a+g.problems.length,0);
                          const active = !custom && l.key === fileKey;
                          return (
                            <div key={l.key} className={'file-card fc-indent'+(active?' fc-active':'')}
                              onClick={()=>{setCustom(null);setFileKey(l.key);setSel({gi:0,pi:0});setModal(null);}}>
                              <span className="fc-icon">{active ? ico('book-open', 15) : ico('book', 15)}</span>
                              <div style={{flex:1}}><div className="fc-title">{l.title}</div>
                                <div className="fc-meta">{counts} derivations · {l.set.lexList.length} entries</div></div>
                            </div>
                          );
                        })}
                      </details>
                    );
                  })}
                  <UserExerciseManager
                    items={userItems}
                    fileKey={fileKey}
                    custom={custom}
                    instructor={!isStudentBuild}
                    onOpen={(key) => { setCustom(null); setFileKey(key); setSel({ gi: 0, pi: 0 }); setModal(null); }}
                    onRename={renameUserFile}
                    onSetGroup={setUserFileGroup}
                    onEdit={editUserExercise}
                    onDelete={(key) => removeUserFile(key)}
                    onClearAll={clearAllUserExercises}
                    onNew={newUserExercise} />
                </>);
              })()}
            </div>
            <div className={'files-foot-slim' + (loadErr ? ' err' : '')}>
              <span className="ffs-icon">{ico('upload', 16)}</span>
              {loadErr
                ? <span className="ffs-err">{loadErr}</span>
                : isStudentBuild
                  ? <span>Drag a worksheet onto this panel, or <button className="ffs-load-btn" onClick={() => { setLoadErr(null); if (fileInput.current) fileInput.current.click(); }}>choose a file…</button></span>
                  : <span>Drag a <code className="mono">.compose.json</code> or <code className="mono">.compose-bundle.json</code> onto this panel to load it, or use <b>For instructors → Import worksheet…</b> in the sidebar.</span>}
            </div>
          </div>
        </div>
      )}

      {modal === 'editor' && renderEditorSurface(false)}


      {!isMobile && renderPalette()}
      {!isMobile && renderShortcuts()}
      {unlockOpen && (
        <UnlockDialog token={isFullBuild && tier !== 'anon' && auth ? auth.token : null}
          initialCode={unlockPrefill} initialError={unlockError} auto={unlockAuto}
          onClose={() => { setClassCode(''); closeUnlock(); }}
          onSignin={(mode, c) => { setClassCode(c); closeUnlock(); setSigninMode(mode); setPage('signin'); }}
          onRedeem={redeemClass}
          onCurated={(entry) => { setClassCode(''); applyCuratedEntry(entry); }} />
      )}
      <div className="sr-only" role="status">{unlockSays}</div>
      {acctDialog && (
        <AccountDialog key={acctDialog.kind} kind={acctDialog.kind} auth={acctDialog.auth} versions={ownVersions}
          onClose={() => setAcctDialog(null)}
          onChanged={(token) => setAuth({ token, record: acctDialog.auth.record })}
          onDeleted={() => { setAuth(null); if (isMobile) mbShow('menu'); else setPage('practice'); }}
          onVersions={() => { setAcctDialog(null); if (isMobile) mbPush('dash', { page: 'account', label: 'Account', tab: 'menu' }); else setPage('dash'); }}
          onAuthGone={() => { setAcctDialog(null); setAuth(null); setSigninMode('login'); setPage('signin'); }} />
      )}
      {feedbackOpen && (
        <FeedbackDialog onClose={() => setFeedbackOpen(false)} context={{
          sheet: custom ? customName : (lib ? lib.title + ' (' + lib.key + ')' : ''),
          exercise: problem ? (problem.gloss || '') + ' (' + (group ? group.id + '.' : '') + problem.id + ')' : '',
          version: window.COMPOSE_VERSION || '', layout: isMobile ? 'phone' : isTablet ? 'tablet' : 'desktop',
          browser: (navigator.userAgent || '').slice(0, 300) }} />
      )}

      {shareVersion && tier === 'instructor' && auth && (
        <VersionShareModal v={shareVersion} token={auth.token} onClose={() => setShareVersion(null)}
          onCode={(id, uc) => setShareVersion((sv) => sv && sv.id === id ? Object.assign({}, sv, { unlockCode: uc }) : sv)} />
      )}

      {codeEntry && <CuratedCodeModal entry={codeEntry} onClose={() => setCodeEntry(null)} />}

      {netNotice && <div className="net-notice" role="status">{netNotice}</div>}

      {modal === 'reading' && window.ReadingEditorStandalone && (() => {
        const ReadingStandalone = window.ReadingEditorStandalone;
        return <ReadingStandalone
          onClose={() => setModal(null)}
          onCreateSet={(text) => { setHosted(null); openInEditor({ text, key: null }); }} />;
      })()}

      <TweaksPanel title="Tweaks">
        <TweakSection label="Notation" />
        <TweakSlider label="Expression size" value={t.notation} min={0.85} max={1.4} step={0.05} onChange={(v) => setTweak('notation', v)} />
        <TweakSection label="Tree" />
        <TweakRadio label="Spacing" value={t.spacing} options={['compact', 'regular', 'roomy']} onChange={(v) => setTweak('spacing', v)} />
        <TweakToggle label="Show leaf denotations" value={t.leaves} onChange={(v) => setTweak('leaves', v)} />
        <TweakSection label="Practice" />
      </TweaksPanel>
    </div>
  );
}

// S91: exercise groups the app shows. Lambda Calculator files add type and
// conversion exercises to the tree exercises of every worksheet.
const SHOWN_EXERCISE_KINDS = ['tree', 'types', 'conversion'];
function isShownGroup(g) { return !!g && SHOWN_EXERCISE_KINDS.indexOf(g.kind) !== -1; }
// a label for an exercise: its instructions, else the words of its tree or its expression
function problemSummary(p, set) {
  if (!p) return '';
  if (p.gloss) return p.gloss;
  if (p.tree) return treeSummary(p.tree);
  if (p.src) {
    try { const r = window.LCFormat.parseIn(set, p.src); if (r.ok) return window.LC.toStr(r.ast); } catch (e) {}
    return p.src;
  }
  return '';
}
function treeSummary(src) {
  // pull the leaf words in order for a readable gloss (S91: leaving out an
  // entry written in the tree, word=entry;, and the types on traces and indices)
  src = String(src || '').replace(/=[^;]*;/g, '').replace(/<[^\]\[\s]*>/g, '');
  const words = (src.match(/[A-Za-z][A-Za-z0-9_'’-]*/g) || []).filter((w) => !/^(S|DP|NP|VP|V|N|D|PP|P|AP|A|CP|C|LP|AgentP|Agent|ThemeP|Theme|Adv|AdvP|Neg|NegP|QP|Q|TP|T)$/.test(w));
  const s = words.slice(0, 6).join(' ');
  return s + (words.length > 6 ? '…' : '');
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
