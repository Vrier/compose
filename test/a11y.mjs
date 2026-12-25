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
     C. ANSWER TILES (S92, S93, S95) — the pieces of the formula a step
        starts from (compose/tiles.js). For every node the solver composes in
        any worksheet, from its daughters' meanings printed in the
        worksheet's notation: every piece comes from those formulas and none
        from the result; every sub-term a selection can take reads back as
        that sub-term; the result can be built from the pieces, ⇥ and typing
        what the formulas lack, and reads back as the same term; each piece
        has a spoken name with none of the glyphs; and selecting (a piece,
        widening, covering) and the field editing (brackets with a
        predicate, ⇥, ⌫ by pieces) behave.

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

/* ---- C. the pieces of the formula ---------------------------------------- */
// For each composed node, the formulas the step starts from are its
// daughters' meanings (the dock shows them, or their unreduced application).
// A student builds the result from their pieces, ⇥, and typing whatever the
// formulas lack; `assemble` plays that student, through the same insert and
// stepOut the tray uses. A name the notation prints in another spelling (hk
// prints the evaluation world w0 as w) is mapped back by LCTiles.names, so
// the piece shows w and inserts w0.
const gapFails = [];
function assemble(printed, models) {
  const avail = new Map();
  for (const M of models) M.toks.forEach((t, i) => {
    const p = T.pieceAt(M, i);
    if (!p || p.kind === 'piece') return;
    const key = p.kind[0] + ':' + M.toks[p.kind === 'binder' ? p.a : i].text;
    if (!avail.has(key)) avail.set(key, p);
  });
  const t = T.tokens(printed);
  let value = '', caret = 0, typed = 0;
  const put = (piece) => { const r = T.insert(value, caret, caret, piece); value = r.value; caret = r.caret; };
  const type = (insert, c) => { typed++; put({ insert, caret: c }); };
  const isBinder = (x) => /^[λ∀∃ι]./u.test(x);
  for (let i = 0; i < t.length; i++) {
    const tok = t[i], next = t[i + 1];
    if (isBinder(tok)) {
      const p = avail.get('b:' + tok);
      const want = next === ':' ? ': ' : '.';
      if (p && p.insert.endsWith(want)) put(p); else type(tok + want);
      if (next === '.' || next === ':') i++;
    } else if (/^[A-Za-z0-9]/.test(tok)) {
      if (next === '(') {
        const p = avail.get('f:' + tok) || avail.get('n:' + tok);
        if (p && p.kind === 'functor') put(p);
        else { if (p) put(p); else type(tok); type('()', -1); }
        i++;
      } else { const p = avail.get('n:' + tok) || avail.get('f:' + tok); if (p && p.kind === 'name') put(p); else if (p) { put({ insert: p.insert.replace(/(\([, ]*\))+$/, '') }); } else type(tok); }
    } else if (tok === ')' || tok === ']') caret = T.stepOut(value, caret);
    else if (tok === '(' && t[i - 1] === ')' && /\)\($/.test(value.slice(0, caret)) && value[caret] === ')') continue; // in its second gap already
    else if (tok === '(' || tok === '[') type(tok + (tok === '(' ? ')' : ']'), -1);
    else if ('∧∨→↔=≠<>≤⊆⊕⊓&'.includes(tok)) { const p = avail.get('s:' + tok); if (p) put(p); else type(' ' + tok + ' '); }
    else if (tok === ',' && T.nextGap(value, caret) > -1) { const r = T.typeOver(value, value.slice(0, caret) + ',' + value.slice(caret), caret + 1); if (!r || r.caret !== T.stepOut(value, caret)) gapFails.push(`${value.slice(0, caret)}|${value.slice(caret)}: a comma and ⇥ go to different places`); caret = T.stepOut(value, caret); }
    else if (tok === ',' || tok === ':') type(tok + ' ');
    else { const p = avail.get('s:' + tok); if (p) put(p); else type(tok); }
  }
  return { value, typed };
}
let pieceSteps = 0, pieceWorksheets = 0, pieceSpans = 0, needTyping = 0;
const pieceFails = [];
for (const file of fs.readdirSync(path.join(SRC, 'exercises')).filter((f) => f.endsWith('.compose.json')).sort()) {
  const key = file.replace('.compose.json', '');
  const set = F.parseFile(fs.readFileSync(path.join(SRC, 'exercises', file), 'utf8'), key);
  const nota = set.notation || 'cc';
  const read = (src) => E.tryParse(src, set.idiom ? nota : undefined);
  pieceWorksheets++;
  E.withNotation(nota, () => {
    for (const g of set.groups || []) for (const p of g.problems || []) {
      if (p.kind !== 'tree' || !p.tree) continue;
      let root, res;
      try { root = F.parseTree(p.tree); res = F.solveTree(root, set); } catch (e) { continue; }
      (function walk(n) {
        (n.children || []).forEach(walk);
        const m = res[n.id];
        const kids = (n.children || []).map((c) => res[c.id]).filter((x) => x && x.term);
        if (!m || !m.term || !kids.length) return;
        const srcs = kids.map((x) => x.term);
        const map = T.names(srcs, E);
        let models;
        try { models = srcs.map((t) => T.model(t, E, map)); } catch (e) { pieceFails.push(`${key} ${p.id} ${n.id}: no model (${e.message})`); return; }
        const srcText = new Set();
        for (const M of models) for (const t of M.toks) srcText.add(t.text);
        for (const M of models) {
          M.toks.forEach((t, i) => {
            const pc = T.pieceAt(M, i);
            // nothing a piece puts in is missing from the formula on screen
            for (const x of T.tokens(pc.insert)) {
              const shown = Object.keys(map).find((k) => map[k] === x) || x;
              if (!srcText.has(shown) && !srcText.has(x) && !/^[.:()\[\],]$/.test(x)) pieceFails.push(`${key} ${p.id} ${n.id}: piece ${pc.insert} brings ${x}, not in ${M.text}`);
            }
            if (!pc.spoken || GLYPHS.test(pc.spoken)) pieceFails.push(`${key} ${p.id}: piece ${pc.insert} has no spoken name: ${pc.spoken}`);
          });
          for (const sp of M.spans) {
            if (!sp.ast) continue;
            pieceSpans++;
            const pc = T.pieceOf(M, sp.a, sp.b);
            if (pc.kind !== 'piece') continue;
            const r = read(pc.insert);
            if (!r.ok || !E.equivACη(r.ast, sp.ast)) pieceFails.push(`${key} ${p.id} ${n.id}: the piece ${pc.insert} of ${M.text} ${r.ok ? 'is another term' : 'does not read (' + r.error + ')'}`);
            if (!pc.spoken || GLYPHS.test(pc.spoken)) pieceFails.push(`${key} ${p.id}: piece ${pc.insert} has no spoken name: ${pc.spoken}`);
          }
        }
        const shown = set.idiom ? m.term : E.prettifyVars(E.normalize(m.term));
        const printed = E.toStr(shown);
        const built = assemble(printed, models);
        pieceSteps++;
        if (built.typed) needTyping++;
        const r = read(built.value);
        if (!r.ok || !E.equivACη(r.ast, shown)) pieceFails.push(`${key} ${p.id} ${n.id}: ${printed} -> ${built.value} ${r.ok ? '(not the same term)' : '(' + r.error + ')'}`);
      })(root);
    }
  });
}
if (gapFails.length) fails.push(...gapFails.slice(0, 10)); else pass++;
if (pieceFails.length) fails.push(...pieceFails.slice(0, 20));
else pass++;
// the answer arranged in place (S96): every piece a tap selects in a printed
// result, and every span it widens to, has its brackets balanced, so moving
// or removing one never splits a bracket from its pair
const balanced = (x) => { let d = 0; for (const ch of x) { if (ch === '(' || ch === '[') d++; else if (ch === ')' || ch === ']') { d--; if (d < 0) return false; } } return d === 0; };
let looseChecked = 0;
const looseFails = [];
for (const file of fs.readdirSync(path.join(SRC, 'exercises')).filter((f) => f.endsWith('.compose.json')).sort()) {
  const key = file.replace('.compose.json', '');
  const set = F.parseFile(fs.readFileSync(path.join(SRC, 'exercises', file), 'utf8'), key);
  E.withNotation(set.notation || 'cc', () => {
    for (const g of set.groups || []) for (const p of g.problems || []) {
      if (p.kind !== 'tree' || !p.tree) continue;
      let res;
      try { res = F.solveTree(F.parseTree(p.tree), set); } catch (e) { continue; }
      for (const id in res) {
        if (!res[id] || !res[id].term) continue;
        const printed = E.toStr(set.idiom ? res[id].term : E.prettifyVars(E.normalize(res[id].term)));
        const L = T.loose(printed);
        for (const sp of L.spans) {
          looseChecked++;
          const [a, b] = T.offsets(L, sp.a, sp.b);
          if (!balanced(printed.slice(a, b))) looseFails.push(`${key} ${p.id}: the span ${printed.slice(a, b)} of ${printed}`);
          else if (!balanced(T.removeSpan(printed, a, b).value)) looseFails.push(`${key} ${p.id}: removing ${printed.slice(a, b)} from ${printed}`);
        }
        L.toks.forEach((t, i) => { const q = T.loosePiece(L, i); if (!L.spans.some((x) => x.a === q.a && x.b === q.b)) looseFails.push(`${key} ${p.id}: the piece at ${t.text} of ${printed} is no span`); });
      }
    }
  });
}
if (looseFails.length) fails.push(...looseFails.slice(0, 10)); else pass++;
{
  const v = 'λx.mischievous(x) ∧ hobbit(x)';
  const L = T.loose(v);
  const chain = (i) => { const out = []; let q = T.loosePiece(L, i); out.push(v.slice(...T.offsets(L, q.a, q.b))); while ((q = T.grow(L, q.a, q.b))) out.push(v.slice(...T.offsets(L, q.a, q.b))); return out.join(' → '); };
  eq('answer: a predicate with its brackets, widening', chain(7), 'hobbit(x) → mischievous(x) ∧ hobbit(x) → λx.mischievous(x) ∧ hobbit(x)');
  eq('answer: a binder with its dot', chain(0), 'λx. → λx.mischievous(x) ∧ hobbit(x)');
  eq('answer: an unfinished answer still has pieces', (() => { const u = 'λx.run(f'; const M = T.loose(u); return M.toks.map((t, i) => { const q = T.loosePiece(M, i); return u.slice(...T.offsets(M, q.a, q.b)); }).join(' | '); })(), 'λx. | λx. | run | ( | f');
  eq('answer: move the binder to the front', T.moveSpan('hobbit(x) ∧ λx.', 12, 15, 0).value, 'λx.hobbit(x) ∧');
  eq('answer: move an operator between two terms', T.moveSpan('p q ∧', 4, 5, 1).value, 'p ∧ q');
  eq('answer: a move inside itself changes nothing', T.moveSpan('run(f)', 0, 6, 3).value, 'run(f)');
  eq('answer: remove takes the space with it', T.removeSpan('run(f) x', 7, 8).value + ' | ' + T.removeSpan('x run(f)', 0, 1).value + ' | ' + T.removeSpan('p ∧ q', 2, 3).value, 'run(f) | run(f) | p q');
  const conv = (x, c) => JSON.stringify(T.convertTyped(x, c, E.asciiToUnicode));
  eq('typed & becomes ∧ at once', conv('p &', 3), '{"value":"p ∧","caret":3}');
  eq('typed -> becomes → with the cursor kept', conv('p -> q', 4), '{"value":"p → q","caret":3}');
  eq('a word being typed is left alone', conv('\\lambda', 7), '{"value":"\\\\lambda","caret":7}');
}

