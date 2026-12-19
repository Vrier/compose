/* ===========================================================================
   COMPOSE — accessibility unit tests (S81)

   Covers the two pieces of a11y behaviour that are pure functions and so can
   be tested without a browser:

     A. SPEECH — compose/speech.js renders a λ-term and a type as a spoken
        sentence for the aria-label of every denotation and type chip. Ten
        terms taken from the worksheet library, plus the type forms.
     B. ASCII ALIASES — a term typed with ASCII aliases must parse to the same
        term as one typed with the symbols, since the Ctrl shortcuts in the
        palette are unreliable on Windows and Linux.
     C. ANSWER TILES (S92, S93) — a result can be built from tiles under the
        answer field (compose/tiles.js). Every meaning the solver gives any
        node of any worksheet, printed in its worksheet's notation, must be
        buildable from its tiles by taps and ⇥ alone and read back as the same
        term; each tile has a spoken name with none of the glyphs; and the
        field editing (brackets with a predicate, ⇥, ⌫ by pieces) behaves.

   No external dependencies.
   =========================================================================== */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, '..', 'compose');
globalThis.window = globalThis;
const load = (f) => vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f });
load('engine.js');
load('speech.js');
load('tiles.js');
load('lcformat.js');
const E = window.LC, S = window.LCSpeech, T = window.LCTiles, F = window.LCFormat;

let pass = 0;
const fails = [];
function eq(what, got, want) {
  if (got === want) { pass++; return; }
  fails.push(`${what}\n    got:  ${got}\n    want: ${want}`);
}

/* ---- A. spoken terms, all drawn from worksheets in compose/exercises ---- */
const TERMS = [
  // ch7.5-objts, the object-position quantifier
  ['λQ.∀z.hobbit(z)→Q(z)',
   'lambda Q dot for all z, hobbit of z implies Q of z'],
  // ch6 transitive verb
  ['λyλx.love(x, y)', 'lambda y lambda x dot love of x and y'],
  // ch6 intransitive
  ['λx.run(x)', 'lambda x dot run of x'],
  // the root of "Gandalf loves every hobbit"
  ['∀x.hobbit(x) → love(g, x)', 'for all x, hobbit of x implies love of g and x'],
  // hk4-definites, the iota term
  ['ιx.cat(x)', 'the unique x such that cat of x'],
  // hk6-quantifiers, negated existential
  ['¬(∃x.cat(x) ∧ striped(x))',
   'not there is some x such that cat of x and striped of x'],
  // a QR trace
  ['love(g, x1)', 'love of g and x one'],
  // ch7.3-relcl, predicate modification
  ['λx.cat(x) ∧ gray(x)', 'lambda x dot cat of x and gray of x'],
  // hk4-definites, a definedness condition
  ['∂(∃x.cat(x)) ∧ gray(ιx.cat(x))',
   'presupposing there is some x such that cat of x, and gray of the unique x such that cat of x'],
  // ch10, a disjunction with an implication inside
  ['∃x.hobbit(x) ∨ elf(x)', 'there is some x such that hobbit of x or elf of x'],
];
for (const [src, want] of TERMS) {
  const ast = E.parse(E.asciiToUnicode(src));
  eq(`speech: ${src}`, S.termToSpeech(ast), want);
}

/* ---- types ------------------------------------------------------------- */
const TYPES = [
  ['e', 'e'],
  ['t', 't'],
  ['<e,t>', 'e to t'],
  ['<e,<e,t>>', 'e to e to t'],
  ['<<e,t>,t>', 'open bracket e to t close bracket to t'],
  ['<<e,t>,<<e,t>,t>>',
   'open bracket e to t close bracket to open bracket e to t close bracket to t'],
];
for (const [src, want] of TYPES) {
  eq(`type speech: ${src}`, S.typeToSpeech(E.parseType(src)), want);
}

/* every spoken form must be free of the glyphs it exists to replace */
const GLYPHS = /[λ∀∃ι∧∨¬→↔∂⊕⊆≤∗⟨⟩]/;
for (const [src] of TERMS) {
  const spoken = S.termToSpeech(E.parse(E.asciiToUnicode(src)));
  if (GLYPHS.test(spoken)) fails.push(`speech still contains glyphs: ${src} -> ${spoken}`);
  else pass++;
}

/* ---- B. ASCII aliases grade identically to symbols --------------------- */
const ALIASES = [
  ['\\lambda x.run(x)',        'λx.run(x)'],
  ['lambda x.run(x)',          'λx.run(x)'],
  ['forall x.hobbit(x)',       '∀x.hobbit(x)'],
  ['exists x.hobbit(x)',       '∃x.hobbit(x)'],
  ['iota x.cat(x)',            'ιx.cat(x)'],
  ['p -> q',                   'p → q'],
  ['p <-> q',                  'p ↔ q'],
  ['p & q',                    'p ∧ q'],
  ['p | q',                    'p ∨ q'],
  ['~p',                       '¬p'],
  ['lambda x.cat(x) & gray(x)', 'λx.cat(x) ∧ gray(x)'],
  ['forall x.hobbit(x) -> love(g, x)', '∀x.hobbit(x) → love(g, x)'],
];
for (const [ascii, unicode] of ALIASES) {
  const a = E.tryParse(ascii), u = E.tryParse(unicode);
  if (!a.ok) { fails.push(`alias did not parse: ${ascii} (${a.error})`); continue; }
  if (!u.ok) { fails.push(`symbol form did not parse: ${unicode}`); continue; }
  if (!E.alphaEqual(E.normalize(a.ast), E.normalize(u.ast))) {
    fails.push(`alias differs: ${ascii}\n    -> ${E.toStr(a.ast)}\n    vs ${E.toStr(u.ast)}`);
  } else pass++;
}

