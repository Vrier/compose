/* ===========================================================================
   COMPOSE — the card on what is pointed at (S139).

   compose/cards.js puts what links.js says of a part of the tree into a card,
   with the rule's definition and the terms as links. A card that says nothing,
   a link that leads nowhere or a step that is not the node's meaning would
   teach something false, so this suite makes the card of every node of every
   tree in the library and checks what it says.

     node test/cards.mjs
   =========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..'), EX = path.join(ROOT, 'compose', 'exercises');
globalThis.window = globalThis;
window.LC_FILES = {}; window.LC_ORDER = [];
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
['engine.js', 'tiles.js', 'lcformat.js', 'exercises.js', 'links.js', 'cards.js'].forEach((f) => vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'compose', f), 'utf8'), { filename: f }));
const F = window.LCFormat, L = window.ComposeLinks, C = window.ComposeCards, E = window.LC;

let n = 0; const fails = [];
const ok = (c, name, extra) => { n++; if (!c) fails.push(name + (extra !== undefined ? '\n      ' + String(extra).slice(0, 500) : '')); return !!c; };
const eq = (a, b, name) => ok(a === b, name, 'got   ' + a + '\n      want  ' + b);
const text = (list) => (list || []).map((p) => p.text).join('');
const terms = (list) => (list || []).filter((p) => p.term).map((p) => p.term);

/* ---- A. The definitions ------------------------------------------------------- */
// every link leads to a definition, every definition is reached from somewhere,
// and none is written against the house style
const reached = new Set(C.WORDS.map((w) => w[1]).concat(C.NAMES.map((w) => w[1])));
const STYLE = [[/—/, 'an em-dash'], [/, not |rather than|\bnot \w+ but /, 'a contrast'], [/\b(Note|Notice|Crucially|Importantly|simply|merely|clearly|obviously)\b/, 'a nudge'], [/\b(I|we|our)\b/, 'first person'], [/\?/, 'a question'], [/ize\b|izing\b|ized\b|\bcolor/, 'American spelling']];
const symTable = (T) => Object.fromEntries(Object.keys(T).map((g) => [g, { title: T[g][0], text: T[g][1] }]));
const SYMS = symTable(C.SYMS), SL_SYMS = symTable(C.SL_SYMS);
for (const [kind, table] of [['term', C.TERMS], ['rule', C.RULES], ['symbol', SYMS], ['symbol', SL_SYMS]]) {
  for (const key of Object.keys(table)) {
    const d = table[key], list = C.pieces(d.text);
    ok(!!d.title && text(list).length > (kind === 'symbol' ? 10 : 20), kind + ' ' + key + ' has a title and a text');
    ok(!/\[\[|\]\]/.test(text(list)), kind + ' ' + key + ': every [[link]] is read', text(list));
    ok(/[.)]$/.test(d.text), kind + ' ' + key + ' ends in a full stop');
    for (const t of terms(list)) { ok(!!C.TERMS[t], kind + ' ' + key + ' links to ' + t + ', which has a definition'); reached.add(t); }
    if (kind === 'term') ok(terms(list).indexOf(key) === -1, 'term ' + key + ' does not link to itself');
    for (const [re, what] of STYLE) ok(!re.test(d.text.replace(/Generalized/g, '')), kind + ' ' + key + ' has no ' + what, d.text);
  }
}
ok(C.termCard('nothing') === null, 'a term with no definition has no card');

/* ---- B. A sentence in pieces ---------------------------------------------------- */
{
  const s = C.sentence('“the index man” left the trace t₁, which the index 1 binds.', null);
  eq(text(s), '“the index man” left the trace t₁, which the index 1 binds.', 'the pieces of a sentence make the sentence');
  eq(terms(s).join(' '), 'trace index bind', 'trace, index and binds are links, each once');
  ok(s.some((p) => p.text === '“the index man”' && !p.term), 'the quoted words are left whole');
  const two = C.sentence('A part from “grey” and a part from “cat”.', [{ text: '“grey”', c: 'a' }, { text: '“cat”', c: 'b' }]);
  eq(two.filter((p) => p.c).map((p) => p.text + p.c).join(' '), '“grey”a “cat”b', 'the two sisters keep their colours');
  const twice = C.sentence('x₁ is free here, and is free there.', null);
  eq(terms(twice).length, 1, 'a word is a link the first time only');
}