// a piece and its widening, in the order the taps give them
E.withNotation('cc', () => {
  const M = T.model(E.parse('(λxλy.greet(y, x))(f)'), E, {});
  const chain = (i) => { const out = []; let s = T.pieceAt(M, i); out.push(s.insert); while ((s = T.grow(M, s.a, s.b))) out.push(T.pieceOf(M, s.a, s.b).insert); return out.join(' → '); };
  eq('widening from a predicate', chain(4), 'greet(, ) → greet(y, x) → λxλy.greet(y, x) → (λxλy.greet(y, x)) → (λxλy.greet(y, x))(f)');
  eq('widening from a binder', chain(1), 'λx. → λxλy.greet(y, x) → (λxλy.greet(y, x)) → (λxλy.greet(y, x))(f)');
  const pm = T.model(E.parse('λx.wizard(x) ∧ drink(x)'), E, {});
  const c = T.cover(pm, 2, 2, 7, 7);
  eq('shift-click covers both', T.pieceOf(pm, c.a, c.b).insert, 'wizard(x) ∧ drink(x)');
  eq('a piece is spoken as its term', T.pieceOf(pm, c.a, c.b).spoken, 'wizard of x and drink of x');
  eq('the operator piece', T.pieceAt(pm, 6).insert, ' ∧ ');
});
// the evaluation world: shown as w in hk, inserted as w0
E.withNotation('hk', () => {
  const t = E.parse('loyal(w0, x)');
  const M = T.model(t, E, T.names(t, E));
  // S101: the H&K notation reads plain w back as the world w0, so a piece
  // inserts what is shown
  eq('hk world piece', M.toks.map((x, i) => x.text + '=' + T.pieceAt(M, i).insert).join(' '), 'loyal=loyal(, ) (=loyal(w, x) w=w ,=loyal(w, x) x=x )=loyal(w, x)');
  const back = E.tryParse(T.pieceAt(M, 1).insert, 'hk');
  eq('hk world piece reads back as w0', back.ok && E.alphaEqual(back.ast, t), true);
});
// the aps notation: a binder brings its colon, the restrictor in brackets is a piece
E.withNotation('aps', () => {
  const r = E.tryParse('[∃x: Bottle(x)](Fell(x))', 'aps');
  const M = T.model(r.ast, E, {});
  eq('aps binder brings its colon', T.pieceAt(M, 1).insert, '∃x: ');
  eq('aps restrictor is a piece', T.pieceAt(M, 0).insert, '[∃x: Bottle(x)]');
  eq('aps binder deleted whole', T.deleteBack('[∃x: ', 5, 5).value, '[');
});
// editing in the field: brackets come with a predicate, ⇥ steps out, ⌫ by pieces
{
  const M = E.withNotation('cc', () => T.model(E.parse('λx.mischievous(x) ∧ hobbit(x)'), E, {}));
  let v = '', c = 0;
  const tap = (i) => { const r = T.insert(v, c, c, T.pieceAt(M, i)); v = r.value; c = r.caret; };
  tap(0); tap(2); tap(4);
  eq('predicate brings its brackets', v.slice(0, c) + '|' + v.slice(c), 'λx.mischievous(x|)');
  c = T.stepOut(v, c); tap(6); tap(7); tap(9);
  eq('step out, then on', v, 'λx.mischievous(x) ∧ hobbit(x)');
  const back = [];
  c = v.length;
  for (let i = 0; i < 4; i++) { const r = T.deleteBack(v, c, c); v = r.value; c = r.caret; back.push(v.slice(0, c) + '|' + v.slice(c)); }
  eq('delete by pieces', back.join(' ; '), 'λx.mischievous(x) ∧ hobbit(x|) ; λx.mischievous(x) ∧ hobbit(|) ; λx.mischievous(x) ∧ | ; λx.mischievous(x)|');
  eq('no names run together', T.insert('[No', 3, 3, { insert: 'x' }).value, '[No x');
}