/* ---- C. answer tiles build every solved meaning -------------------------- */
// The tiles for a step come from the unreduced term and the result. What
// matters is that the result can be built with them by taps and ⇥ alone:
// LCTiles.plan gives the taps for a printed term, LCTiles.build replays them
// through the same insert/stepOut the tray uses, and the text must read back
// as the same term. A name the notation prints in another spelling (hk prints
// the evaluation world w0 as w) is mapped back by LCTiles.names, so the tile
// shows w and inserts w0.
let tileTerms = 0, tileWorksheets = 0;
const tileFails = [];
for (const file of fs.readdirSync(path.join(SRC, 'exercises')).filter((f) => f.endsWith('.compose.json')).sort()) {
  const key = file.replace('.compose.json', '');
  const set = F.parseFile(fs.readFileSync(path.join(SRC, 'exercises', file), 'utf8'), key);
  const nota = set.notation || 'cc';
  tileWorksheets++;
  E.withNotation(nota, () => {
    for (const g of set.groups || []) for (const p of g.problems || []) {
      if (p.kind !== 'tree' || !p.tree) continue;
      let res;
      try { res = F.solveTree(F.parseTree(p.tree), set); } catch (e) { continue; }
      for (const id in res) {
        const m = res[id];
        if (!m || !m.term) continue;
        const shown = set.idiom ? m.term : E.prettifyVars(E.normalize(m.term));
        const printed = E.toStr(shown);
        const pal = T.palette([printed], [], T.names(shown, E));
        const pl = T.plan(printed, pal);
        tileTerms++;
        if (pl.missing.length) { tileFails.push(`${key} ${p.id} ${id}: no tile for ${pl.missing.join(' ')} in ${printed}`); continue; }
        const built = T.build(pl.steps, pal);
        const r = E.tryParse(built, set.idiom ? nota : undefined);
        if (!r.ok || !E.equivACη(r.ast, shown)) {
          tileFails.push(`${key} ${p.id} ${id}: ${printed} -> ${built} ${r.ok ? '(not the same term)' : '(' + r.error + ')'}`);
        }
        for (const t of pal) if (!t.spoken || GLYPHS.test(t.spoken)) tileFails.push(`tile ${t.face} has no spoken name: ${t.spoken}`);
      }
    }
  });
}
if (tileFails.length) fails.push(...tileFails.slice(0, 20));
else pass++;
// the evaluation world: shown as w in hk, inserted as w0
E.withNotation('hk', () => {
  const t = E.parse('loyal(w0, x)');
  const pal = T.palette([E.toStr(t)], [], T.names(t, E));
  eq('hk world tile', pal.map((x) => x.face + '=' + x.insert).join(' '), 'loyal=loyal() w=w0 x=x ,=, ');
});
// the palette for "(λxλy.greet(y, x))(f)" reduced to "λy.greet(y, f)"
eq('tile palette', T.palette(['(λxλy.greet(y, x))(f)'], ['λy.greet(y, f)']).map((x) => x.face).join(' '), 'λx λy greet y x f , ( )');
eq('tile speech', T.palette(['λx1.greet(x1, f) ∧ ¬p'], []).map((x) => x.spoken).join(' | '), 'lambda x one | greet, with brackets | x one | f | p | comma | and | not');
// editing in the field: brackets come with a predicate, ⇥ steps out, ⌫ by pieces
{
  const pal = T.palette(['λx.mischievous(x) ∧ hobbit(x)'], []);
  const by = Object.fromEntries(pal.map((x) => [x.key, x]));
  let v = '', c = 0;
  const tap = (k) => { const r = T.insert(v, c, c, by[k]); v = r.value; c = r.caret; };
  tap('b:λx'); tap('f:mischievous'); tap('n:x');
  eq('predicate brings its brackets', v.slice(0, c) + '|' + v.slice(c), 'λx.mischievous(x|)');
  c = T.stepOut(v, c); tap('o:∧'); tap('f:hobbit'); tap('n:x');
  eq('step out, then on', v, 'λx.mischievous(x) ∧ hobbit(x)');
  const back = [];
  c = v.length;
  for (let i = 0; i < 4; i++) { const r = T.deleteBack(v, c, c); v = r.value; c = r.caret; back.push(v.slice(0, c) + '|' + v.slice(c)); }
  eq('delete by pieces', back.join(' ; '), 'λx.mischievous(x) ∧ hobbit(x|) ; λx.mischievous(x) ∧ hobbit(|) ; λx.mischievous(x) ∧ | ; λx.mischievous(x)|');
  eq('no names run together', T.insert('[No', 3, 3, { insert: 'x' }).value, '[No x');
  const sl = T.palette(['[∃x: Bottle(x)](Fell(x))'], []);
  eq('aps binder brings its colon', sl.filter((x) => x.kind === 'binder').map((x) => x.face + '=' + x.insert).join(' '), '∃x:=∃x: ');
  eq('aps binder deleted whole', T.deleteBack('[∃x: ', 5, 5).value, '[');
}

if (fails.length) {
  console.log(`✗ a11y suite: ${fails.length} failed, ${pass} passed\n`);
  for (const f of fails) console.log('  ✗ ' + f);
  process.exit(1);
}
console.log(`✓ a11y suite OK — ${pass} checks (spoken terms and types, ASCII aliases; tiles build ${tileTerms} solved meanings in ${tileWorksheets} worksheets)`);
