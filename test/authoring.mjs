/* ===========================================================================
   COMPOSE — the worksheet editor's model (S110)

   compose/authoring.js turns a file into the editor's state and back, builds
   the set a student gets, and says what is wrong with a tree. These checks hold:

     A. ROUND TRIP — every library worksheet opened and written back, through
        the JSON the browser's storage puts it through, is the same file; an
        edit to one part leaves every other part as it was; and the written
        worksheet means what the original means.
     B. RULES — the switches the editor shows are the rules the app applies,
        and changing one changes what the app applies.
     C. MESSAGES — each fault is named for what it is, each repair offered
        repairs it, and no library tree is reported as faulty.
     D. FILES — other files open or are refused with a reason.

   No external dependencies.
   =========================================================================== */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, '..', 'compose');
globalThis.window = globalThis;
window.LC_FILES = {}; window.LC_ORDER = [];
const load = (f) => vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f });
['engine.js', 'lcformat.js', 'exercises.js', 'authoring.js'].forEach(load);
const E = window.LC, F = window.LCFormat, D = window.LCData, A = window.ComposeAuthoring;

let n = 0; const fails = [];
const ok = (cond, name, extra) => { n++; if (!cond) fails.push(name + (extra !== undefined ? '\n      ' + String(extra).slice(0, 400) : '')); };
const stored = (state) => JSON.parse(JSON.stringify(state));
const open = (text) => { const r = A.openWorksheet(typeof text === 'string' ? text : JSON.stringify(text)); if (r.error) throw new Error(r.error); return stored(r.state); };
const EX = path.join(SRC, 'exercises');
const library = fs.readdirSync(EX).filter((f) => f.endsWith('.compose.json')).sort().map((f) => ({ key: f.replace('.compose.json', ''), text: fs.readFileSync(path.join(EX, f), 'utf8') }));

/* ---- A. round trip -------------------------------------------------------- */
const drop = (o, k) => { const c = { ...o }; delete c[k]; return c; };
for (const { key, text } of library) {
  const j = JSON.parse(text), st = open(text), w = A.writeWorksheet(st);
  ok(JSON.stringify(w) === JSON.stringify(j), key + ': opened and written back unchanged', Object.keys({ ...w, ...j }).filter((k) => JSON.stringify(w[k]) !== JSON.stringify(j[k])).join(', '));

  // the title, and nothing else
  const t = stored(st); t.title = 'Another title';
  ok(JSON.stringify(drop(A.writeWorksheet(t), 'title')) === JSON.stringify(drop(j, 'title')) && A.writeWorksheet(t).title === 'Another title', key + ': a new title changes the title alone');

  // one derivation's sentence: its other fields and every other derivation stay
  const s = stored(st), g = s.groups[0], list = (o) => o.exercises[0].derivations || o.exercises[0].items;
  g.trees[0].instructions = 'A new sentence';
  const w2 = A.writeWorksheet(s), was = list(j)[0], now = list(w2)[0];
  ok(F.parseJSON(w2).groups[0].problems[0].gloss === 'A new sentence' && JSON.stringify(drop(now, 'sentence')) === JSON.stringify(drop(was, 'sentence')), key + ': a new sentence changes the sentence alone');
  ok(JSON.stringify(list(w2).slice(1)) === JSON.stringify(list(j).slice(1)) && JSON.stringify(w2.exercises.slice(1)) === JSON.stringify(j.exercises.slice(1)), key + ': the other derivations stay');

  // a new entry in the lexicon: the entries already there stay
  const l = stored(st); l.lex.push({ word: 'zork', den: j.idiom ? 'Zork' : 'Lx.zork(x)' });
  const w3 = A.writeWorksheet(l);
  ok(JSON.stringify(w3.lexicon.slice(0, -1)) === JSON.stringify(j.lexicon) && JSON.stringify(drop(w3, 'lexicon')) === JSON.stringify(drop(j, 'lexicon')), key + ': a new entry leaves the rest');

  // an edited entry keeps the fields the editor does not show
  const i = Math.max(0, j.lexicon.findIndex((e) => e.displayAs && e.denotation)), d = stored(st);
  d.lex[i].den = j.idiom ? 'Jack' : 'Lx.zork(x)';
  const e2 = A.writeWorksheet(d).lexicon[i];
  ok(e2.denotation === d.lex[i].den && JSON.stringify(drop(e2, 'denotation')) === JSON.stringify(drop(j.lexicon[i], 'denotation')), key + ': an edited entry keeps its other fields');

  // saved work is keyed by exercise and derivation: an edit must not move the keys
  const keys = (o) => F.parseJSON(o).groups.map((x) => [x.id, x.problems.map((p) => p.id)]);
  ok(JSON.stringify(keys(w2)) === JSON.stringify(keys(j)), key + ': the keys of saved work stay');

  // moving an exercise carries its key with it
  if (j.exercises.length > 1) {
    const m = stored(st); m.groups.unshift(m.groups.pop());
    const a = keys(j), b = keys(A.writeWorksheet(m));
    ok(JSON.stringify(b) === JSON.stringify([a[a.length - 1]].concat(a.slice(0, -1))), key + ': a moved exercise keeps its key');
  }
}