// S185: a gap for each place of a predicate
E.withNotation('cc', () => {
  const M = T.model(E.parse('(λyλx.love(w0, x, y))(f)'), E, {});
  let v = '', c = 0;
  const at = (x) => M.toks.findIndex((t) => t.text === x), show = () => v.slice(0, c) + '|' + v.slice(c);
  const tap = (x) => { const r = T.insert(v, c, c, T.pieceAt(M, at(x))); v = r.value; c = r.caret; return show(); };
  const del = () => { const r = T.deleteBack(v, c, c); v = r.value; c = r.caret; return show(); };
  eq('a gap for each place', tap('λx') + ' ' + tap('love'), 'λx.| λx.love(|, , )');
  eq('its spoken name', T.pieceAt(M, at('love')).spoken, 'love, with 3 gaps');
  eq('one name after another fills the gaps', [tap('w0'), tap('x'), tap('f')].join(' ; '), 'λx.love(w0|, , ) ; λx.love(w0, x|, ) ; λx.love(w0, x, f|)');
  eq('⌫ goes back through them', [del(), del(), del(), del(), del(), del()].join(' ; '), 'λx.love(w0, x, |) ; λx.love(w0, x|, ) ; λx.love(w0, |, ) ; λx.love(w0|, , ) ; λx.love(|, , ) ; λx.|');
  const step = (x) => { const k = x.indexOf('|'), y = x.replace('|', ''), n = T.stepOut(y, k); return y.slice(0, n) + '|' + y.slice(n); };
  eq('⇥ to the next gap, then out', [step('love(x|, )'), step('love(x, y|)'), step('love(|x, y)'), step('see(ιx.cat(x|), )'), step('see(ιx.cat(x)|, )'), step('Visited(Jill|)()')].join(' ; '), 'love(x, |) ; love(x, y)| ; love(x, y)| ; see(ιx.cat(x)|, ) ; see(ιx.cat(x), |) ; Visited(Jill)(|)');
  const key = (x, ch) => { const k = x.indexOf('|'), y = x.replace('|', ''), r = T.typeOver(y, y.slice(0, k) + ch + y.slice(k), k + 1); return r ? r.value.slice(0, r.caret) + '|' + r.value.slice(r.caret) : 'typed'; };
  eq('a comma typed at a comma moves past it', [key('love(x|, )', ','), key('love(x|, y)', ','), key('love(x|)', ','), key('love(|, )', ',')].join(' ; '), 'love(x, |) ; typed ; typed ; typed');
  eq('and a bracket at its bracket', [key('love(x, y|)', ')'), key('(λx.run(x|)', ')'), key('Visited(Jill)|()', '('), key('P|(x)', '(')].join(' ; '), 'love(x, y)| ; typed ; Visited(Jill)(|) ; typed');
  const ins = (x, piece) => { const k = x.indexOf('|'), y = x.replace('|', ''), r = T.insert(y, k, k, piece); return r.value; };
  eq('an operator stays in the gap it is in', ins('meet(j|, )', { insert: ' ⊕ ' }), 'meet(j ⊕ , )');
  const press = (x, t) => { const k = x.indexOf('|'), r = T.pressed(x.replace('|', ''), k, t); return r.value.slice(0, r.caret) + '|' + r.value.slice(r.caret); };
  eq('the keys of the palette go by the same rules', [press('love(x|, )', 'y'), press('love(x|, )', ', '), press('love(x|, )', '∧'), press('run(|)', 'x'), press('x|', 'y')].join(' ; '), 'love(x, y|) ; love(x, |) ; love(x∧|, ) ; run(x|) ; xy|');
  eq('a predicate with one gap is as before', T.pieceAt(T.model(E.parse('λx.run(x)'), E, {}), 2).insert, 'run()');
});
E.withNotation('aps', () => {
  const M = T.model(E.tryParse('Visited(Jill)(Jack)', 'aps').ast, E, {});
  eq('SL: a pair of brackets for each place', T.pieceAt(M, 0).insert, 'Visited()()');
  const p = T.insert('Visited(Jill)()', 12, 12, { insert: 'Jack' });
  eq('SL: the second name goes into the second pair', p.value, 'Visited(Jill)(Jack)');
});

