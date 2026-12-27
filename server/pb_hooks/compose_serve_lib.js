/* ===========================================================================
   COMPOSE — shared serving helpers, require()d INSIDE route handlers.
   PocketBase executes each hook handler in an isolated VM: top-level
   variables in *.pb.js files are NOT visible at request time (S3 finding).
   Only .pb.js files auto-register; this plain .js file is a passive module.
   =========================================================================== */
const page404 = (says) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>COMPOSE: not found</title>
<style>body{font-family:Georgia,serif;background:#efe7d6;color:#3a3226;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
main{text-align:center;padding:2rem}h1{font-size:42px;margin:0 0 8px}p{color:#6b6152}a{color:#963f1e}</style></head>
<body><main><h1>λ … 404</h1><p>${says}</p></main></body></html>`;

module.exports = {
  version: function () {
    try { return require(__hooks + '/vendor/version.js'); }
    catch (e) { return { COMPOSE_VERSION: '1.0.0', COMPOSE_DATE: '2026' }; }
  },

  /* v.get('bundle') on a json field returns RAW JSON bytes in the goja VM,
     not a parsed object (S4 finding — iterating .worksheets silently yields
     nothing). Always go through this. */
  parseBundle: function (v) {
    const raw = v.get('bundle');
    if (raw && typeof raw === 'object' && (raw.compose_bundle !== undefined || raw.worksheets !== undefined || raw.exercises !== undefined)) return raw;
    try { return JSON.parse(toString(raw)); } catch (e) { return {}; }
  },

  NOT_FOUND_HTML: page404(`This worksheet link doesn't exist (or is unpublished).<br/>
Check the URL with your instructor, or try the <a href="/">main COMPOSE library</a>.`),
  NO_PAGE_HTML: page404(`There is no page at this address.<br/>
Go to <a href="/">COMPOSE</a>, or see <a href="/about/">every page and worksheet</a>.`), // S208

  /* `</script` must not terminate the host <script> block (same as build-time safe()),
     and `<!--` must not open a comment in it (S205). */
  escapeForScript: function (s) {
    return String(s).replace(/<\/(script|style)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
  },

  /* Tokens are filled in one pass (S205), so that what goes in is never read for a
     token again, and with no String.replace(), whose string mode mangles
     `$`-sequences, and bundle JSON is author-controlled text (S1 session log). */
  buildVersionPage: function (v, template, nonce) {
    const esc = module.exports.escapeForScript;

    const bundle = module.exports.parseBundle(v);
    const files = {};
    const keys = [];
    const chapters = [];
    const covered = (key, chs) => chs.some((c) => c && c.prefix && (key === c.prefix || key.indexOf(c.prefix + '.') === 0 || key.indexOf(c.prefix + '-') === 0));

    const bundleChapters = Array.isArray(bundle.chapters) ? bundle.chapters : [];
    for (const c of bundleChapters) if (c && c.prefix) chapters.push({ prefix: c.prefix, label: c.label || '📚', title: c.title || '' });

    for (const w of (bundle.worksheets || bundle.exercises || [])) {
      if (!w || !w.key) continue;
      const text = typeof w.text === 'string' ? w.text : JSON.stringify(w.content);
      files[w.key] = { title: w.title || w.key, text };
      keys.push(w.key);
      // any worksheet no bundle chapter claims gets its own picker entry,
      // otherwise it would be invisible (verified in S3 — see PLAN §8)
      if (!covered(w.key, chapters)) chapters.push({ prefix: w.key, label: '📚', title: w.title || w.key });
    }

    const identity =
      'window.COMPOSE_BUILD = ' + JSON.stringify({ id: 'hosted-v', role: 'student', preload: 'inline', label: v.getString('title'), version: module.exports.version().COMPOSE_VERSION, date: module.exports.version().COMPOSE_DATE }) + ';\n' +
      'window.COMPOSE_CONFIG = ' + JSON.stringify({ role: 'student', assignment: { title: v.getString('title'), sets: keys, island: v.getString('slug'), mode: v.getString('mode') || 'practice', colour: v.getString('colour') } }) + ';\n' +
      'window.COMPOSE_CHAPTERS_EXTRA = ' + JSON.stringify(chapters) + ';';
    // W10: instructor notes (lingdown) ride along; the app renders them via
    // the existing ReaderPanel pipeline (escaping audited in S5).
    const notes = v.getString('notes');
    const identityFull = (notes && notes.trim())
      ? identity + '\n' + 'window.COMPOSE_NOTES = ' + JSON.stringify(notes) + ';'
      : identity;
    const library = 'window.LC_FILES_INLINE = ' + JSON.stringify(files) + ';';

    // S208: the page's policy admits the scripts of the build by their hashes, and the
    // two filled here by a number made for this page
    const fill = { '/*__COMPOSE_IDENTITY__*/': esc(identityFull), '/*__COMPOSE_LIBRARY__*/': esc(library), '__COMPOSE_NONCE__': nonce };
    return template.split(/(\/\*__COMPOSE_(?:IDENTITY|LIBRARY)__\*\/|__COMPOSE_NONCE__)/)
      .map((part) => (Object.prototype.hasOwnProperty.call(fill, part) ? fill[part] : part)).join('');
  },

  /* buildEditPage (S4 /edit/:id) was removed in S40 — hosted worksheets are
     edited in the in-app editor; /edit/{id} serves a small "moved" page. */
};