/* ---- B2. The texts round the tree (S142) ------------------------------------------ */
{
  const show = (l) => l.map((p) => (p.term ? '[' + p.text + '|' + p.term + ']' : p.text)).join('');
  eq(show(C.gloss('Neither sister is a function that takes the other as its argument. The sisters are type ⟨e,⟨e,t⟩⟩ and ⟨⟨e,t⟩,t⟩.')),
    'Neither sister is a [function|function] that takes the other as its [argument|argument]. The sisters are type [⟨e,⟨e,t⟩⟩|type:⟨e,⟨e,t⟩⟩] and [⟨⟨e,t⟩,t⟩|type:⟨⟨e,t⟩,t⟩].', 'a refusal has its terms and both its types');
  eq(show(C.gloss('“the function word” is still there and nothing binds it.')), '“the function word” is still there and nothing [binds|bind] it.', 'nothing is found inside quoted words');
  eq(show(C.gloss('Predicate Modification wants two predicates.')), '[Predicate Modification|rule:PM] wants two [predicates|predicate].', 'a rule is found by its name, and the word in it is left alone');
  const seen = {}; C.gloss('a trace', seen);
  eq(show(C.gloss('another trace', seen)), 'another trace', 'a term found in one text is not marked again in the next');
  for (const [, key] of C.NAMES) ok(!!C.cardFor(key), 'the key ' + key + ' has a card');
  ok(C.cardFor('rule:FA').title === 'Function Application' && C.cardFor('rule:FA').foot[0].ref === 'rules', 'the card of a rule by its key');
  ok(C.cardFor('type:⟨e,t⟩').title === '⟨e,t⟩' && C.cardFor('nothing') === null && C.cardFor('rule:XX') === null && C.cardFor('{bad') === null, 'the cards of a type and of nothing');
  for (const sh of F.SHIFTERS) { const c = C.cardFor('shift:' + sh.key); ok(!!c && c.title === sh.name && text(c.say) === sh.desc, 'the type shift ' + sh.key + ' has a card that says what the Rules tab says'); ok(!sh.term || !!c.formula, 'the type shift ' + sh.key + ' shows its term'); }
  // S229: and the same formula in its line of notation and in its words
  for (const r of Object.values(F.SL_RULES)) ok(/^\{.*\}$/.test(r.from) && r.desc.includes(': ' + r.to + '.') && !r.line.includes('′'), 'the book’s rule ' + r.key + ' has a line of notation, and words without it');
  for (const k of Object.keys(F.SL_RULES)) ok(!!C.cardFor('rule:' + F.SL_RULES[k].abbr), 'the book’s rule ' + k + ' has a card');
  const j = C.cardFor(JSON.stringify({ k: 'Type mismatch', t: 'This does not compose', s: 'The daughters have the types e and ⟨⟨e,t⟩,t⟩.', d: 'Function Application: no.' }));
  ok(j.title === 'This does not compose' && terms(j.say)[0] === 'type:⟨⟨e,t⟩,t⟩' && terms(j.def)[0] === 'rule:FA', 'a card written out is read, with its types and rules as links');
  for (const g of Object.keys(C.SYMS)) { const c = C.cardFor(C.symCard(g, 'x')); ok(!!c && c.kicker === 'Symbol' && /To type it: x\.$/.test(text(c.say)), 'the symbol ' + g + ' has a card that says how to type it'); }
  ok(C.symCard('x') === null && C.symCard('.') === null, 'a key with nothing written for it has no card');
  // S154: one wording for each rule. The chooser, the solver, the cards, the Rules
  // tab and Help all read `RULE_SAYS`, and no file states a rule in other words.
  {
    const R = F.RULE_SAYS, keys = Object.keys(R);
    eq(keys.join(' '), 'fa pm nn pa ifa efa fc qr', 'the rules that have a wording');
    for (const k of keys) {
      ok(/[.]$/.test(R[k].line) && !/[.] [A-Z]/.test(R[k].line.replace(/\[\[[^\]]*\]\]/g, 'x')), 'the line of ' + k + ' is one sentence', R[k].line);
      ok(F.ruleText(k).startsWith(F.ruleLine(k)) && !/\[\[/.test(F.ruleText(k)), 'the whole of ' + k + ' begins with its line, and neither shows a link’s brackets');
      for (const m of F.ruleSays(k).matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)) ok(!!C.TERMS[m[2] || m[1]], 'the link ' + m[0] + ' of ' + k + ' leads to a definition');
    }
    for (const k of keys.filter((x) => x !== 'qr')) eq(C.RULES[R[k].abbr] && C.RULES[R[k].abbr].text, F.ruleSays(k), 'the card of ' + R[k].abbr + ' is in the one wording');
    eq(Object.keys(C.RULES).length, keys.length - 1, 'and the cards have no rule of their own');
    eq(C.TERMS.raising.text, F.ruleSays('qr'), 'raising is defined in the one wording');
    // the chooser and the solver state each rule by its line
    const two = [{ term: E.parse('f'), type: 'e' }, { term: E.parse('Lx.run(x)'), type: { from: 'e', to: 't' } }], one = [two[0]];
    for (const r of F.candidateRules(two).concat(F.candidateRules(one), F.applicable(two), F.applicable(one), [F.candidateFC(two), F.candidateEFA(two)])) {
      eq(r.desc, F.ruleLine(r.key), 'the chooser states ' + r.abbr + ' by its line');
      eq(r.name + ' ' + r.abbr, R[r.key].name + ' ' + R[r.key].abbr, 'and names it as the table does');
    }
    // no other statement of a rule in the files that show one
    const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
    const lc = src('compose/lcformat.js'), table = lc.slice(lc.indexOf('const RULE_SAYS = {'), lc.indexOf('const plainSay'));
    for (const k of keys) {
      const name = R[k].name;
      ok(!new RegExp("name: '" + name + "'").test(lc.replace(table, '').replace(/\/\/[^\n]*aps[^\n]*\n/g, '')) || k === 'nn', 'lcformat.js names ' + name + ' in the table alone (the book’s idiom has its own Non-branching Node)');
      for (const f of ['compose/modals.jsx', 'compose/views.jsx', 'compose/cards.js']) ok(!new RegExp("'" + name + "'\\s*,\\s*'[A-Z]").test(src(f)), f + ' has no list of its own with ' + name);
    }
    ok(/window\.LCFormat\.ruleText\(k\)/.test(src('compose/modals.jsx')) && /window\.LCFormat\.ruleLine\(k\)/.test(src('compose/modals.jsx')) && (src('compose/modals.jsx').match(/ruleText\('qr'\)/g) || []).length === 2, 'the Rules tab reads the one wording, for the student and for the instructor');
    ok(/window\.LCFormat\.ruleLine\('pa'\)/.test(src('compose/views.jsx')), 'the chooser states Predicate Abstraction by its line');
    // what a view reads off the table it reads off LCFormat: LCData hands on only some of it
    for (const f of ['compose/views.jsx', 'compose/modals.jsx', 'compose/mobile.jsx', 'compose/app.jsx']) ok(!/(^|[^.\w])D\.(RULE_SAYS|ruleLine|ruleText|ruleSays)\b/.test(src(f)) && !/LCData\.(RULE_SAYS|ruleLine|ruleText|ruleSays)\b/.test(src(f)), f + ' asks LCFormat for the wording');
    const help = src('build/help-body.html');
    ok(/<!--rules-->/.test(help) && /<!--rule-qr-->/.test(help) && !/Applies when/.test(help), 'Help’s table of rules is filled in from the one wording');
    ok(/rulesHTML\(\)/.test(src('build/server.mjs')), 'and the build fills it');
    ok(/To do \(PLAN\.md §14 D2\)/.test(lc), 'the textbook’s own statement of each rule is noted as still to do');
  }
  // S151: the three times, and what the page states of them on its root
  {
    eq(JSON.stringify(C.times()), JSON.stringify({ wait: 350, hold: 1200, grace: 450 }), 'the times are the usual ones where the page states none');
    const said = {};
    globalThis.document = { documentElement: { getAttribute: (n) => (n in said ? said[n] : null) } };
    try {
      Object.assign(said, { 'data-card-wait': '2000', 'data-card-hold': '0' });
      eq(JSON.stringify(C.times()), JSON.stringify({ wait: 2000, hold: 0, grace: 450 }), 'a time the root states is the time in force, nought too');
      Object.assign(said, { 'data-card-wait': 'soon', 'data-card-hold': '-5', 'data-card-grace': '' });
      eq(JSON.stringify(C.times()), JSON.stringify({ wait: 350, hold: 1200, grace: 450 }), 'what is no time is passed over');
    } finally { delete globalThis.document; }
    // the app's choices are the ones the Settings row and the help text name
    const app = fs.readFileSync(path.join(ROOT, 'compose', 'app.jsx'), 'utf8'), waits = /const CARD_WAITS = \{ short: (\d+), medium: (\d+), long: (\d+) \}/.exec(app);
    ok(!!waits && Number(waits[1]) === C.times().wait && Number(waits[1]) < Number(waits[2]) && Number(waits[2]) < Number(waits[3]), 'the shortest rest of the setting is the usual one, and the others are longer');
    // a marked word inside a button stays a span: a button in a button is no button
    const views = fs.readFileSync(path.join(ROOT, 'compose', 'views.jsx'), 'utf8');
    const inButtons = Array.from(views.matchAll(/<span className="rc-desc"[^>]*>(<Glossed[^>]*>)/g));
    for (const m of inButtons) ok(/<Glossed plain /.test(m[1]), 'the words of a rule’s button are spans', m[1]);
    eq(inButtons.length, 2, 'both choosers were looked at');
  }
  // S146: the palette of the book's logic has its own, and a name that is the key is not said twice
  for (const g of Object.keys(C.SL_SYMS)) { const c = C.cardFor(C.symCard(g, null, 'aps')); ok(!!c && c.kicker === 'Symbol' && text(c.say) === C.SL_SYMS[g][1].replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, '$1'), 'the SL key ' + g + ' has a card'); }
  // S159: with the book's logic on, terms and refusals speak of categories, and no definition of its own names a type
  E.withNotation('aps', () => {
    const keys = (t) => Array.from(t.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g), (m) => m[2] || m[1]);
    for (const [k, d] of Object.entries(C.SL_TERMS).concat(Object.entries(C.CATS))) {
      ok(!/⟨|\btypes?\b/.test(d.text), 'the definition of ' + k + ' names no type');
      for (const l of keys(d.text)) ok(l.startsWith('cat:') ? !!C.CATS[l.slice(4)] : !!C.SL_TERMS[l], k + ' leads to ' + l);
    }
    for (const k of Object.keys(F.SL_CAT_SHORT)) ok(C.cardFor('cat:' + k).title.toLowerCase() === F.SL_CAT_SHORT[k], 'the badge ' + k + ' has its card');
    eq(C.gloss('a quantifier takes a formula as its scope, and Fell is a one-place predicate.').filter((x) => x.term).map((x) => x.term).join(' '), 'cat:quantifier cat:formula scope cat:pred1', 'a refusal leads to the categories');
    eq(C.cardFor('predicate').say.map((x) => x.text).join('').slice(0, 27), 'An expression of SL that is', 'predicate is the book’s');
  });
  ok(/type/.test(text(C.cardFor('predicate').say)), 'and elsewhere it keeps its type');
  eq(C.cardFor(C.symCard('No', null, 'aps')).title, 'No', 'the key No is titled once');
  ok(/∀x: φ/.test(text(C.cardFor(C.symCard('∀', null, 'aps')).say)) && !/∀x: φ/.test(text(C.cardFor(C.symCard('∀')).say)), 'the quantifier is described as the worksheet writes it');
  // every key of the three palettes has a card, the variables and the punctuation of a touch screen aside
  {
    const src = fs.readFileSync(path.join(ROOT, 'compose', 'components.jsx'), 'utf8');
    const keysOf = (name) => { const at = src.indexOf('const ' + name + ' = ['), body = src.slice(at, src.indexOf('\n];', at)); return Array.from(body.matchAll(/\{ g: '((?:[^'\\]|\\.)+)'/g)).map((m) => m[1]); };
    for (const [name, idiom] of [['PALETTE_GROUPS', null], ['LC_PALETTE_GROUPS', null], ['SL_PALETTE_GROUPS', 'aps']]) {
      const keys = keysOf(name);
      ok(keys.length > 10, name + ' was read', keys.join(' '));
      for (const g of keys) ok(!!C.symCard(g, null, idiom), 'the key ' + g + ' of ' + name + ' has a card');
    }
  }
  // the tags of a reading
  for (const tag of Object.keys(C.TAGS)) ok(!!C.termCard(C.TAGS[tag]), 'the tag ' + tag + ' has a definition');
  ok(C.TAGS.linear === 'linear' && C.TAGS.inverse === 'inverse' && C.TAGS.deictic === undefined, 'linear and inverse have their own, and a tag with none has no card');
  // the two types a refusal ends in belong to the daughters, in their order
  const lit = (l) => l.filter((p) => p.lit !== undefined).map((p) => p.text + '@' + p.lit + (p.term ? '' : '!')).join(' ');
  const FA = 'Neither sister is a function that takes the other as its argument. The sisters are type ';
  eq(lit(C.gloss(FA + 'e and ⟨⟨e,t⟩,t⟩.', null, ['e', '⟨⟨e,t⟩,t⟩'])), 'e@0 ⟨⟨e,t⟩,t⟩@1', 'each type of a refusal is marked with its daughter, a basic type too');
  eq(lit(C.gloss(FA + 'e and e.', null, ['e', 'e'])), 'e@0 e@1', 'two daughters of one type are told apart by their place');
  eq(show(C.gloss(FA + 'e and ⟨e,t⟩.', null, ['e', '⟨e,t⟩'])), show(C.gloss(FA + 'e and ⟨e,t⟩.')).replace(' e and', ' [e|type:e] and'), 'the rest of the text is read as before');
  eq(lit(C.gloss('Function Composition needs one sister of type ⟨β,γ⟩ and the other of type ⟨α,β⟩.', null, ['e', 't'])), '', 'a refusal that does not name the daughters’ types marks none');
  eq(lit(C.gloss(FA + 'e and t.', null, ['e'])), '', 'one daughter, no marks');
  for (const kids of [[{ type: 'e' }, { type: { from: { from: 'e', to: 't' }, to: 't' } }], [{ type: 'e' }, { type: 'e' }], [{ type: 't' }, { type: { from: 'e', to: 't' } }], [{ type: { from: 's', to: 't' } }, { type: 'e' }]]) {
    const ms = kids.map((k) => ({ term: E.parse('f'), type: k.type })), types = ms.map((m) => E.typeToStr(m.type));
    for (const r of F.candidateRules(ms).filter((x) => !x.ok)) eq(lit(C.gloss(r.reason, null, types)), r.key === 'nn' ? '' : types[0] + '@0 ' + types[1] + '@1', r.abbr + ' refused at ' + types.join(' and ') + (r.key === 'nn' ? ' names no type' : ' names both daughters'));
  }
}