// ---- S102: every icon the app names is in its icon set ---------------------
{
  // S104: the set lives in components.jsx and every .jsx file draws from it
  const comp = fs.readFileSync(path.join(SRC, 'components.jsx'), 'utf8');
  const block = comp.slice(comp.indexOf('const ICONS = {'), comp.indexOf('\n};', comp.indexOf('const ICONS = {')));
  const have = new Set([...block.matchAll(/^  '([a-z0-9-]+)':/gm)].map((m) => m[1]));
  const all = fs.readdirSync(SRC).filter((f) => f.endsWith('.jsx')).map((f) => fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n');
  const used = new Set([...all.matchAll(/\bicoL?\('([a-z0-9-]+)'/g), ...all.matchAll(/<Icon name="([a-z0-9-]+)"/g)].map((m) => m[1]));
  // and no pictographic emoji is left in the interface (the legacy /dash page aside)
  const EMOJI = /[\u{1F300}-\u{1FAFF}]/u;
  const withEmoji = fs.readdirSync(SRC).filter((f) => f.endsWith('.jsx') && f !== 'dash.jsx')
    .flatMap((f) => fs.readFileSync(path.join(SRC, f), 'utf8').split('\n').map((l, i) => [f, i + 1, l]))
    .filter(([, , l]) => EMOJI.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l)).map(([f, n]) => f + ':' + n);
  eq('no pictographic emoji in the interface', withEmoji.join(', '), '');
  const missing = [...used].filter((n) => !have.has(n)).sort();
  eq('icon set has ' + have.size + ' icons, every one the app names', missing.join(', '), '');
  eq('icons used', used.size > 20, true);
}

if (fails.length) {
  console.log(`✗ a11y suite: ${fails.length} failed, ${pass} passed\n`);
  for (const f of fails) console.log('  ✗ ' + f);
  process.exit(1);
}
console.log(`✓ a11y suite OK — ${pass} checks (spoken terms and types, ASCII aliases; formula pieces: ${pieceSteps} steps in ${pieceWorksheets} worksheets built from their formulas' pieces, ${needTyping} of them with something typed; ${pieceSpans} sub-term pieces read back; ${looseChecked} answer spans balanced)`);
