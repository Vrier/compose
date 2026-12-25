/* ===========================================================================
   COMPOSE — the card on what is pointed at (S139)

   links.js says what goes with a part of the tree and lights it. This file
   puts that in a card beside the part: what was done there, the rule and its
   definition, and the terms in it as links to their own definitions. A card
   opened by the pointer shows a ring that closes in a little over a second;
   once it has closed the card stays while the pointer is on it or on what it
   belongs to, so that its links can be reached. A term opens a card of its
   own the same way, as deep as the terms go.

   Two halves. The first is what a card says (`cardOf`, `typeCard`,
   `termCard`), free of the page so that test/cards.mjs can load it. The
   second (`the`) draws cards on the page and keeps them open and closed.

   S142: outside the tree anything on the page may carry a card. An element
   with `data-card` has one (`auto`): the key of a term, `rule:FA`, `type:⟨e,t⟩`,
   `shift:lift`, or a card written out as JSON ({ k, t, s, d }: kicker, title,
   sentence and definition, read by `gloss`). `gloss` finds the types, the
   rules and the terms in a text the app wrote, and `glossDOM` does the same
   for a page of prose.

   S146: `gloss` marks the two types that end the reason a rule is refused with
   the sister each belongs to (`lit`); `shiftCard` is the card of a type shift
   at a node, with what the shift makes of that node; a card made on the spot
   is held by its element (`data-card="*"`, the property `composeCard`); and
   every key of the palette has a card, the keys of the book's logic SL and of
   a Lambda Calculator file among them.

   S151: reach. A marked word outside any button is a button of its own, and
   Enter, Space or I on what carries a card opens it; a finger held on what
   carries a card opens it where a tap does something else (`data-card` inside a
   button, `data-card-key`); the cards have a switch of their own
   (`data-cards="off"` on the root: the pointer and a tap open none, I and a held
   finger still do); and the three times are read from the root
   (`data-card-wait`, `-hold`, `-grace`, in milliseconds) where it states them.

   A card is { kicker, title, say, def, step, foot }: `say` and `def` are lists
   of pieces, each { text } with `term` (the key of a definition) or `c` (the
   colour of a sister, 'a' or 'b'); `step` is { from, to }, two terms; `foot`
   is a list of { label, ref }, the tab of the reference panel to open.
   =========================================================================== */