/* ---- C. Types -------------------------------------------------------------------- */
{
  const card = (t) => C.typeCard(t);
  eq(card('e').title, 'e', 'the card of e'); ok(/individuals/.test(text(card('e').say)), 'e is the type of individuals');
  ok(terms(card('⟨e,t⟩').say).indexOf('predicate') > -1, '⟨e,t⟩ is the type of a predicate');
  ok(terms(card('⟨⟨e,t⟩,t⟩').say).indexOf('gq') > -1, '⟨⟨e,t⟩,t⟩ is the type of a generalized quantifier');
  ok(/of type e and gives a meaning of type ⟨e,t⟩/.test(text(card('⟨e,⟨e,t⟩⟩').say)), 'a function type names what it takes and what it gives', text(card('⟨e,⟨e,t⟩⟩').say));
  eq(card({ from: 's', to: 't' }).title, '⟨s,t⟩', 'a type given as the engine holds it');
  ok(/any/.test(text(card('σ').say)), 'a Greek letter stands for any type');
  ok(card('') === null && card(null) === null, 'no type, no card');
  for (const t of ['e', '⟨e,t⟩', '⟨⟨e,t⟩,t⟩', '⟨e,⟨e,t⟩⟩', 'σ']) terms(card(t).say).forEach((k) => reached.add(k));
}
for (const key of Object.keys(C.TERMS)) { ok(reached.has(key), 'term ' + key + ' is linked from somewhere'); ok(!!C.termCard(key) && C.termCard(key).title === C.TERMS[key].title, 'term ' + key + ' has a card'); }