/* ---- B. rules ------------------------------------------------------------- */
const RULES = ['fa', 'pm', 'nn', 'pa', 'ifa'];
for (const { key, text } of library) {
  const j = JSON.parse(text), st = open(text), app = D.defaultAllowed(F.parseJSON(j));
  if (j.idiom) { ok(F.SL_RULES && Object.keys(F.SL_RULES).every((k) => st.rules[k] === !!F.parseJSON(j).config[k]), key + ': the switches are the book’s rules'); continue; }
  const shifts = F.SHIFTERS.map((s) => s.key);
  ok(RULES.every((k) => !!st.rules[k] === !!app[k]) && !!st.behaviour.qr === !!app.qr && shifts.every((k) => !!st.shifts[k] === !!(app.shift && app.shift[k])), key + ': the switches show what the app applies');
  // switch one rule and one shift over; the app must follow, whatever its table says of the id
  const c = stored(st); c.rules.ifa = !c.rules.ifa; c.shifts.lift = !c.shifts.lift;
  const after = D.defaultAllowed(F.parseJSON(A.writeWorksheet(c)));
  ok(!!after.ifa === c.rules.ifa && !!after.shift.lift === c.shifts.lift && ['fa', 'pm', 'nn', 'pa'].every((k) => !!after[k] === !!app[k]) && !!after.qr === !!app.qr
    && shifts.filter((k) => k !== 'lift').every((k) => !!after.shift[k] === !!(app.shift && app.shift[k])), key + ': a changed rule is the rule the app applies');
}
{
  const st = A.emptyState();
  st.lex = [{ word: 'Frodo', den: 'f' }, { word: 'runs', den: 'Lx.run(x)', studentWrites: true }];
  Object.assign(st.groups[0], { title: 'A', instructions: 'Compose.' });
  Object.assign(st.groups[0].trees[0], { tree: '[.S Frodo runs ]', targets: ['run(f)'], hints: ['one', ''] });
  const set = A.worksheetSet(st), p = set.groups[0].problems[0];
  ok(set.notation === 'cc' && set.syntax === undefined && set.config && set.config.fa && !set.config.pa, 'the set under Test has the worksheet’s notation, reader and rules');
  ok(set.lexList[1].studentWrites && p.targets[0] === 'run(f)' && p.hints.length === 1 && set.groups[0].directions === 'Compose.', 'and its entries to write, targets, hints and instructions');
  st.groups[0].trees.unshift({ id: 'x', instructions: 'no tree yet', tree: '' });
  ok(A.placeIn(st, 0, 1).problem === 0 && A.placeIn(st, 0, 0) === null, 'a derivation is found though one before it has no tree');
  const hk = open(library.find((w) => w.key === 'hk2-fa').text);
  ok(A.worksheetSet(hk).notation === 'hk', 'an H&K worksheet stays in H&K notation');
}

/* ---- C. messages ---------------------------------------------------------- */
let looked = 0;
for (const { key, text } of library) {
  const st = open(text), set = A.worksheetSet({ ...st, groups: [] }), allow = A.allowedOn(set);
  for (const g of st.groups) for (const t of g.trees) {
    const d = A.diagnoseTree(t.tree, set, allow, { composes: t.composes, targets: t.targets, lex: st.lex });
    looked++;
    const bad = d.issues.filter((x) => x.level !== 'info');
    ok(!bad.length, key + ': ' + t.tree, bad.map((x) => x.msg).join(' | '));
    if (t.composes === false) ok(d.stops && /Composition stops at/.test(d.issues[0].msg), key + ': says where it stops', t.tree);
  }
}
const base = A.emptyState();
base.lex = [['Frodo', 'f'], ['Bilbo', 'bilbo'], ['runs', 'Lx.run(x)'], ['hobbit', 'Lx.hobbit(x)'], ['brave', 'Lx.brave(x)'], ['every', 'LP.LQ.Ax[P(x) -> Q(x)]'],
  ['likes', 'Lx.Ly.like(y,x)'], ['sees', 'Lx.see(x'], ['walks', '']].map(([word, den]) => ({ word, den }));
