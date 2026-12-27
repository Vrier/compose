/* ===========================================================================
   COMPOSE — notes input tests (S14): the LaTeX front-end (parseDoc) and the
   migrated reading corpus. DOM-free (lingdown.js module footer).
   Run as the 4th stage of `npm test`.
   =========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, '..', 'compose');
const require = createRequire(import.meta.url);
const L = require(path.join(SRC, 'lingdown.js'));

let failed = 0, passed = 0;
const ok = (name, cond, detail) => {
  if (cond) { passed++; return; }
  failed++; console.error('  ✗ ' + name + (detail ? ' — ' + detail : ''));
};
const types = (md) => L.parseDoc(md).map((p) => p.type).join(',');

/* ---- expex ---------------------------------------------------------------- */
let d = L.parseDoc('\\ex<lab1> *Every hobbit sleep.\n\\xe');
ok('expex \\ex…\\xe', d.length === 1 && d[0].type === 'ex' && d[0].items.length === 1);
ok('expex judgment split', d[0].items[0].judge === '*' && d[0].items[0].text === 'Every hobbit sleep.');
ok('expex <label>', d[0].items[0].label === 'lab1');

d = L.parseDoc('\\pex Preamble here.\n\\a First sub.\n\\a ?Second sub.\n\\xe');
ok('expex \\pex + \\a', d[0].type === 'ex' && d[0].items.length === 3 && d[0].items[1].sub && d[0].items[2].judge === '?');

d = L.parseDoc('\\ex Cats sleep.\n\\begingl\n\\gla neko-ga neru //\n\\glb cat-NOM sleep //\n\\glft \'cats sleep\' //\n\\endgl\n\\xe');
ok('expex gloss inside \\ex', d[0].items[0].gloss && d[0].items[0].gloss.gl === 'cat-NOM sleep' && d[0].items[0].gloss.trans === 'cats sleep');

/* ---- linguex + gb4e -------------------------------------------------------- */
d = L.parseDoc('\\ex. Frodo runs.\n\\a. *Runs Frodo.\n\\b. ?Frodo running.');
ok('linguex \\ex. \\a. \\b.', d[0].type === 'ex' && d[0].items.length === 3 && d[0].items[2].judge === '?');

d = L.parseDoc('\\begin{exe}\n\\ex Sam sleeps.\n\\begin{xlist}\n\\ex *Sleeps Sam.\n\\end{xlist}\n\\end{exe}');
ok('gb4e exe + xlist', d[0].type === 'ex' && d[0].items.length === 2 && d[0].items[1].sub && d[0].items[1].judge === '*');

/* ---- trees ------------------------------------------------------------------ */
d = L.parseDoc('\\Tree [.S [.NP Frodo ] [.VP runs ] ]');
ok('qtree \\Tree', d[0].type === 'tree' && d[0].body.includes('[.S'));
d = L.parseDoc('\\begin{forest}\nbaseline\n[S{run(f)} [DP{f} Frodo] [VP runs]]\n\\end{forest}');
ok('forest env + preamble strip', d[0].type === 'tree' && d[0].body.startsWith('[S{run(f)}'));

/* ---- derivation / avm / display math ---------------------------------------- */
ok('derivation env', types('\\begin{derivation}\n[[dog]] = Lx.dog(x) : <e,t>\n\\end{derivation}') === 'deriv');
d = L.parseDoc('\\begin{avm}\nCAT & NP \\\\\nAGR: 3sg\n\\end{avm}');
ok('avm env + & rows', d[0].type === 'avm' && d[0].body.includes('CAT :  NP') || d[0].body.includes('CAT : NP'));
ok('$$ display', types('$$ \\forall x. P(x) $$') === 'mathblock');
ok('\\[ \\] display', types('\\[\n\\lambda x. x\n\\]') === 'mathblock');

/* ---- math + tipa -------------------------------------------------------------- */
ok('stmaryrd in math', L.mathHtml('\\llbracket dog \\rrbracket').includes('⟦') );
ok('\\lambda', L.mathHtml('\\lambda x.dog(x)').startsWith('λ'));
ok('\\text unwrap', L.mathHtml('\\text{iff}') === 'iff');
ok('tipa', L.tipaHtml('T').includes('θ') && L.tipaHtml('@').includes('ə'));

/* ---- prose passthrough --------------------------------------------------------- */
ok('markdown skeleton stays prose', types('# H\n\nSome *prose* with $\\lambda x.x$.') === 'prose');

