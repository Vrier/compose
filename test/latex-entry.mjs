/* ===========================================================================
   COMPOSE — LaTeX and other keyboards in an answer (S213)

     A. COPY AND PASTE — what COMPOSE prints as LaTeX (E.toLaTeX) for every formula
        of the library, in the worksheet's own notation, is read back as that formula.
     B. COMMANDS — each command and each other way of typing a symbol is the formula
        with the symbol in it; a command that is not one is refused by its name.
     C. TYPING — the symbol comes once the command is finished, never halfway.

   No external dependencies.
   =========================================================================== */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(HERE, '..', 'compose'), EX = path.join(SRC, 'exercises');
globalThis.window = globalThis;
window.LC_FILES = {}; window.LC_ORDER = [];
['engine.js', 'lcformat.js', 'exercises.js', 'feedback.js', 'tiles.js'].forEach((f) => vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f }));
const E = window.LC, F = window.LCFormat, B = window.ComposeFeedback, T = window.LCTiles, X = String.raw;
let n = 0; const fails = [];
const ok = (c, name, extra) => { n++; if (!c) fails.push(name + (extra !== undefined ? '\n      ' + String(extra).slice(0, 300) : '')); };

/* ---- A. what is copied can be pasted ---------------------------------------- */
let terms = 0; const done = new Set();
for (const f of fs.readdirSync(EX).filter((x) => x.endsWith('.compose.json'))) {
  const r = F.parseFile(fs.readFileSync(path.join(EX, f), 'utf8'), f), set = r.set || r, all = set.lexList.map((e) => e.term);
  for (const g of set.groups) for (const p of g.problems) if (p.tree) { let s = {}; try { s = F.solveTree(F.parseTree(p.tree), set); } catch (e) { s = {}; } for (const id in s) if (s[id]) all.push(s[id].term); }
  for (const t of all) {
    if (!t) continue;
    const str = F.printIn(set, t), key = set.notation + str; if (done.has(key)) continue; done.add(key);
    const typed = F.parseIn(set, str); if (!typed.ok) continue;            // a formula the reader does not take as it is printed either
    const tex = E.withNotation(set.notation, () => E.toLaTeX(t)), back = F.parseIn(set, tex); terms++;
    ok(back.ok && F.printIn(set, back.ast) === F.printIn(set, typed.ast), f + ': ' + tex + ' is not ' + str, back.ok ? F.printIn(set, back.ast) : back.error);
  }
}
ok(terms > 2000, 'the library has formulas to try: ' + terms);