const look = (tree, patch, opts) => { const st = stored(base); if (patch) patch(st); const set = A.worksheetSet({ ...st, groups: [] }); return A.diagnoseTree(tree, set, A.allowedOn(set), { lex: st.lex, ...opts }); };
const says = (tree, kind, re, patch, opts) => { const d = look(tree, patch, opts); ok(d.issues[0] && d.issues[0].kind === kind && re.test(d.issues[0].msg), kind + ' for ' + tree, JSON.stringify(d.issues.map((i) => [i.kind, i.msg]))); return d; };
const mends = (tree, i, result) => { const f = look(tree).issues[0].fixes[i]; ok(f && f.src === result, 'repair of ' + tree, f && f.src); ok(look(result).ok, 'and the repaired tree composes: ' + result); };

ok(look('[.S Frodo runs ]').ok && !look('[.S Frodo runs ]').issues.length && look('Frodo').ok && !look('').issues.length, 'nothing to say of a good tree, a word, or nothing');
says('[.S [.DP Frodo ] [.VP runs ]', 'closing', /^One closing bracket is missing: `\[\.S` is still open/); mends('[.S [.DP Frodo ] [.VP runs ]', 0, '[.S [.DP Frodo ] [.VP runs ] ]');
says('[.S [.VP [.V runs', 'closing', /^Three closing brackets are missing: `\[\.S`, `\[\.VP` and `\[\.V`/);
says('[.S Frodo runs ] ]', 'extra', /one closing bracket too many/); mends('[.S Frodo runs ] ]', 0, '[.S Frodo runs ]');
says('[.S Frodo ] [.VP runs ]', 'after', /`\[\.VP runs \]` is left out/);
says('Frodo runs', 'nobracket', /starts with a bracket/);
says('[.S Frodo [.VP ] ]', 'bare', /`VP` has nothing under it/);
says('[S [DP Frodo ] [VP runs ] ]', 'label', /`S`, `DP` and `VP` have no dot/); mends('[S [DP Frodo ] [VP runs ] ]', 0, '[.S [.DP Frodo ] [.VP runs ] ]');
says('[.S .DP Frodo ]', 'label', /`\.DP` is a label with no bracket/);
says('[.S [.DP every hobbt ] runs ]', 'unknown', /^`hobbt` is not in the lexicon/); mends('[.S [.DP every hobbt ] runs ]', 0, '[.S [.DP every hobbit ] runs ]');
says('[.S frodo runs ]', 'unknown', /`frodo`/); mends('[.S frodo runs ]', 0, '[.S Frodo runs ]');
{ const d = says('[.S [.DP the wizard ] runs ]', 'unknown', /^`the` and `wizard` are not in the lexicon/); ok(JSON.stringify(d.issues[0].fixes[0].add) === '["the","wizard"]', 'words are added together'); }
ok(A.replaceWord('[.runs [.S runs runs2 ] ]', 'runs', 'x') === '[.runs [.S x runs2 ] ]', 'a word is replaced, a label and a longer word are not');
says('[.S Frodo sees ]', 'unread', /The entry for `sees` cannot be read: Expected \)/);
says('[.S Frodo walks ]', 'noden', /`walks` has no denotation yet/);
says('[.S Frodo runs likes ]', 'daughters', /`S` has three daughters/);
says('[.S Bilbo runs ]', 'undeclared', /`bilbo` is not a declared constant/);
ok(look('[.S Bilbo runs ]', (s) => { s.lex[1].type = 'e'; }).ok, 'typing the constant mends it');
says('[.S Frodo Frodo ]', 'stops', /Composition stops at `S`: `Frodo` has type `e` and `Frodo` has type `e`\. If that is intended/);
says('[.S Frodo Frodo ]', 'stops', /has type `e`\.$/, null, { composes: false });
says('[.S Frodo runs ]', 'composes', /marked Does not compose/, null, { composes: false });
const OBJ = '[.S Frodo [.VP likes [.DP every hobbit ] ] ]';
{
  const d = says(OBJ, 'ruleoff', /needs Quantifier Raising, which is switched off/);
  ok(JSON.stringify(d.issues[0].fixes[0].rules) === '["qr"]', 'the fix switches on the rule named');
  const on = look(OBJ, (s) => { s.behaviour.qr = true; });
  ok(on.issues.length === 1 && on.issues[0].via === 'raising' && on.issues[0].level === 'info', 'and then the tree composes by raising');
  ok(look(OBJ, (s) => { s.shifts.raiseO = true; }).issues[0].via === 'shift', 'or by a type shift that is on');
  ok(JSON.stringify(look('[.S [.DP every hobbit ] [.LP 1 [.S t_1 [.VP likes [.DP every hobbit ] ] ] ] ]').issues[0].rules) === '["qr"]', 'raising brings Predicate Abstraction with it');
  says('[.S [.DP Frodo ] [.VP runs ] ]', 'ruleoff', /needs Non-Branching Nodes/, (s) => { s.rules.nn = false; });
  says('[.S [.DP every [.NP brave hobbit ] ] runs ]', 'ruleoff', /needs Function Application and Predicate Modification/, (s) => { s.rules.fa = false; s.rules.pm = false; });
}
{ // the aps idiom
  const st = open(library.find((w) => w.key === 'aps3.2-quantifiers').text), set = A.worksheetSet({ ...st, groups: [] }), allow = A.allowedOn(set);
  const sl = (tree, opts) => A.diagnoseTree(tree, set, allow, { lex: st.lex, ...opts }).issues[0];
  const tree = st.groups[0].trees[0].tree, noTr = st.groups.find((g) => /no translation/.test(g.title)).trees[0].tree;
  ok(!sl(tree), 'aps: nothing to say of a good tree', tree);
  ok(sl(noTr).level === 'info' && /^Translation stops at/.test(sl(noTr).msg), 'aps: a structure with no translation is an exercise');
  ok(sl(noTr, { targets: ['x'] }).level === 'warn', 'aps: a fault where a target is given');
  ok(/index of `some_q9`/.test(sl('[.VP [.DP some_q9 bottle ] fell ]').msg), 'aps: an index nobody declared', sl('[.VP [.DP some_q9 bottle ] fell ]').msg);
  ok(/`zork` is not in the lexicon/.test(sl('[.VP zork fell ]').msg), 'aps: a word nobody entered');
}
{ // the lexicon's rows
  const rows = [{ word: 'Bilbo', den: 'bilbo' }, { word: 'runs', den: 'Lx.run(x)' }, { word: 'sees', den: 'Lx.see(x' }, { word: 'walks', den: '', studentWrites: true }, { word: 'waits', den: '' }, { word: 'run,runs', den: 'Lx.run(x)' }];
  const st = { ...A.emptyState(), lex: rows }, set = A.worksheetSet(st), kind = rows.map((r, i) => { const d = A.diagnoseRow(r, i, rows, set); return d ? d.kind : null; });
  ok(JSON.stringify(kind) === JSON.stringify(['undeclared', 'twice', 'unread', 'nokey', null, null]), 'rows are told what is wrong with them', JSON.stringify(kind));
}

