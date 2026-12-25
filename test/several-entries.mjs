/* ===========================================================================
   COMPOSE — words with several entries (S187)

   A lexicon entry marked "alternative" stands beside the other entries of its
   words, and the student chooses one at the leaf. These checks hold:

     A. THE FILE — which words have a choice, what is read as before, and what
        is said of a mark that cannot be used.
     B. THE TREE — the solver takes the entry that reaches the reading asked
        for; the search for a red X counts every entry; where every rule is
        refused, the pointer names a word whose other entry helps.
     C. THE READINGS — two readings of one tree by its entries: how each was
        reached, and that the word asks again for the second.
     D. THE LIGHTING — an entry of the Lexicon tab lights the leaves that have it.
     E. THE EDITOR — the meanings of a tree with a choice, their names, the
        messages, the check, the way there and back, and entries taken over.

   No external dependencies.
   =========================================================================== */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'compose');
globalThis.window = globalThis;
window.LC_FILES = {}; window.LC_ORDER = [];
['engine.js', 'lcformat.js', 'exercises.js', 'readings.js', 'links.js', 'feedback.js', 'authoring.js'].forEach((f) => vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f }));
const E = window.LC, F = window.LCFormat, R = window.ComposeReadings, L = window.ComposeLinks, A = window.ComposeAuthoring, B = window.ComposeFeedback;
let n = 0; const fails = [];
const ok = (c, name, extra) => { n++; if (!c) fails.push(name + (extra !== undefined ? '\n      ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 400) : '')); return !!c; };
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name, JSON.stringify(a) + ' for ' + JSON.stringify(b));

const HIM = '[.S Boromir [.VP loves him ] ]', BANK = '[.S [.DP the bank ] opens ]';
const file = (more) => ({ compose: 1, title: 'T', domain: { constants: { e: 'b k' }, variables: { e: 'x y', '<e,t>': 'P' } },
  lexicon: [{ words: ['Boromir'], denotation: 'b' }, { words: ['him', 'he'], denotation: 'b', alternative: true }, { words: ['him'], denotation: 'k', alternative: true }, { words: ['loves'], denotation: 'Ly.Lx.love(x,y)' },
    { words: ['the'], denotation: 'LP.Ix.P(x)' }, { words: ['bank'], denotation: 'Lx.Ly.bank_of(x,y)', alternative: true }, { words: ['bank'], denotation: 'Lx.shore(x)' }, { words: ['opens'], denotation: 'Lx.open(x)' }],
  rules: { composition: { functionApplication: true } },
  exercises: [{ id: 'a', items: [{ id: 'd', sentence: 'Boromir loves him.', tree: HIM, targets: ['self: love(b,b)', 'king: love(b,k)'] }, { id: 'e', tree: BANK, targets: ['open(Ix.shore(x))'] }] }], ...more });
const read = (j) => F.parseJSON(j, undefined, { collect: true });
const { set, diagnostics } = read(file()), str = (m) => (m && m.term ? E.toStr(m.term) : null);

/* ---- A. the file ---------------------------------------------------------- */
eq(Object.keys(set.lexAlts), ['him', 'bank'], 'him and bank have a choice; he, with one entry, has none');
eq(set.lexAlts.him.map((e) => e.src), ['b', 'k'], 'in the order of the file');
ok(!diagnostics.filter((d) => d.level === 'error').length, 'and nothing is wrong with it', diagnostics);
{ const j = file(); j.lexicon.forEach((e) => { delete e.alternative; }); const s = read(j).set; ok(!s.lexAlts && s.lex.him.src === 'k' && s.lex.bank.src === 'Lx.shore(x)', 'with no mark the last entry holds, as before'); }
{ const j = file(); j.lexicon[1].alternative = 'yes'; ok(read(j).diagnostics.some((d) => d.level === 'error' && /alternative/.test(d.path)), 'the mark is true or false'); }
{ const j = file(); j.lexicon[2].studentWrites = true; const r = read(j); ok(!r.set.lexList[2].studentWrites && r.diagnostics.some((d) => /several entries/.test(d.message)), 'an entry among several is not left for the student', r.diagnostics); }
{ const j = file(); j.lexicon.splice(2, 1); ok(!read(j).set.lexAlts.him, 'a word marked and left with one entry has no choice'); }

/* ---- B. the tree ---------------------------------------------------------- */
const him = F.parseTree(HIM), bank = F.parseTree(BANK), term = (s) => F.readTarget(set, s).term;
const leaf = (root, w) => (function find(x) { return x.word === w ? x : (x.children || []).reduce((a, c) => a || find(c), null); })(root);
eq(str(F.solveTree(him, set)[him.id]), 'love(b, b)', 'with nothing asked for, the first entry that composes');
eq(str(F.solveTree(him, set, [term('love(b,k)')])[him.id]), 'love(b, k)', 'the entry that gives the reading asked for');
eq(str(F.solveTree(him, set, [term('love(k,k)')])[him.id]), 'love(b, b)', 'and the first again where none does');
eq(str(F.solveTree(bank, set)[bank.id]), 'open(ιx.shore(x))', 'an entry of the wrong type is passed over');
ok(!F.compositionReach(bank, set, { fa: true }).failures.length, 'no red X where one entry composes');
{
  const the = bank.children[0], got = {}, sol = F.solveTree(bank, set), b = leaf(bank, 'bank');
  const types = (i) => ({ typeOf: (x) => (x.id === b.id ? set.lexAlts.bank[i].type : sol[x.id] ? sol[x.id].type : null), others: (x) => (x.id === b.id ? set.lexAlts.bank.filter((_, k) => k !== i).map((e) => e.type) : []), raises: () => false });
  eq(F.waysOn(set, bank, the, types(0), { fa: true }).entry, [b.id], 'where every rule is refused, the word whose other entry helps');
  eq(F.waysOn(set, bank, the, { ...types(0), others: null }, { fa: true }).entry, [], 'nothing where the page asks for none');
}
ok(/entry you chose for “him”/.test(B.unmatched(set, term('love(b,b)'), ['love(b,k)'], {}, ['him'])), 'a derivation that misses its target points at the entry', B.unmatched(set, term('love(b,b)'), ['love(b,k)'], {}, ['him']));

/* ---- C. the readings ------------------------------------------------------ */
const work = (i) => { const sol = F.solveTree(him, set, [term(i ? 'love(b,k)' : 'love(b,b)')]), out = {}; Object.keys(sol).forEach((id) => { if (F.findNodeById(him, id).children.length || id === leaf(him, 'him').id) out[id] = { term: sol[id].term, type: sol[id].type, rule: sol[id].rule, ...(sol[id].alt === undefined ? {} : { alt: sol[id].alt }) }; }); return out; };
{
  const pr = set.groups[0].problems[0], one = work(0), way = R.wayOf(him, null, one), v = R.judge(pr, set, [], one[him.id].term, way.route);
  eq([way.how, way.route, v.kind, v.t], ['him as b', 'plain', 'new', 0], 'the first reading, and how it was reached');
  const kept = R.keptOf(him, null, one);
  ok(!kept[leaf(him, 'him').id] && !kept[him.id] && !kept[him.children[1].id], 'the word asks again, and what stands over it is composed again', Object.keys(kept));
  const two = work(1), found = [{ t: 0, route: way.route, tree: null, meanings: one }];
  eq([R.wayOf(him, null, two).how, R.judge(pr, set, found, two[him.id].term, 'plain').t], ['him as k', 1], 'and the other entry gives the second');
}

/* ---- D. the lighting ------------------------------------------------------ */
{
  const TWO = F.parseTree('[.S him [.VP loves him ] ]'), sol = F.solveTree(TWO, set, [term('love(b,k)')]), M = L.model(set, TWO, (x) => sol[x.id] || null);
  const [s, o] = [TWO.children[0].id, TWO.children[1].children[1].id];
  eq([L.leavesOf(M, ['him'], { him: 0 }), L.leavesOf(M, ['him'], { him: 1 }), L.leavesOf(M, ['him'])], [[s], [o], [s, o]], 'an entry stands where it was chosen');
  eq(L.wordLink(M, [o], 'tree').alts, { him: [1] }, 'and a leaf names its entry');
}

/* ---- E. the editor -------------------------------------------------------- */
{
  const stored = (x) => JSON.parse(JSON.stringify(x)), open = (j) => stored(A.openWorksheet(JSON.stringify(j)).state);
  const st = open(file()), s = A.worksheetSet(st), allow = A.allowedOn(s);
  eq(A.writeWorksheet(st), file(), 'opened and written back unchanged');
  const m = A.meaningsOf(HIM, s, allow, {}).list;
  eq([m.map((x) => x.str), A.pickNames(m)], [['love(b, b)', 'love(b, k)'], ['him as b', 'him as k']], 'each meaning, named by its entry');
  eq(A.checkWorksheet(st), [], 'the check finds nothing');
  eq(st.lex.map((r) => A.choiceOf(r, st.lex)), [0, 2, 2, 0, 0, 2, 2, 0], 'which rows are among several');
  const plain = open((() => { const j = file(); j.lexicon.forEach((e) => { delete e.alternative; }); return j; })()), said = A.diagnoseRow(plain.lex[1], 1, plain.lex, A.worksheetSet(plain));
  ok(said.kind === 'twice' && said.fixes[0].choose === 'him', 'an entry given twice offers the choice', said);
  const on = { ...plain, lex: A.offerChoice(plain.lex, 'him', true) };
  ok(A.worksheetSet(stored(on)).lexAlts.him.length === 2 && !A.diagnoseRow(on.lex[1], 1, on.lex, A.worksheetSet(on)), 'which makes it one');
  eq(A.writeWorksheet({ ...on, lex: A.offerChoice(on.lex, 'him', false) }), A.writeWorksheet(plain), 'and can be taken back');
  // taken into another worksheet
  const other = open({ compose: 1, title: 'O', domain: { constants: { e: 'b k m' }, variables: { e: 'x y', '<e,t>': 'P' } }, lexicon: [{ words: ['him'], denotation: 'm' }], exercises: [] });
  const take = (to, pick) => { const o = A.entriesOffered(to, st).rows; return A.takeEntries(to, st, o, o.filter((r) => r.words[0] === 'him' && pick(r)).map((r) => r.at)); };
  eq(take(other, () => true).lex.map((r) => r.word + '=' + r.den + (r.alternative ? '*' : '')), ['him,he=b*', 'him=k*'], 'both entries take the place of the one there');
  const half = take({ ...other, lex: [{ word: 'him', den: 'm', alternative: true }, { word: 'him', den: 'b', alternative: true }] }, (r) => r.den === 'k');
  eq(half.lex.map((r) => r.word + '=' + r.den), ['him=m', 'him=b', 'him=k'], 'or stand beside others that are among several');
}

if (fails.length) { console.error('✗ several entries suite: ' + fails.length + ' of ' + n + ' checks failed\n    - ' + fails.join('\n    - ')); process.exit(1); }
console.log('✓ several entries suite OK — ' + n + ' checks (the file, the tree, the readings, the lighting, the editor)');
