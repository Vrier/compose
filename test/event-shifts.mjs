/* ===========================================================================
   COMPOSE — the type shifts of the 2026 draft of Coppock & Champollion (S155)

     A. IND and IND⁺ on a thematic role, FREE-R on a noun: the term, the type,
        and what each is offered on. EC is not offered on a thematic role.
     B. A definedness condition on something that is not a formula prints as
        φ : ψ, and one on a formula as ∂(φ) ∧ ψ.
     C. The tenses: a pronoun for a time, with PAST a condition on it.

   No external dependencies.
   =========================================================================== */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(HERE, '..', 'compose');
globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document = { getElementById: () => null, createElement: () => ({ style: {}, appendChild() {} }), querySelector: () => null, addEventListener() {} };
window.LC_FILES = {}; window.LC_ORDER = [];
for (const f of ['engine.js', 'lcformat.js', 'exercises.js']) vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f });
const E = window.LC, F = window.LCFormat;
E.setNotation('cc');
let n = 0; const fails = [];
const ok = (name, cond, extra) => { n++; if (!cond) fails.push(name + (extra ? ' — ' + extra : '')); return cond; };
const eq = (name, got, want) => ok(name, got === want, 'got ' + got + ', wanted ' + want);
const sheet = (k) => F.parseFile(fs.readFileSync(path.join(SRC, 'exercises', k + '.compose.json'), 'utf8'), k);
const at = (set, tree) => { const root = F.parseTree(tree); return F.solveTree(root, set)[root.id]; };
const leaf = (set, w) => F.leafMeaning(set, F.parseTree('[.X ' + w + ' ]').children[0], {});
const op = (k) => F.SHIFTERS.find((s) => s.key === k);

