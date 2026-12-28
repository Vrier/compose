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
     D. MEANINGS — the search finds, under each worksheet's rules, every target
        of the library but the ones listed here as known faults; a meaning it
        offers is read back as itself; targets are checked with the grader's
        own functions; a scope reading is named as the library names it.
     E. FILES — other files open or are refused with a reason.
     F. KEYS — every exercise and derivation of the library has an id, and the
        keys saved work is stored under are those of test/golden-ids.txt, each
        with its sentence; something put in, taken out or moved, in a file or in
        the editor, moves no other key. After a worksheet or an exercise is
        ADDED, or a sentence reworded: node test/authoring.mjs --update
     G. ENTRIES — an entry taken from another worksheet means there what it means
        here, or is refused with a reason, and no entry already here changes:
        every library worksheet into a new one and into a sample of the others.
     H. CHECK — the check of a whole worksheet finds nothing in the library, and
        finds each fault put into one, at its place.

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
const ok = (cond, name, extra) => { n++; if (!cond) fails.push(name + (extra !== undefined ? '\n      ' + String(extra).slice(0, 400) : '')); return !!cond; };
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

  // S206: a derivation taken down through every exercise and back up again
  {
    const was = keys(j), first = open(text), n = first.groups.reduce((x, g) => x + g.trees.length, 0);
    let gs = first.groups, i = 0, k = 0, steps = 0, clash = false, others = true, m;
    const id = gs[0].trees[0].id;
    const go = (dir) => {
      m = A.moveTree(gs, i, k, dir);
      if (!m) return false;
      gs = m.groups; steps++; i = m.to; k = gs[i].trees.findIndex((t) => t.id === m.id);
      const now = keys(A.writeWorksheet({ ...first, groups: gs }));
      if (now.some(([, ps]) => new Set(ps).size !== ps.length)) clash = true;
      // every other derivation has the key it had, in the exercise it was in
      now.forEach(([g, ps], x) => { const o = was[x][1].filter((_, y) => x || y); if (g !== was[x][0] || o.some((p) => ps.indexOf(p) === -1)) others = false; });
      return true;
    };
    while (go(1)); const down = steps, end = i === gs.length - 1 && k === gs[i].trees.length - 1;
    while (go(-1));
    ok(end && down === n - 1 + gs.length - 1, key + ': a derivation goes to the end of the worksheet, one place at a time', [down, n]);
    ok(!clash, key + ': no two derivations of an exercise have one key on the way');
    ok(others, key + ': the others keep theirs');
    ok(JSON.stringify(keys(A.writeWorksheet({ ...first, groups: gs }))) === JSON.stringify(was) && gs[0].trees[0].id === id, key + ': moved back, it has the key it had');
  }
}
ok(A.wordsIn('[.S [.DP Frodo ] [.VP runs') === 'Frodo runs' && A.wordsIn('') === '' && A.wordsIn('every hobbit') === 'every hobbit', 'the words of a tree, half typed too', [A.wordsIn('[.S [.DP Frodo ] [.VP runs'), A.wordsIn('every hobbit')]);
ok(A.moveTree([{ id: 'a', trees: [{ id: 'x' }] }], 0, 0, 1) === null && A.moveTree([{ id: 'a', trees: [{ id: 'x' }] }], 0, 0, -1) === null, 'there is nowhere past the ends');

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
  const tree = st.groups[0].trees[0].tree, noTr = '[.VP [.DP some_x bottle ] fell ]';
  ok(!sl(tree), 'aps: nothing to say of a good tree', tree);
  ok(sl(noTr, { targets: ['x'] }).via === 'raising' && sl(noTr).level === 'info', 'aps: a base structure composes by raising (S161)', sl(noTr).msg);
  allow.qr = false;
  ok(sl(noTr).level === 'info' && /^Translation stops at/.test(sl(noTr).msg), 'aps: a structure with no translation is an exercise');
  ok(sl(noTr, { targets: ['x'] }).level === 'warn', 'aps: a fault where a target is given');
  allow.qr = true;
  ok(/index of `some_q9`/.test(sl('[.VP [.DP some_q9 bottle ] fell ]').msg), 'aps: an index nobody declared', sl('[.VP [.DP some_q9 bottle ] fell ]').msg);
  ok(/`zork` is not in the lexicon/.test(sl('[.VP zork fell ]').msg), 'aps: a word nobody entered');
}
{ // the lexicon's rows
  const rows = [{ word: 'Bilbo', den: 'bilbo' }, { word: 'runs', den: 'Lx.run(x)' }, { word: 'sees', den: 'Lx.see(x' }, { word: 'walks', den: '', studentWrites: true }, { word: 'waits', den: '' }, { word: 'run,runs', den: 'Lx.run(x)' }];
  const st = { ...A.emptyState(), lex: rows }, set = A.worksheetSet(st), kind = rows.map((r, i) => { const d = A.diagnoseRow(r, i, rows, set); return d ? d.kind : null; });
  ok(JSON.stringify(kind) === JSON.stringify(['undeclared', 'twice', 'unread', 'nokey', null, null]), 'rows are told what is wrong with them', JSON.stringify(kind));
}