/* ---- lists (S181): an item may run over lines, and an enumerate is numbered ------ */
const list = (md) => L.listItems(md.split('\n'));
ok('an item over two lines', list('- One\n  goes on.\n- Two.').join('|') === 'One goes on.|Two.' && !list('- One').numbered);
ok('a numbered list', list('2. Two\nand more\n3. Three').join('|') === 'Two and more|Three' && list('2. Two').numbered && list('2. Two').start === 2);
ok('no list', list('1981 was the year.\n- a dash') === null && list('*Runs Frodo.') === null && list('Text\n- a') === null);
ok('enumerate and itemize', /\n\n1\. One\n2\. Two\n/.test(L.preprocessProse('Before.\n\n\\begin{enumerate}\n\\item One\n\\item Two\n\\end{enumerate}\n\nAfter.')) && /Before\.\n\n+- One\n/.test(L.preprocessProse('Before.\n\n\\begin{itemize}\n\\item One\n\\end{itemize}')));

/* ---- S40: the notes editor's snippet toolbar must emit RENDERABLE blocks -------- */
// Root cause of the S40 preview bug: the toolbar inserted pre-S14 ```fenced
// blocks that parseDoc treats as prose (raw backticks in the student view).
// Extract the SNIPPETS object from reading-editor.jsx and require each
// non-section snippet to parse to a real block type.
{
  const reSrc = fs.readFileSync(path.join(SRC, 'reading-editor.jsx'), 'utf8');
  const m = reSrc.match(/const SNIPPETS = (\{[\s\S]*?\});/);
  ok('reading-editor SNIPPETS found', !!m);
  if (m) {
    const SNIPPETS = eval('(' + m[1] + ')');
    const want = { tree: 'tree', deriv: 'deriv', lexicon: 'deriv', gloss: 'gloss', ex: 'ex' };
    for (const [k, t] of Object.entries(want)) {
      ok('snippet "' + k + '" parses as ' + t, types(SNIPPETS[k]) === t, 'got ' + types(SNIPPETS[k]));
    }
    ok('no snippet uses fenced blocks', !Object.values(SNIPPETS).some((v) => v.includes('```')));
  }
}

