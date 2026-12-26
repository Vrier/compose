/* ===========================================================================
   COMPOSE — the Getting Started worksheet (S181)
   It is a script (compose/sample-exercise.js), outside compose/exercises, so
   the suites that read that folder pass it by. Here every item is solved and
   compared with its target, the last one with its type shift (S195), and the
   notes are held to the terms, the sections and the house style.
   =========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'compose');
globalThis.window = globalThis; globalThis.LC_FILES = {};
for (const f of ['engine.js', 'lcformat.js', 'exercises.js', 'authoring.js', 'sample-exercise.js']) vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f });
const E = window.LC, F = window.LCFormat, sample = window.COMPOSE_SAMPLE, raw = JSON.parse(sample.text);
let checks = 0, bad = 0;
const ok = (cond, what) => { checks++; if (!cond) { bad++; console.error('✗ ' + what); } };
const parse = (s) => E.parse(E.asciiToUnicode(s.replace(/[₁₂]/g, (c) => (c === '₁' ? '1' : '2'))));

ok(sample.key === 'sample-getting-started' && raw.title === 'Getting Started', 'the key and the title, which saved work and the pages go by');
const items = raw.exercises.flatMap((g) => g.items.map((d) => Object.assign({ at: g.id + '.' + d.id, group: g }, d)));
ok(['a.a1 Frodo runs.', 'a.a2 Sam sleeps.', 'b.b1 Frodo greets Gandalf.', 'b.b2 Gandalf greets Sam.'].every((x, i) => items[i].at + ' ' + items[i].sentence === x), 'the first four items keep their ids and sentences');
ok(new Set(items.map((d) => d.id)).size === items.length, 'no id is used twice');
ok(items.length === 8 && items[7].id === 'e1', 'the long tree is the last of eight');
ok(!items.some((d) => d.id === 'd1' || d.group.id === 'd'), 'the ids of the type mismatch, taken out in S195, are not used again');

const parsed = F.parseFile(sample.text, sample.key), set = parsed.set || parsed;
E.setNotation(set.notation || 'cc');
const heads = [...raw.reading.markdown.matchAll(/^## (\d+) /gm)].map((m) => m[1]);
for (const d of items) {
  const root = F.parseTree(d.tree), res = F.solveTree(root, set), top = res[root.id];
  ok(heads.includes(d.reading.section), d.at + ' has its section in the notes');
  ok(d.hints.length >= 2, d.at + ' has hints');
  const words = []; (function walk(n) { if (!(n.children || []).length && !/^t?\d$/.test(n.word)) words.push(F.plainLeaf(n.word)); (n.children || []).forEach(walk); })(root);
  ok(words.join(' ').toLowerCase() === d.sentence.replace(/\.$/, '').toLowerCase(), d.at + ' has the words of its sentence: ' + words.join(' '));
  const goal = F.readTarget(set, d.targets[0]).term, gives = (m) => !!m && E.typeToStr(m.type) === 't' && E.alphaEqual(E.normalize(m.term), E.normalize(goal));
  ok(d.targets.length === 1 && d.composes === undefined, d.at + ' composes, to one meaning');
  // what the hints and the notes state is what the steps come to
  const at = (f) => { const out = []; (function go(n) { if (f(n)) out.push(n); (n.children || []).forEach(go); })(root); return out; }, said = d.hints.join(' '), states = (n, src, from) => ok(E.alphaEqual((from || res)[n.id].term, parse(src)) && (said.includes(src) || raw.reading.markdown.includes('`' + src + '`')), d.at + ' and its texts agree on ' + src);
  if (d.id === 'r1') {
    const LP = at((n) => n.label === 'LP')[0], NP = at((n) => n.label === 'NP' && n.children.length === 2)[0];
    states(LP.children[1], 'sleep(x₁)'); states(LP, 'λx₁ . sleep(x₁)'); states(NP, 'λx.elf(x) ∧ sleep(x)'); states(NP, 'λx . elf(x) ∧ sleep(x)');
  }
  if (d.id !== 'e1') { ok(gives(top), d.at + ' gives its target'); continue; }
  // the last: the rules stop at the main VP, and one shift of the main verb leads to the only meaning there is
  const allow = window.LCData.defaultAllowed(set), all = window.ComposeAuthoring.meaningsOf(d.tree, set, allow, { targets: d.targets });
  ok(!top && !F.compositionReach(root, set, allow).failures.length, d.at + ' needs its type shift, and composes with it');
  ok(all.complete && all.list.length === 1 && F.meetsTarget(all.list[0].term, goal) === true && all.list[0].shifts.join() === 'raiseO', d.at + ' has one meaning, by RaiseO');
  const full = F.solveShifted(root, set, allow, [goal]), shifted = Object.keys(full || {}).filter((id) => full[id].shifted);
  ok(full && gives(full[root.id]) && shifted.length === 1 && shifted[0] === root.children[1].children[0].id, d.at + ' is worked in full by Show answer, with the main V shifted');
  const S = at((n) => n.label === 'S'), NP = at((n) => n.label === 'NP' && n.children.length === 2);
  states(S[1], 'greet(x₁,s)', full); states(S[2], '¬sleep(x₂)', full); states(NP[0], 'λx.elf(x) ∧ greet(x,s)', full);
  states(root.children[1], 'λx.∃y.wizard(y) ∧ ¬sleep(y) ∧ greet(x,y)', full); states(root.children[1].children[0], 'λQ . λx . Q(λy . greet(x,y))', full);
}

// a formula the notes give for a word is that of the lexicon
for (const [word, inNotes] of [['Frodo', 'f'], ['runs', 'λx . run(x)'], ['greets', 'λx . λy . greet(y,x)'], ["doesn't", 'λP . λx . ¬P(x)'], ['every', 'λP . λQ . ∀x . P(x) → Q(x)'], ['some', 'λP . λQ . ∃x . P(x) ∧ Q(x)']]) {
  const entry = raw.lexicon.find((l) => l.words.includes(word));
  ok(entry && E.alphaEqual(parse(entry.denotation), E.parse(inNotes)), 'the notes and the lexicon agree on ' + word);
  ok(raw.reading.markdown.includes('`' + inNotes + '`'), 'the notes have the entry of ' + word);
}
const codes = JSON.parse(fs.readFileSync(path.join(SRC, 'curated-codes.json'), 'utf8')).entries;
for (const key of ['cc', 'hk', 'aps', 'papers', 'ch6.1-fa']) ok(raw.reading.markdown.includes('`' + codes.find((c) => c.key === key).code + '`'), 'the notes have the code of ' + key);
ok(!/\]\(|https?:/.test(raw.reading.markdown), 'no web link, which the notes cannot show');
ok(!/^\d+\. /m.test(raw.reading.markdown), 'no list numbered by hand, which the notes run together');

const prose = [raw.subtitle, raw.reading.markdown].concat(raw.exercises.flatMap((g) => [g.title, g.instructions].concat(g.items.flatMap((d) => d.hints))));
for (const t of prose) for (const [re, what] of [[/—/, 'an em-dash'], [/, not |rather than|\bnot \w+ but /, 'a contrast'], [/\b(Note that|Notice|Crucially|simply|merely|clearly)\b/, 'a nudge'], [/\b([Ww]e|[Oo]ur|[Ll]et's)\b/, 'the first person'], [/\?/, 'a question'], [/[“”‘’]/, 'a curly quotation mark']]) ok(!re.test(t), 'no ' + what.replace(/^an? /, '') + ' in: ' + t.slice(0, 60));

if (bad) { console.error('✗ getting started: ' + bad + ' of ' + checks + ' checks failed'); process.exit(1); }
console.log('✓ getting started OK — ' + items.length + ' items, ' + checks + ' checks');