(function () {
  const E = window.LC, F = window.LCFormat;
  const sub = (n) => String(n).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[d]);
  const nameOf = (v) => (v === 'w0' ? 'w' : sub(v));

  /* ---- what the terms mean --------------------------------------------------- */
  // [[words|key]] is a link to another definition; [[key]] where the two are the same.
  const TERMS = {
    type: { title: 'Type', text: 'The kind of meaning a node has: e for an individual, t for a truth value, and ⟨σ,τ⟩ for a [[function]] from meanings of type σ to meanings of type τ.' },
    function: { title: 'Function', text: 'A meaning of a [[type]] ⟨σ,τ⟩. Applied to an [[argument]] of type σ it gives a meaning of type τ.' },
    argument: { title: 'Argument', text: 'The sister a [[function]] applies to. Its [[type]] is the type the function takes.' },
    beta: { title: 'β-reduction', text: 'The step that carries out an application: the [[argument]] replaces the variable that the λ binds, and the λ is removed. (λx.run(x))(f) reduces to run(f).' },
    predicate: { title: 'Predicate', text: 'A meaning of [[type]] ⟨e,t⟩: true or false of each individual. Any meaning of a type ⟨σ,t⟩ is a predicate in the wider sense.' },
    gq: { title: 'Generalized quantifier', text: 'A meaning of [[type]] ⟨⟨e,t⟩,t⟩: true or false of each [[predicate]]. ⟦every hobbit⟧ is true of the predicates that hold of every hobbit.' },
    intension: { title: 'Intension', text: 'A [[function]] from possible worlds, of a [[type]] ⟨s,σ⟩: what an expression means in each world.' },
    bind: { title: 'Binding', text: 'A λ or a quantifier binds the occurrences of its variable in the formula that follows it. A bound variable takes its value from its binder. A variable that nothing binds is [[free]].' },
    free: { title: 'Free variable', text: 'An occurrence of a variable that no λ and no quantifier of the formula [[binds|bind]]. A [[trace]] and a pronoun stay free until a node higher in the tree binds them.' },
    trace: { title: 'Trace', text: 'What a phrase leaves where it stood when it is [[raised|raising]]. The trace tₙ means the variable xₙ, of type e. The trace of a world means wₙ, of type s, and the trace of a proposition pₙ, of type ⟨s,t⟩.' },
    index: { title: 'Index', text: 'The numeral beside the clause a phrase is [[raised|raising]] to. The node over the two [[binds|bind]] the variable with that number, which is the variable of the [[trace]].' },
    raising: { title: F.RULE_SAYS.qr.name, text: F.ruleSays('qr') },
  };
  TERMS.shift = { title: 'Type shift', text: 'A change of a node’s [[type]] that the worksheet allows, with the change of meaning that goes with it. The node keeps its place in the tree, and its sister may then combine with it.' };
  TERMS.scope = { title: 'Scope', text: 'The formula a quantifier is applied to, in which it [[binds|bind]] its variable. A quantifier with another in its scope takes wide scope: ∀ > ∃ has ∃ in the scope of ∀. A sentence with two quantifiers may have a [[linear]] and an [[inverse]] reading.' };
  TERMS.linear = { title: 'Linear scope', text: 'The reading in which the quantifiers take [[scope]] in the order they stand in the sentence: the first has the second in its scope.' };
  TERMS.inverse = { title: 'Inverse scope', text: 'The reading in which a quantifier takes [[scope]] over one that stands before it in the sentence.' };
  // S159: on a worksheet of the aps idiom the same terms in the book's system,
  // which has categories of SL and no types
  const SL_TERMS = {
    predicate: { title: 'Predicate', text: 'An expression of SL that is followed by an [[individual constant or variable|cat:term]] in parentheses. A [[one-place predicate|cat:pred1]] takes one, and a [[two-place predicate|cat:pred2]] takes two, one after the other.' },
    scope: { title: 'Scope', text: 'The formula in parentheses after a [[quantifier|cat:quantifier]]. In [∀x: Dish(x)](Liked(x)(Jack)) the scope is Liked(x)(Jack). The quantifier [[binds|bind]] its variable there.' },
    bind: { title: 'Binding', text: 'A [[quantifier|cat:quantifier]] binds the occurrences of its variable in its square brackets and in its [[scope]], and λ binds them in the formula after it. A variable that nothing binds is [[free]].' },
    free: { title: 'Free variable', text: 'A [[variable|cat:var]] that no quantifier and no λ of the expression [[binds|bind]].' },
    index: { title: 'Index', text: 'The variable written below a determiner, a pronoun or who: x in every with the index x. It is the variable of the [[quantifier|cat:quantifier]] that IndexedDaughter forms, and a copy of it stays behind when the phrase is [[raised|raising]].' },
    trace: { title: 'Copy of an index', text: 'What a phrase leaves where it stood when it is [[raised|raising]]: its [[index]], which translates as that [[variable|cat:var]].' },
    raising: { title: 'Quantifier Raising', text: 'A phrase with an indexed determiner is adjoined to a node higher in the tree, and a copy of its [[index]] stays where it stood. The quantifier then has the formula beside it as its [[scope]].' },
  };
  SL_TERMS.filter = { title: 'Wellformedness Filter', text: 'A rule can give more than one potential translation. One that is no expression of SL is discarded: Sang(Bruce) is a [[formula|cat:formula]], and Bruce(Sang) is not an expression, since Bruce is an [[individual constant|cat:const]] and takes no argument.' };
  // the categories, by the keys of `slKind` in lcformat.js; `term` is a constant or a variable
  const CATS = {
    const: { title: 'Individual constant', text: 'A symbol of SL that stands for one individual. Jack and Boston are individual constants.' },
    var: { title: 'Variable', text: 'A symbol of SL that stands for an individual and has no value of its own. x, y and z are variables. A [[quantifier|cat:quantifier]] or λ can [[bind]] one.' },
    term: { title: 'Individual constant or variable', text: 'What a [[predicate]] takes in parentheses: a symbol for one individual, such as Jack, or a [[variable|cat:var]], such as x.' },
    pred1: { title: 'One-place predicate', text: 'Followed by one [[individual constant or variable|cat:term]] in parentheses it gives a [[formula|cat:formula]]. Sang is a one-place predicate, and Sang(Jack) is a formula.' },
    pred2: { title: 'Two-place predicate', text: 'Followed by one [[individual constant or variable|cat:term]] in parentheses it gives a [[one-place predicate|cat:pred1]]. With a verb the object goes in first and the subject second: Visited(Jill)(Jack) says that Jack visited Jill.' },
    formula: { title: 'Formula', text: 'An expression of SL that is true or false, such as Sang(Jack) or [∃x: Bottle(x)](Fell(x)). One with a [[free]] variable is true or false once the variable is given a value.' },
    quantifier: { title: 'Quantifier', text: 'A [[quantifier symbol|cat:det]] with a variable and a formula that restricts it, in square brackets: [∃x: Bottle(x)]. A formula in parentheses follows it, which is its [[scope]].' },
    det: { title: 'Quantifier symbol', text: '∀, ∃, No or The, the translation of a determiner. With an [[index]] and a one-place predicate it forms a [[quantifier|cat:quantifier]].' },
    neg: { title: 'Negation', text: '¬, the translation of not. A [[formula|cat:formula]] in parentheses follows it, and the result is true if that formula is false.' },
  };
  const inSL = () => E.notation() === 'aps';
  const SL_NAMES = [[/\bWellformedness Filter\b/, 'filter'], [/\bfilter\b/, 'filter'], [/\btwo-place predicates?\b/, 'cat:pred2'], [/\bone-place predicates?\b/, 'cat:pred1'], [/\bindividual constant or variable\b/, 'cat:term'], [/\bquantifier symbols?\b/, 'cat:det'],
    [/\bquantifiers?\b/, 'cat:quantifier'], [/\bformulas?\b/, 'cat:formula'], [/\bnegation\b/, 'cat:neg'], [/\bvariables?\b/, 'cat:var']];
  // the tag of a reading (S113: linear, inverse, bound, free, unbound) and the term that defines it
  const TAGS = { linear: 'linear', inverse: 'inverse', bound: 'bind', free: 'free', unbound: 'free' };
  // the symbols of the palette: a name, what the symbol does
  const SYMS = {
    'λ': ['Lambda', 'Makes a [[function]]: λx followed by a formula is the function that takes a value for x and gives what the formula comes to.'],
    '∀': ['Universal quantifier', '∀x followed by a formula is true if the formula is true whatever x stands for. It [[binds|bind]] x there.'],
    '∃': ['Existential quantifier', '∃x followed by a formula is true if the formula is true of at least one value of x. It [[binds|bind]] x there.'],
    'ι': ['Iota', 'ιx followed by a formula stands for the one x of which the formula is true.'],
    '∧': ['Conjunction', 'True if both sides are true.'],
    '∨': ['Disjunction', 'True if at least one side is true.'],
    '¬': ['Negation', 'True if what follows it is false.'],
    '→': ['Conditional', 'False if the left side is true and the right side false, and true in every other case.'],
    '↔': ['Biconditional', 'True if the two sides have the same truth value.'],
    '=': ['Identity', 'True if the two sides stand for the same thing.'],
    '≠': ['Non-identity', 'True if the two sides stand for different things.'],
    '∗': ['Pluralisation star', '∗P is true of the things P is true of and of every sum of them.'],
    '⊕': ['Sum', 'x⊕y is the sum of x and y, the plural individual the two make up.'],
    '≤': ['Parthood', 'x ≤ y is true if x is a part of y. Everything is a part of itself.'],
    '∂': ['Partial operator', '∂(φ) is true if φ is true and has no truth value in any other case. It writes what a sentence presupposes.'],
    '⊤': ['Verum', 'The formula that is true in every case.'],
    '⊥': ['Falsum', 'The formula that is false in every case.'],
    'τ': ['Runtime function', 'τ(e) is the time during which the event e takes place.'],
    'χ': ['World function', 'χ(e) is the world in which the event e takes place.'],
    '⊆': ['Subset', 'A ⊆ B is true if everything in A is in B.'],
    '∩': ['Intersection', 'A ∩ B is the set of the things that are in both A and B.'],
    '∪': ['Union', 'A ∪ B is the set of the things that are in A, in B or in both.'],
    '∅': ['Empty set', 'The set with nothing in it.'],
    '(': ['Parentheses', 'Hold the [[argument]] of a [[function]], as in run(f), and group a formula.'],
    '[': ['Square brackets', 'Hold the [[scope]] of a quantifier, as in ∀x[run(x)], and group a formula.'],
  };
  SYMS[')'] = SYMS['(']; SYMS[']'] = SYMS['['];
  // the keys of the book's logic SL, on a worksheet of the aps idiom (S86)
  const SL_SYMS = {
    '∀': ['Universal quantifier', '[∀x: φ](ψ) is true if ψ is true of every x of which φ is true.'],
    '∃': ['Existential quantifier', '[∃x: φ](ψ) is true if ψ is true of at least one x of which φ is true.'],
    'No': ['No', '[No x: φ](ψ) is true if ψ is true of no x of which φ is true.'],
    'The': ['The', '[The x: φ](ψ) is true if φ is true of exactly one x and ψ is true of it.'],
    'λ': ['Lambda', 'λx followed by a formula is a one-place predicate, true of the values of x of which the formula is true.'],
    '⊓': ['Predicate conjunction', '(π ⊓ π′) is the one-place predicate that is true of what both π and π′ are true of.'],
    '&': ['Conjunction', '(φ & ψ) is true if both formulas are true.'],
    '¬': ['Negation', '¬(φ) is true if φ is false.'],
    '[': ['Square brackets', 'Hold a quantifier symbol with its variable and the formula that restricts it: [∀x: φ].'],
    ':': ['Colon', 'Stands between the variable of a quantifier and the formula that restricts it: [∀x: φ].'],
    '(': ['Parentheses', 'Hold what a predicate or a quantifier is applied to, and the two sides of ⊓ and of &.'],
  };
  SL_SYMS[')'] = SL_SYMS['(']; SL_SYMS[']'] = SL_SYMS['['];
  const symsOf = (idiom) => (idiom === 'aps' ? SL_SYMS : SYMS);
  // the composition rules, by the abbreviation on a node's corner
  // S154: in the words of the one table (`RULE_SAYS` in lcformat.js), which the
  // rule chooser, the Rules tab and Help read too
  const RULES = {};
  Object.keys(F.RULE_SAYS).filter((k) => k !== 'qr').forEach((k) => { RULES[F.RULE_SAYS[k].abbr] = { title: F.RULE_SAYS[k].name, text: F.ruleSays(k) }; });
  // text with [[links]] as pieces
  function pieces(text) {
    const out = [], re = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
    let at = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > at) out.push({ text: text.slice(at, m.index) });
      out.push({ text: m[1], term: m[2] || m[1] });
      at = m.index + m[0].length;
    }
    if (at < text.length) out.push({ text: text.slice(at) });
    return out;
  }
  // The words of a sentence links.js wrote that have a definition: the first of
  // each, and none inside the quoted words of the sentence.
  const WORDS = [[/\btrace\b/, 'trace'], [/\bindex\b/, 'index'], [/\bargument\b/, 'argument'], [/\bbinds\b/, 'bind'], [/\bbound\b/, 'bind'], [/\bfree\b/, 'free']];
  function linked(list) {
    const seen = {};
    let out = list;
    for (const [re, term] of WORDS) {
      if (seen[term]) continue;
      const next = [];
      for (const p of out) {
        if (seen[term] || p.term || p.c || /^“/.test(p.text)) { next.push(p); continue; }
        const m = re.exec(p.text);
        if (!m) { next.push(p); continue; }
        seen[term] = true;
        if (m.index) next.push({ text: p.text.slice(0, m.index) });
        next.push({ text: m[0], term });
        if (m.index + m[0].length < p.text.length) next.push({ text: p.text.slice(m.index + m[0].length) });
      }
      out = next;
    }
    return out;
  }
  // a sentence of links.js as pieces: the names of the two sisters keep their
  // colours, quoted words stay whole, and the rest takes its links
  function sentence(say, key) {
    let list = [{ text: say }];
    const cut = (re, make) => {
      const next = [];
      for (const p of list) {
        if (p.c || p.quoted) { next.push(p); continue; }
        let at = 0, m; re.lastIndex = 0;
        while ((m = re.exec(p.text))) {
          if (m.index > at) next.push({ text: p.text.slice(at, m.index) });
          next.push(make(m[0])); at = m.index + m[0].length;
        }
        if (at < p.text.length) next.push({ text: p.text.slice(at) });
      }
      list = next;
    };
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const k of key || []) { let done = false; cut(new RegExp(esc(k.text), 'g'), (t) => (done ? { text: t } : (done = true, { text: t, c: k.c }))); }
    cut(/“[^”]*”/g, (t) => ({ text: t, quoted: true }));
    return linked(list).map((p) => (p.quoted ? { text: p.text } : p));
  }

  /* ---- what a card says ------------------------------------------------------ */
  const ruleOf = (set, r) => {
    if (r.pa) return RULES.PA;
    if (set && set.idiom && F.SL_RULES) {
      const sl = Object.keys(F.SL_RULES).map((k) => F.SL_RULES[k]).find((x) => x.abbr === r.rule || x.name === r.name);
      return sl ? { title: sl.name, text: sl.desc } : null;
    }
    return RULES[r.rule] || null;
  };
  const upper = (s) => s.replace(/^[a-z]/, (c) => c.toUpperCase());
  const lastTerm = (r) => (r && r.parts.length ? r.parts[r.parts.length - 1].term : null);
  // the application a rule carried out, and what it came to
  function stepOf(M, r) {
    const made = r.parts.length ? r.parts[0].term : null;
    if (!made) return null;
    if (r.pa) { const c = lastTerm(M.at[r.pa.child]); return c ? { from: c, to: made } : null; }
    if (!r.fn || r.rule !== 'FA' || (M.set && M.set.idiom)) return null;
    const f = lastTerm(M.at[r.fn]), a = lastTerm(M.at[r.arg]);
    return f && a ? { from: E.App(f, a), to: made } : null;
  }
  // The card of a link. `spec` is what was pointed at: { node, step } or { tok };
  // `notes` says whether the worksheet has a reading.
  function cardOf(M, link, spec, notes) {
    const c = cardFrom(M, link, spec, notes), r = c && link.kind === 'step' && M.at[link.id];
    // S165: a formula of the book's logic, in words
    const m = r && M.set && M.set.idiom && r.parts && r.parts.length ? r.parts[r.parts.length - 1] : null, w = m && m.term ? F.slWords(m.term, M.set) : null;
    if (w) c.def = (c.def || []).concat([{ text: ' In words: ' + w }]);
    return c;
  }
  function cardFrom(M, link, spec, notes) {
    if (!M || !link) return null;
    const foot = (rules) => (rules ? [{ label: 'Rules', ref: 'rules' }] : []).concat(notes ? [{ label: 'Notes', ref: 'notes' }] : []);
    if (link.kind === 'step') {
      const r = M.at[link.id], rule = ruleOf(M.set, r), title = (rule && rule.title) || r.name || r.rule;
      const head = [r.name, r.rule, title, 'Predicate Abstraction'].find((h) => h && link.say.indexOf(h + ': ') === 0);
      return { kicker: 'Rule at ' + (r.node.label || 'this node'), title,
        say: sentence(upper(head ? link.say.slice(head.length + 2) : link.say), link.key),
        def: rule ? pieces(rule.text) : null, step: stepOf(M, r), foot: foot(true) };
    }
    const at = spec && spec.node && M.at[spec.node], word = at && at.leaf ? String(at.node.word || '') : '';
    const tr = word ? F.traceOf(M.set, word) : null, pro = !!tr && /^w/i.test(word), trName = tr ? (pro ? 'w' : 't') + sub(tr.idx) : '', ix = word ? F.treeIndexOf(M.set, at.node) : null, isIx = ix !== null && ix !== undefined;
    if (link.kind === 'phrase') {
      const own = M.at[link.id], words = (link.say.match(/^“[^”]*”/) || [''])[0];
      return { kicker: pro ? 'World pronoun' : tr ? 'Trace' : isIx ? 'Index' : 'Phrase',
        title: tr ? trName : isIx ? String(ix) : words || (own && own.node.label) || '',
        say: sentence(link.say, link.key), def: null, step: null, foot: foot(false) };
    }
    // S156: a word of the lexicon, from its leaf or from its entry in the Lexicon tab
    if (link.kind === 'word') {
      return { kicker: 'Word', title: (link.say.match(/^“([^”]*)”/) || ['', ''])[1],
        say: sentence(link.say, link.key), def: null, step: null, foot: [{ label: 'Lexicon', ref: 'lexicon' }].concat(foot(false)) };
    }
    const tok = spec && spec.tok;
    return { kicker: 'Binding', title: tok ? (tok.b ? tok.text : nameOf(tok.v || '')) : tr ? trName : isIx ? 'Index ' + ix : link.ix ? 'Index ' + link.ix : '',
      say: sentence(link.say, link.key), def: null, step: null, foot: foot(false) };
  }
  // The card of a type, read as a type badge prints it.
  const BASE = { e: 'The type of individuals.', t: 'The type of truth values.', s: 'The type of possible worlds.', v: 'The type of events.', i: 'The type of times.' };
  function typeCard(type) {
    let t = type;
    if (typeof t === 'string' && /[⟨<]/.test(t)) { try { t = E.parseType(t.replace(/⟨/g, '<').replace(/⟩/g, '>')); } catch (e) { return null; } }
    // a type the reader could not make whole (a letter it does not know) has no card
    const whole = (x) => (typeof x === 'string' ? x !== '' : !!x && (!!x.var || (x.prod ? x.prod.every(whole) : whole(x.from) && whole(x.to))));
    if (!whole(t)) return null;
    const str = E.typeToStr(t), is = (x) => E.typeToStr(x) === str;
    let text;
    if (typeof t === 'string') text = /^[α-ω]/.test(t) ? 'A letter that stands for any [[type]].' : BASE[t] || 'A basic [[type]].';
    else if (t.var) text = 'A letter that stands for any [[type]].';
    else if (t.prod) text = 'The [[type]] of a pair: ' + E.typeToStr(t.prod[0]) + ' and ' + E.typeToStr(t.prod[1]) + '.';
    else if (is({ from: 'e', to: 't' })) text = 'The [[type]] of a [[predicate]]: a [[function]] from individuals to truth values.';
    else if (is({ from: { from: 'e', to: 't' }, to: 't' })) text = 'The [[type]] of a [[generalized quantifier|gq]]: a [[function]] from [[predicates|predicate]] to truth values.';
    else text = 'The [[type]] of a [[function]]. It takes an [[argument]] of type ' + E.typeToStr(t.from) + ' and gives a meaning of type ' + E.typeToStr(t.to) + '.';
    return { kicker: 'Type', title: str, say: pieces(text), def: null, step: null, foot: [] };
  }
  const termCard = (key) => { const d = (inSL() && SL_TERMS[key]) || TERMS[key]; return d ? { kicker: 'Definition', title: d.title, say: pieces(d.text), def: null, step: null, foot: [] } : null; };
  const catCard = (key) => (CATS[key] ? { kicker: 'Category of SL', title: CATS[key].title, say: pieces(CATS[key].text), def: null, step: null, foot: [] } : null);

  /* ---- cards for the texts round the tree ------------------------------------- */
  // What a text of the app's speaks of: the rules by name, the terms by their
  // words (the first of each; `seen` carries that from one text to the next) and
  // every type. Nothing inside quoted words.
  const NAMES = [[/Extensionalizing Function Application/, 'rule:EFA'], [/Intensional Function Application/, 'rule:IFA'], [/Function Application/, 'rule:FA'], [/Predicate Modification/, 'rule:PM'], [/Predicate Abstraction/, 'rule:PA'],
    [/Non-branching Node/, 'rule:NN'], [/Function Composition/, 'rule:FC'], [/Quantifier Raising/, 'raising'],
    [/generali[sz]ed quantifiers?/i, 'gq'], [/\bpredicates?\b/i, 'predicate'], [/\bfunctions?\b/i, 'function'], [/\barguments?\b/i, 'argument'], [/\btraces?\b/i, 'trace'],
    [/\bind(?:ex|ices)\b/i, 'index'], [/\b(?:binds?|bound|binding)\b/i, 'bind'], [/\bfree\b/, 'free'], [/β-reduc[a-z]+/i, 'beta'], [/\btype[- ]shift[a-z]*/i, 'shift'],
    [/\brais(?:e|es|ed|ing)\b/i, 'raising'], [/\bscope\b/i, 'scope'], [/\bintensions?\b/i, 'intension']];
  // `sisters` are the types of a node's two daughters as the reason a rule is
  // refused prints them (S146): where the text ends in the two, each is marked
  // with the daughter it belongs to (`lit`, 0 or 1).
  // `names` stands in for NAMES where the text is a page of prose (glossDOM)
  function gloss(text, seen, sisters, names) {
    seen = seen || {};
    let list = [];
    // the quoted words and the types first, so that nothing is found inside either
    const scan = (str) => {
      for (let i = 0, at = 0; i <= str.length; i++) {
        const ch = str[i];
        if (i === str.length) { if (at < i) list.push({ text: str.slice(at) }); break; }
        if (ch === '“') { const j = str.indexOf('”', i); if (j === -1) continue; if (at < i) list.push({ text: str.slice(at, i) }); list.push({ text: str.slice(i, j + 1), fixed: true }); i = j; at = j + 1; }
        else if (ch === '⟨') {
          let d = 0, j = i;
          for (; j < str.length; j++) { if (str[j] === '⟨') d++; else if (str[j] === '⟩' && --d === 0) break; }
          if (j === str.length) continue;
          if (at < i) list.push({ text: str.slice(at, i) });
          const ty = str.slice(i, j + 1);
          list.push(typeCard(ty) ? { text: ty, term: 'type:' + ty } : { text: ty, fixed: true });
          i = j; at = j + 1;
        }
      }
    };
    const all = String(text), pair = sisters && sisters.length === 2 && sisters[0] && sisters[1] ? sisters[0] + ' and ' + sisters[1] : null;
    const k = pair ? all.lastIndexOf(pair) : -1;
    if (k > 0 && /\s/.test(all[k - 1]) && /^[.,;]?(\s|$)/.test(all.slice(k + pair.length))) {
      scan(all.slice(0, k));
      sisters.forEach((ty, i) => {
        if (i) list.push({ text: ' and ', fixed: true });
        list.push(typeCard(ty) ? { text: ty, term: 'type:' + ty, lit: i } : { text: ty, fixed: true, lit: i });
      });
      scan(all.slice(k + pair.length));
    } else scan(all);
    // A name is marked where it first stands. Where it stands again it is left
    // as it is and nothing is looked for inside it (S158): the Predicate of a
    // second Predicate Modification is no predicate.
    for (const [re, term] of (names || (inSL() ? SL_NAMES.concat(NAMES) : NAMES))) {
      const next = [];
      for (const p of list) {
        if (p.term || p.fixed) { next.push(p); continue; }
        let rest = p.text;
        while (rest) {
          const m = re.exec(rest);
          if (!m || !m[0]) { next.push({ text: rest }); break; }
          if (m.index) next.push({ text: rest.slice(0, m.index) });
          if (seen[term]) next.push({ text: m[0], fixed: true, again: true });
          else { seen[term] = true; next.push({ text: m[0], term }); }
          rest = rest.slice(m.index + m[0].length);
        }
      }
      list = next;
    }
    // what was only kept from being looked into goes back into the text round it
    const out = [];
    for (const p of list) {
      const last = out[out.length - 1], plain = (x) => !x.term && x.lit === undefined && (!x.fixed || x.again);
      if (last && plain(last) && plain(p)) last.text += p.text; else out.push(Object.assign({}, p));
    }
    list = out;
    return list.map((p) => { const o = { text: p.text }; if (p.term) o.term = p.term; if (p.lit !== undefined) o.lit = p.lit; return o; });
  }
  // The card a key stands for: a term, `rule:`, `type:`, `shift:`, or a card
  // written out as JSON.
  function cardFor(key) {
    key = String(key || '');
    if (key[0] === '{') {
      let j; try { j = JSON.parse(key); } catch (e) { return null; }
      return j && j.t ? { kicker: j.k || '', title: j.t, say: gloss(j.s || ''), def: j.d ? gloss(j.d) : null, step: null, foot: j.f ? [{ label: 'Rules', ref: 'rules' }] : [] } : null;
    }
    const at = key.indexOf(':'), kind = at === -1 ? 'term' : key.slice(0, at), id = at === -1 ? key : key.slice(at + 1);
    if (kind === 'term') return termCard(id);
    if (kind === 'type') return typeCard(id);
    if (kind === 'cat') return catCard(id);
    if (kind === 'rule') {
      const sl = F && F.SL_RULES ? Object.keys(F.SL_RULES).map((k) => F.SL_RULES[k]).find((x) => x.abbr === id) : null;
      const r = RULES[id] || (sl ? { title: sl.name, text: sl.desc } : null);
      return r ? { kicker: 'Rule', title: r.title, say: sl && !RULES[id] ? gloss(r.text) : pieces(r.text), def: null, step: null, foot: [{ label: 'Rules', ref: 'rules' }] } : null;
    }
    if (kind === 'shift') {
      const sh = F && F.SHIFTERS ? F.SHIFTERS.find((x) => x.key === id) : null;
      if (!sh) return null;
      let term = null; try { term = sh.term ? E.parse(E.asciiToUnicode(sh.term)) : null; } catch (e) { term = null; }
      return { kicker: 'Type shift', title: sh.name, say: gloss(sh.desc), def: null, step: null, formula: term, foot: [{ label: 'Rules', ref: 'rules' }] };
    }
    return null;
  }
  // The card of a type shift at a node (S146): what the shift is, and what it
  // makes of the meaning and the type the node has now.
  // S188: `op` is the shift itself where it is a worksheet's own. `shiftKey` names the
  // card of a shift of `set`: such a shift is in no table, so its card is written out.
  const shiftKey = (set, key) => { const op = /^own-/.test(String(key)) ? F.shifterOf(set, key) : null; return op ? JSON.stringify({ k: 'Type shift of this worksheet', t: op.name, s: op.desc, f: 1 }) : 'shift:' + key; };
  function shiftCard(key, m, op) {
    const c = op && op.own ? { kicker: 'Type shift of this worksheet', title: op.name, say: gloss(op.desc), def: null, step: null, formula: op.ast, foot: [{ label: 'Rules', ref: 'rules' }] } : cardFor('shift:' + key), sh = c && (op || F.SHIFTERS.find((x) => x.key === key));
    if (!c || !m || !m.term || m.type === undefined || m.type === null) return c;
    let res = null;
    try { res = F.applyShift(sh, m.term, m.type); } catch (e) { res = null; }
    if (!res || !res.term) return c;
    if (sh.computeTerm) { try { c.formula = E.parse(E.asciiToUnicode(sh.computeTerm(m.type))); } catch (e) { /* the general term stays */ } }
    c.here = { say: gloss('At this node the type ' + E.typeToStr(m.type) + ' becomes ' + E.typeToStr(res.type) + ', and the meaning becomes:'), from: m.term, to: res.term, type: res.type };
    return c;
  }
  // the card of a key of the palette, as JSON for `data-card`; `how` is what is
  // typed for it, `idiom` the worksheet's
  const symCard = (glyph, how, idiom) => {
    const d = symsOf(idiom)[glyph];
    return d ? JSON.stringify({ k: 'Symbol', t: (d[0] === glyph ? '' : glyph + '  ') + d[0], s: d[1].replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, '$1') + (how ? ' To type it: ' + how + '.' : '') }) : null;
  };

  /* ---- on the page ------------------------------------------------------------ */
  // How long the pointer rests before a card opens, how long the ring takes to
  // close, and how long a kept card waits for the pointer to come back.
  const WAIT = 350, HOLD = 1200, GRACE = 450, GAP = 8, PRESS = 450, SLIP = 10;      // PRESS: a finger held this long asks for a card, a little before the system's own long press
  // The times in force (S151): the rest before a card opens, how long the ring
  // takes to close, and how long a card stays once the pointer has left it. The
  // page may state its own on the root, as the setting and `?cardtimes=` do.
  const stated = (name, d) => {
    const v = typeof document !== 'undefined' && document.documentElement ? document.documentElement.getAttribute(name) : null;
    return v !== null && v !== '' && isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d;
  };
  const times = () => ({ wait: stated('data-card-wait', WAIT), hold: stated('data-card-hold', HOLD), grace: stated('data-card-grace', GRACE) });
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };
  const svg = (tag, attrs) => { const x = document.createElementNS(NS, tag); Object.keys(attrs).forEach((k) => x.setAttribute(k, attrs[k])); return x; };
  const inside = (r, x, y, pad) => !!r && x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
  const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

  // One for the page. Whoever shows a card says who it is (`owner`) and may give
  // `act(ref)`, which opens a tab of the reference panel, and `closed(why, event)`,
  // called when the last card goes for a reason of its own: the pointer 'left', a
  // 'press' elsewhere, it was 'closed', the page 'moved', or a link at its foot was
  // taken ('act'). With no `act` the page is told (the event `compose-reference`).
  function host() {
    const stack = [];                 // { el, anchor: rect, kept, by, opener, tick, owner, act, closed, of }
    let layer = null, wait = null, due = null, dueKeep = -1, waiting = null;
    const top = () => stack[stack.length - 1];
    const stop = () => { clearTimeout(due); due = null; dueKeep = -1; };
    const ground = () => {
      if (!layer || !layer.isConnected) { layer = make('div', 'lcards'); document.body.appendChild(layer); }
      return layer;
    };
    function trim(keep, why, e) {
      stop();
      const had = stack.length, first = stack[0];
      while (stack.length > keep) { const c = stack.pop(); clearTimeout(c.tick); c.el.remove(); }
      if (!stack.length) { unlisten(); if (had && why && first.closed) first.closed(why, e); }
    }
    function fill(el, list) {
      for (const p of list) {
        if (p.term && cardFor(p.term)) { const b = make('button', 'lcard-term', p.text); b.type = 'button'; b.setAttribute('data-term', p.term); el.appendChild(b); }
        else if (p.c) { const s = make('span', 'lk', p.text); s.setAttribute('data-lk', p.c); el.appendChild(s); }
        else el.appendChild(document.createTextNode(p.text));
      }
    }
    function draw(card, level) {
      const el = make('div', 'lcard');
      // a dialog that is not modal (S151): it takes the keyboard when it is asked for by key, keeps Tab
      // inside and closes on Escape, and the page under it stays readable; as a group it stood outside every landmark
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', (card.kicker ? card.kicker + ': ' : '') + card.title);
      el.tabIndex = -1; el.setAttribute('data-level', level);
      const head = make('div', 'lcard-head'), names = make('div', 'lcard-names');
      if (card.kicker) names.appendChild(make('div', 'lcard-kicker', card.kicker));
      names.appendChild(make('div', 'lcard-title', card.title));
      head.appendChild(names);
      const ring = svg('svg', { class: 'lcard-ring', viewBox: '0 0 22 22', width: 22, height: 22, 'aria-hidden': 'true' });
      ring.appendChild(svg('circle', { class: 'lcard-ring-bed', cx: 11, cy: 11, r: 8 }));
      ring.appendChild(svg('circle', { class: 'lcard-ring-go', cx: 11, cy: 11, r: 8, transform: 'rotate(-90 11 11)' }));
      head.appendChild(ring);
      const x = make('button', 'lcard-x'); x.type = 'button'; x.setAttribute('aria-label', 'Close');
      const cross = svg('svg', { viewBox: '0 0 24 24', width: 16, height: 16, 'aria-hidden': 'true' });
      cross.appendChild(svg('path', { d: 'M6 6l12 12M18 6L6 18' }));
      x.appendChild(cross); head.appendChild(x);
      el.appendChild(head);
      const say = make('p', 'lcard-say'); fill(say, card.say || []); el.appendChild(say);
      // one formula and what it comes to
      const pair = (from, to) => {
        const st = make('div', 'lcard-step');
        const a = make('div', 'lx'), b = make('div', 'lx lcard-to');
        a.innerHTML = E.toHTML(from); b.innerHTML = '<span class="lcard-arrow" aria-hidden="true">⇒ </span>' + E.toHTML(to);
        st.setAttribute('role', 'img');
        st.setAttribute('aria-label', (window.LCSpeech ? window.LCSpeech.termToSpeech(from) + ', which gives ' + window.LCSpeech.termToSpeech(to) : ''));
        st.appendChild(a); st.appendChild(b);
        return st;
      };
      if (card.step) el.appendChild(pair(card.step.from, card.step.to));
      if (card.formula) { const st = make('div', 'lcard-step'), a = make('div', 'lx'); a.innerHTML = E.toHTML(card.formula); st.appendChild(a); el.appendChild(st); }
      if (card.def) { const d = make('p', 'lcard-def'); fill(d, card.def); el.appendChild(d); }
      // S146: what a type shift makes of the node it is offered at
      // S151: or the reason a rule is refused there, which has no formulas
      if (card.here) { const d = make('p', 'lcard-def lcard-here'); fill(d, card.here.say); el.appendChild(d); if (card.here.from && card.here.to) el.appendChild(pair(card.here.from, card.here.to)); }
      const foot = make('div', 'lcard-foot');
      for (const f of card.foot || []) { const b = make('button', 'lcard-act', f.label); b.type = 'button'; b.setAttribute('data-ref', f.ref); foot.appendChild(b); }
      foot.appendChild(make('span', 'lcard-hold', 'Hold to keep open'));
      el.appendChild(foot);
      return el;
    }
    // Beside what it belongs to, where it covers least of what it speaks of
    // (`avoid`) and of the cards under it: next to the part, or else past
    // everything it speaks of, the nearer the better, and inside `within` (the
    // stage) where there is room.
    function place(el, anchor, avoid, level, within) {
      const W = window.innerWidth, H = window.innerHeight, w = el.offsetWidth, h = el.offsetHeight;
      const under = stack.slice(0, level).map((c) => c.el.getBoundingClientRect()), par = under[under.length - 1];
      const all = avoid.concat([anchor]), R = Math.max.apply(null, all.map((a) => a.right)), Lf = Math.min.apply(null, all.map((a) => a.left));
      const spots = level && par
        ? [[par.right - 6, anchor.top - 14], [par.left - w + 6, anchor.top - 14], [anchor.left - 12, anchor.bottom + GAP], [anchor.left - 12, anchor.top - h - GAP]]
        : [[anchor.right + GAP, anchor.top - 10], [anchor.left - w - GAP, anchor.top - 10], [anchor.left, anchor.bottom + GAP], [anchor.right - w, anchor.bottom + GAP],
          [anchor.left, anchor.top - h - GAP], [R + GAP, anchor.top - 10], [Lf - w - GAP, anchor.top - 10]];
      let best = null;
      spots.forEach(([x, y], i) => {
        const left = Math.max(GAP, Math.min(x, W - w - GAP)), topY = Math.max(GAP, Math.min(y, H - h - GAP));
        const r = { left, top: topY, right: left + w, bottom: topY + h };
        const far = Math.max(0, r.left - anchor.right, anchor.left - r.right) + Math.max(0, r.top - anchor.bottom, anchor.top - r.bottom);
        const cost = overlap(r, anchor) * 8 + avoid.reduce((n, a) => n + overlap(r, a) * 6, 0) + under.reduce((n, a) => n + overlap(r, a), 0)
          + (Math.abs(left - x) + Math.abs(topY - y)) * 40 + far * 3 + i + (within ? (w * h - overlap(r, within)) * 0.5 : 0);
        if (!best || cost < best.cost) best = { cost, left, top: topY };
      });
      el.style.left = Math.round(best.left) + 'px'; el.style.top = Math.round(best.top) + 'px';
    }
    const keep = (c) => { if (c.kept) return; c.kept = true; clearTimeout(c.tick); c.el.classList.add('is-kept'); };
    function put(card, at, level) {
      trim(level);
      const el = draw(card, level), c = { el, anchor: at.anchor, kept: false, by: at.by, opener: at.opener || null, tick: null, owner: at.owner || null, act: at.act || null, closed: at.closed || null, of: at.of || null };
      ground().appendChild(el);
      place(el, at.anchor, at.avoid || [], level, at.within);
      stack.push(c);
      const hold = times().hold;
      el.style.setProperty('--lcard-hold', hold + 'ms');
      if (at.by === 'hover' && hold > 0) c.tick = setTimeout(() => keep(c), hold); else keep(c);
      listen();
      return c;
    }
    // The pointer keeps a card while it is on it, on what it belongs to, or on a
    // card over it. Anything else waits a moment and goes.
    function moved(e) {
      if (e.pointerType === 'touch' || !stack.length) return;
      let deep = -1;
      stack.forEach((c, i) => { if (inside(c.el.getBoundingClientRect(), e.clientX, e.clientY, 2) || inside(c.anchor, e.clientX, e.clientY, 4)) deep = i; });
      // a term's card that is not yet kept goes with the pointer
      const t = top();
      if (stack.length > 1 && !t.kept && !inside(t.anchor, e.clientX, e.clientY, 4)) { trim(stack.length - 1); return; }
      const want = deep + 1;
      if (!stack[0].kept) return;                          // until it is kept, the first card is closed by whoever opened it
      if (want >= stack.length) { stop(); return; }
      if (due && dueKeep === want) return;
      stop(); dueKeep = want;
      due = setTimeout(() => trim(want, 'left'), times().grace);
    }
    function over(e) {
      if (e.pointerType === 'touch') return;
      const b = e.target.closest && e.target.closest('.lcard-term'), el = b && b.closest('.lcard');
      if (!b) return;
      const level = Number(el.getAttribute('data-level')), c = stack[level];
      if (!c || !c.kept) return;
      const next = stack[level + 1];
      if (next && next.term === b) return;
      clearTimeout(wait);
      wait = setTimeout(() => { if (b.isConnected && b.matches(':hover')) openTerm(b, 'hover'); }, times().wait);
    }
    function openTerm(b, by) {
      const el = b.closest('.lcard'), level = Number(el.getAttribute('data-level')), card = cardFor(b.getAttribute('data-term'));
      if (!card || !stack[level]) return null;
      keep(stack[level]);
      const c = put(card, { anchor: b.getBoundingClientRect(), by, opener: b }, level + 1);
      c.term = b;
      return c;
    }
    function pressed(e) {
      if (!stack.length) return;
      const el = e.target.closest && e.target.closest('.lcard');
      if (!el) trim(0, 'press', e);
    }
    function clicked(e) {
      const el = e.target.closest && e.target.closest('.lcard');
      if (!el) return;
      const level = Number(el.getAttribute('data-level'));
      const term = e.target.closest('.lcard-term'), act = e.target.closest('.lcard-act'), x = e.target.closest('.lcard-x');
      if (term) { const c = stack[level + 1] && stack[level + 1].term === term ? stack[level + 1] : openTerm(term, 'press'); if (c) { keep(c); if (e.detail === 0) c.el.focus({ preventScroll: true }); } }
      else if (act) {
        const ref = act.getAttribute('data-ref'), go = stack[0].act;
        trim(0, 'act');
        if (go) go(ref); else window.dispatchEvent(new CustomEvent('compose-reference', { detail: ref }));
      }
      else if (x) shut(level);
    }
    // close a card and the ones over it, and hand the keyboard back to what opened it
    function shut(level) {
      const c = stack[level], back = c && c.opener, held = c && c.el.contains(document.activeElement);
      trim(level, 'closed');
      if (held && back && back.isConnected) back.focus({ preventScroll: true });
    }
    function keyed(e) {
      const el = e.target.closest && e.target.closest('.lcard');
      // S151: Escape closes a card the pointer opened, with the pointer where it is, and closes nothing else
      if (!el && e.key === 'Escape' && stack.length) { e.preventDefault(); e.stopPropagation(); trim(0, 'closed'); return; }
      if (!el) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(Number(el.getAttribute('data-level'))); return; }
      if (e.key !== 'Tab') return;
      // the keyboard stays in the card that holds it
      const stops = Array.from(el.querySelectorAll('button')).filter((b) => b.offsetParent !== null);
      if (!stops.length) { e.preventDefault(); return; }
      const first = stops[0], last = stops[stops.length - 1], on = document.activeElement;
      if (e.shiftKey && (on === first || on === el)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && on === last) { e.preventDefault(); first.focus(); }
    }
    // What moves the part a card belongs to closes it. A scroll elsewhere on the
    // page (the tree gliding to a node while the pointer rests in the panel under
    // it) leaves the card where it is (S146; `of` is the part).
    const gone = (e) => {
      const el = e && e.target && e.target.nodeType === 1 ? e.target : null;
      if (el && el.closest('.lcards')) return;            // S151: a card too tall for the window scrolls inside itself
      const of = stack.length ? stack[0].of : null, t = e && e.type === 'scroll' ? el : null;
      if (of && t && !t.contains(of)) return;
      // nor does a scroll take a card that holds the keyboard: the page moves to
      // show the line under the tree, and the focus would be left nowhere
      if (e && e.type === 'scroll' && stack.some((c) => c.el.contains(document.activeElement))) return;
      trim(0, 'moved');
    };
    let on = false;
    function listen() {
      if (on) return; on = true;
      document.addEventListener('pointermove', moved, true); document.addEventListener('pointerover', over, true);
      document.addEventListener('pointerdown', pressed, true); document.addEventListener('click', clicked, true);
      document.addEventListener('keydown', keyed, true);
      window.addEventListener('resize', gone); window.addEventListener('scroll', gone, true); window.addEventListener('wheel', gone, { capture: true, passive: true });
    }
    function unlisten() {
      if (!on) return; on = false; clearTimeout(wait);
      document.removeEventListener('pointermove', moved, true); document.removeEventListener('pointerover', over, true);
      document.removeEventListener('pointerdown', pressed, true); document.removeEventListener('click', clicked, true);
      document.removeEventListener('keydown', keyed, true);
      window.removeEventListener('resize', gone); window.removeEventListener('scroll', gone, true); window.removeEventListener('wheel', gone, { capture: true });
    }
    return {
      // by 'hover' the card waits for the pointer to rest and is kept once its
      // ring has closed; by 'tap' and 'key' it is kept from the start
      show(card, at) {
        clearTimeout(wait); waiting = null; trim(0);
        if (!card) return;
        if (at.by !== 'hover') { const c = put(card, at, 0); if (at.focus) c.el.focus({ preventScroll: true }); return; }
        waiting = at.owner || null;
        wait = setTimeout(() => { waiting = null; put(card, at, 0); }, times().wait);
      },
      // with an owner, only that owner's card goes
      hide(owner) {
        if (owner && (stack.length ? stack[0].owner : waiting) !== owner) return;
        clearTimeout(wait); waiting = null; trim(0);
      },
      // a card that is kept, or about to open: the pointer's moves are its own
      holding: () => !!stack.length && stack[0].kept,
      has: (el) => !!el && !!el.closest && !!el.closest('.lcards'),
      open: () => stack.length,
    };
  }

  let one = null;
  const the = () => one || (one = host());

  // Anything on the page with `data-card` has a card: by the pointer, by a finger
  // where a tap does nothing else, and by I on what holds the keyboard
  // (`data-card-key` gives a button a card for the keyboard alone). S151: Enter
  // and Space open the card of what is no button of the browser's; a finger held
  // down opens the card of what a tap would choose, press or insert; and the
  // switch for the cards (`data-cards="off"`) stops the pointer and the tap, and
  // leaves I and the held finger, which ask for a card outright.
  function auto() {
    const K = the();
    let cur = null, touch = false, press = null, ate = 0;
    const off = () => document.documentElement.getAttribute('data-cards') === 'off';
    const find = (t) => (t && t.closest ? t.closest('[data-card]') : null);
    const keyOf = (el) => (el && el.getAttribute ? el.getAttribute('data-card-key') || el.getAttribute('data-card') : null);
    // `*` is a card made on the spot, which the element holds (`composeCard`: the card, or what makes it)
    const held = (el) => { let c = el.composeCard; if (typeof c === 'function') { try { c = c(); } catch (e) { c = null; } } return c || null; };
    const open = (el, key, by, focus, back) => {
      const c = key === '*' ? held(el) : cardFor(key);
      if (!c) return false;
      cur = el;
      K.show(c, { anchor: el.getBoundingClientRect(), avoid: [], by, owner: 'auto', of: el, opener: focus ? back || el : null, focus: !!focus, closed: () => { cur = null; } });
      return true;
    };
    const drop = () => { if (press) { clearTimeout(press.t); press = null; } };
    document.addEventListener('pointerdown', (e) => {
      touch = e.pointerType === 'touch';
      drop(); ate = 0;
      if (!touch || !e.isPrimary || K.has(e.target)) return;
      // the nearest thing with a card: a marked word in a button before the button
      const el = e.target.closest ? e.target.closest('[data-card], [data-card-key]') : null;
      if (!el || !keyOf(el)) return;
      press = { el, id: e.pointerId, x: e.clientX, y: e.clientY, t: setTimeout(() => {
        const at = press; press = null;
        if (!at || !at.el.isConnected) return;
        // what the finger's lifting would do is not done: the card was asked for
        if (open(at.el, keyOf(at.el), 'tap')) ate = Date.now();
      }, PRESS) };
    }, true);
    // only the finger that is down ends its own press, by slipping or by lifting
    document.addEventListener('pointermove', (e) => { if (press && e.pointerId === press.id && (Math.abs(e.clientX - press.x) > SLIP || Math.abs(e.clientY - press.y) > SLIP)) drop(); }, true);
    ['pointerup', 'pointercancel'].forEach((n) => document.addEventListener(n, (e) => { if (press && e.pointerId === press.id) drop(); }, true));
    // a scroll that moves what the finger is on ends the press; the tree gliding beside it does not
    document.addEventListener('scroll', (e) => { if (press && (!e.target || e.target.nodeType !== 1 || e.target.contains(press.el))) drop(); }, true);
    // after a held finger has opened a card, the press, the click and the menu that follow are swallowed
    const swallow = (e) => { if (ate && Date.now() - ate < 1500 && !K.has(e.target)) { e.preventDefault(); e.stopPropagation(); if (e.type === 'click') ate = 0; } };
    ['mousedown', 'mouseup', 'click', 'contextmenu'].forEach((n) => document.addEventListener(n, swallow, true));
    document.addEventListener('contextmenu', (e) => { if (press) e.preventDefault(); }, true);
    document.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch' || e.buttons || K.holding() || K.has(e.target)) return;
      const el = find(e.target);
      if (el === cur) return;
      if (cur) { cur = null; K.hide('auto'); }
      if (el && !off()) open(el, el.getAttribute('data-card'), 'hover');
    });
    document.addEventListener('click', (e) => {
      if (K.has(e.target)) return;
      const el = find(e.target);
      if (!el) return;
      // a marked word that is a button of its own: a press opens its card and keeps it
      if (el.matches('button.gl')) { open(el, el.getAttribute('data-card'), e.detail === 0 ? 'key' : 'tap', e.detail === 0); return; }
      if (!touch || off()) return;
      if (!el.closest('button, a, input, textarea, select, [role="button"]:not([data-card])')) open(el, el.getAttribute('data-card'), 'tap');
    });
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = document.activeElement, key = keyOf(el);
      if (!key || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable) return;
      const mine = e.key === 'i' || e.key === 'I', plain = (e.key === 'Enter' || e.key === ' ') && el.hasAttribute('data-card') && !/^(BUTTON|A)$/.test(el.tagName);
      if (!mine && !plain) return;
      if (open(el, key, 'key', true)) { e.preventDefault(); e.stopPropagation(); }
    });
    // for a view that has the element in hand: the card of what it carries, by the
    // keyboard, which goes back to `back` (what holds it now) when the card closes
    return { open: (el, back) => { const k = keyOf(el); return !!k && open(el, k, 'key', true, back); } };
  }
  // The same for a page of prose (a reading, a help page): the terms, once in
  // each section, and a type that stands alone in its code (S158). A reading
  // names its rules by their letters, so those are marked there too (ABBRS).
  // The text is not changed: a word is wrapped where it stands, so that what the
  // reader keeps by its place in the text, a highlight, stays where it was. A
  // marked word is a stop of the keyboard, as a type of the lexicon is.
  const ABBRS = [[/\bEFA\b/, 'rule:EFA'], [/\bIFA\b/, 'rule:IFA'], [/\bFA\b/, 'rule:FA'], [/\bPM\b/, 'rule:PM'], [/\bPA\b/, 'rule:PA'], [/\bNN\b/, 'rule:NN'], [/\bFC\b/, 'rule:FC'], [/\bQR\b/, 'raising']];
  const PROSE_SKIP = 'a, button, code, pre, kbd, table, dl.glossary, h1, h2, h3, h4, .ld-h1, .ld-h2, .ld-h3, .lx, .katex, .gl, [data-card], script, style, .rd-toc, .rd-block-bar';
  // in prose "free" is a word like any other unless it is said of a variable
  const FREE_IN_PROSE = /\bfree(?=\s+(?:variables?|occurrences?|pronouns?|at\s+a\s+node)\b)/;
  const proseNames = (abbrs) => (abbrs ? ABBRS : []).concat(NAMES.map(([re, term]) => (term === 'free' ? [FREE_IN_PROSE, term] : [re, term])));
  function glossDOM(root, opts) {
    if (!root || root.getAttribute('data-glossed')) return 0;
    root.setAttribute('data-glossed', '1');
    const names = proseNames(!!(opts && opts.abbrs));
    const stop = (x) => { x.setAttribute('tabindex', '0'); x.setAttribute('role', 'button'); };
    let seen = {}, n = 0;
    const walk = (x) => {
      if (x.nodeType === 3) {
        if (!/\S/.test(x.nodeValue)) return;
        const ps = gloss(x.nodeValue, seen, null, names);
        if (!ps.some((p) => p.term)) return;
        const f = document.createDocumentFragment();
        for (const p of ps) {
          if (!p.term) { f.appendChild(document.createTextNode(p.text)); continue; }
          const sp = make('span', 'gl', p.text); sp.setAttribute('data-card', p.term); stop(sp); f.appendChild(sp); n++;
        }
        x.parentNode.replaceChild(f, x);
        return;
      }
      if (x.nodeType !== 1) return;
      if (x.matches('h1, h2, h3, .ld-h1, .ld-h2, .ld-h3')) { seen = {}; return; }
      if (x.matches('code') && /^⟨.*⟩$/.test(x.textContent.trim()) && typeCard(x.textContent.trim())) { x.classList.add('gl'); x.setAttribute('data-card', 'type:' + x.textContent.trim()); stop(x); n++; return; }
      if (x.matches(PROSE_SKIP)) return;
      Array.from(x.childNodes).forEach(walk);
    };
    walk(root);
    return n;
  }

  const CARDS_API = { TERMS, SL_TERMS, CATS, catCard, RULES, SYMS, SL_SYMS, TAGS, WORDS, NAMES, ABBRS, proseNames, pieces, sentence, gloss, glossDOM, cardOf, cardFor, typeCard, termCard, symCard, shiftCard, shiftKey, host, the, auto, times };
  if (typeof window !== 'undefined') window.ComposeCards = CARDS_API;
  if (typeof document !== 'undefined' && document.addEventListener) { const A = auto(); CARDS_API.openAt = A.open; }
  if (typeof module !== 'undefined' && module.exports) module.exports = CARDS_API;
})();