/* ---- D. The card of every node of the library ------------------------------------- */
const files = fs.readdirSync(EX).filter((f) => f.endsWith('.json')).sort();
const load = (f) => { const p = F.parseFile(fs.readFileSync(path.join(EX, f), 'utf8'), f); const set = p.set || p; E.setNotation(set.notation || 'cc'); return set; };
const items = (set) => (set.groups || []).flatMap((g) => g.problems || g.items || []).filter((p) => p.tree);
let cards = 0, steps = 0, typed = 0, trees = 0, shifts = 0; const rules = {}, kinds = {};
for (const f of files) {
  const set = load(f);
  for (const p of items(set)) {
    let root; try { root = F.parseTree(p.tree); } catch (e) { continue; }
    const sol = F.solveTree(root, set), meaning = (x) => (sol[x.id] && sol[x.id].term ? sol[x.id] : null);
    let M; try { M = L.model(set, root, meaning); } catch (e) { ok(false, f + ': the model of ' + p.tree, e.message); continue; }
    trees++;
    for (const id of Object.keys(M.at)) {
      const r = M.at[id], here = f + ' ' + id;
      if (r.type !== undefined && r.type !== null) { const t = C.typeCard(r.type); typed++; ok(!!t && t.title === E.typeToStr(r.type) && text(t.say).length > 10, here + ': its type has a card'); }
      // S146: the card of every type shift that could be chosen here shows what it would give
      const mine = meaning(r.node);
      if (mine && mine.type !== undefined && mine.type !== null && !set.idiom) {       // the book's idiom has no type shifts
        for (const sh of F.applicableShifts(mine.type)) {
          let want = null; try { want = F.applyShift(sh, mine.term, mine.type); } catch (e) { want = null; }
          const c = C.shiftCard(sh.key, mine);
          if (!want) { ok(!!c && !c.here, here + ': a shift that cannot be carried out shows none'); continue; }
          shifts++;
          if (!ok(!!c && !!c.here && c.title === sh.name, here + ': the card of ' + sh.key + ' says what it gives here')) continue;
          ok(E.alphaEqual(c.here.to, want.term) && c.here.from === mine.term, here + ': ' + sh.key + ' gives what choosing it gives');
          ok(text(c.here.say) === 'At this node the type ' + E.typeToStr(mine.type) + ' becomes ' + E.typeToStr(want.type) + ', and the meaning becomes:', here + ': ' + sh.key + ' names both types', text(c.here.say));
          ok(E.toHTML(c.here.to).length > 0 && !!c.formula, here + ': ' + sh.key + ' prints');
        }
      }
      for (const step of [false, true]) {
        const spec = { node: id, step }, link = L.nodeLink(M, id, step);
        const c = C.cardOf(M, link, spec, true);
        if (!link) { ok(c === null, here + ': no link, no card'); continue; }
        cards++; kinds[link.kind] = (kinds[link.kind] || 0) + 1;
        if (!ok(!!c && !!c.title && !!c.kicker && text(c.say).length > 8, here + ': a card with a title and a sentence', c && JSON.stringify(c).slice(0, 300))) continue;
        for (const t of terms(c.say).concat(terms(c.def))) ok(!!C.TERMS[t], here + ': the link ' + t + ' has a definition');
        ok(/[.]$/.test(text(c.say)), here + ': the sentence ends in a full stop', text(c.say));
        ok(/^[A-Z“λ∀∃ιa-zₓ0-9]/.test(text(c.say)) && !/^[a-z]{2}/.test(text(c.say)), here + ': the sentence starts with a capital, a name or a symbol', text(c.say));
        // S156: a word of the lexicon leads to the Lexicon tab
        if (link.kind === 'word') ok(c.kicker === 'Word' && link.say.indexOf('“' + c.title + '”') === 0 && c.foot[0].ref === 'lexicon', here + ': a word names itself and leads to the Lexicon', JSON.stringify(c).slice(0, 200));
        if (link.kind !== 'step') { ok(!c.step && !c.def, here + ': only a rule has a step and a definition'); continue; }
        rules[c.title] = (rules[c.title] || 0) + 1;
        ok(!!c.def, here + ': the rule ' + (r.rule || 'PA') + ' has a definition', c.title);
        ok(text(c.say).indexOf(c.title + ':') !== 0, here + ': the sentence does not repeat the rule', text(c.say));
        ok(c.foot.length === 2 && c.foot[0].ref === 'rules' && c.foot[1].ref === 'notes', here + ': a rule leads to Rules and to Notes');
        if (!c.step) continue;
        steps++;
        // what the step comes to is the node's meaning, and what it starts from reduces to it
        const m = meaning(r.node), base = m.shifted && m.baseMeaning ? m.baseMeaning : m;
        ok(E.alphaEqualAC(E.normalize(c.step.to), E.normalize(base.term)) || E.equivACη(c.step.to, base.term), here + ': the step comes to the meaning of the node', E.toStr ? E.toStr(c.step.to) : '');
        const from = r.pa ? E.Lam(F.indexVar(set, r.pa.idx, F.indexTypes(set, root)[r.pa.idx] || 'e'), c.step.from) : c.step.from;   // Predicate Abstraction puts a λ on what it starts from
        ok(E.alphaEqualAC(E.normalize(from), E.normalize(base.term)) || E.equivACη(E.normalize(from), base.term), here + ': the step starts from what comes to it');
        ok(typeof E.toHTML(c.step.from) === 'string' && E.toHTML(c.step.from).length > 0, here + ': the step prints');
      }
    }
  }
}
ok(trees > 300 && cards > 2000, 'the library was walked', trees + ' trees, ' + cards + ' cards');
for (const r of ['Function Application', 'Predicate Modification', 'Predicate Abstraction', 'Non-branching Node']) ok(rules[r] > 0, r + ' has cards in the library');
ok(kinds.step > 0 && kinds.phrase > 0, 'steps and phrases both have cards', JSON.stringify(kinds));
ok(shifts > 500, 'type shifts were tried on the library', shifts);
// a card without a reading has no Notes
{
  const set = load('ch6.1-fa.compose.json'), p = items(set)[0], root = F.parseTree(p.tree), sol = F.solveTree(root, set);
  const M = L.model(set, root, (x) => (sol[x.id] && sol[x.id].term ? sol[x.id] : null));
  const c = C.cardOf(M, L.nodeLink(M, root.id, true), { node: root.id, step: true }, false);
  ok(!!c && c.foot.length === 1 && c.foot[0].ref === 'rules', 'no reading, no Notes at the foot of a card');
}

