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
   second (`host`) draws cards on the page and keeps them open and closed.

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
    beta: { title: 'β-reduction', text: 'The step that carries out an application: the [[argument]] goes in for the variable of the λ, and the λ goes. (λx.run(x))(f) reduces to run(f).' },
    predicate: { title: 'Predicate', text: 'A meaning of [[type]] ⟨e,t⟩: true or false of each individual. Any meaning of a type ⟨σ,t⟩ is a predicate in the wider sense.' },
    gq: { title: 'Generalized quantifier', text: 'A meaning of [[type]] ⟨⟨e,t⟩,t⟩: true or false of each [[predicate]]. ⟦every hobbit⟧ is true of the predicates that hold of every hobbit.' },
    intension: { title: 'Intension', text: 'A [[function]] from possible worlds, of a [[type]] ⟨s,σ⟩: what an expression means in each world.' },
    bind: { title: 'Binding', text: 'A λ or a quantifier binds the occurrences of its variable in the formula that follows it. A bound variable takes its value from its binder. A variable that nothing binds is [[free]].' },
    free: { title: 'Free variable', text: 'An occurrence of a variable that no λ and no quantifier of the formula [[binds|bind]]. A [[trace]] and a pronoun stay free until a node higher in the tree binds them.' },
    trace: { title: 'Trace', text: 'What a phrase leaves where it stood when it is [[raised|raising]]. The trace tₙ means the variable xₙ, of type e.' },
    index: { title: 'Index', text: 'The numeral beside the clause a phrase is [[raised|raising]] to. The node over the two [[binds|bind]] the variable with that number, which is the variable of the [[trace]].' },
    raising: { title: 'Quantifier Raising', text: 'Moves a quantifier phrase to a clause above it. The phrase leaves a [[trace]], and an [[index]] with the number of the trace stands beside the clause.' },
  };
  // the composition rules, by the abbreviation on a node's corner
  const RULES = {
    FA: { title: 'Function Application', text: 'One sister is a [[function]] and the other its [[argument]]: types ⟨σ,τ⟩ and σ. The node means the function applied to the argument, [[β-reduced|beta]], and has type τ.' },
    PM: { title: 'Predicate Modification', text: 'Both sisters are [[predicates|predicate]] of one type ⟨σ,t⟩. The node means their conjunction, λx[P(x) ∧ Q(x)], of the same type.' },
    NN: { title: 'Non-branching Node', text: 'A node with one daughter means what its daughter means.' },
    PA: { title: 'Predicate Abstraction', text: 'The daughters are an [[index]] and a clause. The node [[binds|bind]] the variable of the index: it means λxₙ followed by the meaning of the clause, a [[predicate]].' },
    IFA: { title: 'Intensional Function Application', text: 'One sister is a [[function]] that takes an [[intension]]: types ⟨⟨s,σ⟩,τ⟩ and σ. The other sister’s meaning is made an intension, λw followed by that meaning, and the function applies to it.' },
    FC: { title: 'Function Composition', text: 'Both sisters are [[functions|function]], of types ⟨β,γ⟩ and ⟨α,β⟩. The node means λx.f(g(x)), of type ⟨α,γ⟩.' },
  };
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
    const tr = word ? F.traceOf(M.set, word) : null, ix = word ? F.treeIndexOf(M.set, at.node) : null, isIx = ix !== null && ix !== undefined;
    if (link.kind === 'phrase') {
      const own = M.at[link.id], words = (link.say.match(/^“[^”]*”/) || [''])[0];
      return { kicker: tr ? 'Trace' : isIx ? 'Index' : 'Phrase',
        title: tr ? 't' + sub(tr.idx) : isIx ? String(ix) : words || (own && own.node.label) || '',
        say: sentence(link.say, link.key), def: null, step: null, foot: foot(false) };
    }
    const tok = spec && spec.tok;
    return { kicker: 'Binding', title: tok ? (tok.b ? tok.text : nameOf(tok.v || '')) : tr ? 't' + sub(tr.idx) : isIx ? 'Index ' + ix : '',
      say: sentence(link.say, link.key), def: null, step: null, foot: foot(false) };
  }
  // The card of a type, read as a type badge prints it.
  const BASE = { e: 'The type of individuals.', t: 'The type of truth values.', s: 'The type of possible worlds.', v: 'The type of events.', i: 'The type of times.' };
  function typeCard(type) {
    let t = type;
    if (typeof t === 'string' && /[⟨<]/.test(t)) { try { t = E.parseType(t.replace(/⟨/g, '<').replace(/⟩/g, '>')); } catch (e) { return null; } }
    if (t === null || t === undefined || t === '') return null;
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
  const termCard = (key) => (TERMS[key] ? { kicker: 'Definition', title: TERMS[key].title, say: pieces(TERMS[key].text), def: null, step: null, foot: [] } : null);

  /* ---- on the page ------------------------------------------------------------ */
  // How long the pointer rests before a card opens, how long the ring takes to
  // close, and how long a kept card waits for the pointer to come back.
  const WAIT = 350, HOLD = 1200, GRACE = 450, GAP = 8;
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };
  const svg = (tag, attrs) => { const x = document.createElementNS(NS, tag); Object.keys(attrs).forEach((k) => x.setAttribute(k, attrs[k])); return x; };
  const inside = (r, x, y, pad) => !!r && x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
  const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

  // `act(ref)` opens a tab of the reference panel; `closed(why, event)` is called
  // when the last card goes for a reason of its own: the pointer 'left', a 'press'
  // elsewhere, it was 'closed', the page 'moved', or a link at its foot was taken ('act').
  function host(opts) {
    const stack = [];                 // { el, anchor: rect, kept, by, opener, tick }
    let layer = null, wait = null, due = null, dueKeep = -1;
    const top = () => stack[stack.length - 1];
    const stop = () => { clearTimeout(due); due = null; dueKeep = -1; };
    const ground = () => {
      if (!layer || !layer.isConnected) { layer = make('div', 'lcards'); document.body.appendChild(layer); }
      return layer;
    };
    function trim(keep, why, e) {
      stop();
      const had = stack.length;
      while (stack.length > keep) { const c = stack.pop(); clearTimeout(c.tick); c.el.remove(); }
      if (!stack.length) { unlisten(); if (had && why && opts.closed) opts.closed(why, e); }
    }
    function fill(el, list) {
      for (const p of list) {
        if (p.term && TERMS[p.term]) { const b = make('button', 'lcard-term', p.text); b.type = 'button'; b.setAttribute('data-term', p.term); el.appendChild(b); }
        else if (p.c) { const s = make('span', 'lk', p.text); s.setAttribute('data-lk', p.c); el.appendChild(s); }
        else el.appendChild(document.createTextNode(p.text));
      }
    }
    function draw(card, level) {
      const el = make('div', 'lcard');
      el.setAttribute('role', 'group'); el.setAttribute('aria-label', (card.kicker ? card.kicker + ': ' : '') + card.title);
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
      if (card.step) {
        const st = make('div', 'lcard-step');
        const a = make('div', 'lx'), b = make('div', 'lx lcard-to');
        a.innerHTML = E.toHTML(card.step.from); b.innerHTML = '<span class="lcard-arrow" aria-hidden="true">⇒ </span>' + E.toHTML(card.step.to);
        st.setAttribute('role', 'img');
        st.setAttribute('aria-label', (window.LCSpeech ? window.LCSpeech.termToSpeech(card.step.from) + ', which gives ' + window.LCSpeech.termToSpeech(card.step.to) : ''));
        st.appendChild(a); st.appendChild(b); el.appendChild(st);
      }
      if (card.def) { const d = make('p', 'lcard-def'); fill(d, card.def); el.appendChild(d); }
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
      const el = draw(card, level), c = { el, anchor: at.anchor, kept: false, by: at.by, opener: at.opener || null, tick: null };
      ground().appendChild(el);
      place(el, at.anchor, at.avoid || [], level, at.within);
      stack.push(c);
      if (at.by === 'hover') c.tick = setTimeout(() => keep(c), HOLD); else keep(c);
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
      due = setTimeout(() => trim(want, 'left'), GRACE);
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
      wait = setTimeout(() => { if (b.isConnected && b.matches(':hover')) openTerm(b, 'hover'); }, WAIT);
    }
    function openTerm(b, by) {
      const el = b.closest('.lcard'), level = Number(el.getAttribute('data-level')), card = termCard(b.getAttribute('data-term'));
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
      else if (act) { const ref = act.getAttribute('data-ref'); trim(0, 'act'); if (opts.act) opts.act(ref); }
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
    const gone = () => trim(0, 'moved');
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
        clearTimeout(wait); trim(0);
        if (!card) return;
        if (at.by !== 'hover') { const c = put(card, at, 0); if (at.focus) c.el.focus({ preventScroll: true }); return; }
        wait = setTimeout(() => put(card, at, 0), WAIT);
      },
      hide() { clearTimeout(wait); trim(0); },
      // a card that is kept, or about to open: the pointer's moves are its own
      holding: () => !!stack.length && stack[0].kept,
      has: (el) => !!el && !!el.closest && !!el.closest('.lcards'),
      open: () => stack.length,
    };
  }

  const CARDS_API = { TERMS, RULES, WORDS, pieces, sentence, cardOf, typeCard, termCard, host };
  if (typeof window !== 'undefined') window.ComposeCards = CARDS_API;
  if (typeof module !== 'undefined' && module.exports) module.exports = CARDS_API;
})();
