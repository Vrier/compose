/* ===========================================================================
   COMPOSE — the Getting Started worksheet (S181)
   It is a script (compose/sample-exercise.js), outside compose/exercises, so
   the suites that read that folder pass it by. Here every item is solved and
   compared with its target, the type mismatch is seen to stop at S, and the
   notes are held to the terms, the sections and the house style.
   =========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'compose');
globalThis.window = globalThis; globalThis.LC_FILES = {};
for (const f of ['engine.js', 'lcformat.js', 'exercises.js', 'sample-exercise.js']) vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f });
const E = window.LC, F = window.LCFormat, sample = window.COMPOSE_SAMPLE, raw = JSON.parse(sample.text);
let checks = 0, bad = 0;
const ok = (cond, what) => { checks++; if (!cond) { bad++; console.error('✗ ' + what); } };
const parse = (s) => E.parse(E.asciiToUnicode(s));

ok(sample.key === 'sample-getting-started' && raw.title === 'Getting Started', 'the key and the title, which saved work and the pages go by');
const items = raw.exercises.flatMap((g) => g.items.map((d) => Object.assign({ at: g.id + '.' + d.id, group: g }, d)));
ok(['a.a1 Frodo runs.', 'a.a2 Sam sleeps.', 'b.b1 Frodo greets Gandalf.', 'b.b2 Gandalf greets Sam.'].every((x, i) => items[i].at + ' ' + items[i].sentence === x), 'the first four items keep their ids and sentences');
ok(new Set(items.map((d) => d.id)).size === items.length, 'no id is used twice');

const parsed = F.parseFile(sample.text, sample.key), set = parsed.set || parsed;
E.setNotation(set.notation || 'cc');
const heads = [...raw.reading.markdown.matchAll(/^## (\d+) /gm)].map((m) => m[1]);
for (const d of items) {
  const root = F.parseTree(d.tree), res = F.solveTree(root, set), top = res[root.id];
  ok(heads.includes(d.reading.section), d.at + ' has its section in the notes');
  ok(d.hints.length >= 2, d.at + ' has hints');
  const words = []; (function walk(n) { if (!(n.children || []).length) words.push(F.plainLeaf(n.word)); (n.children || []).forEach(walk); })(root);
  ok(words.join(' ') === d.sentence.replace(/\.$/, ''), d.at + ' has the words of its sentence: ' + words.join(' '));
  if (d.composes === false) {
    ok(!top && root.children.every((c) => res[c.id]), d.at + ' stops at S and nowhere below');
    ok(res[root.children[0].id].type === 'e' && res[root.children[1].id].type === 't', d.at + ' stops on types e and t');
  } else ok(top && E.typeToStr(top.type) === 't' && d.targets.length === 1 && E.alphaEqual(E.normalize(top.term), E.normalize(parse(d.targets[0]))), d.at + ' gives its target');
}

// a formula the notes give for a word is that of the lexicon
for (const [word, inNotes] of [['Frodo', 'f'], ['runs', 'λx . run(x)'], ['greets', 'λx . λy . greet(y,x)'], ["doesn't", 'λP . λx . ¬P(x)']]) {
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