/* ---- D. files ------------------------------------------------------------- */
ok(/not valid JSON/.test(A.openWorksheet('{"compose": 1,').error) && /set of worksheets/.test(A.openWorksheet('{"compose_bundle":1}').error) && /no lexicon and no exercises/.test(A.openWorksheet('{"a":1}').error)
  && /no exercises/.test(A.openWorksheet('A shopping list').error) && /empty/.test(A.openWorksheet(' ').error), 'a file that is no worksheet is refused with the reason');
{
  const r = A.openWorksheet(fs.readFileSync(path.join(HERE, 'fixtures', 'lambda-calculator', 'declared.txt'), 'utf8')), set = A.worksheetSet(r.state);
  ok(r.leftOut === 5 && set.syntax === undefined && E.typeToStr(set.lex.likes.type) === '⟨e,⟨e,t⟩⟩' && E.typeToStr(set.lex.Bo.type) === 'e', 'a Lambda Calculator file is rewritten, and what is left out is counted');
}
{ // a draft kept by the editor before S110 still opens and writes
  const old = { title: 'Old', lex: [{ word: 'Frodo', den: 'f' }, { word: 'runs', den: 'Lx.run(x)' }], groups: [{ id: 'g', title: 'A', trees: [{ id: 't', instructions: 'Frodo runs', tree: '[.S Frodo runs ]', expected: '', note: '' }] }],
    vars: A.defaultVars(), consts: [], rules: { fa: true, pm: true, nn: true, pa: false, ifa: false, ops: A.allOps() }, shifts: {}, behaviour: { qr: false, autoNN: false }, reading: { markdown: '' } };
  const w = A.writeWorksheet(old), set = F.parseJSON(w), r = F.parseTree(set.groups[0].problems[0].tree);
  ok(w.domain.constants.e.split(' ').length === 18 && F.solveTree(r, set)[r.id].type === 't' && !w.reading, 'a draft from before S110 writes the worksheet it did');
  ok(A.signature(old) === A.signature(stored(old)) && A.signature(old) !== A.signature({ ...old, title: 'New' }), 'a signature follows what is written');
}

if (fails.length) { console.error('✗ authoring suite: ' + fails.length + ' of ' + n + ' checks failed\n    - ' + fails.join('\n    - ')); process.exit(1); }
console.log('✓ authoring suite OK — ' + n + ' checks (' + library.length + ' worksheets round-trip, ' + looked + ' library trees read, the messages and their repairs)');