/* ---- the prose of a reading and of Help (S158) */
{
  const terms = (ps) => ps.filter((x) => x.term).map((x) => x.text + '→' + x.term).join(' ');
  const prose = C.proseNames(false), reading = C.proseNames(true);
  ok(terms(C.gloss('To type, tap the answer’s free space.', {}, null, prose)) === '', 'the free space of an answer is no free variable', terms(C.gloss('To type, tap the answer’s free space.', {}, null, prose)));
  ok(terms(C.gloss('a free student account', {}, null, prose)) === '', 'nor is a free account');
  ok(terms(C.gloss('a free variable is left', {}, null, prose)) === 'free→free' && terms(C.gloss('a variable that is free at a node', {}, null, prose)) === 'free→free', 'a variable that is free is');
  ok(terms(C.gloss('x is free here.', {})) === 'free→free', 'and the app’s own texts read it as before');
  ok(terms(C.gloss('joins its head noun by PM (§7.2), then PA.', {}, null, reading)) === 'PM→rule:PM PA→rule:PA', 'a reading names its rules by their letters', terms(C.gloss('joins its head noun by PM (§7.2), then PA.', {}, null, reading)));
  ok(terms(C.gloss('by PM.', {}, null, prose)) === '', 'Help does not');
  ok(terms(C.gloss('PM and Predicate Modification', {}, null, reading)) === 'PM→rule:PM', 'a rule is marked once, by whichever name comes first');
  ok(terms(C.gloss('SPAM and FAQ', {}, null, reading)) === '', 'letters inside a word are no rule');
  for (const [re, key] of C.ABBRS) ok(!!C.cardFor(key) && re.source.indexOf('\\b') === 0, 'the letters ' + re.source + ' lead to a card');
  ok(prose.length === C.NAMES.length && reading.length === C.NAMES.length + C.ABBRS.length, 'the names of prose are the names of the app with one changed');
  const reader = fs.readFileSync(path.join(ROOT, 'compose', 'reader.jsx'), 'utf8'), app = fs.readFileSync(path.join(ROOT, 'compose', 'app.jsx'), 'utf8');
  ok(/glossDOM\(docRef\.current, \{ abbrs: !\/\^__\/\.test\(String\(set\.key \|\| ''\)\) \}\)/.test(reader) && reader.indexOf('glossDOM(') < reader.indexOf('reapply();\n    requestAnimationFrame'), 'the reader marks its terms before it puts the highlights back');
  ok((app.match(/<RP key=\{readerKey\}/g) || []).length === 3, 'every reader panel has the key of its worksheet, so that its highlights are its own');
  ok(/GLOSSED_DOCS = \['\/help\/', '\/help\/guides\/', '\/guide\/'\]/.test(app), 'Help and the guide are the pages whose terms are marked');
}

if (fails.length) { console.error('✗ cards suite: ' + fails.length + ' of ' + n + ' checks failed'); fails.slice(0, 25).forEach((f) => console.error('  - ' + f)); process.exit(1); }
console.log('✓ cards suite OK — ' + n + ' checks (' + cards + ' cards on ' + trees + ' library trees, ' + steps + ' with the step written out, ' + typed + ' types, ' + shifts + ' type shifts tried; '
  + Object.keys(C.TERMS).length + ' definitions, ' + Object.keys(C.RULES).length + ' rules and ' + (Object.keys(C.SYMS).length + Object.keys(C.SL_SYMS).length) + ' symbols)');