/* ---- A. the shifts -------------------------------------------------------- */
const neo = sheet('ch10.2-neodav'), cont = sheet('ch10.4-continuation'), def = sheet('ch8.1-defn');
const ag = leaf(neo, 'AGENT');
eq('AGENT is a function from events to individuals', E.typeToStr(ag.type), '⟨v,e⟩');
const by = (k, m) => { const r = F.applyShift(op(k), m.term, m.type); return r && { s: E.toStr(r.term), t: E.typeToStr(r.type) }; };
eq('IND', by('ind', ag).s, 'λxλe.agent(e) = x'); eq('its type', by('ind', ag).t, '⟨e,⟨v,t⟩⟩');
eq('the type of IND⁺', by('indPlus', leaf(cont, 'AGENT')).t, '⟨e,⟨⟨⟨v,t⟩,t⟩,⟨⟨v,t⟩,t⟩⟩⟩');
eq('PRED takes a predicate (S174)', by('pred', ag).s, 'λPλe.P(agent(e))'); eq('its type', by('pred', ag).t, '⟨⟨e,t⟩,⟨v,t⟩⟩');
eq('the type of PRED⁺', by('predPlus', leaf(cont, 'AGENT')).t, '⟨⟨e,t⟩,⟨⟨⟨v,t⟩,t⟩,⟨⟨v,t⟩,t⟩⟩⟩');
// S178: Event Quantification (§13.4), and what the modals of §13.1 give
const frag = sheet('ch13.3-fragment'), eqd = by('eq', leaf(frag, 'ride'));
eq('EQ gives an event a time and a world', eqd.s, 'λtλw.∃e.ride(e) ∧ τ(e) = t ∧ χ(e) = w'); eq('its type', eqd.t, '⟨i,⟨s,t⟩⟩');
ok('EQ is offered on a quantifier over events and on nothing else in the sheet', F.applicableShifts(leaf(frag, 'ride').type).some((s) => s.key === 'eq') && !['Frodo', 'AGENT', 'hobbit', 'PFV', 'some'].some((w) => F.applicableShifts(leaf(frag, w).type).some((s) => s.key === 'eq')));
{
  const m = sheet('ch13.1-modality'), p = m.groups.flatMap((g) => g.problems).find((x) => /had to be resting/.test(x.gloss)), tr = F.parseTree(p.tree), got = F.solveTree(tr, m)[tr.id], want = F.readTarget(m, p.targets[0]);
  ok('a tense under a modal states its condition once', E.toStr(got.term).indexOf('t1 < now : λw.') === 0, E.toStr(got.term));
  ok('which a target may state too, and it is no label', want.label === '' && F.meetsTarget(got.term, want.term) === true);
  const pres = F.readTarget(m, p.targets[0].replace('t1 < now', 't1 = now'));
  ok('the wrong tense does not meet it', F.meetsTarget(got.term, pres.term) === false);
  ok('a scope order is a label still', F.readTarget(m, 'every < some: ∃x[ride(x)]').label === 'every < some');
}
const poss = sheet('ch6.9-possessives'), fm = leaf(poss, 'former');
eq('REL lifts a modifier to relational nouns (S174)', by('rel', fm).t, '⟨⟨e,⟨e,t⟩⟩,⟨e,⟨e,t⟩⟩⟩');
ok('REL is offered on former', F.applicableShifts(fm.type).some((s) => s.key === 'rel'));
const sis = by('freeR', leaf(def, 'sister') || leaf(def, 'brother') || leaf(def, 'sword'));
ok('FREE-R leaves R free', /R\(/.test(sis.s) && !/λR/.test(sis.s), sis.s); eq('its type', sis.t, '⟨e,⟨e,t⟩⟩');
const offered = (m) => F.applicableShifts(m.type).map((s) => s.key);
ok('IND is offered on a thematic role', offered(ag).includes('ind'));
ok('EC is not', !offered(ag).some((k) => /^ec/.test(k)), offered(ag).join(' '));
ok('IND is not offered on a noun', !offered(leaf(def, 'sword') || leaf(def, 'king')).includes('ind'));

/* ---- B. the colon --------------------------------------------------------- */
const T1 = sheet('ch11.1-times');
const show = (set, src) => E.toStr(E.normalize(F.parseIn(set, src).ast));
ok('a time with a condition takes the colon', / : /.test(show(T1, '(Lt:t<now.t)(t1)')) && !/∂/.test(show(T1, '(Lt:t<now.t)(t1)')), show(T1, '(Lt:t<now.t)(t1)'));
ok('a formula keeps ∂', /∂\(/.test(show(T1, '(Lt:t<now.[t=t])(t1)')), show(T1, '(Lt:t<now.[t=t])(t1)'));

// Typed, a condition is still a condition: put under an operator it is where the
// engine has it, and an answer may leave it inside or bring it out.
const typed = (src) => F.parseIn(T1, src).ast, wanted = E.normalize(E.App(E.parse("λp.∀x.(X(x) → p)"), E.normalize(typed('(Lt:t<now.[t=dawn])(t1)'))));
ok('the engine has a condition there', E.hasDef(wanted), E.toStr(wanted));
eq('brought out', F.judgeAnswer(typed("\\partial(t1<now) & Ax[X(x) -> t1=dawn]"), wanted), 'ok');
eq('left inside', F.judgeAnswer(typed("Ax[X(x) -> [\\partial(t1<now) & t1=dawn]]"), wanted), 'ok');
eq('left out', F.judgeAnswer(typed("Ax[X(x) -> t1=dawn]"), wanted), 'no');
eq('asserted, and not presupposed', F.judgeAnswer(typed("Ax[X(x) -> [t1<now & t1=dawn]]"), wanted), 'no');
ok('a typed answer goes on as the engine’s own', E.toStr(E.normalize(E.Not(E.presupposed(typed("\\partial(t1<now) & t1=dawn"))))) === '∂(t1 < now) ∧ ¬(t1 = dawn)', E.toStr(E.normalize(E.Not(E.presupposed(typed("\\partial(t1<now) & t1=dawn"))))));
ok('a word of letters is drawn as a word', E.toStr(E.wordSource('AGENT').ast) === 'AGENT' && E.wordSource('T₁').src === 'T₁');

/* ---- C. the chapters ------------------------------------------------------ */
// That every derivation of the library reaches its targets is held by test/authoring.mjs.
const type = (set, tree) => { const m = at(set, tree); return m && E.typeToStr(m.type); };
eq('PAST is a partial identity on times', E.typeToStr(leaf(T1, 'PAST').type), '⟨i,i⟩');
eq('so a past tense is a time', type(T1, '[.TENSE PAST T₁ ]'), 'i');
eq('with its condition', E.toStr(at(T1, '[.TENSE PAST T₁ ]').term), 't1 < now : t1');
for (const [k, w] of [['ch11.1-times', 'NPERF'], ['ch11.2-aspects', 'PERF'], ['ch11.3-future', 'WOLL']]) eq(w + ' takes a property of times', E.typeToStr(leaf(sheet(k), w).type), '⟨⟨i,t⟩,⟨i,t⟩⟩');

console.log(fails.length ? '✗ event-shifts suite: ' + fails.length + ' of ' + n + ' checks failed\n' + fails.map((f) => '    - ' + f).join('\n') : '✓ event-shifts suite OK — ' + n + ' checks');
process.exit(fails.length ? 1 : 0);