/* ---- B. each way of typing it ------------------------------------------------ */
const same = (a, b, mode, opts) => { const x = E.tryParse(a, mode, opts), y = E.tryParse(b, mode, opts); ok(x.ok && y.ok && JSON.stringify(x.ast) === JSON.stringify(y.ast), a + ' is read as ' + b, x.error || y.error || E.toStr(x.ast)); };
const P = 'P(x)', Q = 'Q(x)', two = { '∧': ['land', 'wedge', 'and'], '∨': ['lor', 'vee', 'or'], '→': ['to', 'rightarrow', 'Rightarrow', 'implies', 'longrightarrow', 'imp'], '↔': ['leftrightarrow', 'Leftrightarrow', 'iff'] };
for (const op in two) for (const c of two[op]) { same(P + ' \\' + c + ' ' + Q, P + op + Q); same(P + '\\' + c + ' ' + Q, P + op + Q); }
for (const [c, op] of [['neq', '≠'], ['ne', '≠'], ['leq', '≤'], ['le', '≤'], ['geq', '≥'], ['ge', '≥'], ['subseteq', '⊆'], ['oplus', '⊕'], ['cap', '∩'], ['cup', '∪'], ['lt', '<'], ['gt', '>']]) same('x \\' + c + ' y', 'x ' + op + ' y');
for (const [a, b] of [
  [X`\lambda x.smoke(x)`, 'λx.smoke(x)'], [X`\lambdax.smoke(x)`, 'λx.smoke(x)'], [X`\lambda x_{1}.smoke(x_{1})`, 'λx1.smoke(x1)'], [X`\lambda x\lambda y.\,see(x,y)`, 'λxλy.see(x,y)'],
  [X`\forall x[P(x) \rightarrow \exists y[R(x,y)]]`, '∀x[P(x) → ∃y[R(x,y)]]'], [X`\nexists x[P(x)]`, '¬∃x[P(x)]'], [X`\iota x[P(x)]`, 'ιx[P(x)]'], [X`\lnot P(x)`, '¬P(x)'], [X`\neg\exists x.P(x)`, '¬∃x.P(x)'],
  [X`x \not= y`, 'x ≠ y'], [X`\not P(x)`, '¬P(x)'], [X`t^\prime = t`, "t' = t"], [X`t^{\prime\prime} = t`, "t'' = t"], [X`\lvert x \rvert = 2`, '|x| = 2'], [X`\left(P(x)\right) \land Q(x)`, '(P(x)) ∧ Q(x)'], [X`\Big[P(x)\Big]`, '[P(x)]'],
  [X`\mathit{smoke}(x)`, 'smoke(x)'], [X`\lambda x.\textsf{evil\_wizard}(x)`, 'λx.evil_wizard(x)'], [X`$\lambda x.smoke(x)$`, 'λx.smoke(x)'], [X`\(P(x)\ \land\; Q(x)\)`, 'P(x) ∧ Q(x)'], [X`{\ast}P(x)`, '∗P(x)'], [X`\partial(P(x)) \land Q(x)`, '∂(P(x)) ∧ Q(x)'], [X`\tau(e) \subseteq t`, 'τ(e) ⊆ t'], [X`P(x) \lor \top`, 'P(x) ∨ ⊤'],
  // pasted from a book or a slide
  ['∀𝑥[𝑃(𝑥) ⇒ 𝑄(𝑥)]', '∀x[P(x) → Q(x)]'], ['P(x) ⇔ Q(x)', 'P(x) ↔ Q(x)'], ['𝜆𝑥.ℎ(𝑥)', 'λx.h(x)'], ['λx.\u200bsmoke(x)', 'λx.smoke(x)'], ['∼P(x)', '¬P(x)'], ['t′ = t″', "t' = t''"], ['λx₁.smoke(x₁)', 'λx1.smoke(x1)'],
  // what a phone or another keyboard types
  ['t’ = t', "t' = t"], ['λt’.P(t’)', "λt'.P(t')"], ['P(x) —> Q(x)', 'P(x) → Q(x)'], ['P(x) --> Q(x)', 'P(x) → Q(x)'], ['smoke（x）', 'smoke(x)'], ['∀x【P（x）】', '∀x[P(x)]'],
  ['P(x) && Q(x)', 'P(x) ∧ Q(x)'], ['P(x) || Q(x)', 'P(x) ∨ Q(x)'], ['P(x) /\\ Q(x)', 'P(x) ∧ Q(x)'], ['P(x) \\/ Q(x)', 'P(x) ∨ Q(x)'], ['x != y', 'x ≠ y'], ['x =/= y', 'x ≠ y'], ['x /= y', 'x ≠ y'], ['x >= y', 'x ≥ y'],
]) same(a, b);
same(X`[\exists x\colon \mathit{Cat}(x)](\mathit{Run}(x))`, '[∃x: Cat(x)](Run(x))', 'aps'); same(X`Cat(x) \land Run(x)`, 'Cat(x) & Run(x)', 'aps'); same(X`Cat \sqcap Run`, 'Cat ⊓ Run', 'aps');
// a Lambda Calculator file: its own escapes and its Greek letters stay what they are
for (const o of [{ syntax: 'lc' }, { syntax: 'lc', single: true }]) { same(X`\lambda x_{1}.\exists y[P(x_{1}) \Leftrightarrow Q(y)]`, 'Lx1.Ey[P(x1) <-> Q(y)]', undefined, o); same('Lt’.P(t’)', "Lt'.P(t')", undefined, o); }
ok(E.tryParse(X`HUGG\ING(x)`, undefined, { syntax: 'lc' }).ast.fn.name === 'HUGGING', 'an escaped capital of a Lambda Calculator file'); ok(E.tryParse(X`\phi(x)`, undefined, { syntax: 'lc' }).ast.fn.name === 'φ', 'and a Greek letter');
// refused by name
for (const c of ['in', 'notin', 'phi', 'foral', 'supset', 'equiv']) for (const set of [null, { idiom: 'aps', notation: 'aps' }]) { const m = B.unreadable(set, 'P(x) \\' + c + ' y'); ok(m === '“\\' + c + '” is not a symbol here.', '\\' + c + ' is refused by its name', m); }

/* ---- C. while it is typed ------------------------------------------------------ */
for (const [src, want] of [[X`\forall x.P(x)\leftrightarrow Q(x)`, '∀ x.P(x)↔ Q(x)'], [X`P(x) \land Q(x)`, 'P(x) ∧ Q(x)'], [X`\exists x_{12}[P(x_{12}) \rightarrow \neg Q]`, '∃ x_12[P(x_12) → ¬ Q]'], ['t’ = t', "t' = t"]]) {
  let v = '', c = 0; const halfway = [];
  for (const ch of src) { const r = T.convertTyped(v.slice(0, c) + ch + v.slice(c), c + 1, E.asciiToUnicode); v = r.value; c = r.caret; halfway.push(v); }
  ok(v === want && c === v.length, src + ', key by key', v + ' | ' + c); ok(!halfway.some((x) => /≤|∈/.test(x)), 'and nothing else on the way', halfway.join(' '));
}

if (fails.length) { console.error('✗ LaTeX entry suite: ' + fails.length + ' of ' + n + ' checks failed\n    - ' + fails.slice(0, 25).join('\n    - ')); process.exit(1); }
console.log('✓ LaTeX entry suite OK — ' + n + ' checks (' + terms + ' formulas of the library copied as LaTeX and read back)');