/* ---- D. meanings and targets ---------------------------------------------- */
// Targets no derivation reaches, waiting for the owner's decision: none since
// S112. A line is `worksheet | sentence | which target`.
const KNOWN = [];
const unreached = []; let nTargets = 0, nMeanings = 0;
for (const { key, text } of library) {
  const set = F.parseJSON(JSON.parse(text)), allow = A.allowedOn(set), st = open(text);
  // names are entities, and no entry is unreadable, doubled or left to a guess
  const bad = st.lex.map((r, i) => [r, A.diagnoseRow(r, i, st.lex, A.worksheetSet({ ...st, groups: [] }))]).filter((x) => x[1]);
  ok(!bad.length, key + ': its lexicon has nothing to report', bad.map(([r, d]) => r.word + ': ' + d.msg).join(' | '));
  for (const e of set.lexList) if (!set.idiom && e.term && e.term.t === 'sym' && /^[A-Z][a-z]+$/.test(e.words[0])) ok(E.typeToStr(e.type) === 'e', key + ': ' + e.words[0] + ' is an entity', E.typeToStr(e.type));
  for (const g of set.groups) for (const p of g.problems) {
    const found = A.meaningsOf(p.tree, set, allow, { targets: p.targets });
    for (const m of found.list) {
      nMeanings++;
      const back = F.readTarget(set, A.printMeaning(set, m.term));
      ok(back.term && !back.label && F.meetsTarget(m.term, back.term) === true, key + ': a meaning offered is read back', A.printMeaning(set, m.term));
    }
    const near = found.list.filter((m) => !m.far);
    A.checkTargets(p.targets, set, found, p.targetsMode).forEach((c, i) => {
      nTargets++;
      if (c.met === -1) { unreached.push([key, p.gloss, i].join(' | ')); return; }
      ok(!c.issue, key + ': a target with nothing to report', p.gloss + ' ' + (c.issue && c.issue.msg));
      const named = /^\w+ > \w+( \((linear|inverse)\))?$/.test(c.label) && near.length > 1 && A.scopeName(p.tree, set, found.list[c.met].term);
      if (named) ok(named === c.label || named.replace(/ \(.*/, '') === c.label, key + ': the reading is named as the library names it', named + ' / ' + c.label);
    });
  }
}
ok(JSON.stringify(unreached) === JSON.stringify(KNOWN), 'every target is reached but the known ones', unreached.filter((x) => KNOWN.indexOf(x) === -1).concat(KNOWN.filter((x) => unreached.indexOf(x) === -1).map((x) => 'now reached: ' + x)).join('\n      '));
{
  const st = stored(base); st.lex[1].type = 'e'; st.behaviour.qr = true; st.lex.push({ word: 'some', den: 'LP.LQ.Ex[P(x) & Q(x)]' }, { word: 'elf', den: 'Lx.elf(x)' });
  const set = A.worksheetSet({ ...st, groups: [] }), allow = A.allowedOn(set), T = '[.S [.DP every hobbit ] [.VP likes [.DP some elf ] ] ]';
  const found = A.meaningsOf(T, set, allow), names = found.list.map((m) => A.scopeName(T, set, m.term)).sort();
  ok(found.complete && JSON.stringify(names) === '["every > some (linear)","some > every (inverse)"]', 'a scope sentence has its two readings, named', JSON.stringify(names));
  ok(A.meaningsOf(T, set, { ...allow, qr: false }).list.length === 0 && A.meaningsOf(T, set, { ...allow, qr: false, shift: { raiseO: true } }).list.length === 1, 'and none, or one, under narrower rules');
  const chk = (ts, mode) => A.checkTargets(ts, set, found, mode).map((c) => (c.issue ? c.issue.kind : c.met >= 0 ? 'ok' : 'none')).join();
  const lin = 'Ax[hobbit(x) -> Ey[elf(y) & like(x,y)]]', inv = 'Ey[elf(y) & Ax[hobbit(x) -> like(x,y)]]';
  ok(chk(['a: ' + lin, 'b: ' + inv]) === 'ok,ok' && chk([lin]) === 'ok', 'targets that are reached');
  ok(chk([lin, 'b: ' + inv]) === 'unnamed,ok' && chk([lin, inv], 'any') === 'ok,ok', 'a reading with no name shows its formula, unless any one will do');
  ok(chk(['a: ' + lin, 'b: ' + lin]) === 'ok,twice' && chk(['run(f']) === 'unread' && chk(['run(f)']) === 'unreached' && chk(['']) === 'none', 'and the other faults');
  ok(/has type `⟨e,t⟩`, and the tree has type `t`/.test(A.checkTargets(['Lx.run(x)'], set, found)[0].issue.msg), 'a target of another type is told so');
  ok(A.writeTarget(' every > some: ', ' run(f) ') === 'every > some: run(f)' && A.writeTarget('', 'run(f)') === 'run(f)', 'a target is written as the file has it');
  const s2 = stored(st); s2.groups[0].trees[0] = { id: 'a', tree: T, instructions: '', targets: ['', 'x: ', 'a: ' + lin], targetsMode: 'any' };
  const it = A.writeWorksheet(s2).exercises[0].items[0]; ok(JSON.stringify(it.targets) === JSON.stringify(['a: ' + lin]) && it.targetsMode === 'any', 'a row with no meaning yet is not written', JSON.stringify(it.targets));
}
{ // a presupposition's colon is not a label's
  const hk = F.parseJSON(JSON.parse(library.find((w) => w.key === 'hk4-definites').text)), t = F.readTarget(hk, '∃x[cat(x) ∧ ∀y[cat(y) → y=x]] : ιx.cat(x)');
  ok(t.term && !t.label && F.readTarget(hk, 'the cat: ιx.cat(x)').label === 'the cat', 'a presupposition is part of the meaning');
  ok(F.meetsTarget(t.term, null) === 'target-error', 'a target that cannot be read never passes');
}
{ // the index a raised phrase carries
  const pron = F.parseJSON(JSON.parse(library.find((w) => w.key === 'ch7.6-pron').text));
  const idx = (tree, find) => { const r = F.parseTree(tree); let id = null; (function w(n) { if (n.label === 'DP' && JSON.stringify(n).indexOf('"' + find + '"') !== -1 && id === null) id = n.id; (n.children || []).forEach(w); })(r); return F.raiseIndex(pron, r, id); };
  ok(idx('[.S [.DP [.D every ] [.NP dwarf ] ] [.VP [.V trusts ] [.DP themselves1 ] ] ]', 'every') === 1, 'a phrase over a pronoun binds it');
  ok(idx('[.S [.DP he1 ] [.VP [.V fears ] [.DP [.D no ] [.NP creature ] ] ] ]', 'no') === 2, 'a phrase that crosses a pronoun leaves it free');
  ok(idx('[.S [.DP [.D every ] [.NP [.NP dwarf ] [.CP [.C who ] [.LP 1 [.S [.DP t1 ] [.VP [.V trusts ] [.DP himself1 ] ] ] ] ] ] ] [.VP [.V fears ] [.DP [.D no ] [.NP creature ] ] ] ]', 'no') === 2, 'an index bound already is not used again');
  ok(idx('[.S [.DP Frodo ] [.VP [.V fears ] [.DP [.D no ] [.NP creature ] ] ] ]', 'no') === 1, 'and otherwise the first index free');
  ok(F.allSNodes(F.parseTree('[.IP necessarily [.S [.DP a ] b ] ]')).length === 2 && F.allSNodes(F.parseTree('[.t [.T a ] b ]')).length === 1, 'IP and t are clauses a phrase can raise to');
}

/* ---- E. the tree drawn (S112) --------------------------------------------- */
let drawn = 0;
{
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const bare = (n) => ({ id: n.id, ...(n.word !== undefined ? { word: n.word } : { label: n.label }), ...(n.entry !== undefined ? { entry: n.entry } : {}), children: n.children.map(bare) });
  const flat = (list) => list.reduce((a, n) => a.concat([n], flat(n.children)), []);
  const one = (src) => { const r = A.treeSpans(src); return r.length === 1 ? bare(r[0]) : null; };
  for (const { key, text } of library) {
    const set = F.parseJSON(JSON.parse(text)), allow = A.allowedOn(set);
    for (const g of set.groups) for (const p of g.problems) {
      drawn++;
      const src = p.tree, name = key + ' | ' + p.gloss, roots = A.treeSpans(src), nodes = flat(roots), want = F.parseTree(src);
      if (!ok(same(one(src), bare(want)), name + ': the drawing reads the tree the app reads')) { if (roots.length !== 1) continue; }
      ok(nodes.every((n) => (n.word !== undefined ? src.slice(n.wordAt[0], n.wordAt[1]) === n.word : src[n.start] === '[' && src[n.end - 1] === ']' && (n.label === null || src.slice(n.labelAt[0], n.labelAt[1]) === '.' + n.label))), name + ': every node knows where it stands');
      // the drawing marks what the messages say
      const pic = A.treePicture(src, set, allow), look = A.diagnoseTree(src, set, allow, { composes: p.composes }), stops = pic.nodes.filter((x) => x.state === 'stops');
      ok(stops.length > 0 === !!look.stops || set.idiom === 'aps', name + ': a node is marked where composition stops', stops.map((x) => x.name).join());
      ok(!pic.nodes.some((x) => x.state === 'unread'), name + ': no word is marked unread', pic.nodes.filter((x) => x.state === 'unread').map((x) => x.name).join());
      if (look.ok && !look.stops && set.idiom !== 'aps' && !look.issues.length) ok(pic.nodes[0].state === 'ok' || pic.nodes[0].state === 'moved', name + ': the top has a type');
      // places: nodes side by side do not overlap, and words stand in order
      const w = (x) => 30 + x.name.length * 8, at = A.treePlaces(pic, w), lines = {};
      pic.nodes.forEach((x) => { const y = at.at[x.path].y; (lines[y] = lines[y] || []).push([at.at[x.path].x - w(x) / 2, at.at[x.path].x + w(x) / 2]); });
      ok(Object.values(lines).every((l) => l.sort((a, b) => a[0] - b[0]).every((b, i) => b[0] >= -0.01 && b[1] <= at.width + 0.01 && (!i || b[0] >= l[i - 1][1]))), name + ': nodes do not overlap');
      const words = nodes.filter((n) => n.word !== undefined).map((n) => at.at[n.path].x);
      ok(words.every((x, i) => !i || x > words[i - 1]), name + ': the words stand in order');
      // an edit changes its node and no other character
      for (const x of nodes) {
        const r = A.renameNode(src, x.path, x.word !== undefined ? x.word : x.label || 'X'); if (x.label !== null) ok(r.src === src, name + ': a node given its own name changes nothing', r.src);
        const j = A.joinNodes(src, [x.path], 'QP'), top = A.treeSpans(j.src), back = A.liftNode(j.src, x.path).src;
        ok(top.length === 1 && flat(top).length === nodes.length + 1 && back === src, name + ': a node put over another is taken away again', back);
      }
      const leaf = nodes.filter((n) => n.word !== undefined).pop();
      let left = src; for (let k = 0; k < 40 && left; k++) { const l = flat(A.treeSpans(left)).filter((n) => !n.children.length).pop(); left = A.dropNodes(left, [l.path]).src; }
      ok(left === '', name + ': deleting every word leaves nothing', left);
      ok(flat(A.treeSpans(A.dropNodes(src, [leaf.path]).src)).every((n) => n.word !== undefined || n.children.length), name + ': no empty bracket is left behind');
    }
  }
  // half-typed text: every beginning of a tree is drawn, and nothing throws
  const st = stored(base); st.lex[1].type = 'e'; st.behaviour.qr = true; st.lex.push({ word: 'some', den: 'LP.LQ.Ex[P(x) & Q(x)]' }, { word: 'elf', den: 'Lx.elf(x)' });
  const set = A.worksheetSet({ ...st, groups: [] }), allow = A.allowedOn(set), T = '[.S [.DP every hobbit ]\n   [.VP likes [.DP some elf ] ] ]';
  const states = (src, a) => A.treePicture(src, set, a || allow).nodes.map((x) => x.name + (x.state ? ':' + x.state : '')).join(' ');
  for (let k = 0; k <= T.length; k++) { const pic = A.treePicture(T.slice(0, k), set, allow); A.treePlaces(pic, () => 40); ok(pic.nodes.every((x) => x.state !== 'stops'), 'half a tree has not failed yet: ' + T.slice(0, k)); }
  ok(A.treePicture(']] [', set, allow).nodes.length === 1 && A.treePicture('', set, allow).nodes.length === 0 && A.treePicture(T, null, {}).nodes.length === 9, 'and neither do odd ones');
  ok(states(T) === 'S:ok DP:ok every:ok hobbit:ok VP:moved likes:ok DP:ok some:ok elf:ok', 'a node that needs raising is told apart', states(T));
  ok(/VP:stops/.test(states(T, { ...allow, qr: false })) && /S(?!:)/.test(states(T, { ...allow, qr: false })), 'and stops without it', states(T, { ...allow, qr: false }));
  ok(/hobit:unread/.test(states('[.DP every hobit ]')) && !/stops/.test(states('[.DP every hobit ]')), 'a word with no entry is marked, and not what is over it');
  // choosing
  const roots = A.treeSpans(T), loose = A.treeSpans('every hobbit likes Frodo'), pick = (r, ...ps) => ps.reduce((c, p) => A.chooseNode(r, c, p), []).join();
  ok(pick(roots, '0.0', '0.1') === '0.1' && A.chooseNode(roots, ['0.0'], '0.1', true).join() === '0.0,0.1', 'of two daughters one is chosen, or both with Shift');
  ok(pick(loose, '0', '1') === '0,1' && pick(loose, '0', '1', '2') === '0,1,2' && pick(loose, '1', '0') === '0,1' && pick(loose, '0', '2') === '2' && A.chooseNode(loose, ['0'], '3', true).length === 4, 'neighbours are chosen together');
  ok(pick(loose, '0', '0') === '' && pick(loose, '0', '1', '2', '2') === '0,1' && pick(loose, '0', '1', '2', '0') === '1,2' && pick(loose, '0', '1', '2', '1') === '1' && pick(roots, '0.0', '0.1.0') === '0.1.0', 'and let go');
  // a sentence joined into a tree
  let r = A.joinNodes('every hobbit likes Frodo', ['2', '3'], 'VP'); r = A.joinNodes(r.src, ['0', '1'], 'DP'); r = A.joinNodes(r.src, ['0', '1'], 'S');
  ok(r.src === '[.S [.DP every hobbit ] [.VP likes Frodo ] ]' && r.chosen.join() === '0', 'words are joined into a tree', r.src);
  ok(A.renameNode(T, '0.1', ' V.P[ ').src === T && A.renameNode(T, '0.1', '').src === T && A.renameNode(T, '0.1', 'AP').src === T.replace('.VP', '.AP') && A.renameNode('[a b]', '0', 'S').src === '[.S a b]' && A.renameNode('[[a] b]', '0', 'S').src === '[.S [a] b]', 'a label is written without what would break the brackets', A.renameNode('[[a] b]', '0', 'S').src);
  ok(A.renameNode(T, '0.1.0', 'se es=').src === T.replace('likes', 'sees') && A.renameNode('[.S likes=Lx.x; b ]', '0.0', 'sees').src === '[.S sees=Lx.x; b ]', 'and so is a word');
  ok(A.liftNode(T, '0.1').src === '[.S [.DP every hobbit ]\n   likes [.DP some elf ] ]' && A.liftNode(T, '0.1.0').src === T, 'a node taken away leaves its daughters and the line breaks');
  ok(A.dropNodes(T, ['0.1']).src === '[.S [.DP every hobbit ]\n   ]' && A.dropNodes(T, ['0.0.0', '0.0.1']).src === '[.S [.VP likes [.DP some elf ] ] ]'.replace('.S ', '.S \n   '), 'and one deleted takes its words with it', JSON.stringify(A.dropNodes(T, ['0.0.0', '0.0.1']).src));
  const at = (s) => A.pathAtCaret(roots, T.indexOf(s) + 1);
  ok(at('hobbit') === '0.0.1' && at('.VP') === '0.1' && at('.S') === '0' && A.pathAtCaret(A.treeSpans('a b'), 9) === null, 'the caret finds its node');
  ok(same(A.labelsIn([]), ['S', 'CP', 'DP', 'NP', 'VP', 'AP']) && A.labelsIn(['[.IP a [.vP b c ] ]', '[.IP a b ]']).join() === 'S,IP,DP,NP,VP,vP' && A.labelsIn(['[.IP a b ]']).length === 6, 'the labels offered are those in use, then the usual ones', A.labelsIn(['[.IP a [.vP b c ] ]', '[.IP a b ]']).join());
}

/* ---- F. files ------------------------------------------------------------- */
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

/* ---- G. Assign & share (S115) ---------------------------------------------- */
{
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const sheet = (t) => ({ compose: 1, title: t, exercises: [{ title: t }] });
  const loaded = { compose_bundle: 1, title: 'Class', subtitle: 'kept', chapters: [{ prefix: 'ch7', title: 'Seven' }, { prefix: 'ch9', title: 'Nine' }],
    worksheets: [{ key: 'ch7.1-adj', title: 'Edited', content: sheet('EDITED BY INSTRUCTOR'), extra: 1 }, { key: 'ch9-x', title: 'Nine', text: JSON.stringify(sheet('Nine')) }] };
  const rows = A.assignedRows(loaded), lib = { key: 'ch7.3-relcl', title: 'Relatives', text: JSON.stringify(sheet('Relatives')) };
  ok(rows.length === 2 && /EDITED BY INSTRUCTOR/.test(rows[0].text) && rows[1].title === 'Nine', 'a row is the version’s own copy');
  const saved = A.assignedBundle(loaded, loaded, [rows[0], lib], 'Class');
  ok(same(saved.worksheets[0], loaded.worksheets[0]) && same(saved.worksheets[1], lib) && saved.worksheets.length === 2, 'adding a worksheet keeps the edited one, entry and all', JSON.stringify(saved.worksheets));
  ok(saved.subtitle === 'kept' && same(saved.chapters, [loaded.chapters[0]]), 'the bundle keeps its other fields, and the chapters that still have a worksheet');
  const libCopy = { key: 'ch7.1-adj', title: 'Library', text: JSON.stringify(sheet('Library')) };
  ok(/EDITED/.test(JSON.stringify(A.assignedBundle(loaded, loaded, [libCopy], 'Class').worksheets)), 'the library’s worksheet of the same key does not take its place');
  const current = JSON.parse(JSON.stringify(loaded)); current.worksheets[0].content = sheet('EDITED AGAIN'); current.worksheets.push({ key: 'new', title: 'New', content: sheet('New') });
  const late = A.assignedBundle(current, loaded, [rows[0]], 'Class');
  ok(late.worksheets.map((w) => w.key).join() === 'ch7.1-adj,new' && /EDITED AGAIN/.test(JSON.stringify(late)), 'what was edited or added elsewhere since the page opened stays', JSON.stringify(late.worksheets.map((w) => w.key)));
  const fewer = { ...loaded, worksheets: [loaded.worksheets[0]] };
  ok(A.assignedBundle(fewer, loaded, rows.concat([lib]), 'Class').worksheets.map((w) => w.key).join() === 'ch7.1-adj,ch7.3-relcl', 'what was taken out elsewhere stays out (S124)');
  ok(A.contentStamp({ content: { a: 1, b: [{ c: 2, d: 3 }] } }) === A.contentStamp({ text: '{"b":[{"d":3,"c":2}],"a":1}' }) && A.contentStamp({ content: { a: 1 } }) !== A.contentStamp({ content: { a: 2 } }), 'a worksheet is told from another by its content, not by the order of its fields (S124)');
  const old = A.assignedBundle({ compose_bundle: 1, exercises: loaded.worksheets }, { exercises: loaded.worksheets }, rows, 'Class');
  ok(old.exercises === undefined && old.worksheets.length === 2 && old.title === 'Class', 'a bundle that lists its worksheets under exercises is written with worksheets');
}

/* ---- H. The key of a saved worksheet, and undo (S116) ----------------------- */
{
  const step = (doc, editKey, title) => ({ doc, editKey, state: { title } });
  const h = { now: step('b', null, 'B2'), past: [step('a', 'ka', 'A'), step('b', null, 'B1')], future: [step('b', null, 'B3')], typing: null };
  const k = A.keyed(h, 'b', 'kb');
  ok(k.now.editKey === 'kb' && k.past[1].editKey === 'kb' && k.future[0].editKey === 'kb', 'every step of a saved worksheet has its key, so undo never saves a second copy');
  ok(k.past[0].editKey === 'ka' && k.past[0] === h.past[0], 'a worksheet it replaced keeps its own');
  ok(A.keyed(h, 'a', 'z').now.editKey === null && A.keyed(h, 'a', 'z').past[0].editKey === 'z', 'a save that ends after its worksheet was replaced gives the key to that worksheet');
  ok(k.now.state.title === 'B2' && h.now.editKey === null, 'and nothing else changes');
}

/* ---- F. the keys saved work is stored under (S134) ------------------------- */
const keysOf = (o) => F.parseJSON(o).groups.flatMap((g) => g.problems.map((p) => g.id + '/' + p.id));
const itemsOf = (g) => g.derivations || g.items || g.trees;
{
  const GOLD = path.join(HERE, 'golden-ids.txt'), now = new Map();
  for (const { key, text } of library) for (const g of F.parseJSON(JSON.parse(text)).groups) for (const p of g.problems) {
    const k = key + '/' + g.id + '/' + p.id;
    ok(!now.has(k), 'one key, one derivation: ' + k); now.set(k, p.gloss);
  }
  if (process.argv.includes('--update')) {
    const was = fs.existsSync(GOLD) ? fs.readFileSync(GOLD, 'utf8').trim().split('\n').map((l) => l.split('\t')[0]) : [];
    const lost = was.filter((k) => !now.has(k));
    if (lost.length) console.warn('! no longer in the library, so the work saved there is not shown any more: ' + lost.join(', '));
    fs.writeFileSync(GOLD, [...now].map(([k, s]) => k + '\t' + s).join('\n') + '\n');
  }
  const gold = new Map(fs.readFileSync(GOLD, 'utf8').trim().split('\n').map((l) => l.split('\t')));
  for (const [k, s] of gold) ok(now.get(k) === s, k + ': the key still has its sentence', now.has(k) ? JSON.stringify(s) + ' is now ' + JSON.stringify(now.get(k)) + '. If the sentence was only reworded, run with --update; if this is another exercise, give it an id of its own' : 'gone: students have work saved there');
  for (const k of now.keys()) ok(gold.has(k), k + ': a new exercise is entered in golden-ids.txt (run with --update)');
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
for (const { key, text } of library) {
  const j = JSON.parse(text), was = keysOf(j);
  ok(j.exercises.every((g) => g.id && itemsOf(g).every((d) => d.id)), key + ': everything has an id');
  // put a derivation first in every exercise and an exercise first of all, as an author does by hand
  const more = JSON.parse(text);
  for (const g of more.exercises) itemsOf(g).unshift({ id: 'new', tree: itemsOf(g)[0].tree });
  more.exercises.unshift({ id: 'new', title: 'New', items: [{ id: 'new', tree: itemsOf(j.exercises[0])[0].tree }] });
  ok(same(keysOf(more).filter((k) => !k.endsWith('/i-new')), was), key + ': what is put in moves no key');
  // the same with the ids forgotten: what is new never takes a key that is in use
  for (const g of more.exercises) { if (g.id === 'new') delete g.id; for (const d of itemsOf(g)) if (d.id === 'new') delete d.id; }
  const all = keysOf(more);
  ok(new Set(all).size === all.length && was.every((k) => all.includes(k)), key + ': and none is taken where the new ones have no id');

  // a copy from before S134, with no ids, as hosted versions may hold: in the editor
  const bare = JSON.parse(text); for (const g of bare.exercises) { delete g.id; for (const d of itemsOf(g)) delete d.id; }
  const by = keysOf(bare), st = open(bare), g0 = st.groups[0];
  ok(same(A.writeWorksheet(open(bare)), bare), key + ': a copy without ids is written back without them');
  g0.trees.unshift(Object.assign(A.emptyTree(), { tree: g0.trees[0].tree }));
  const put = keysOf(A.writeWorksheet(stored(st)));
  ok(put.length === by.length + 1 && same(put.slice(1), by), key + ': a derivation put in first in the editor leaves the others their keys', put.slice(0, 4).join(' '));
  if (g0.trees.length > 2) {
    const cut = open(bare); cut.groups[0].trees.splice(0, 1);
    ok(same(keysOf(A.writeWorksheet(cut)), by.slice(1)), key + ': one taken out leaves the others their keys');
    const turned = open(bare); turned.groups[0].trees.reverse();
    const n0 = turned.groups[0].trees.length;
    ok(same(keysOf(A.writeWorksheet(turned)), by.slice(0, n0).reverse().concat(by.slice(n0))), key + ': turned round, each keeps its own');
  }
}
{
  const T = '[.S Frodo runs ]', set = (ex) => keysOf({ compose: 1, title: 'T', lexicon: [], exercises: ex });
  ok(same(set([{ id: 'a', items: [{ id: 'ap3', tree: T }, { id: 'g0p1', tree: T }, { id: 'd', tree: T }, { tree: T }, { tree: T }] }]), ['a/ap3', 'a/i-g0p1', 'a/i-d', 'a/ap4', 'a/ap5']), 'an id in the form of a key by place counts in its own exercise only, and nothing else takes it');
  ok(same(set([{ items: [{ tree: T }] }, { id: 'g0', items: [{ tree: T }] }]), ['g1/g1p0', 'g0/g0p0']), 'an exercise with no id does not take the key of one that has it');
  const said = F.parseJSON({ compose: 1, title: 'T', lexicon: [], exercises: [{ id: 'a', items: [{ id: 'd', tree: T }, { id: 'd', tree: T }] }, { id: 'a', items: [{ id: 'd', tree: T }] }] }, undefined, { collect: true });
  ok((said.diagnostics || []).filter((d) => /used twice/.test(d.message || d.msg || '')).length === 2, 'an id used twice is reported', JSON.stringify(said.diagnostics || Object.keys(said)));
}

/* ---- G. entries from another worksheet ------------------------------------ */
let taken = 0, refused = 0;
{
  const means = (a, b) => !!(a && b && a.term && b.term && a.type && b.type) && E.typeToStr(a.type) === E.typeToStr(b.type) && E.equivACη(a.term, b.term);
  const setOf = (st) => A.worksheetSet({ ...st, groups: [] });
  const others = library.map((w) => ({ key: w.key, st: open(w.text) }));
  const fresh = { key: 'a new worksheet', st: Object.assign(A.emptyState(), { title: 'New' }) };
  for (const to of [fresh].concat(others.filter((w, i) => i % 9 === 0))) for (const from of others) {
    if (to === from) continue;
    const name = to.key + ' from ' + from.key, offer = A.entriesOffered(to.st, from.st);
    if (A.idiomOf(to.st) !== A.idiomOf(from.st)) { ok(offer.error && !offer.rows, name + ': the two idioms do not mix'); continue; }
    const picked = offer.rows.filter((r) => r.status === 'new' || r.status === 'differs').map((r) => r.at), next = stored(A.takeEntries(to.st, from.st, offer.rows, picked));
    const was = setOf(to.st), now = setOf(next), there = setOf(from.st), bad = [], coming = new Set(), consts = {};
    for (const r of offer.rows) {
      if (r.status === 'stopped') { refused++; if (!r.note) bad.push(r.words[0] + ' refused with no reason'); continue; }
      if (picked.indexOf(r.at) === -1 || from.st.lex[r.at].kind !== undefined) continue;
      taken++;
      for (const w of r.words) {
        coming.add(w);
        if (r.renamed ? !(now.lex[w].term.name === r.renamed.to && E.typeToStr(now.lex[w].type) === E.typeToStr(there.lex[w].type)) : !means(now.lex[w], there.lex[w])) bad.push(w + ' ↝ ' + r.den);
      }
      if (r.renamed) { if (consts[r.renamed.to] || was.typeEnv[r.renamed.to] !== undefined) bad.push(r.renamed.to + ' is taken'); consts[r.renamed.to] = true; }
    }
    for (const w of Object.keys(was.lex)) if (was.lex[w].term && !coming.has(w) && !means(was.lex[w], now.lex[w])) bad.push('the entry for ' + w + ' has changed');
    ok(!bad.length, name + ': each entry means what it meant', bad.slice(0, 6).join('; '));
  }
  const newOnes = others.filter((w) => !A.idiomOf(w.st)).reduce((a, w) => a.concat(A.entriesOffered(fresh.st, w.st).rows), []);
  ok(newOnes.filter((r) => r.status === 'stopped').length <= 2, 'nearly every entry goes into a new worksheet', newOnes.filter((r) => r.status === 'stopped').map((r) => r.words[0] + ': ' + r.note).join('; '));

  const sheet = (lexicon, domain, tree) => open({ compose: 1, title: 'T', domain: domain || { constants: { e: 'a-d f-s' }, variables: { e: 'x y z', '<e,t>': 'P Q', t: 'p q' } }, lexicon, exercises: [{ id: 'a', items: tree ? [{ id: 'd', tree }] : [] }] });
  const L = (words, denotation) => ({ words, denotation }), row = (to, from, w) => A.entriesOffered(to, from).rows.find((r) => r.words.indexOf(w) !== -1);
  const take = (to, from) => { const o = A.entriesOffered(to, from).rows; return A.takeEntries(to, from, o, o.map((r) => r.at)); };
  // a constant that is someone else's here takes another name
  const fro = row(sheet([L(['Faramir'], 'f')]), sheet([L(['Frodo'], 'f')]), 'Frodo');
  ok(fro.status === 'new' && fro.den === 'fr' && /Faramir/.test(fro.note), 'Frodo comes in as fr where f is Faramir', JSON.stringify(fro));
  ok(row(sheet([L(['Frodo'], 'f')]), sheet([L(['Frodo'], 'f')]), 'Frodo').status === 'here', 'an entry that is here is not offered again');
  // synonyms: only the words that are missing, or the ones replaced
  const some = row(sheet([L(['run'], 'Lx.run(x)')]), sheet([L(['runs', 'run'], 'Ly.run(y)')]), 'runs');
  ok(some.status === 'new' && some.words.join() === 'runs', 'of two synonyms the missing one comes', JSON.stringify(some));
  const old = sheet([L(['run', 'jog'], 'Lx.jog(x)')]), rep = take(old, sheet([L(['run'], 'Lx.run(x)')]));
  ok(rep.lex.map((l) => l.word + '=' + l.den).join() === 'jog=Lx.jog(x),run=Lx.run(x)', 'a word replaced leaves its synonyms their entry', JSON.stringify(rep.lex));
  // letters: declared with the entry, declared again where unused, another where used, refused where free
  const prop = { constants: { e: 'a-d f-s' }, variables: { e: 'x', '<s,t>': 'p', s: 'w' } };
  const bel = sheet([L(['believes'], 'Lp.Lx.believe(x,p)')], prop);
  ok(take(sheet([]), bel).vars.some((v) => v.type === '<s,t>' && v.letters === 'p') && take(sheet([]), bel).vars.some((v) => v.type === 't' && v.letters === 'q'), 'a letter used nowhere is declared again');
  const held = sheet([L(['not'], 'Lp.~p')], { constants: { e: 'a-d f-s' }, variables: { e: 'x', t: 'p', '<s,t>': 'r' } }), b2 = row(held, bel, 'believes');
  ok(b2.status === 'new' && /`r` for `p`/.test(b2.note) && means(setOf(take(held, bel)).lex.believes, setOf(bel).lex.believes), 'a bound letter in use here takes another of its type', JSON.stringify(b2));
  const pro = row(sheet([L(['not'], 'Lp.~p')]), sheet([L(['it'], 'p')], prop), 'it');
  ok(pro.status === 'stopped' && /⟨s,t⟩/.test(pro.note), 'a free one is refused, with its types', JSON.stringify(pro));
  // what the trees want, and an entry begun and not written
  const wants = sheet([L(['Frodo'], 'f')], null, '[.S Frodo runs ]'); wants.lex.push({ word: 'runs', den: '' });
  ok(row(wants, sheet([L(['runs'], 'Lx.run(x)'), L(['sings'], 'Lx.sing(x)')]), 'runs').wanted === true, 'an entry a tree needs is marked');
  ok(take(wants, sheet([L(['runs'], 'Lx.run(x)')])).lex.filter((l) => l.word === 'runs').length === 1, 'and stands in place of the empty row');
}

/* ---- H. the whole worksheet checked --------------------------------------- */
{
  for (const { key, text } of library) { const got = A.checkWorksheet(open(text)); ok(!got.length, key + ': the check finds nothing', got.map((x) => x.kind + ' ' + x.msg).join('; ')); }
  // S209: the example a new worksheet can start from is right, and a copy is the worksheet under another title
  { const st = open(A.starterText()), got = A.checkWorksheet(st); ok(!got.length && st.rules.fa && st.rules.pm && st.rules.nn && !st.rules.pa, 'the small example: the check finds nothing', got.map((x) => x.kind + ' ' + x.msg).join('; ')); }
  // S210: a worksheet in a link comes out as it went in, and with nothing but the fields a link may hold
  {
    const st = open(A.starterText()), back = open(A.fromLink(A.toLink(st)));
    ok(back.title === 'First sentences' && back.lex.map((r) => r.word + r.den).join() === st.lex.map((r) => r.word + r.den).join() && back.groups[0].trees.map((t) => t.tree).join() === st.groups[0].trees.map((t) => t.tree).join() && !A.checkWorksheet(back).length, 'a worksheet goes through a link');
    const odd = Object.assign(A.emptyState(), { title: 'Zoë’s λ', lex: [{ word: 'Zoë', den: 'z1' }], vars: st.vars }); ok(open(A.fromLink(A.toLink(odd))).title === 'Zoë’s λ', 'whatever its letters');
    const link = (j) => '#ws=' + Buffer.from(typeof j === 'string' ? j : JSON.stringify(j)).toString('base64url');
    const full = JSON.parse(A.fromLink(link({ title: 'T', subtitle: 's', reading: { markdown: '<b>' }, idiom: 'aps', lexicon: [{ words: ['a', 3], denotation: 'x', note: 'n' }, { words: 'b' }], exercises: [{ title: 'g', instructions: 'i', items: [{ tree: '[.S a ]', hints: ['h'], sentence: { a: 1 } }] }] })));
    ok(JSON.stringify(Object.keys(full)) === '["compose","title","domain","lexicon","rules","exercises"]' && JSON.stringify(full.lexicon) === '[{"words":["a"],"denotation":"x"}]' && JSON.stringify(full.exercises) === '[{"title":"g","items":[{"sentence":"","tree":"[.S a ]"}]}]', 'only the named fields come out of a link', JSON.stringify(full));
    ok(A.fromLink('#g0.g0p1') === null && A.fromLink('') === null && ['#ws=', '#ws=!!', '#ws=abc', link('null'), link('[]'), link('{}'), link({ lexicon: 4, exercises: 'x', domain: null }), '#ws=' + 'A'.repeat(60001)].every((x) => A.fromLink(x) === ''), 'a link that holds no worksheet is told apart');
  }
  { const { key, text } = library[0], a = JSON.parse(A.copyText(text, key)), b = JSON.parse(text); ok(a.title === b.title + ' (copy)' && JSON.stringify({ ...a, title: 0 }) === JSON.stringify({ ...b, title: 0 }), 'a copy differs from its worksheet in the title only'); }
  const j = () => ({ compose: 1, title: 'T', domain: { constants: { e: 'a-d f-s' }, variables: { e: 'x' } }, lexicon: [{ words: ['Frodo'], denotation: 'f' }, { words: ['runs'], denotation: 'Lx.run(x)' }], rules: { composition: { functionApplication: true } }, exercises: [{ id: 'a', items: [{ id: 'd', tree: '[.S Frodo runs ]', targets: ['run(f)'] }] }] });
  const said = (change, opts) => { const w = j(); change(w); return A.checkWorksheet(open(w), opts).map((x) => x.kind + '@' + JSON.stringify(x.at)); };
  const is = (name, change, want, opts) => { const got = said(change, opts); ok(same(got, want), 'the check: ' + name, got.join(' ')); };
  is('a sound worksheet', () => {}, []);
  is('no title', (w) => { w.title = ''; }, ['notitle@{"title":true}']);
  is('an entry that cannot be read', (w) => { w.lexicon.push({ words: ['sings'], denotation: 'Lx.sing(x' }); }, ['unread@{"row":2}']);
  is('a word with no entry', (w) => { w.exercises[0].items[0].tree = '[.S Frodo walks ]'; }, ['unknown@{"tree":[0,0]}']);
  is('a target out of reach', (w) => { w.exercises[0].items[0].targets = ['walk(f)']; }, ['unreached@{"tree":[0,0]}']);
  is('a tree that stops', (w) => { w.exercises[0].items.push({ id: 'e', tree: '[.S runs runs ]' }); }, ['ruleoff@{"tree":[0,1]}']);
  is('no tree at all', (w) => { w.exercises[0].items = []; }, ['noexercise@{"group":0}']);
  is('an exercise with none', (w) => { w.exercises.push({ id: 'b', title: 'B', items: [] }); }, ['empty@{"group":1}']);
  is('a letter at two types', (w) => { w.domain.variables = { e: 'x', '<e,t>': 'P Q', '<<e,t>,t>': 'Q' }; }, ['twotypes@{"title":true}']);
  { // S219: the reader says so too, and the same whichever key comes first, since a hosted copy has them in the server's order
    const says = (vars) => F.parseJSON(Object.assign(j(), { domain: { variables: vars } }), 'T', { collect: true }).diagnostics.filter((d) => d.level === 'error').map((d) => d.path + ' ' + d.message).join(';');
    const a = says({ '<e,t>': 'P Q', '<<e,t>,t>': 'Q' }), b = says({ '<<e,t>,t>': 'Q', '<e,t>': 'P Q' });
    ok(a === b && /"Q" is declared at two types/.test(a) && !says({ '<e,t>': 'P Q', 'et': 'Q' }) && !says({ '<e,t>': 'P Q' }), 'a letter at two types is an error of the file, in either order', a + ' | ' + b);
  }
  { // S220: the letters added with one press never leave one at two types, nor change an entry
    const twice = (st) => A.checkWorksheet(st).filter((x) => x.kind === 'twotypes').map((x) => x.msg).join(' '), rows = (st) => st.vars.map((r) => r.type + ':' + r.letters).join(' ');
    const press = (st, p) => Object.assign({}, st, { vars: A.addLetters(st, p.letters, p.type) }), prop = A.VAR_PRESETS.find((p) => p.type === '<s,t>');
    const fresh = open(A.starterText());
    for (const p of A.VAR_PRESETS) { const st = press(fresh, p); ok(!twice(st) && A.checkWorksheet(st).length === 0, 'the button ' + p.label, twice(st) || A.checkWorksheet(st).map((x) => x.msg).join(' ')); }
    const all = A.VAR_PRESETS.reduce(press, fresh);
    ok(!twice(all) && A.checkWorksheet(all).length === 0, 'every button in turn', twice(all) + rows(all));
    ok(/<s,t>:p q$/.test(rows(press(fresh, prop))) && !/(^| )t:/.test(rows(press(fresh, prop))), 'p and q in no entry change their type', rows(press(fresh, prop)));
    const nec = (st, den) => Object.assign({}, st, { lex: st.lex.concat([{ word: 'necessarily', den }]) }), typed = (st) => { const e = A.worksheetSet(st).lex.necessarily; return e && e.type ? E.typeToStr(e.type) : 'none'; };
    const worlds = press(fresh, A.VAR_PRESETS.find((p) => p.type === 's'));
    ok(typed(press(nec(worlds, 'λp.∀w[p(w)]'), prop)) === '⟨⟨s,t⟩,t⟩', 'an entry written before the press takes the letter at its new type', typed(press(nec(worlds, 'λp.∀w[p(w)]'), prop)));
    const busy = nec(fresh, 'λp.¬p'), after = press(busy, prop);
    ok(typed(busy) === '⟨t,t⟩' && typed(after) === '⟨t,t⟩' && !twice(after) && /<s,t>:p′ q$/.test(rows(after)), 'a letter that an entry uses keeps its type, and the new one has a prime', typed(after) + ' ' + rows(after));
  }
  is('a section the notes have not', (w) => { w.exercises[0].items[0].reading = { section: '2' }; }, ['nosection@{"tree":[0,0]}'], { sections: ['1'] });
}

if (fails.length) { console.error('✗ authoring suite: ' + fails.length + ' of ' + n + ' checks failed\n    - ' + fails.join('\n    - ')); process.exit(1); }
console.log('✓ authoring suite OK — ' + n + ' checks (' + library.length + ' worksheets round-trip, ' + looked + ' library trees read, ' + nTargets + ' targets against ' + nMeanings + ' meanings found, ' + drawn + ' trees drawn and edited, the messages and their repairs; ' + taken + ' entries taken into other worksheets, ' + refused + ' refused)');
