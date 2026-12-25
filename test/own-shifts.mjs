/* ===========================================================================
   COMPOSE — type shifts an author defines (S188)

   A worksheet may define type shifts of its own in `rules.ownShifts`: a name, the
   type it applies to and the one it gives, both with Greek letters for any type, and
   a function. These checks hold:

     A. TYPES — how a type is written, and what a letter stands for.
     B. THE DEFINITION — the function has to agree with the types stated; each
        way it does not is named; a type it settles need not be written.
     C. THE BUILT-IN SHIFTS AGAIN — each of ours that can be written so, defined
        by an author, gives every library entry what ours gives it.
     D. THE FILE — what is read, what is refused, and what is as before.
     E. THE TREE — where it is offered, the red X, the pointer, when a derivation
        is finished, the readings, the lighting and the card.
     F. THE EDITOR — the way there and back, the meanings, the messages, the check.

   No external dependencies.
   =========================================================================== */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'compose');
globalThis.window = globalThis;
window.LC_FILES = {}; window.LC_ORDER = [];
['engine.js', 'lcformat.js', 'exercises.js', 'readings.js', 'links.js', 'cards.js', 'feedback.js', 'authoring.js'].forEach((f) => vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f }));
const E = window.LC, F = window.LCFormat, R = window.ComposeReadings, L = window.ComposeLinks, C = window.ComposeCards, A = window.ComposeAuthoring;
let n = 0; const fails = [];
const ok = (c, name, extra) => { n++; if (!c) fails.push(name + (extra !== undefined ? '\n      ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 400) : '')); return !!c; };
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name, JSON.stringify(a) + ' for ' + JSON.stringify(b));
const ty = (t) => (t ? E.typeToStr(t) : null);

/* ---- A. types ------------------------------------------------------------- */
eq(['e', 'et', '<e,t>', '⟨e, t⟩', '<et,t>', 'σ', '<σ,<e,τ>>', '\\sigma', '<sigma,t>', '<<v,t>,<i,<s,t>>>'].map((s) => ty(F.readShiftType(s))),
  ['e', '⟨e,t⟩', '⟨e,t⟩', '⟨e,t⟩', '⟨⟨e,t⟩,t⟩', 'σ', '⟨σ,⟨e,τ⟩⟩', 'σ', '⟨σ,t⟩', '⟨⟨v,t⟩,⟨i,⟨s,t⟩⟩⟩'], 'types as they are written');
eq(['', '<e,t', 'e,t', '<e,>', '<e,t>>', 'E', '<e;t>', '<,t>'].map((s) => F.readShiftType(s)), Array(8).fill(null), 'and what is no whole type');
const T = (s) => F.readShiftType(s), m = (a, b) => { const r = F.matchType(T(a), T(b)); return r && Object.fromEntries(Object.entries(r).map(([k, v]) => [k, ty(v)])); };
eq([m('<σ,t>', '<e,t>'), m('<σ,σ>', '<e,e>'), m('<σ,σ>', '<e,t>'), m('σ', '<e,<e,t>>'), m('<σ,τ>', 'e'), m('e', 't')], [{ σ: 'e' }, { σ: 'e' }, null, { σ: '⟨e,⟨e,t⟩⟩' }, null, null], 'a letter stands for one type throughout');

/* ---- B. the definition ---------------------------------------------------- */
const env = A.worksheetSet({ ...A.emptyState(), lex: [{ word: 'Al', den: 'a' }] });
const read = (from, to, denotation, set) => F.readOwnShift(set || env, { id: 'x', name: 'X', from, to, denotation });
const says = (...a) => { const r = read(...a); return r.op ? r.op.input + ' → ' + r.op.output : r.problems.map((p) => p.kind + '@' + p.field).join(); };
eq(says('<σ,τ>', '<<e,σ>,<e,τ>>', 'Lf.Lg.Lx.f(g(x))'), '⟨σ,τ⟩ → ⟨⟨e,σ⟩,⟨e,τ⟩⟩', 'Geach');
eq(says('<σ,<e,τ>>', '<<e,σ>,<e,τ>>', 'Lf.Lg.Lx.f(g(x))(x)'), '⟨σ,⟨e,τ⟩⟩ → ⟨⟨e,σ⟩,⟨e,τ⟩⟩', 'z');
eq(says('<e,<e,t>>', '', 'LR.Lx.R(x)(x)'), '⟨e,⟨e,t⟩⟩ → ⟨e,t⟩', 'a type the function settles is worked out');
eq([says('<e,t>', 'e', 'LP.Ex.P(x)'), says('σ', '', 'LP.Ex.P(x)'), says('<e,t>', '', 'Lp.~p'), says('<e,t>', '', 'a'), says('e', '', 'Lx.LP.P(x)'), says('e', '<<e,σ>,σ>', 'Lx.LP.P(x)'), says('<e,t', '', 'LP.P'), says('<e,t>', '<e', 'LP.P'), says('<e,t>', '', 'LP.('), says('<e,t>', '', ''), says('', '', 'LP.P'), says('<e,t>', '', 'LP.P(P)')],
  ['gives@to', 'takes@from', 'takes@from', 'function@denotation', 'open@to', 'unknown@to', 'from@from', 'to@to', 'read@denotation', 'noterm@denotation', 'nofrom@from', 'types@denotation'], 'each fault is named where it is');
eq([read('e', '', 'Lx.LP.P(x)').guess, read('<σ,τ>', '', 'Lf.Lg.Lx.f(g(x))').guess], ['⟨⟨e,t⟩,t⟩', '⟨⟨e,σ⟩,⟨e,τ⟩⟩'], 'and where the type is open, the usual one is named');
ok(read('<e,t>', '<e,t>', 'LP.Lx.[P(x) & near(x)]').op.undeclared.join() === 'near', 'a name nobody declared is reported');
ok(read('<<v,t>,t>', '', 'LP.P(Lx.⊤)').op, 'a letter of the function has the type the function gives it, whatever the worksheet has declared');

/* ---- C. the built-in shifts again ----------------------------------------- */
const EX = path.join(SRC, 'exercises'), library = fs.readdirSync(EX).filter((f) => f.endsWith('.compose.json')).sort().map((f) => F.parseJSON(JSON.parse(fs.readFileSync(path.join(EX, f), 'utf8')))).filter((s) => !s.idiom);
const GENERAL = { 'ec-e': ['<e,t>', 't'], raiseS: ['<σ,<e,t>>', '<σ,<<<e,t>,t>,t>>'], qc: ['<<v,t>,t>', 't'] };
let compared = 0;
for (const sh of F.SHIFTERS) {
  const [from, to] = GENERAL[sh.key] || [sh.input, sh.output];
  if (!from || sh.key === 'eq' || sh.key === 'freeR') continue;      // these two hold constants of the worksheet
  const r = read(from, to, sh.key === 'ec-e' ? 'LP.Ex.P(x)' : sh.term);
  if (!ok(r.op, sh.name + ' can be defined by an author', r.problems)) continue;
  for (const set of library) for (const e of set.lexList) {
    if (!e.term || !e.type || !F.applicableShifts(e.type).includes(sh)) continue;
    if (GENERAL[sh.key] && !r.op.matchFun(e.type)) continue;      // ours takes more types than one function can
    const a = F.applyShift(sh, e.term, e.type), b = r.op.matchFun(e.type) && F.applyShift(r.op, e.term, e.type);
    compared++;
    if (!b || ty(a.type) !== ty(b.type) || !E.equivACη(a.term, b.term)) { ok(false, sh.name + ' on ' + e.words[0], [ty(a.type), b && ty(b.type)]); break; }
  }
}
ok(compared > 500, 'over the entries of the library', compared);

/* ---- D. the file ---------------------------------------------------------- */
const REFL = { id: 'refl', name: 'Reflexive', from: '<e,<e,t>>', to: '<e,t>', denotation: 'LR.Lx.R(x)(x)', says: 'both arguments are the same' };
const SOME = { id: 'some', name: 'Some', from: '<σ,t>', to: 't', denotation: 'LP.Ex.P(x)' };
const file = (own, more) => ({ compose: 1, title: 'T', domain: { constants: { e: 'a b' }, variables: { e: 'x y' } }, lexicon: [{ words: ['Al'], denotation: 'a' }, { words: ['shaves'], denotation: 'Ly.Lx.shave(x,y)' }, { words: ['rains'], denotation: 'Lx.rain(x)' }],
  rules: { composition: { functionApplication: true }, typeShifts: [], ...(own ? { ownShifts: own } : {}) },
  exercises: [{ id: 'g', items: [{ id: 'd', tree: '[.S Al shaves ]', targets: ['shave(a,a)'] }, { id: 'r', tree: '[.S rains ]' }] }], ...more });
const open = (j) => F.parseJSON(j, undefined, { collect: true }), errs = (j) => open(j).diagnostics.filter((d) => d.level === 'error').map((d) => d.path);
const { set } = open(file([REFL]));
eq([set.ownShifts.map((o) => o.key), set.config.shift['own-refl'], errs(file([REFL]))], [['own-refl'], true, []], 'read, and on');
ok(open(file([{ ...REFL, off: true }])).set.config.shift['own-refl'] === false, 'or off');
eq([errs(file([{ ...REFL, id: 'no good' }])), errs(file([REFL, REFL])), errs(file([{ ...REFL, to: 'e' }])), errs(file('x'))], [['rules.ownShifts[0].id'], ['rules.ownShifts[1].id'], ['rules.ownShifts[0].to'], ['rules.ownShifts']], 'what is refused, and where');
ok(!open(file([{ ...REFL, to: 'e' }])).set.ownShifts.length, 'a shift that is refused is not offered');
ok(!open(file()).set.ownShifts && F.shiftersOf(open(file()).set) === F.SHIFTERS, 'a worksheet with none is as before');
ok(library.every((s) => !s.ownShifts), 'and so is the library');

/* ---- E. the tree ---------------------------------------------------------- */
const tree = F.parseTree('[.S Al shaves ]'), [al, shaves] = tree.children, allow = { ...set.config }, verb = F.leafMeaning(set, shaves);
eq(F.applicableShifts(verb.type, set).filter((s) => allow.shift[s.key]).map((s) => s.name), ['Reflexive'], 'offered where its type fits');
ok(!F.applicableShifts(verb.type).some((s) => s.own), 'and nowhere else');
{
  const bad = F.parseTree('[.S shaves shaves ]'), sum = open(file([{ id: 'c', name: 'C', from: '<e,<e,t>>', to: '<<e,<e,t>>,t>', denotation: 'LR.LQ.Ex.[R(x)(x) & Q(x)(x)]' }])).set;
  ok(F.compositionReach(bad, set, { ...allow }).failures.length === 1, 'two relations do not compose by Reflexive');
  ok(!F.compositionReach(bad, sum, { ...sum.config }).failures.length, 'and do by a shift that takes the other');
  const w = F.waysOn(sum, bad, bad, { typeOf: (x) => (x === bad ? null : verb.type), raises: () => false }, sum.config);
  ok(w.shift.length === 2, 'which the pointer names once every rule is refused', w);
  // a shift over any type can make more types than are kept: no X on what is not known to fail
  const wide = open(file([{ id: 'l', name: 'L', from: 'σ', to: '<<σ,t>,t>', denotation: 'Lx.Lf.f(x)' }, { id: 'u', name: 'U', from: 'σ', to: '<σ,t>', denotation: 'Lx.Ly.(y=x)' }, { id: 'k', name: 'K', from: 'σ', to: '<e,σ>', denotation: 'Lx.Ly.x' }, { id: 'h', name: 'H', from: 'σ', to: '<<e,t>,σ>', denotation: 'Lx.LP.x' }], {})).set;
  const deep = F.parseTree('[.S [.A Al shaves ] [.B shaves shaves ] ]');
  let r = null; const t0 = Date.now(); try { r = F.compositionReach(deep, wide, { ...wide.config, pm: false }); } catch (e) { r = e; }
  ok(r && r.failures && Date.now() - t0 < 4000, 'four shifts over any type are searched in time', String(Date.now() - t0));
}
{
  const some = open(file([SOME])).set, pr = some.groups[0].problems[1];
  eq([F.rootTypes(some, pr, some.config), F.rootTypes(set, set.groups[0].problems[1], set.config)].map((x) => x.map(ty)), [['t'], ['t', '⟨e,t⟩']], 'a clause that a shift would close is not finished without it');
}
const res = F.applyShift(set.ownShifts[0], verb.term, verb.type), shifted = { term: res.term, type: res.type, rule: 'Reflexive', shifted: true, op: 'own-refl', baseMeaning: verb, shiftChain: [{ term: res.term, type: res.type, rule: 'Reflexive', op: 'own-refl' }] };
eq([E.toStr(res.term), ty(res.type)], ['λx.shave(x, x)', '⟨e,t⟩'], 'what it makes of the verb');
const app = F.applicable([F.leafMeaning(set, al), res])[0].result, done = { [al.id]: F.leafMeaning(set, al), [shaves.id]: shifted, [tree.id]: { term: app.term, type: app.type, rule: 'FA' } };
ok(F.meetsTarget(app.term, F.readTarget(set, 'shave(a,a)').term) === true, 'and of the sentence');
eq([R.wayOf(tree, null, done).how, R.wayOf(tree, null, done).route], ['Reflexive on shaves', 'shift'], 'how a reading was reached names it');
{
  const M = L.model(set, tree, (x) => done[x.id] || null);
  ok(M.lost === 0 && M.at[shaves.id].parts.length === 2, 'the lighting follows a shift of the worksheet’s own', M.lost);
  const c = C.shiftCard('own-refl', verb, set.ownShifts[0]);
  ok(c.title === 'Reflexive' && c.formula && c.here && ty(c.here.type) === '⟨e,t⟩', 'its card says what it makes of the node');
  ok(C.cardFor(C.shiftKey(set, 'own-refl')).title === 'Reflexive' && C.shiftKey(set, 'lift') === 'shift:lift', 'and it has one wherever its name stands');
}

/* ---- F. the editor -------------------------------------------------------- */
{
  const stored = (x) => JSON.parse(JSON.stringify(x)), st = stored(A.openWorksheet(JSON.stringify(file([REFL]))).state);
  eq(A.writeWorksheet(st), file([REFL]), 'opened and written back unchanged');
  const other = stored(st); other.own[0].says = 'Another line';
  eq(A.writeWorksheet(other).rules.ownShifts, [{ ...REFL, says: 'Another line' }], 'an edit changes its field alone');
  const none = stored(st); none.own = [];
  ok(!('ownShifts' in A.writeWorksheet(none).rules), 'and none leaves no trace');
  const fromLib = A.openWorksheet(fs.readFileSync(path.join(EX, 'ch6.1-fa.compose.json'), 'utf8')).state; fromLib.own = [{ id: 'q', name: 'Q', from: 'e', to: '<e,t>', den: 'Lx.Ly.(y=x)', says: '' }];
  ok(A.writeWorksheet(fromLib).id === undefined && A.allowedOn(A.worksheetSet(fromLib)).shift['own-q'], 'one added to a library worksheet takes effect');
  const s = A.worksheetSet(st), a = A.allowedOn(s), found = A.meaningsOf('[.S Al shaves ]', s, a, {});
  eq(found.list.map((x) => x.str + ' ' + x.shifts), ['shave(a, a) own-refl'], 'the meanings of a tree count it');
  eq(A.checkWorksheet(st), [], 'the check finds nothing');
  const off = stored(st); off.own[0].off = true; const os = A.worksheetSet(off);
  ok(A.diagnoseTree('[.S shaves shaves ]', os, A.allowedOn(os), {}).stops, 'switched off, it does not count');
  const wrong = stored(st); wrong.own[0].to = 'e';
  ok(A.checkWorksheet(wrong).some((x) => x.at.shift === 0 && x.level === 'error'), 'one that cannot be used is in the check');
  ok(A.ownIssues(s, { id: 'z', name: 'lift', from: 'e', to: 'e', den: 'Lx.x' }, []).some((x) => x.kind === 'twice'), 'and so is a name that is another shift’s');
  eq(A.ownTried(s, s.ownShifts[0]).map((x) => x.word), ['shaves'], 'the entries it applies to');
}

if (fails.length) { console.error('✗ own shifts suite: ' + fails.length + ' of ' + n + ' checks failed\n    - ' + fails.join('\n    - ')); process.exit(1); }
console.log('✓ own shifts suite OK — ' + n + ' checks (types, the definition, ' + compared + ' library entries shifted by ours and by an author’s, the file, the tree, the editor)');