/* ---- migrated corpus: every reading parses with real blocks, no legacy ---------- */
const readingDir = path.join(SRC, 'reading');
const exDir = path.join(SRC, 'exercises');
for (const f of fs.readdirSync(readingDir).filter((x) => x.endsWith('.md')).sort()) {
  const md = fs.readFileSync(path.join(readingDir, f), 'utf8');
  ok(f + ': no fences', !md.includes('```'));
  ok(f + ': no [[derivation:', !md.includes('[[derivation:'));
  const parts = L.parseDoc(md);
  ok(f + ': parses', parts.length >= 1, 'got ' + parts.length);
  // S67: readings are definitions + brief guidance, with no derivation/forest/ex
  // environments, so a note legitimately parses to a single prose block. What must
  // hold is that the `##` anchors the exercises point at are present.
  ok(f + ': has ## anchors', /^## /m.test(md));
}
// as sectionKey in reading-editor.jsx has it
const sectionKey = (t) => { const m = t.match(/^\s*(§?\s*[0-9]+(?:\.[0-9]+)*|§[\w.]+)/); return m ? m[1].replace(/§|\s/g, '') : t.toLowerCase().trim().split(/\s+/).slice(0, 3).join('-').replace(/[^\w-]/g, '') || 'section'; };
let latexCount = 0, readingCount = 0;
for (const f of fs.readdirSync(exDir).filter((x) => x.endsWith('.compose.json')).sort()) {
  const obj = JSON.parse(fs.readFileSync(path.join(exDir, f), 'utf8'));
  if (!obj.reading) continue;
  readingCount++;
  if (obj.reading.format === 'latex') latexCount++;
  ok(f + ': embedded reading has no fences', !obj.reading.markdown.includes('```'));
  // S184: the copy in the worksheet is what students read
  const md = path.join(readingDir, f.replace('.compose.json', '.md'));
  if (fs.existsSync(md)) ok(f + ': its reading is the one in compose/reading', fs.readFileSync(md, 'utf8').trim() === obj.reading.markdown.trim(), 'run node scripts/embed-readings.mjs');
  // S205: what an exercise points at is there, and what is written comes out: no table
  // of Markdown's, which the renderer has not, and no star of a formula (*P) read as italics
  const text = obj.reading.markdown, keys = text.split('\n').map((l) => l.match(/^##\s+(.+)$/) || l.match(/^\s*\\subsection\{(.+)\}\s*$/)).filter(Boolean).map((m) => sectionKey(m[1]));
  const lost = Array.from(new Set(obj.exercises.flatMap((g) => g.derivations || g.items || []).map((x) => x.reading && x.reading.section).filter((k) => k && !keys.includes(k))));
  ok(f + ': the sections its exercises point at are in its reading', !lost.length, lost.join(', '));
  ok(f + ': no table in its reading', !/^\|.*\|\s*$/m.test(text));
  const slant = L.proseBlocks(text).flatMap((b) => b.items || [b.text]).flatMap((t) => Array.from(L.inlineMd(t, L.newCtx()).matchAll(/<em>([\s\S]*?)<\/em>/g)).map((m) => m[1])).filter((t) => /[∈⊆∧∃∀⊕]/.test(t.replace(/<code>.*?<\/code>|<span class="ld-math">.*?<\/span>/g, '')));
  ok(f + ': no formula in italics by a star of its own', !slant.length, slant[0]);
}
ok('all embedded readings are format latex', latexCount === readingCount, latexCount + '/' + readingCount);

/* ---- S191: the guide's reference and the renderer say the same ------------------- */
{
  const guide = fs.readFileSync(path.join(HERE, '..', 'build', 'guide-body.html'), 'utf8');
  const ref = guide.slice(guide.indexOf('id="notes-ref"'), guide.indexOf('id="hosting"'));
  const plain = (h) => h.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  // every symbol command it names has a sign, and one of its own
  const listed = plain(ref.slice(ref.indexOf('Symbol commands available'), ref.indexOf('Numbered examples')));
  const names = [...new Set(listed.match(/\\[A-Za-z]+/g))].filter((c) => !/^\\(text|mathrm|mathcal)$/.test(c));
  ok('the guide names the symbol commands', names.length > 60, 'got ' + names.length);
  const greek = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi chi psi omega'.split(' ').map((g) => '\\' + g);
  for (const c of names.concat(greek)) {
    const h = L.mathHtml(c);
    ok(c + ' has a sign', [...h].length === 1 && !/[A-Za-z\\]/.test(h), h);
  }
  // each row of signs, in the order it gives them
  const row = /<tr><td>((?:<code>[^<]*<\/code> ?)+)<\/td><td>([∧∨¬→↔⇒↦≠≤ ]+)<\/td><\/tr>/.exec(ref);
  ok('the row of connectives', !!row);
  if (row) ok('the connectives are what it says', plain(row[1]).trim().split(' ').map((c) => plain(L.mathHtml(c))).join(' ') === row[2], plain(L.mathHtml(plain(row[1]))));
  // its own examples
  const pres = [...ref.matchAll(/<pre class="guide-pre" tabindex="0">([\s\S]*?)<\/pre>/g)].map((m) => plain(m[1]));
  ok('its examples are blocks', pres.map(types).join(' ') === 'gloss tree,tree deriv', pres.map(types).join(' '));
  const cell = (input) => { const m = ref.split('<tr>').find((r) => r.includes('<code>' + input + '</code>')); return m ? plain(m.split('</td><td>')[1]) : ''; };
  ok('its first formula', cell('$\\lambda x. \\neg run(x)$').startsWith(L.mathHtml('\\lambda x. \\neg run(x)')), cell('$\\lambda x. \\neg run(x)$'));
  ok('its tipa', [...plain(ref.slice(ref.indexOf('IPA (tipa'))).matchAll(/(\S)→(\S)/g)].every((m) => plain(L.tipaHtml(m[1])) === m[2]));
}

/* ---- S191: formulas -------------------------------------------------------------- */
for (const [src, want] of [
  ['\\top \\cdots x |-> y', '⊤ ⋯ x ↦ y'], ['~~p', '¬¬p'], ['a <= b, c >= d', 'a ≤ b, c ≥ d'], ['x < y and y > z', 'x &lt; y and y &gt; z'],
  ['\\infty \\topic', '\\infty \\topic'], ['\\lambda x.\\exists y[R(x,y)]', 'λx.∃y[R(x,y)]'], ['\\langle s,e \\rangle', '⟨s,e⟩'],
  ['LP.Ax[man(x) -> P(x)]', 'λP.∀x[man(x) → P(x)]'], ["Lx_1.Ly.R(x_1,y)", 'λx<sub>1</sub>.λy.R(x<sub>1</sub>,y)'], ['LL.L(x)', 'λL.L(x)'],
  ['Ag(e)=g', 'Ag(e)=g'], ['Ex[man(x) & Ay[love(x,y)]]', '∃x[man(x) &amp; ∀y[love(x,y)]]'], ['Ex[[p & q] & Ay[r(y)]]', '∃x[[p &amp; q] &amp; ∀y[r(y)]]'],
  ['[[loves [the man]]](x)', '⟦loves [the man]⟧(x)'], ["[[doesn't]] = P'", '⟦doesn’t⟧ = P′'], ['\\square p \\to \\mathcal{Q}', '□p → Q'],
]) ok('formula ' + src, L.mathHtml(src) === want, L.mathHtml(src));

/* ---- S191: text in text, and notes ------------------------------------------------ */
{
  const ctx = L.newCtx(), html = L.inlineMd('See\\footnote{the $x_{1}$ of \\emph{this \\textbf{one}}} and \\emph{the $x$} and *\\*Runs Frodo* for \\$5.', ctx);
  ok('math in \\emph', html.includes('<em>the <span class="ld-math">x</span></em>'), html);
  ok('a sign after a backslash', html.includes('<em>*Runs Frodo</em>') && html.includes('for $5.'), html);
  const note = L.inlineMd(ctx.footnotes[0].text, L.newCtx());
  ok('math and text commands in a footnote', note === 'the <span class="ld-math">x<sub>1</sub></span> of <em>this <strong>one</strong></em>', note);
  const bold = L.inlineMd('**The strength of *must*.** It **is** *so*.', L.newCtx());
  ok('italics in bold', bold === '<strong>The strength of <em>must</em>.</strong> It <strong>is</strong> <em>so</em>.', bold);
}

/* ---- S191: blocks, and what may stand on one line --------------------------------- */
const blocks = (md) => L.proseBlocks(md).map((b) => b.type + ':' + (b.items ? b.items.join('|') : b.text)).join(' / ');
ok('LaTeX headings after text', blocks('Before.\n\n\\section{One}\n\n\\subsection{Two $x_{1}$}\nText.') === 'p:Before. / h1:One / h2:Two $x_{1}$ / p:Text.', blocks('Before.\n\n\\section{One}\n\n\\subsection{Two $x_{1}$}\nText.'));
ok('a heading over its text', blocks('Text.\n## 7.2 Two\nMore\ntext.') === 'p:Text. / h2:7.2 Two / p:More text.');
ok('a list under a line', blocks('Two things:\n- one\n- two') === 'p:Two things: / ul:one|two' && blocks('It was in\n1981. A year.') === 'p:It was in 1981. A year.');
ok('a list on one line', blocks('\\begin{enumerate} \\item one \\item two \\end{enumerate}') === 'ol:one|two');
d = L.parseDoc('\\ex Frodo runs. \\xe After it.\n\nMore.');
ok('\\ex … \\xe on one line', d.map((x) => x.type).join() === 'ex,prose' && d[0].items[0].text === 'Frodo runs.' && /^After it\.\n\nMore\.$/.test(d[1].text.trim()));
d = L.parseDoc('\\pex Context. \\a One. \\a *Two. \\xe');
ok('\\pex on one line', d.length === 1 && d[0].items.map((x) => x.judge + x.text).join('|') === 'Context.|One.|*Two.');
d = L.parseDoc('\\begin{exe} \\ex One. \\begin{xlist} \\ex Sub. \\ex *Sub. \\end{xlist} \\end{exe}');
ok('gb4e on one line', d.length === 1 && d[0].items.map((x) => (x.sub ? '-' : '') + x.judge + x.text).join('|') === 'One.|-Sub.|-*Sub.', JSON.stringify(d));
ok('a tree and a gloss on one line', types('\\begin{forest} [S [DP Gandalf] [VP sang]] \\end{forest}\n\n\\begingl \\gla a b// \\glb c d// \\glft e// \\endgl') === 'tree,gloss');
ok('a command named in code is left alone', types('Write `\\ex … \\xe` round it.') === 'prose');
d = L.parseDoc('\\begin{derivation}\n[[runs]] = Lx.run(x) : <e,t>\n\\end{derivation}');
ok('a table has no blank rows of its own', d[0].body === '[[runs]] = Lx.run(x) : <e,t>');
d = L.parseDoc('\\begin{avm}\nAGR & [NUM & sg \\\\ PER & 3] \\\\\n\\end{avm}');
ok('avm rows within a row', d[0].body.replace(/\s+/g, ' ').trim() === 'AGR : [NUM : sg PER : 3]', d[0].body);

if (failed) { console.error('✗ notes suite: ' + failed + ' failed, ' + passed + ' passed'); process.exit(1); }
console.log('✓ notes input OK — ' + passed + ' checks (LaTeX front-end + ' + readingCount + ' migrated readings)');
