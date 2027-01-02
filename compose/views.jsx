/* ===========================================================================
   Exercise views: TreeView (derivation tree)
   Driven by LCData (parsed real files) + LCFormat solver.
   ========================================================================= */
const D = window.LCData;
const E = window.LC;

/* ---- tree layout ------------------------------------------------------- */
// S105: columns as wide as what they hold. Each node is measured (its label or
// word, the words it spans, and the formula it ends with, which wraps at
// NODE_MAX), each subtree takes the width its nodes need, and a parent sits
// over its daughters. Until S105 every leaf had a fixed column (196px at the
// regular density), so a tree's width followed its number of words, however
// short they were, and a big tree was shrunk past reading to fit the stage.
const NODE_MAX = 220;
let _treeMeasure = null;
function treeTextWidth(text, font) {
  if (!text) return 0;
  try {
    if (!_treeMeasure) _treeMeasure = document.createElement('canvas').getContext('2d');
    _treeMeasure.font = font;
    return _treeMeasure.measureText(text).width;
  } catch (e) { return String(text).length * 8; }
}
let _treeHtmlBox = null;
function treeHtmlText(html) {
  try {
    if (!_treeHtmlBox) _treeHtmlBox = document.createElement('div');
    _treeHtmlBox.innerHTML = html;
    return _treeHtmlBox.textContent || '';
  } catch (e) { return String(html).replace(/<[^>]*>/g, ''); }
}
// S141: rows as close as what they hold allows. A row is as high as its tallest
// node (the label, the formula and its type, measured before any of it is
// written, so that nothing moves while a student works) and a run of line under
// it: 30px at the regular density, which makes 122px from row to row where the
// formulas take one line. Until S141 rows stood 156px apart at least, half of
// it line, with a band of 300px under the last row. A line starts behind its
// node's label and is covered by the formula and the type (themes.css), so the
// run is the part of it that is seen.
// S144: how high a formula stands in a node, wrapped as the page wraps it. The
// lines were reckoned from the width of the text alone, which is narrower than
// the formula as it is set, so one node in forty stood a line or two higher
// than its row allowed for. The formula is put into a node out of sight and
// measured there; where that cannot be done, null, and the caller reckons.
let _treeProbe = null;
function treeFormulaHeight(html) {
  try {
    if (!_treeProbe || !_treeProbe.isConnected) {
      const host = document.createElement('div');
      host.className = 'tree-wrap tree-probe';
      host.setAttribute('aria-hidden', 'true');
      host.innerHTML = '<div class="tree-node"><span class="node-meaning"><span class="lx"></span></span></div>';
      document.body.appendChild(host);
      _treeProbe = host.querySelector('.node-meaning');
    }
    _treeProbe.firstChild.innerHTML = html;
    const h = _treeProbe.offsetHeight;
    return h > 0 ? h : null;
  } catch (e) { return null; }
}
const NOTHING = {};
function layoutTree(root, density, sizeOf) {
  const P = { compact: { gap: 14, gy: 92, run: 22 }, regular: { gap: 24, gy: 100, run: 30 }, roomy: { gap: 40, gy: 124, run: 48 } }[density || 'regular'];
  const GAP = P.gap, LEVEL_GAP = P.gy, RUN = P.run, PADX = 34, PADY = 80, ONE = 92, FOOT = 48;
  const own = {}, W = {}, tallest = [];
  let maxDepth = 0;
  (function measure(node, depth) {
    maxDepth = Math.max(maxDepth, depth);
    const sz = sizeOf ? sizeOf(node) : 172;
    own[node.id] = Math.max(46, typeof sz === 'number' ? sz : sz.w);
    // a level is as tall as its tallest node needs (a formula wrapped to four
    // lines pushes the level below down), with RUN under it, and never less
    // than LEVEL_GAP
    tallest[depth] = Math.max(tallest[depth] || 0, typeof sz === 'number' ? 0 : (sz.h || 0));
    const kids = node.children || [];
    let sum = 0;
    kids.forEach((c, i) => { sum += measure(c, depth + 1) + (i ? GAP : 0); });
    W[node.id] = Math.max(own[node.id], sum);
    return W[node.id];
  })(root, 0);
  const pos = {};
  (function place(node, left, depth) {
    const kids = node.children || [];
    if (!kids.length) { pos[node.id] = { x: left + W[node.id] / 2, depth }; return; }
    let sum = 0;
    kids.forEach((c, i) => { sum += W[c.id] + (i ? GAP : 0); });
    let x = left + (W[node.id] - sum) / 2;
    kids.forEach((c) => { place(c, x, depth + 1); x += W[c.id] + GAP; });
    const mid = (pos[kids[0].id].x + pos[kids[kids.length - 1].id].x) / 2;
    // over its daughters, but inside its own subtree's column
    const half = own[node.id] / 2;
    pos[node.id] = { x: Math.min(Math.max(mid, left + half), left + W[node.id] - half), depth };
  })(root, PADX, 0);
  const levelY = [PADY];
  for (let d = 1; d <= maxDepth; d++) levelY[d] = levelY[d - 1] + Math.max(LEVEL_GAP, (tallest[d - 1] || ONE) + RUN);
  const nodes = [], edges = [];
  (function collect(node) {
    const p = pos[node.id];
    const px = p.x, py = levelY[p.depth];
    nodes.push({ node, px, py, w: own[node.id], depth: p.depth });
    for (const c of node.children || []) {
      const cp = pos[c.id];
      edges.push({ x1: px, y1: py + 18, x2: cp.x, y2: levelY[cp.depth] - 4, parentId: node.id, childId: c.id });
      collect(c);
    }
  })(root);
  return { nodes, edges, width: PADX * 2 + W[root.id], height: levelY[maxDepth] + (tallest[maxDepth] || ONE) + FOOT };
}

/* leaf words that carry no independent meaning (function words spelled out
   only in the tree, traces, indices) still need a displayable token */
function leafToken(word, set) {
  // S91: a tree read from a Lambda Calculator file has that program's leaf
  // conventions (LCFormat "tree conventions"): pronouns with indices, relative
  // pronouns that bind an index, words in round brackets that are vacuous.
  if (set && D.isLC && D.isLC(set)) {
    const tr = D.traceOf(set, word);
    if (tr) { const base = word.match(/^[A-Za-z]+/)[0]; return base.toLowerCase() === 't' ? { trace: tr.idx } : { pronoun: base, trace: tr.idx }; }
    const ix = D.treeIndexOf(set, { word, children: [] });
    if (ix !== null) { const rel = word.match(/^([A-Za-z]+)(?:<.+>)?_/); return rel ? { index: ix, relative: rel[1] } : { index: ix }; }
    if (D.isVacuous(set, { word, children: [] })) return { word, vacuous: true };
    return { word };
  }
  // S147: t_1<s> is a trace with its type written on it, w_1<s> a world pronoun
  const tm = set && D.traceOf ? D.traceOf(set, word) : null, um = !tm && word.match(/^t_?(\d+)$/i);
  if (tm) return /^w/i.test(word) ? { pronoun: 'w', trace: tm.idx } : { trace: tm.idx };
  if (um) return { trace: um[1] };
  if (/^\d+$/.test(word)) return { index: word };
  const ix = set && D.treeIndexOf ? D.treeIndexOf(set, { word, children: [] }) : null;   // S148: 2<s>
  if (ix !== null) return { index: ix };
  const sl = window.LCFormat.slIndexed(set, word);   // S159: every_x
  if (sl) return { word: sl.word, sub: sl.index };
  const ft = window.LCFormat.slFeature(set, word);   // S197: be_PROG
  if (ft) return { word: ft.word, feature: ft.feature };
  return { word };
}

/* ---- S114: what goes with what ------------------------------------------ */
// Pointing at a node or at a variable in the tree lights what goes with it
// (links.js says what that is). A mouse lights by hovering, a finger by a tap,
// the keyboard by moving to a node, and B steps through the binders and the
// free variables of the node's formula. Nothing is lit until then. The marks
// are attributes set on what React drew, put back after it draws again, so
// lighting a link redraws nothing. `stage` holds the tree, `note` the line
// that says in words what is lit.
// S139: for the pointer and a finger the words are in a card beside the part
// (cards.js), with the rule, its definition and the terms as links; the pointer
// keeps it by resting until its ring has closed. From the keyboard the line
// stays, and I opens the card. A type under a node has a card too.
// The line that says what is lit. The names of the two sisters carry the two
// colours, and the line stands in the corner where it covers least of what is lit.
function sayIn(line, stage, link, more) {
  line.hidden = !link;
  line.textContent = '';
  if (!link) return;
  let at = 0;
  for (const k of link.key || []) {
    const i = link.say.indexOf(k.text, at); if (i === -1) continue;
    line.append(link.say.slice(at, i));
    const w = document.createElement('span'); w.className = 'lk'; w.setAttribute('data-lk', k.c); w.textContent = k.text; line.append(w);
    at = i + k.text.length;
  }
  line.append(link.say.slice(at));
  if (more) { const k = document.createElement('span'); k.className = 'link-note-more'; k.textContent = 'I for more'; line.append(' ', k); }
  const room = stage && stage.querySelector('.canvas, .ft-tree'), foot = line.parentNode;
  if (!room) return;
  const map = stage.querySelector('.ft-mapbar');              // on a phone the top corner is over the map
  const top = map ? map.getBoundingClientRect().bottom - line.offsetHeight - 14 : room.getBoundingClientRect().top;
  const lit = Array.from(room.querySelectorAll('[data-lk]')).map((x) => x.getBoundingClientRect());
  let best = null;
  for (const [side, high] of [['left', false], ['right', false], ['left', true]]) {
    line.style.left = side === 'left' ? '' : 'auto'; line.style.right = side === 'left' ? '' : '18px';
    line.style.bottom = high ? Math.round(foot.getBoundingClientRect().top - top - line.offsetHeight - 10) + 'px' : '';
    const n = line.getBoundingClientRect(), hit = lit.filter((r) => r.left < n.right && r.right > n.left && r.top < n.bottom + 4 && r.bottom > n.top - 4).length;
    if (!best || hit < best.hit) best = { hit, css: line.style.cssText };
    if (!hit) break;
  }
  line.style.cssText = best.css;
}
// S151: `light` and `cards` are the two switches of the View menu. With the
// lighting off nothing is lit and no line is shown, and a card still opens;
// with the cards off the pointer and a tap open none, and I still does.
function useLinks({ model, busy, stage, note, announce, notes, onReference, light, cards: cardsOn }) {
  const L = window.ComposeLinks, C = window.ComposeCards;
  const now = useRef(null);          // { node, step }, { tok }, { type } or { lit }, with `by` (hover, tap or key) and `el`, what was pointed at
  const latest = useRef({});
  latest.current = { model, busy, announce, notes, onReference, light: light !== false, cards: cardsOn !== false };
  // S146: a refused rule that holds the keyboard, as what lights both daughters its reason names
  const refusedAt = (t) => {
    let ref = null;
    try { ref = t && t.matches && t.matches('.rule-card.rejected') && t.matches(':focus-visible') ? Array.from(t.querySelectorAll('[data-lit]')) : null; } catch (x) { ref = null; }
    return ref && ref.length && latest.current.model ? { by: 'key', lit: ref.map((x) => x.getAttribute('data-lit')).join(' '), el: t } : null;
  };
  const draw = () => {
    const el = stage.current, M = latest.current.model;
    let link = null;
    if (now.current && now.current.lit && !(now.current.el && now.current.el.isConnected)) now.current = null;
    // a type, and a type in the reason a rule is refused (S146), have no link of the tree's
    const typed = !!(now.current && (now.current.type || now.current.lit)) && !!M && !latest.current.busy;
    if (now.current && now.current.words && !(now.current.el && now.current.el.isConnected)) now.current = null;   // S156: its entry has left the Lexicon tab
    if (now.current && !now.current.type && !now.current.lit && M && !latest.current.busy) { try { link = now.current.words ? L.wordLink(M, L.leavesOf(M, now.current.words, now.current.el && L.rowAlts(now.current.el)), 'lexicon') : now.current.tok ? L.varLink(M, now.current.tok) : L.nodeLink(M, now.current.node, now.current.step); } catch (e) { link = null; } }
    if (!link && !typed) now.current = null;
    if (el) L.paint(el, M, latest.current.light ? link : null);
    // S156: the entry of a word that is lit lights in the Lexicon tab, and a word of the tab keeps its own ring
    L.paintWords(document, latest.current.light ? link : null, null);
    // `lit` is the daughters a refusal's types belong to, as "node:colour": their
    // boxes are lit, and the types that name them
    if (el && now.current && now.current.lit && latest.current.light) {
      const want = {};
      now.current.lit.split(' ').forEach((x) => { const at = x.lastIndexOf(':'); want[x.slice(0, at)] = x.slice(at + 1); });
      el.querySelectorAll('[data-lkbox]').forEach((x) => { const c = want[x.getAttribute('data-lkbox')]; if (c) x.setAttribute('data-lk', c); });
      el.querySelectorAll('[data-lit]').forEach((x) => { const k = x.getAttribute('data-lit'), at = k.lastIndexOf(':'); if (want[k.slice(0, at)] && (now.current.el === x || now.current.el.contains(x))) x.setAttribute('data-lk', k.slice(at + 1)); });
    }
    if (note.current) sayIn(note.current, el, now.current && now.current.by === 'key' && latest.current.light ? link : null, !(now.current && now.current.words));
    return link;
  };
  // the cards, and what happens when one goes of its own accord
  const cards = useRef(null);
  if (!cards.current) cards.current = C.the();
  const acted = (ref) => { if (latest.current.onReference) latest.current.onReference(ref); };
  const closed = (why, e) => {
    const el = stage.current, spec = now.current;
    if (!spec) return;
    if (why === 'press' && spec.by === 'hover' && spec.el && e && spec.el.contains(e.target)) return;   // a press on the part itself: it stays lit
    if (spec.by !== 'key' || !(el && el.contains(document.activeElement))) { now.current = null; draw(); }
  };
  // `how` is 'key' when I asks for the card: it is kept at once and takes the keyboard
  const card = (spec, link, how) => {
    const K = cards.current, M = latest.current.model, el = spec && spec.el && spec.el.isConnected ? spec.el : null;
    let c = null;
    if (spec && el && !spec.words && (how || (spec.by !== 'key' && latest.current.cards))) { try { c = spec.type ? C.typeCard(spec.type) : C.cardOf(M, link, spec, latest.current.notes); } catch (e) { c = null; } }
    // S156: a word with nothing of its own marked above has its entry lit and no card, unless I asks for one
    if (c && !how && link && link.kind === 'word' && !link.marks.some((k) => k.under)) c = null;
    if (!c) { K.hide('tree'); return false; }
    // from the keyboard the card also names the node's type and its shifts, which the pointer reaches on the node itself
    if (how && spec.also && spec.also.length && !c.here) c.here = { say: spec.also };
    // what the card speaks of is left in view: the nodes with something lit, and the node itself
    const room = stage.current, seen = new Set();
    (room ? Array.from(room.querySelectorAll('[data-lk]')) : []).concat([el]).forEach((x) => { const n = x.closest('.tree-node, .ft-node') || x; seen.add(n); });
    K.show(c, { anchor: el.getBoundingClientRect(), avoid: Array.from(seen).map((x) => x.getBoundingClientRect()), within: room ? room.getBoundingClientRect() : null, by: how || spec.by, opener: how ? spec.opener || el : null, focus: !!how, owner: 'tree', of: el, act: acted, closed });
    return true;
  };
  const set = (spec) => { if (!spec && !now.current) return null; now.current = spec; const link = draw(); card(now.current, link); return link; };
  useEffect(() => {
    if (now.current && !draw() && !now.current) cards.current.hide('tree');
    // a rule refused from the keyboard keeps the keyboard, and lights its daughters from then on
    if (!now.current) { const ref = refusedAt(document.activeElement); if (ref && stage.current && stage.current.contains(ref.el)) { now.current = ref; draw(); } }
  });
  useEffect(() => () => { cards.current.hide('tree'); }, []);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let touch = false;
    const same = (a, b) => !!a && !!b && a.by === b.by && a.node === b.node && a.type === b.type && a.words === b.words && a.lit === b.lit && (!a.lit || a.el === b.el) && !a.step === !b.step && JSON.stringify(a.tok) === JSON.stringify(b.tok);
    const at = (t, by) => {
      if (!t || !t.closest || !latest.current.model) return null;
      const lt = t.closest('[data-lit]');
      if (lt) return { by, lit: lt.getAttribute('data-lit'), el: lt };       // S146: a type in a refusal lights its daughter; its card is its own
      if (t.closest('[data-card]')) return null;   // what carries a card of its own (S142) is left to it
      const v = t.closest('.lk[data-b], .lk[data-v]');
      if (v && v.closest('[data-fn]')) return { by, tok: L.readToken(v), el: v };
      // S157: any other part of a target the derivation has reached leads to the node it came from
      const tg = t.closest('[data-part="t"] .lk[data-o]'), from = tg && tg.getAttribute('data-o');
      if (from && latest.current.model.at[from]) return { by, node: from, step: false, el: tg, target: true };
      const ty = t.closest('.node-type-badge');
      if (ty && ty.querySelector('.ty')) return { by, type: ty.textContent.trim(), el: ty };
      const box = t.closest('[data-lkbox]');
      return box ? { by, node: box.getAttribute('data-lkbox'), step: !!t.closest('.node-rule-tag'), el: box } : null;
    };
    const over = (e) => {
      if (e.pointerType === 'touch' || cards.current.holding()) return;
      const s = e.buttons ? null : at(e.target, 'hover');
      if (!s && now.current && now.current.by === 'key') return;
      if (!same(s, now.current)) set(s);
    };
    const leave = (e) => { if (e.pointerType !== 'touch' && now.current && now.current.by === 'hover' && !cards.current.holding()) set(null); };
    const down = (e) => {
      touch = e.pointerType === 'touch';
      if (cards.current.has(e.target)) return;
      if (now.current && now.current.by === 'tap' && !el.contains(e.target)) set(null);
    };
    const click = (e) => {
      if (!touch) return;
      // a finger beside a formula means the formula, unless it is on a node
      const f = e.target.closest && e.target.closest('[data-fn]'), node = e.target.closest && e.target.closest('[data-lkbox], button');
      const v = f ? L.tokenNear(f, e.clientX, e.clientY, 26) : node ? null : L.tokenNear(el, e.clientX, e.clientY, 14, '[data-fn] .lk[data-b], [data-fn] .lk[data-v]');
      // on a phone a tap on another node goes there, and that is all it does
      const goes = e.target.closest && e.target.closest('.ft-tree button, .phone-stage .tree-wrap:not(.ft-tree) [data-lkbox]');
      // S157: a finger on a part of a reached target means that part
      const part = e.target.closest && e.target.closest('[data-part="t"] .lk[data-o]:not([data-b]):not([data-v])') ? at(e.target, 'tap') : null;
      set(part || (v ? { by: 'tap', tok: L.readToken(v), el: v } : goes ? null : at(e.target, 'tap')));
    };
    const focus = (e) => {
      let seen = false;
      try { seen = e.target.matches('[data-lkbox]') && e.target.matches(':focus-visible'); } catch (x) { seen = false; }
      if (seen && !touch) { set(at(e.target, 'key')); return; }
      const ref = touch ? null : refusedAt(e.target);
      if (ref) set(ref);
    };
    const blur = () => { if (now.current && now.current.by === 'key' && !cards.current.holding()) set(null); };
    // S156: an entry of the Lexicon tab, which stands outside the stage, lights the
    // places its words stand at. The pointer lights it while it is over the entry,
    // the keyboard while something in the entry holds it.
    const rowAt = (t, by) => {
      const row = t && t.closest ? t.closest('[data-lexrow]') : null;
      return row && latest.current.model ? { by, words: L.rowWords(row), el: row } : null;
    };
    const sameRow = (s) => !!s && !!now.current && !!now.current.words && now.current.el === s.el && now.current.by === s.by;
    const rowOver = (e) => {
      if (e.pointerType === 'touch' || el.contains(e.target) || cards.current.holding()) return;
      const s = e.buttons ? null : rowAt(e.target, 'hover');
      if (s) { if (!sameRow(s)) set(s); } else if (now.current && now.current.words && now.current.by === 'hover') set(null);
    };
    const rowFocus = (e) => {
      if (el.contains(e.target)) return;
      let seen = false;
      try { seen = e.target.matches(':focus-visible'); } catch (x) { seen = false; }
      const s = seen && !touch ? rowAt(e.target, 'key') : null;
      if (s) { if (!sameRow(s)) set(s); } else if (now.current && now.current.words && now.current.by === 'key') set(null);
    };
    const rowBlur = (e) => { if (now.current && now.current.words && now.current.by === 'key' && !rowAt(e.relatedTarget, 'key')) set(null); };
    document.addEventListener('pointerover', rowOver); document.addEventListener('focusin', rowFocus); document.addEventListener('focusout', rowBlur);
    el.addEventListener('pointerover', over); el.addEventListener('pointerleave', leave);
    el.addEventListener('click', click); el.addEventListener('focusin', focus); el.addEventListener('focusout', blur);
    document.addEventListener('pointerdown', down, true);
    return () => {
      el.removeEventListener('pointerover', over); el.removeEventListener('pointerleave', leave);
      el.removeEventListener('click', click); el.removeEventListener('focusin', focus); el.removeEventListener('focusout', blur);
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointerover', rowOver); document.removeEventListener('focusin', rowFocus); document.removeEventListener('focusout', rowBlur);
      L.paintWords(document, null, null);
    };
    // eslint-disable-next-line
  }, []);
  // B: the next binder or free variable of this node's formula
  const step = (id) => {
    const el = stage.current;
    if (!el || !latest.current.model) return false;
    const seen = new Set(), toks = [];
    el.querySelectorAll('[data-fn]').forEach((f) => {
      if (f.getAttribute('data-fn') !== id) return;
      f.querySelectorAll('.lk[data-n], .lk[data-v]').forEach((t) => {
        const k = f.getAttribute('data-part') + (t.getAttribute('data-n') ? 'b' + t.getAttribute('data-b') : 'v' + t.getAttribute('data-v'));
        if (!seen.has(k)) { seen.add(k); toks.push(L.readToken(t)); }
      });
    });
    const was = now.current && now.current.tok ? toks.findIndex((t) => JSON.stringify(t) === JSON.stringify(now.current.tok)) : -1;
    for (let k = 1; k <= toks.length; k++) {
      const link = set({ by: 'key', tok: toks[(was + k + toks.length) % toks.length] });
      if (link) { latest.current.announce(link.say); return true; }
    }
    return false;
  };
  // I: the card of this node, or of the binder B has stepped to
  const more = (id, box, also) => {
    const el = stage.current;
    if (!el || !box || !latest.current.model || latest.current.busy) return false;
    const tok = now.current && now.current.by === 'key' && now.current.tok && now.current.tok.id === id ? now.current.tok : null;
    const spec = tok ? { by: 'key', tok, el: box, opener: box } : { by: 'key', node: id, el: box, opener: box, also };
    now.current = spec;
    const link = draw();
    if (!link) return false;
    if (tok) spec.el = el.querySelector('[data-fn="' + id + '"] .lk[data-lk]') || box;   // beside the binder that is lit
    return card(spec, link, 'key');
  };
  return { step, more };
}

// S142: the cards of the two labels a node without a meaning carries
const READY_CARD = JSON.stringify({ k: 'Ready', t: 'Ready to compose', s: 'Its daughters have their meanings. Select the node and choose the rule that combines them.' });
const WAITING_CARD = JSON.stringify({ k: 'Waiting', t: 'Awaiting children', s: 'A node takes its meaning from its daughters, and one of them has none yet. Compose from the words up.' });

/* ---- TreeView ---------------------------------------------------------- */
/* ---- S109: entries the student writes ----------------------------------- */
// A worksheet marks a lexicon entry "studentWrites": its words have no meaning
// in the tree until the student writes the entry, checked against the
// worksheet's denotation (LCFormat.checkEntry). The entry is written in the
// dock, on choosing the word in the tree, or in its row in the Lexicon tab.
// Both edit one draft, held here, so either can be left for the other.
// `saved` is { entry key: source } from the work store; an entry that no
// longer passes (the worksheet changed) goes back to being written.
// what is said of a finished derivation; the second where its formula is another one (S244)
const FINISHED = 'Correct derivation. The meaning matches the target.';
const FINISHED_OTHER = 'Correct derivation. The result is equivalent to the target, and it is written another way.';
// the variable of a trace (LCFormat.indexVar) as the formulas print it: x₁, w₁
const traceName = (v) => String(v).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[d]);
function entryRefusal(res, entry, set, src) {
  const F = window.LCFormat, word = String(entry.words[0]).replace(/_/g, ' ');
  const list = (xs) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);
  const ty = (t) => E.typeToStr(t);
  switch (res.why) {
    case 'empty': return 'Write the entry first.';
    case 'read': return window.ComposeFeedback.unreadable(set, src) || window.ComposeFeedback.GENERAL;
    case 'type': return 'The types inside this entry do not fit together: ' + res.error + '. The variables a worksheet declares have fixed types.';
    case 'constants': return 'The form is right. This worksheet writes ' + (res.names.length > 1 ? 'its constants ' : 'the constant ') + list(res.names) + '.';
    case 'unbound': return 'No λ or quantifier binds ' + list(res.names) + '.';
    case 'letters': return 'This is equivalent to the intended entry, but its variables give it type ' + ty(res.type) + '. Choose variables declared with the types the entry needs.';
    case 'othertype': return 'This entry has type ' + ty(res.type) + ', and ⟨' + word + '⟩ has another type here.';
    default: return 'The type is right. This is not yet the entry intended for ⟨' + word + '⟩.';
  }
}
function useStudentEntries({ set, storeKey, saved, onSave }) {
  const F = window.LCFormat;
  const [ui, setUi] = useState({});              // storeKey|key → { draft, fb, hint, open }
  const [cue, setCue] = useState({ key: null, n: 0 });          // light up the row in the Lexicon tab
  const [request, setRequest] = useState({ key: null, n: 0 });  // open the word in the tree
  const [accepted, setAccepted] = useState({ key: null, n: 0 });
  const list = React.useMemo(() => (set ? set.lexList.filter((e) => e.studentWrites && e.term && e.type) : []), [set]);
  const written = React.useMemo(() => {
    const out = {};
    for (const e of list) {
      const k = F.entryKey(e), src = saved && saved[k];
      if (!src) continue;
      const r = F.checkEntry(set, e, src);
      if (r.ok) out[k] = { term: r.term, type: r.type, src };
    }
    return out;
  }, [list, set, saved]);
  if (!list.length) return null;
  const of = (key) => list.find((e) => F.entryKey(e) === key);
  const at = (key) => ui[storeKey + '|' + key] || {};
  const patch = (key, p) => setUi((u) => ({ ...u, [storeKey + '|' + key]: { ...(u[storeKey + '|' + key] || {}), ...p } }));
  const draft = (key) => { const a = at(key); return a.draft !== undefined ? a.draft : (written[key] ? written[key].src : ''); };
  return {
    list, written, cue, request, accepted, draft,
    fb: (key) => at(key).fb || null,
    hint: (key) => at(key).hint || 0,
    // an accepted entry stays in force while it is being rewritten
    isOpen: (key) => !written[key] || !!at(key).open,
    setDraft: (key, v) => patch(key, { draft: v, fb: null }),
    open: (key) => patch(key, { open: true }),
    close: (key) => patch(key, written[key] ? { open: false, draft: undefined, fb: null } : { fb: null }),
    pointAt: (key) => setCue((c) => ({ key, n: c.n + 1 })),
    ask: (key, toDock) => setRequest((c) => ({ key, toDock: !!toDock, n: c.n + 1 })),
    submit: (key) => {
      const src = draft(key), e = of(key), r = F.checkEntry(set, e, src);
      // S164: the attempt log
      if (window.StudyLog) window.StudyLog.record('entry', { input: src, want: F.printIn(set, e.term), verdict: r.ok ? 'ok' : String(r.why || 'no'), hint: at(key).hint || 0, x: { words: (e.words || []).join(' ') } });
      if (!r.ok) { patch(key, { fb: { kind: r.why === 'constants' ? 'warn' : 'bad', msg: entryRefusal(r, e, set, src) } }); return false; }
      onSave({ ...(saved || {}), [key]: src });
      patch(key, { open: false, draft: undefined, fb: null });
      setAccepted((c) => ({ key, n: c.n + 1 }));
      return true;
    },
    // the type, then the λs, then the entry itself
    nextHint: (key) => {
      const e = of(key), stage = at(key).hint || 0, outline = F.entryOutline(e);
      const next = stage + 1 === 2 && !outline ? 3 : stage + 1;
      const own = set.syntax === 'lc' ? e.src : E.asciiToUnicode(e.src);
      patch(key, next >= 3 ? { hint: 3, draft: F.checkEntry(set, e, own).ok ? own : F.printIn(set, e.term), fb: null } : { hint: next });
    },
  };
}
// The type of the entry as it stands, worked out from what is typed.
function EntryType({ set, src }) {
  const rd = React.useMemo(() => window.LCFormat.readEntry(set, src), [set, src]);
  return (
    <div className="ew-type" aria-live="polite">
      <span className="ew-type-k">Type</span>
      {rd.ok && !rd.bare ? <TypeBadge type={rd.type} />
        : <span className="ew-type-none">{rd.ok ? 'unknown: ' + rd.bare + ' is not declared in this worksheet'
          : rd.stage === 'type' ? 'the types do not fit together'
          : rd.stage === 'read' ? 'shown once the formula can be read' : 'shown as you write'}</span>}
    </div>
  );
}
function EntryHints({ entries, k, entry }) {
  const n = entries.hint(k), outline = window.LCFormat.entryOutline(entry);
  if (!n) return null;
  return (
    <div className="ew-hints">
      <div className="ew-hint">The entry has type <TypeBadge type={entry.type} />.</div>
      {n >= 2 && outline && <div className="ew-hint">It starts <span className="lx">{outline}</span></div>}
      {n >= 3 && <div className="ew-hint">The entry is filled in. Check it to use it in the tree.</div>}
    </div>
  );
}
const entryHintLabel = (entries, k, entry) => {
  const n = entries.hint(k);
  return n === 0 ? 'Hint' : n === 1 && window.LCFormat.entryOutline(entry) ? 'Show how it starts' : n < 3 ? 'Show the entry' : null;
};
// The entry's row in the Lexicon tab, while it is to be written.
function LexiconWriteRow({ set, entry, entries, answerKey }) {
  const k = window.LCFormat.entryKey(entry), src = entries.draft(k), fb = entries.fb(k);
  const word = entry.words.join(', ').replace(/_/g, ' ');
  const ref = useRef(null);
  const cued = entries.cue.key === k ? entries.cue.n : 0;
  useEffect(() => {
    if (!cued || !ref.current) return;
    const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    ref.current.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }, [cued]);
  return (
    <div className="lex-item lex-write" ref={ref} data-lexkey={k} data-lexrow={JSON.stringify(entry.words || [])} onFocus={(e) => { if (e.target.tagName === 'INPUT') entries.ask(k); }}>
      <span key={cued} className="lex-cue" aria-hidden="true" />
      <div className="lex-word">{word}<span className="todo-pill">to write</span></div>
      <ExpressionInput value={src} onChange={(v) => entries.setDraft(k, v)} onSubmit={() => entries.submit(k)} syntax={set.syntax}
        placeholder={'Entry for ' + word} status={fb ? 'err' : ''} />
      <div className="lex-write-foot">
        <EntryType set={set} src={src} />
        <button type="button" className="btn-ghost lex-check" onClick={() => entries.submit(k)}>Check entry</button>
      </div>
      {entries.written[k] && <button type="button" className="lex-change" onClick={() => entries.close(k)}>Keep the entry as it was</button>}
      {fb && <Feedback kind={fb.kind}>{fb.msg}</Feedback>}
      {answerKey && <div className="lex-key">Answer key: <Notation ast={entry.term} /></div>}
    </div>
  );
}

/* ---- S113: readings to find ---------------------------------------------- */
const ROUTE_NAME = { raise: 'By raising', shift: 'By type shifting' };
// The readings of an exercise, each found or still open. A phone draws them in
// one row of small tabs.
function ReadingSlots({ slots, found, base, notation, compact, showing, onShow, formulas, reached, rootId }) {
  const Rd = window.ComposeReadings;
  const how = (at) => Rd.wayOf(base, found[at].tree, found[at].meanings).how;
  const show = (at, name) => (
    <button type="button" className={'reading-show' + (showing === at ? ' on' : '')} aria-pressed={showing === at}
      aria-label={(showing === at ? 'Close the derivation of ' : 'Show the derivation of ') + name} onClick={() => onShow(showing === at ? null : at)}>{showing === at ? 'Close' : 'Show'}</button>
  );
  const ring = (on) => <span className={'reading-ring' + (on ? ' on' : '')} aria-hidden="true">{on ? '✓' : ''}</span>;
  return (
    <div className={'readings' + (compact ? ' compact' : '')} role="group" aria-label="Readings to find">
      {slots.map((s, i) => {
        const got = s.at !== null;
        if (compact && !s.lines) {
          const body = <React.Fragment>{ring(s.done)}<span className="reading-name">{s.name}</span></React.Fragment>;
          return got
            ? <button key={i} type="button" className={'reading done' + (showing === s.at ? ' on' : '')} aria-pressed={showing === s.at} aria-label={s.name + ', found. ' + (showing === s.at ? 'Close' : 'Show') + ' its derivation'} onClick={() => onShow(showing === s.at ? null : s.at)}>{body}</button>
            : <div key={i} className="reading">{body}<span className="sr-only">, not found yet</span></div>;
        }
        return (
          <div key={i} className={'reading' + (s.done ? ' done' : '') + (got && showing !== null && found[showing] && found[showing].t === s.t ? ' on' : '')}>
            <div className="reading-head">
              {ring(s.done)}
              <span className="reading-name" data-card={/>/.test(String(s.name)) ? 'scope' : undefined} {...(/>/.test(String(s.name)) ? cardStop : {})}>{s.name}</span>
              {s.tag && <span className="reading-tag" data-card={(window.ComposeCards && window.ComposeCards.TAGS[s.tag]) || undefined} {...(window.ComposeCards && window.ComposeCards.TAGS[s.tag] ? cardStop : {})}>{s.tag}</span>}
              {got && !s.lines && show(s.at, s.name)}
            </div>
            {((got && !s.lines) || formulas) && s.term && !compact && (() => {
              // S157: the reading the derivation on the stage gives is laid against it
              const lt = reached ? reached(s.term) : null;
              return <div className="reading-formula" data-fn={lt ? rootId : undefined} data-part={lt ? 't' : undefined}><Notation ast={lt || s.term} mode={notation} /></div>;
            })()}
            {!s.lines ? <div className="reading-how">{got ? how(s.at) : 'not found yet'}</div>
              : s.lines.map((l) => (
                <div key={l.route} className="reading-line">
                  {ring(l.at !== null)}
                  <span className="reading-by"><span className="reading-route">{ROUTE_NAME[l.route]}</span>{!compact && <React.Fragment>{l.at !== null ? ': ' : ' '}<span className="reading-how">{l.at !== null ? how(l.at) : 'not found yet'}</span></React.Fragment>}</span>
                  {compact && l.at === null && <span className="sr-only">not found yet</span>}
                  {l.at !== null && show(l.at, s.name + ' ' + ROUTE_NAME[l.route].toLowerCase())}
                </div>
              ))}
          </div>
        );
      })}
    </div>
  );
}
// What the dock says about a finished derivation, and the button beside it.
function readingVerdict(problem, set, found, v, way, base) {
  const Rd = window.ComposeReadings, name = v.t !== undefined ? Rd.nameOf(problem, set, v.t) : '', both = Rd.byBoth(problem);
  const of = Rd.total(problem), left = of - Rd.count(problem, found);
  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], word = (n) => NUM[n] || String(n);
  const first = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  if (v.kind === 'new' || v.kind === 'found') {
    const rest = v.kind === 'new' ? left - 1 : left;       // a new one is entered a moment later
    if (v.unchecked) return { tone: 'warn', title: 'Derivation complete.', text: 'This target could not be checked. Tell your instructor.', next: rest ? 'Derive another reading' : '' };
    return { tone: 'good', title: 'Reading found: ' + name + '.',
      text: !rest ? (both ? 'Every reading is found by both routes.' : of === 2 ? 'Both readings are found.' : 'All ' + word(of) + ' readings are found.')
        : first(word(rest)) + (both ? (rest === 1 ? ' line is' : ' lines are') : rest === 1 ? ' reading is' : ' readings are') + ' left.',
      next: !rest ? '' : both ? 'Go on' : of === 2 ? 'Derive the other reading' : 'Derive another reading' };
  }
  if (v.kind === 'again') return { tone: 'warn', title: 'This is ' + name + ' again.', text: 'You found it before: ' + Rd.wayOf(base, found[v.at].tree, found[v.at].meanings).how + '.', next: left ? 'Try another way' : 'Start again' };
  if (v.kind === 'route') return { tone: 'warn', title: 'This is ' + name + '.', text: way.route === 'mixed' ? 'It uses raising and type shifting together, so it fills neither line.' : 'It uses neither raising nor type shifting, so it fills neither line.', next: 'Try another way' };
  return { tone: 'bad', title: 'This is none of the readings.', text: 'The derivation is complete, and its meaning is not one this exercise asks for.', next: 'Try another way' };
}

/* S129: said after a Reset, with the way back. It goes with the next step. */
function ResetNotice({ what, onUndo }) {
  return (
    <div className="reset-notice" role="status">
      <span>The {what} is reset.</span>
      <button type="button" className="btn-ghost" onClick={onUndo}>{icoL('corner-up-left')}Undo</button>
    </div>
  );
}

/* S123: which exercise this is, and a bar for how many are solved. The two are
   kept apart: a count such as 1/10 reads as the place one is at. */
function ExercisePlace({ nav }) {
  return (
    <div className="ex-place">
      <div className="ex-place-at"><b>Exercise {nav.at} of {nav.of}</b>{nav.done && <span className="ex-place-tick" title="This exercise is solved">✓<span className="sr-only"> solved</span></span>}</div>
      <div className="ex-place-prog">
        <span className="ex-place-bar" role="progressbar" aria-label="Exercises solved" aria-valuemin={0} aria-valuemax={nav.of} aria-valuenow={nav.solved} aria-valuetext={nav.solved + ' of ' + nav.of + ' solved'}><span style={{ width: (100 * nav.solved / nav.of) + '%' }} /></span>
        <span className="ex-place-n" aria-hidden="true">{nav.solved} solved</span>
      </div>
      {nav.changed && <div className="ex-place-changed">Changed since you solved it</div>}
    </div>
  );
}
/* The sentence: the first heading of the page on a phone and a tablet. On a computer
   the head over the stage has it, and this one is not shown. */
function ProbTitle({ children }) {
  return <h1 className="prob-title">{children}</h1>;
}
/* S135: over a phone's tree, the sentence and which exercise it is. S184: between
   the arrows to the exercise before and the one after; the way on is filled once
   this one is solved. */
function ExerciseLine({ nav, long, children }) {
  if (!nav) return children;
  const arrow = (d, name, icon, off) => <button type="button" className={'ex-arrow' + (d > 0 && nav.done ? ' on' : '')} disabled={off} onClick={() => nav.go(d)} aria-label={name} title={name}>{ico(icon, 20)}</button>;
  return (
    <div className={'ex-line' + (long ? ' long' : '')}>
      <div className="ex-step">
        {nav.of > 1 && arrow(-1, 'Previous exercise', 'chevron-left', nav.at <= 1)}
        <ExercisePlace nav={nav} />
        {nav.of > 1 && arrow(1, 'Next exercise', 'chevron-right', nav.at >= nav.of)}
      </div>
      {children}
    </div>
  );
}

/* S135: on a phone a finished exercise leads on, from the dock: to the next one,
   and from the last one back to the worksheet. */
function ExerciseOn({ nav, quiet }) {
  const look = quiet ? 'btn-ghost' : 'btn btn-primary';
  if (nav.at < nav.of) return <div className="ex-on"><button type="button" className={look} onClick={() => nav.go(1)}>Next exercise</button></div>;
  return nav.list ? <div className="ex-on"><button type="button" className={look} onClick={nav.list}>{nav.solved >= nav.of ? 'All ' + nav.of + ' solved: back to the worksheet' : 'Back to the worksheet'}</button></div> : null;
}

function TreeView({ set, problem, meanings, onSetMeanings, onComplete, density, showLeaves, allowed, onResetExercise, lf, onLfChange, teacherMode, phone, answerTiles, onToggleAnswerTiles, viewSwitches, viewSheet, stageApi, wheelZoom, entries, links, exNav, hasNotes, onReference, cards }) {
  // ---- targets (declared first so the working tree can key off them) ----
  // W14 (review 2.5): targetsMode 'any' means any one target completes the
  // derivation (equivalent formulations / either scope acceptable) — graded
  // like a single target against the whole list. The default asks for each.
  const anyTargets = problem.targetsMode === 'any' && !!(problem.targets && problem.targets.length);
  // S113: several targets, all wanted, are readings to find (readings.js). None
  // is chosen beforehand; a finished derivation fills the slot of the reading
  // it gives, and one that was found can be looked at again (`showing`).
  const Rd = window.ComposeReadings;
  const hasReadings = Rd.has(problem);
  const hasSingleTarget = anyTargets || !!(problem.targets && problem.targets.length === 1);
  const [showing, setShowing] = useState(null);
  const store = React.useMemo(() => (hasReadings ? Rd.open(problem, meanings, lf) : null), [hasReadings, problem, meanings, lf]);
  const shown = store && showing !== null ? store.found[showing] || null : null;
  // work from before S113 is written back in its new form once
  useEffect(() => {
    if (!store || !store.upgraded) return;
    onSetMeanings(Rd.pack(store.now, store.found, null));
    if (onLfChange) onLfChange(store.lf);
    // eslint-disable-next-line
  }, [store]);
  const [singleFb, setSingleFb] = useState(null); // {ok, msg} for single-target check
  const [zoom, setZoom] = useState(1);
  useEffect(() => { setShowing(null); setSingleFb(null); }, [problem.id]);

  // ---- the raised tree + QR history --------------------------------------
  // lf = { trees: { single: tree }, history: { single: [{tree, meanings}] } }
  // A reading that was found keeps its own tree (readings.js).
  const lfState = shown ? { trees: { single: shown.tree } } : (store ? store.lf : lf) || {};
  const slotKey = 'single';
  const slotTree = (lfState.trees && lfState.trees[slotKey]) || null;
  const slotHistory = (lfState.history && lfState.history[slotKey]) || [];
  const writeSlot = (nextTree, nextHistory) => {
    if (!onLfChange || shown) return;
    onLfChange({
      trees: Object.assign({}, lfState.trees, { [slotKey]: nextTree }),
      history: Object.assign({}, lfState.history, { [slotKey]: nextHistory }),
    });
  };

  // Parse the base tree ONCE per problem so node ids stay stable.
  const baseTree = React.useMemo(() => D.parseTree(problem.tree), [problem.tree]);
  // S187: where a word has several entries, the choice that gives a reading still to find
  const openTargets = set && set.lexAlts ? (problem.targets || []).map((t, i) => (store && store.found.some((f) => f.t === i) ? '' : t)).join('\n') : '';
  const { root, solution } = React.useMemo(() => {
    const r = slotTree || baseTree, want = openTargets.split('\n').filter(Boolean).map((t) => window.LCFormat.readTarget(set, t).term).filter(Boolean);
    return { root: r, solution: D.solveTree(r, set, want) };
  }, [slotTree, baseTree, set, openTargets]);
  // S178: at a node the student shifts, and over it, the solution has nothing or
  // another meaning, so the one the node has now says how much room it needs. `under` is what stands
  // below the node, and a shifted meaning stands above it.
  const unforeseen = React.useMemo(() => {
    const now = (shown ? shown.meanings : store ? store.now : meanings) || {}, out = {};
    let any = false;
    (function walk(n) { const m = now[n.id]; const s = solution[n.id]; if (m && m.term && (!s || m.shifted || !s.term || (m.term !== s.term && E.toStr(m.term) !== E.toStr(s.term)))) { out[n.id] = { under: m.shifted && m.baseMeaning && m.baseMeaning.term ? m.baseMeaning : m, over: m.shifted ? m : null }; any = true; } (n.children || []).forEach(walk); })(root);
    return any ? out : NOTHING;
  }, [root, solution, shown, store, meanings]);
  // S105: each node's width, from what it shows: its word or label and the
  // words it spans, and the formula it will carry (known from the solution, so
  // the tree does not move as the derivation fills in)
  const [fontsReady, setFontsReady] = useState(() => !!(document.fonts && document.fonts.status === 'loaded'));
  useEffect(() => {
    if (fontsReady || !document.fonts || !document.fonts.ready) return;
    let live = true;
    document.fonts.ready.then(() => { if (live) setFontsReady(true); });
    return () => { live = false; };
  }, [fontsReady]);
  const nodeWidthOf = React.useMemo(() => (node) => {
    const leaf = !node.children || node.children.length === 0;
    const met = unforeseen[node.id], sol = met ? met.under : solution[node.id];
    const term = sol && (sol.term || (sol.alts && sol.alts[0] && sol.alts[0].term));
    let formula = 0, type = 0, lines = 0, high = null;
    if (term) {
      try {
        const html = E.toHTML(term);
        const tw = treeTextWidth(treeHtmlText(html), '14.5px Spectral, Georgia, serif') + 24;
        formula = Math.min(NODE_MAX, tw);
        lines = Math.max(1, Math.ceil((tw - 24) / (NODE_MAX - 24)));
        // S144: its height as the page sets it, where the reckoning above is a line or two short
        high = fontsReady ? treeFormulaHeight(html) : null;
        if (high && high > 30) formula = NODE_MAX; // it wraps, so it is as wide as a formula gets
      } catch (e) {}
    }
    // box, the formula (19.6px a line, with its padding), the type below it.
    // S141: a node that no rule gives a meaning, over daughters that have
    // theirs, may come to say "This does not compose" under a taller box.
    const kids = node.children || [];
    const maySay = !leaf && !sol && kids.length > 0 && kids.every((c) => solution[c.id]);
    const h = maySay ? 52 + 5 + 72 : 40 + 5 + (high || (lines ? lines * 19.6 + 6 : 22)) + 5 + (/ /.test(window.LCFormat.SL_CAT_SHORT[catOf(sol)] || '') ? 30 : 16);
    const ty = sol && (sol.type || (sol.alts && sol.alts[0] && sol.alts[0].type));
    const cat = catOf(sol);   // S159
    if (cat) type = Math.max(...window.LCFormat.SL_CAT_SHORT[cat].split(' ').map((w) => treeTextWidth(w, '12px Spectral, Georgia, serif'))) + 14; // on two lines, to keep the tree narrow
    else if (ty) { try { type = treeTextWidth(treeHtmlText(E.typeToHTML(typeof ty === 'string' ? E.parseType(ty) : ty)), '12px Spectral, Georgia, serif') + 8; } catch (e) {} }
    if (met && met.over) { try { formula = Math.max(formula, Math.min(NODE_MAX, treeTextWidth(treeHtmlText(E.toHTML(met.over.term)), '14.5px Spectral, Georgia, serif') + 24)); } catch (e) {} }
    if (leaf) {
      const box = treeTextWidth(window.LCFormat.plainLeaf(node.word), '600 16px Spectral, Georgia, serif') + 32;
      const wait = window.LCFormat.studentEntryOf(set, node) ? 100 : 0; // "write its entry"
      return { w: Math.max(box, formula, type, wait), h };
    }
    const label = treeTextWidth(String(node.label || '•'), 'italic 13px Spectral, Georgia, serif') + 32;
    const span = Math.min(150, treeTextWidth(spanOf(node, 4, set), 'italic 12px Spectral, Georgia, serif')) + 32;
    const pending = 100; // "awaiting children" wraps at this width
    return { w: Math.max(label, span, pending, formula, type), h };
  }, [solution, unforeseen, fontsReady, set]);
  const layout = React.useMemo(() => layoutTree(root, density, nodeWidthOf), [root, density, nodeWidthOf]);
  const parentMap = React.useMemo(() => {
    const pm = {};
    (function walk(n) { for (const c of n.children || []) { pm[c.id] = n.id; walk(c); } })(root);
    return pm;
  }, [root]);
  // S86: a worksheet in another idiom (aps: Altshuler, Parsons & Schwarzschild)
  // is composed by its own rules (LCFormat.candidateRulesFor) and written in its
  // own notation. S161: it raises in the book's form (LCFormat.applyQRSL), where its file allows raising.
  const isIdiom = !!(set && set.idiom);
  const allow = isIdiom
    ? Object.assign({}, allowed || { nn: true, shift: {}, showSpans: true }, { qr: !!(set.config && set.config.qr) })
    : (allowed || { fa: true, pm: true, nn: true, pa: true, shift: {}, qr: false, showSpans: true });
  // S165: whether this exercise asks for the filter's step at Merge, and a formula in words
  const asksFilter = isIdiom && !!problem.filter && !allow.autoCompose;
  // S168: whether the student writes the translation at every step by Merge, PredCon and Conjunction
  const writesOut = (entry) => entry.typed || (!!problem.writeOut && (entry.key === 'merge' || entry.key === 'predcon' || entry.key === 'conj'));
  const inWords = (term) => { const w = isIdiom && term ? window.LCFormat.slWords(term, set) : null; return w ? <div className="sl-words"><span className="sl-words-k">In words:</span> {w}</div> : null; };
  // The book's marker leaves (who_x, and) carry no translation of their own;
  // the rule at their mother reads them (RelPro, Conjunction).
  const isMarkerLeaf = (c) => {
    if (!isIdiom || (c.children && c.children.length) || !c.word) return false;
    try { const r = window.LCFormat.slLeaf(c, set); return !!(r && r.marker); } catch (e) { return false; }
  };

  const [selected, setSelected] = useState(null);   // { node, mode:'compose'|'shift', pa? }
  const [chosen, setChosen] = useState(null);
  const [val, setVal] = useState('');
  const [fb, setFb] = useState(null);
  const [rejected, setRejected] = useState({});
  const api = useRef(null);
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const dockRef = useRef(null);          // a11y (S13.5): dock focus target
  const answerSaysRef = useRef(null);    // S115: the feedback under the answer
  const lastPickedRef = useRef(null);    // a11y: node to refocus when the dock closes
  const [qrDrag, setQrDrag] = useState(null); // {nodeId, label, x, y, dropTarget}
  // S81 (SC 2.5.7, 2.1.1): the keyboard route to Quantifier Raising. The drag
  // stays; this is the second way in. {nodeId, label, bindIdx, sites:[{id,label,gloss}]}
  const [qrPick, setQrPick] = useState(null);
  const [live, setLive] = useState('');     // S81: one-shot screen-reader announcement
  const focusModeRef = useRef(false);       // S92: the phone's focus view is showing
  const focusIntoDockRef = useRef(false);   // S92: move keyboard focus into the dock once
  const focusAfterRef = useRef(null);       // S81: node to focus once the tree has re-rendered
  // Assessment mode (W3): a hosted version can be served with
  // assignment.mode === 'assessment' — every reveal-the-answer affordance
  // (the target truth conditions) must disappear for students.
  const LC_ASSESSMENT = (() => { try { const a = window.COMPOSE_CONFIG && window.COMPOSE_CONFIG.assignment; return !!(a && a.mode === 'assessment'); } catch (err) { return false; } })();
  const [showTC, setShowTC] = useState(false);

  // ---- a11y (S13.5): focus follows the interaction -----------------------
  // Selecting a node moves focus to the dock's first control; closing the
  // dock returns it to the originating node (matched by data-nodeid). When
  // a rule is chosen the ExpressionInput's own autoFocus takes over.
  useEffect(() => {
    if (selected && !chosen && dockRef.current) {
      if (selected.from === 'panel') return; // S109: the student is typing in the Lexicon tab
      // S92: the focus view selects its ready node by itself; focus follows
      // only once the student has acted (moved, or composed a node)
      if (focusModeRef.current && !focusIntoDockRef.current) return;
      focusIntoDockRef.current = false;
      const el = dockRef.current.querySelector('button, input');
      if (el) el.focus();
    } else if (!selected && lastPickedRef.current) {
      const back = document.querySelector('[data-nodeid="' + lastPickedRef.current + '"]');
      lastPickedRef.current = null;
      if (back && back.focus) back.focus({ preventScroll: true }); // S105: the stage follows by itself
    }
  }, [selected, chosen]);

  // S81: after a raise the tree is rebuilt, so focus has to be placed once the
  // new nodes exist. `root` is a fresh object on every restructure.
  useEffect(() => {
    const id = focusAfterRef.current;
    if (!id) return;
    focusAfterRef.current = null;
    const el = document.querySelector('[data-nodeid="' + id + '"]');
    if (el && el.focus) el.focus({ preventScroll: true });
    requestAnimationFrame(() => revealNodes([id]));
  }, [root]);

  // S81: opening the landing-site list puts focus on the first site.
  useEffect(() => {
    if (!qrPick || !dockRef.current) return;
    const el = dockRef.current.querySelector('button.qr-site');
    if (el) el.focus();
    // S174: once for a list, and not again when `hover` follows the focus to another site
  }, [qrPick ? qrPick.nodeId : null]);

  // Plain-text description of a node for screen readers.
  function nodeA11yLabel(node, m, leaf, avail, shiftable, tok) {
    const name = leaf
      ? (tok.pronoun ? tok.pronoun + ' ' + tok.trace : tok.trace ? 'trace t' + tok.trace : tok.relative ? tok.relative + ', index ' + tok.index : tok.index ? 'index ' + tok.index : tok.sub ? tok.word + ', index ' + tok.sub : tok.feature ? tok.word + ', ' + tok.feature.replace(/\W/g, '').toLowerCase() : String(node.word || ''))
      : (node.label || 'phrase');
    const bits = [(leaf ? 'Leaf ' : 'Node ') + name];
    if (m) {
      // S81: spoken rather than printed, so a screen reader hears
      // "lambda x dot love of x and y, type e to t" and not the glyphs.
      try {
        const S = window.LCSpeech;
        const cat = catOf(m);   // S159
        bits.push(S ? 'denotation ' + S.denotationToSpeech(m.term, cat ? null : m.type) + (cat ? ', ' + window.LCFormat.SL_CAT_SHORT[cat] : '')
                    : 'denotation ' + E.toStr(m.term) + ', type ' + E.typeToStr(m.type));
      } catch (e) { /* leave visual only */ }
      if (m.rule && m.rule !== 'lex') bits.push('resolved by ' + m.rule);
      if (m.shifted) bits.push('type-shifted');
    } else if (!leaf) {
      bits.push(avail ? 'ready to compose, press Enter to choose a rule' : 'awaiting children');
    } else if (avail) {
      bits.push(writeEntryOf(node) ? 'this word has no entry yet, press Enter to write it' : 'this word has several entries, press Enter to choose one');
    } else if (tok.vacuous) {
      bits.push('vacuous, takes no part in the composition');
    }
    if (shiftable) bits.push('type-shiftable');
    return bits.join('. ');
  }
  useEffect(() => { setShowTC(false); }, [problem.id]);

  // Is type <<e,t>,t>?
  const isGQType = (t) => t && typeof t === 'object' && t.to === 't' &&
    t.from && typeof t.from === 'object' && t.from.from === 'e' && t.from.to === 't';
  // Find the index of a free pronoun leaf (he1/his1/she2/…) anywhere in a subtree.
  const freePronounIndexIn = (node) => {
    if (!node) return null;
    if (node.word) {
      const m = node.word.match(/^(?:he|him|his|she|her|hers|it|its|they|them|their)(\d+)$/i);
      if (m) return m[1];
    }
    for (const c of (node.children || [])) {
      const r = freePronounIndexIn(c);
      if (r != null) return r;
    }
    return null;
  };
  // Plain function — always fresh; checks getMeaning (student+lexical) plus solution
  // fallback for single-child NN nodes so handle appears without forcing NN step.
  const isRaisable = (node) => {
    if (!allow.qr || shown) return false;
    // S161: in the book raising makes the LF, which is then translated: the index is on the
    // determiner from the start, so a phrase can be raised before it has a translation
    if (isIdiom) return node !== root && !!(node.children && node.children.length) && window.LCFormat.raisableSL(node, set) && !window.LCFormat.raisedSL(root, node, set);
    // Binding case: a referential (type-e) DP may raise to bind a coindexed
    // free pronoun — only offered in multi-reading (bound/unbound) exercises.
    const bindingExercise = !!(problem.targets && problem.targets.length > 1);
    const bindIdx = bindingExercise ? freePronounIndexIn(root) : null;
    const m = getMeaning(node);
    if (m) {
      if (isGQType(m.type)) return true;
      if (m.type === 'e' && node.label === 'DP' && bindIdx != null && freePronounIndexIn(node) == null) return true;
      return false;
    }
    // Single-child (NN-applicable) node — check pre-solved meaning
    const real = realChildren(node);
    if (real.length === 1 && solution[node.id]) {
      const st = solution[node.id].type;
      if (isGQType(st)) return true;
      if (st === 'e' && node.label === 'DP' && bindIdx != null && freePronounIndexIn(node) == null) return true;
    }
    return false;
  };
  // Index a raised DP should carry: a referential binder reuses the pronoun's
  // index (so PA binds both trace and pronoun); a quantifier's is raiseIndex.
  const qrIndexFor = (node) => {
    const m = getMeaning(node) || solution[node.id];
    const bindIdx = freePronounIndexIn(root);
    if (m && m.type === 'e' && bindIdx != null) return parseInt(bindIdx, 10);
    return window.LCFormat.raiseIndex(set, root, node.id);
  };

  // The nodes one phrase can land at. In the aps idiom any node over it is one
  // (S161): the book sets no limit, and the Wellformedness Filter does the rest.
  const sitesOver = (id) => (!allow.qr ? [] : isIdiom ? window.LCFormat.landingSitesSL(root, id) : window.LCFormat.landingSites(root, id));
  // The tree with a phrase raised, and the ids of what the raise put in: `top` the
  // node made at the landing site, `gap` what stays behind, `next` the node to go on from.
  const raiseIds = (k) => (isIdiom ? { top: 'qradj-' + k, gap: 'qrv-' + k, next: 'qradj-' + k, fresh: ['qradj-' + k] }
    : { top: 'qrs-' + k, gap: 'qrt-' + k, next: 'qrlp-' + k, fresh: ['qrs-' + k, 'qrlp-' + k, 'qridx-' + k] });
  function raisedTree(id, site, bindIdx) {
    if (isIdiom) return { tree: window.LCFormat.applyQRSL(root, id, site, set), idx: (root.__qrIndex || 0) + 1 };
    const idx = bindIdx != null ? bindIdx : (root.__qrIndex || 0) + 1, tree = D.applyQR(root, id, site, idx);
    tree.__qrIndex = Math.max(idx, root.__qrIndex || 0);
    return { tree, idx };
  }
  // the index a phrase of the aps idiom carries
  const slIndexAt = (id) => { const n = window.LCFormat.findNodeById(root, id), c = n && (n.children || []).find((x) => window.LCFormat.slIndexed(set, x.word)); return c ? window.LCFormat.slIndexed(set, c.word).index : ''; };
  // Filtered to valid sites during a drag
  const dropZones = React.useMemo(() => {
    if (!qrDrag || !allow.qr) return [];
    return sitesOver(qrDrag.nodeId);
  }, [qrDrag, root, allow.qr]);

  // S108: while a phrase is dragged over a landing site, the tree is drawn as
  // the raise would leave it: the phrase in a dotted slot at the site, the new
  // clause and λ nodes dashed, the trace in its old place, and no meanings on
  // the nodes the raise reopens. Nodes keep their ids, so they glide there.
  const qrFind = (n, id) => { if (!n) return null; if (n.id === id) return n; for (const c of n.children || []) { const f = qrFind(c, id); if (f) return f; } return null; };
  // The same preview serves the keyboard route: the site under the pointer or
  // with focus in the dock's list of landing sites (qrPick.hover).
  const qrAim = qrDrag ? { nodeId: qrDrag.nodeId, target: qrDrag.dropTarget, bindIdx: qrDrag.bindIdx }
    : qrPick ? { nodeId: qrPick.nodeId, target: qrPick.hover || null, bindIdx: qrPick.bindIdx } : null;
  const qrSiteIds = qrDrag ? dropZones.map((z) => z.id) : qrPick ? qrPick.sites.map((x) => x.id) : [];
  const qrMovedLabel = (() => { if (!qrAim) return ''; const n = qrFind(root, qrAim.nodeId); return (n && (n.label || n.word)) || (qrDrag && qrDrag.label) || 'DP'; })();
  const qrPreview = React.useMemo(() => {
    if (!qrAim || !qrAim.target) return null;
    try {
      const { tree: t, idx } = raisedTree(qrAim.nodeId, qrAim.target, qrAim.bindIdx), ids = raiseIds(idx);
      const hide = new Set();
      (function walk(n, anc) {
        if (n.id === ids.gap) anc.forEach((a) => hide.add(a));
        (n.children || []).forEach((c) => walk(c, anc.concat(n.id)));
      })(t, []);
      return { root: t, idx, hide, fresh: new Set(ids.fresh), moved: qrAim.nodeId };
    } catch (e) { return null; }
  }, [qrAim && qrAim.nodeId, qrAim && qrAim.target, root]);
  const drawLayout = React.useMemo(() => (qrPreview ? layoutTree(qrPreview.root, density, nodeWidthOf) : layout), [qrPreview, layout, density, nodeWidthOf]);
  function startQRDrag(e, node) {
    e.preventDefault(); e.stopPropagation();
    if (window.ComposeCards) window.ComposeCards.the().hide();   // S161: the handle's own card would lie over the tree
    const m = getMeaning(node);
    const bind = isIdiom ? null : qrIndexFor(node);
    setQrDrag({ nodeId: node.id, label: node.word || node.label || '•', x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, dropTarget: null, meaning: m, bindIdx: bind });
    // S108: the stage keeps the pointer for the whole drag, so a drag can run
    // past its edge (which scrolls it) and end anywhere; and when no landing
    // site is in view, the nearest one is brought in.
    const canvas = canvasRef.current;
    if (canvas) { try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* old browser */ } }
    const sites = sitesOver(node.id);
    if (canvas && sites.length) {
      const cr = canvas.getBoundingClientRect();
      const boxOf = (id) => { const el = canvas.querySelector('.tree-wrap [data-nodeid="' + id + '"]'); return el ? el.getBoundingClientRect() : null; };
      const seen = sites.some((z) => { const r = boxOf(z.id); return r && r.top >= cr.top && r.bottom <= cr.bottom && r.left >= cr.left && r.right <= cr.right; });
      if (!seen) {
        const from = layout.nodes.find((n) => n.node.id === node.id);
        const near = sites.map((z) => layout.nodes.find((n) => n.node.id === z.id)).filter(Boolean)
          .sort((a, b) => Math.hypot(a.px - from.px, a.py - from.py) - Math.hypot(b.px - from.px, b.py - from.py))[0];
        if (near) requestAnimationFrame(() => revealNodes([near.node.id]));
      }
    }
  }
  // S108: the sites are found where they are drawn. Over a site the tree
  // opens a slot there (qrPreview), which moves the nodes, so the site held
  // stays until another is clearly nearer, and a drop away from every site
  // raises nothing.
  const QR_REACH = 150, QR_HOLD = 40;
  function onQRPointerMove(e) {
    if (!qrDrag) return;
    const canvas = canvasRef.current; if (!canvas) return;
    const wrap = wrapRef.current;
    const wr = wrap ? wrap.getBoundingClientRect() : canvas.getBoundingClientRect();
    const cx = (e.clientX - wr.left) / zoom;
    const cy = (e.clientY - wr.top) / zoom;
    const cur = qrDrag.dropTarget;
    const at = (id) => {
      const want = qrPreview && id === cur ? raiseIds(qrPreview.idx).top : id;
      const ln = drawLayout.nodes.find((n) => n.node.id === want);
      return ln ? Math.hypot(cx - ln.px, cy - (ln.py + 20)) : Infinity;
    };
    let best = null, bestDist = Infinity;
    for (const dz of dropZones) {
      const d = at(dz.id);
      if (d < bestDist) { bestDist = d; best = dz.id; }
    }
    if (cur && best !== cur && at(cur) < bestDist + QR_HOLD) { best = cur; bestDist = at(cur); }
    if (bestDist > QR_REACH) best = null;
    setQrDrag(prev => ({...prev, x: e.clientX, y: e.clientY, moved: prev.moved || Math.hypot(e.clientX - prev.x0, e.clientY - prev.y0) > 6, dropTarget: best || null }));
    // Auto-scroll canvas when dragging near top or bottom edge
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      const ZONE = 80, SPEED = 8;
      if (e.clientY - rect.top < ZONE) canvas.scrollTop -= SPEED;
      else if (rect.bottom - e.clientY < ZONE) canvas.scrollTop += SPEED;
    }
  }
  function onQRPointerUp() {
    if (!qrDrag) return;
    // a press on the handle without a drag opens the list of landing sites
    // (the stage holds the pointer, so the handle gets no click of its own)
    if (!qrDrag.moved) {
      const n = qrFind(root, qrDrag.nodeId);
      setQrDrag(null);
      if (n) startQRPick(n);
      return;
    }
    if (qrDrag.dropTarget) {
      try {
        applyQRTree(raisedTree(qrDrag.nodeId, qrDrag.dropTarget, qrDrag.bindIdx).tree, { phrase: String(qrDrag.label || ''), site: String((qrFind(root, qrDrag.dropTarget) || {}).label || ''), by: 'drag' });
      } catch(e) { console.warn('QR failed:', e.message); }
    }
    setQrDrag(null);
  }

  // ---- S81: Quantifier Raising without a pointer -------------------------
  // SC 2.5.7 (Dragging Movements) and 2.1.1 (Keyboard). The landing sites are
  // the ones the drag would accept: every clause node over the phrase.
  function qrSitesFor(node) {
    return sitesOver(node.id)
      .map((n) => ({ id: n.id, label: n.label || 'S', gloss: spanOf(n, 6, set) }));
  }
  function qrLabelFor(node) {
    return spanOf(node, 4, set) || node.word || node.label || 'this phrase';
  }
  function startQRPick(node) {
    const sites = qrSitesFor(node);
    setChosen(null);
    if (!sites.length) {
      setLive('No landing site is available for ' + qrLabelFor(node) + '.');
      setFb({ kind: 'info', msg: 'There is no ' + (isIdiom ? '' : 'clause ') + 'node this phrase can raise to.' });
      return;
    }
    setQrPick({ nodeId: node.id, label: qrLabelFor(node), bindIdx: isIdiom ? null : qrIndexFor(node), sites });
    setFb(null);
    setLive('Choose a landing site for ' + qrLabelFor(node) + '. ' + sites.length +
            (sites.length === 1 ? ' site' : ' sites') + ' available, use the arrow keys and press Enter.');
  }
  function cancelQRPick() {
    if (!qrPick) return;
    const back = qrPick.nodeId;
    setQrPick(null);
    setLive('Raise cancelled.');
    const el = document.querySelector('[data-nodeid="' + back + '"]');
    if (el && el.focus) el.focus();
  }
  function commitQRPick(siteId) {
    if (!qrPick) return;
    const site = qrPick.sites.find((x) => x.id === siteId);
    try {
      const { tree: newTree, idx: qrIdx } = raisedTree(qrPick.nodeId, siteId, qrPick.bindIdx), copy = isIdiom ? slIndexAt(qrPick.nodeId) : '';
      // the new binder node applyQR builds; the focus effect sends focus there
      focusAfterRef.current = raiseIds(qrIdx).next;
      lastPickedRef.current = null;
      setQrPick(null);
      if (focusModeRef.current) setFocusId(null);
      setLive('Raised ' + qrPick.label + ' to ' + (site ? site.label : 'the clause') +
              (isIdiom ? '. A copy of the index ' + copy + ' stays where it was. Focus is on the node the two now make.'
                : '; trace t' + qrIdx + ' inserted. Focus is on the new lambda binder node, which Predicate Abstraction resolves.'));
      applyQRTree(newTree, { phrase: String(qrPick.label || ''), site: String(site ? site.label : ''), by: 'pick' });
      // S162: the focus view shows one node at a time, so what the raise did is said there
      if (focusModeRef.current) setFb({ kind: 'info', msg: '“' + qrPick.label + '” is raised to ' + (site ? site.label : 'the clause') + '. ' + (isIdiom ? 'A copy of its index, ' + copy + ', stays in its old place.' : 'The trace t' + String(qrIdx).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[d]) + ' stays in its old place, and the index ' + qrIdx + ' that binds it stands beside the clause.') });
    } catch (e) {
      setQrPick(null);
      setFb({ kind: 'bad', msg: 'That landing site is not legal: ' + e.message });
      setLive('That landing site is not legal.');
    }
  }


  // ---- the meanings of the derivation on the stage -------------------------
  // A derivation with readings to find keeps them beside its node meanings
  // (readings.js); any other one is the flat map. A reading looked at again is
  // not worked on.
  const effectiveMeanings = shown ? shown.meanings : store ? store.now : meanings;
  // S129: the work a Reset took away, until the student takes a step of the new
  // derivation. Nodes that resolve on their own are no step of theirs.
  const [beforeReset, setBeforeReset] = useState(null);
  const putMeanings = shown ? () => {} : store
    ? (obj) => onSetMeanings(Rd.pack(typeof obj === 'function' ? obj(store.now) : obj, store.found, null))
    : onSetMeanings;
  const effectiveSetMeanings = (obj) => { if (!shown) setBeforeReset(null); putMeanings(obj); };

  // Resolve a node's meaning. All compose/PA/shift paths go through this.
  const resolveNode = (nodeId, meaning) =>
    effectiveSetMeanings(Object.assign({}, effectiveMeanings, { [nodeId]: meaning }));

  // S91: a worksheet read from a Lambda Calculator file is read, and printed
  // for an answer, by that program's conventions (LCFormat.parseIn/printIn).
  const isLCSet = !!(D.isLC && D.isLC(set));
  const parseHere = (src) => (D.parseIn ? D.parseIn(set, src) : E.tryParse(src));
  const printHere = (term) => (D.printIn ? D.printIn(set, term) : E.toStr(term));
  const idxTypes = React.useMemo(() => (D.indexTypes ? D.indexTypes(set, root) : {}), [set, root]);
  // A leaf whose word has several entries waits for the student's choice.
  // S109: so does a leaf whose entry the student writes (useStudentEntries).
  const writeEntryOf = (node) => (entries ? window.LCFormat.studentEntryOf(set, node) : null);
  const writtenFor = (node) => { const e = writeEntryOf(node); return e ? entries.written[window.LCFormat.entryKey(e)] || null : null; };
  const needsEntry = (node) => (!node.children || !node.children.length) && (!!(solution[node.id] && solution[node.id].alts) || !!writeEntryOf(node));

  // dynamic meaning: a student-set meaning (incl. shifts) wins; leaves fall
  // back to the lexical / trace meaning computed by the solver.
  const getMeaning = useCallback((node) => {
    if (effectiveMeanings[node.id]) return effectiveMeanings[node.id];
    if (!node.children || node.children.length === 0) {
      if (writeEntryOf(node)) { const w = writtenFor(node); return w ? { term: w.term, type: w.type, rule: 'lex' } : null; }
      return (solution[node.id] && !solution[node.id].alts) ? solution[node.id] : null;
    }
    return null;
  }, [effectiveMeanings, solution, entries && entries.written]);

  // S114: the derivation as it stands with each part of a formula marked with
  // the word it came from (links.js), and the lighting of what goes with what
  const linkModel = React.useMemo(() => {
    if (links === false && cards === false) return null;      // S151: the cards read the same model as the lighting
    try { return window.ComposeLinks.model(set, root, getMeaning); } catch (e) { return null; }
  }, [links, cards, set, root, getMeaning]);
  const linkedTerm = (id, part, term) => (linkModel && window.ComposeLinks.termAt(linkModel, id, part)) || term;
  // S157: a target the derivation on the stage has reached, each part marked with
  // the word it came from; null until then, so that an unfinished derivation is
  // not told which word gives which part
  const reachedTarget = (term) => {
    const m = getMeaning(root);
    if (!linkModel || !term || !m || !m.term) return null;
    try { return window.LCFormat.meetsTarget(m.term, term) === true ? window.ComposeLinks.layOn(linkModel, root.id, term) : null; } catch (e) { return null; }
  };
  const stageRef = useRef(null), linkNoteRef = useRef(null);
  const linkKeys = useLinks({ model: linkModel, busy: !!(qrDrag || qrPick), stage: stageRef, note: linkNoteRef, announce: setLive, notes: !!hasNotes, onReference, light: links !== false, cards: cards !== false });

  const indexVar = (idx) => (D.indexVar ? D.indexVar(set, idx, idxTypes[idx]) : 'x' + idx);   // S147
  const indexOfChild = (c) => (D.treeIndexOf ? D.treeIndexOf(set, c) : ((c.word && /^\d+$/.test(c.word)) ? c.word : null));
  const isVacuousLeaf = (c) => !!(D.isVacuous && D.isVacuous(set, c));
  const isPA = useCallback((node) => {
    if (isIdiom) return undefined; // the book's raising adds no binder node
    const idx = (node.children || []).find((c) => indexOfChild(c) !== null);
    const real = (node.children || []).filter((c) => indexOfChild(c) === null && !isVacuousLeaf(c));
    if (idx && real.length === 1) return { idx: indexOfChild(idx), child: real[0] };
    const lm = (node.label || '').match(/^\u03bb(\d+)$/);
    if (lm && node.children && node.children.length === 1) return { idx: lm[1], child: node.children[0] };
  }, [set]);

  const realChildren = useCallback((node) => {
    const pa = isPA(node);
    if (pa) return [pa.child];
    return (node.children || []).filter((c) => indexOfChild(c) === null && !isVacuousLeaf(c) && !isMarkerLeaf(c));
  }, [isPA, set]);
  // S164: the attempt log. One line where an act has its verdict; studylog.js adds
  // the rest and records nothing unless this browser takes part in the study.
  // A reading that is on show is looked at only, and nothing is said of it.
  const hintStageRef = useRef(0);
  const study = (kind, f) => { if (window.StudyLog && showing === null) window.StudyLog.record(kind, Object.assign({ hint: hintStageRef.current, focus: !!focusModeRef.current }, f)); };
  const studyNode = (node) => (node ? { id: node.id, label: node.label || node.word || '', kids: realChildren(node).map((k) => { const m = getMeaning(k); return m && m.type ? E.typeToStr(m.type) : ''; }) } : undefined);
  useEffect(() => { if (window.StudyLog && selected && selected.node) window.StudyLog.at(selected.node); }, [selected && selected.node && selected.node.id]);

  const isAvailable = useCallback((node) => {
    if (!node.children || node.children.length === 0) return needsEntry(node) && !getMeaning(node);
    if (getMeaning(node)) return false;
    return realChildren(node).every((c) => getMeaning(c));
  }, [getMeaning, realChildren]);

  // S91: a structure that does not compose. A node that no rule, type shift
  // or raising the worksheet allows can give a meaning, though each of its
  // daughters can have one (LCFormat.compositionReach), shows a red X once
  // its daughters are resolved; the exercise is then done, and the stage
  // turns red. The check covers every legal option below the node, so the X
  // marks the structure and never a choice another legal choice would avoid.
  const allowSig = JSON.stringify([allow.fa, allow.pm, allow.nn, allow.pa, allow.ifa, allow.fc, allow.efa, allow.qr, allow.shift]);
  const reachInfo = React.useMemo(() => {
    if (isIdiom || !D.compositionReach) return null;
    try { return D.compositionReach(root, set, allow); } catch (e) { return null; }
  }, [root, set, allowSig]);
  const failSet = React.useMemo(() => new Set(reachInfo ? reachInfo.failures : []), [reachInfo]);
  const stuckHere = (node) => failSet.has(node.id) && !getMeaning(node) && realChildren(node).length > 0 && realChildren(node).every((c) => getMeaning(c));
  // S117: every rule at the node is refused, and a type shift or a raising the
  // worksheet allows would let it compose (LCFormat.waysOn): once the student
  // has tried each rule there, the dock says so and offers the nodes it can be
  // done to. `spent` keeps the nodes tried that way, by the types they had, so
  // the pointer is there again after a look elsewhere. Where the worksheet
  // allows neither, nothing is said.
  const [spent, setSpent] = useState({});
  const lastRefusalRef = useRef('');
  const wayRef = useRef(null);
  const wayNode = selected && selected.mode === 'compose' && !chosen && !(isIdiom && !(allow.qr && problem.targets && problem.targets.length)) && !LC_ASSESSMENT && !stuckHere(selected.node) ? selected.node : null;
  const waySig = wayNode ? realChildren(wayNode).map((c) => { const m = getMeaning(c); return m ? E.typeToStr(m.type) : '?'; }).join(' ') : '';
  const wayTried = !!wayNode && (() => {
    const rules = rulesFor(wayNode);
    if (rules.some((r) => r.ok)) return false;
    return spent[wayNode.id] === waySig || rules.every((r) => rejected[r.key] || (allow.autoNN && r.key === 'nn'));
  })();
  const wayOn = React.useMemo(() => {
    if (!wayTried) return null;
    // S161: the book's trees. A quantifier among the daughters is a phrase that is still in
    // place, or one that was raised to a node whose translation is no formula.
    if (isIdiom) {
      const kids = realChildren(wayNode), open = window.LCFormat.toRaiseSL(root, set).filter((n) => kids.some((c) => c.id === n.id));
      if (open.length) return { shift: [], raise: open, undo: [], ids: new Set(open.map((n) => n.id)), says: 'Every rule is refused, so the tree has no translation with this phrase in place. Raise it: a copy of its index stays, which translates as a variable.' };
      return slotHistory.length ? { shift: [], raise: [], undo: [], back: true, ids: new Set(), says: 'Every rule is refused, so this LF has no translation. Undo the raise, and adjoin the phrase to another node.' } : null;
    }
    const landed = (n) => { const up = window.LCFormat.findParentOf(root, n.id); return !!up && up.children.some((c) => c !== n && isPA(c)); };
    try {
      const w = window.LCFormat.waysOn(set, root, wayNode, {
        typeOf: (n) => { const m = getMeaning(n); return m ? m.type : null; },
        before: (n) => { const m = getMeaning(n); return m && m.shifted && m.baseMeaning ? m.baseMeaning.type : null; },
        raises: (n) => isRaisable(n) && !landed(n) && qrSitesFor(n).length > 0,
        others: set.lexAlts ? (n) => { const s = solution[n.id], m = getMeaning(n), i = m && (m.shifted && m.baseMeaning ? m.baseMeaning : m).alt; return s && s.alts && i !== undefined ? s.alts.filter((x, k) => k !== i).map((x) => x.type) : []; } : null,
      }, allow);
      const at = (ids) => ids.map((id) => window.LCFormat.findNodeById(root, id)).filter(Boolean);
      const out = { shift: at(w.shift), raise: at(w.raise), undo: at(w.undo), entry: at(w.entry) };
      if (!out.shift.length && !out.raise.length && !out.undo.length && !out.entry.length) return null;
      out.ids = new Set([...w.shift, ...w.raise, ...w.undo, ...w.entry]);
      out.says = out.undo.length ? 'Every rule is refused, but this node can still compose. The type shift below it gives a type no rule accepts here. Undo it, or choose another.'
        : 'Every rule is refused, but this node can still compose. ' + (out.entry.length ? 'Choose another entry for ' + out.entry.map((n) => '“' + window.LCFormat.plainLeaf(n.word).replace(/_/g, ' ') + '”').join(' or ') + (out.raise.length ? ', or raise a phrase below it.' : out.shift.length ? ', or shift the type of a node below it.' : '.')
          : out.raise.length && out.shift.length ? 'Raise a phrase below it, which leaves a trace of another type, or shift the type of a node.'
          : out.raise.length ? 'Raise a phrase below it: the trace it leaves has another type.' : 'Shift the type of a node below it, so that a rule accepts the types.');
      return out;
    } catch (e) { return null; }
  }, [wayTried, wayNode && wayNode.id, waySig, root, allowSig]);
  useEffect(() => {
    if (!wayTried || spent[wayNode.id] === waySig) return;
    setSpent((s) => Object.assign({}, s, { [wayNode.id]: waySig }));
  }, [wayTried, wayNode && wayNode.id, waySig]);
  useEffect(() => {
    if (!wayOn) return;
    study('pointer', { node: studyNode(wayNode), x: { raise: wayOn.raise.length, shift: wayOn.shift.length, undo: wayOn.undo.length, back: !!wayOn.back } });
    setLive((lastRefusalRef.current + ' ' + wayOn.says).trim());
    if (wayRef.current) wayRef.current.scrollIntoView({ block: 'nearest' });
  }, [wayOn]);
  // S97: the solver tries every rule, whatever the worksheet allows. Where the
  // worksheet's rules stop (the X), the worked solution keeps no meaning at
  // that node or above it, so Show answer and the LaTeX copy stop there too.
  const shownSolution = React.useMemo(() => {
    if (!failSet.size) return solution;
    const blocked = new Set();
    for (const id of failSet) { let p = id; while (p) { blocked.add(p); p = parentMap[p]; } }
    const out = {};
    for (const id in solution) if (!blocked.has(id)) out[id] = solution[id];
    return out;
  }, [solution, failSet, parentMap]);
  // S99: the View menu (the derivation switches, from app.jsx's viewSwitches)
  // on a phone the menu is a sheet, which the phone's Back closes (`viewSheet`)
  const [viewOwn, setViewOwn] = useState(false);
  const viewOpen = viewSheet ? viewSheet.on : viewOwn, setViewOpen = viewSheet ? viewSheet.set : setViewOwn;
  const viewRef = useRef(null);
  useEffect(() => {
    if (!viewOpen) return;
    const away = (e) => { if (viewRef.current && !viewRef.current.contains(e.target)) setViewOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setViewOpen(false); const b = viewRef.current && viewRef.current.querySelector('.view-btn'); if (b) b.focus(); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('touchstart', away, { passive: true });
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('touchstart', away); document.removeEventListener('keydown', esc, true); };
  }, [viewOpen]);
  // S146: the menu is wider than the room beside its button where the stage is
  // narrow, and the stage cuts off what leaves it: it moves left as far as it has to
  React.useLayoutEffect(() => {
    const pop = viewOpen && viewRef.current ? viewRef.current.querySelector('.view-pop') : null, room = stageRef.current;
    if (!pop || !room) return;
    pop.style.left = '0px';
    const r = pop.getBoundingClientRect(), s = room.getBoundingClientRect(), over = r.right - (s.right - 8);
    if (over > 0) pop.style.left = -Math.max(0, Math.min(over, r.left - s.left - 8)) + 'px';
  }, [viewOpen]);
  // S151: I on a refused rule opens the rule's card with the reason under it, so
  // that the types and terms of the reason can be reached from the keyboard
  const refusedCard = (entry, rej, sisters) => () => {
    const C = window.ComposeCards, c = C.cardFor('rule:' + entry.abbr) || { kicker: 'Rule', title: entry.name, say: [] };
    const types = !isIdiom && sisters && sisters.length === 2 && sisters.every((x) => x.type !== undefined && x.type !== null) ? sisters.map((x) => E.typeToStr(x.type)) : null;
    c.here = { say: [{ text: 'Refused at this node. ' }].concat(C.gloss(rej, null, types).map((x) => ({ text: x.text, term: x.term }))) };
    return c;
  };
  // S151: what the card I opens on a node adds for the keyboard, as pieces: the
  // node's type and the shifts on it, each a link to its own card
  const alsoOf = (node) => {
    const m = getMeaning(node);
    if (!m || m.type === undefined || m.type === null) return null;
    const ty = E.typeToStr(m.type), cat = catOf(m);
    const out = cat ? [{ text: 'Its translation is ' + (cat === 'neg' ? '' : /^[aeiou]/.test(window.LCFormat.SL_CAT_SHORT[cat]) ? 'an ' : 'a ') }, { text: window.LCFormat.SL_CAT_SHORT[cat], term: 'cat:' + cat }, { text: '.' }]
      : [{ text: 'Its type is ' }, { text: ty, term: 'type:' + ty }, { text: '.' }];
    const chain = m.shifted ? (m.shiftChain && m.shiftChain.length ? m.shiftChain : [{ rule: m.rule, op: m.op }]).filter((x) => x && x.rule) : [];
    chain.forEach((x, i) => { out.push({ text: i ? ' and ' : ' It is shifted by ' }, { text: x.rule, term: window.ComposeCards.shiftKey(set, x.op || m.op) }); });
    if (chain.length) out.push({ text: '.' });
    return out;
  };
  // S97: a structure designed not to compose is a type mismatch, and says so
  const mismatchGroup = problem && problem.composes === false && set && set.groups
    ? set.groups.find((g) => g.problems && g.problems.indexOf(problem) > -1) : null;
  const mismatchNote = problem && problem.composes === false
    ? ((mismatchGroup && mismatchGroup.directions) || 'This tree has a type mismatch. Compose it as far as the rules allow, and find the node where they stop.')
    : '';

  // which node IDs are under a resolved ancestor (for collapseResolved)
  const collapsedSet = React.useMemo(() => {
    if (!allow.collapseResolved) return new Set();
    const resolvedParents = new Set(layout.nodes
      .filter(({ node }) => node.children && node.children.length > 0 && !!getMeaning(node))
      .map(({ node }) => node.id));
    const out = new Set();
    for (const { node } of layout.nodes) {
      const m = getMeaning(node);
      if (m && m.shifted) continue; // always keep shifted nodes visible as derivation history
      let id = parentMap[node.id];
      while (id) { if (resolvedParents.has(id)) { out.add(node.id); break; } id = parentMap[id]; }
    }
    return out;
  }, [allow.collapseResolved, getMeaning, effectiveMeanings, layout, parentMap, solution]);

  // ---- S90: keyboard movement in the tree (roving tabindex) --------------
  // The tree is one Tab stop: the node in rovingId (the node last focused,
  // else the first node ready to compose, else the root) has tabIndex 0 and
  // every other node -1, so each stays reachable by the arrows and by
  // focus(). Arrows go by the drawing: up to the mother, down to the first
  // daughter, left and right to the neighbour at the same depth; Home goes
  // to the root; N and Shift+N to the next and previous ready node in
  // reading order. Collapsed nodes are skipped.
  const [rovingId, setRovingId] = useState(null);
  const treeNav = React.useMemo(() => {
    const parent = {}, kids = {}, depthOf = {}, byDepth = [], order = [], xOf = {}, byId = {};
    layout.nodes.forEach(({ node, px }) => { xOf[node.id] = px; byId[node.id] = node; });
    (function walk(n, d, p) {
      if (!n) return;
      parent[n.id] = p; depthOf[n.id] = d; order.push(n.id);
      (byDepth[d] = byDepth[d] || []).push(n.id);
      kids[n.id] = (n.children || []).map((c) => c.id);
      (n.children || []).forEach((c) => walk(c, d + 1, n.id));
    })(root, 0, null);
    byDepth.forEach((row) => row.sort((a, b) => (xOf[a] || 0) - (xOf[b] || 0)));
    return { parent, kids, depthOf, byDepth, order, byId };
  }, [root, layout]);
  const navOk = (id) => !!id && treeNav.depthOf[id] !== undefined && !(allow.collapseResolved && collapsedSet.has(id));
  const rovingFocusId = (() => {
    if (navOk(rovingId)) return rovingId;
    if (selected && selected.node && navOk(selected.node.id)) return selected.node.id;
    const ready = treeNav.order.find((id) => navOk(id) && treeNav.byId[id] && isAvailable(treeNav.byId[id]));
    return ready || (root && root.id);
  })();
  function focusTreeNode(id) {
    if (!id) return;
    setRovingId(id);
    const el = document.querySelector('.tree-wrap [data-nodeid="' + id + '"]');
    if (el && el.focus) el.focus({ preventScroll: true });
    revealNodes([id]); // S105: a smooth move in place of the browser's jump
  }
  function treeNavTarget(e, id) {
    if (e.ctrlKey || e.metaKey || e.altKey) return null;
    const { parent, kids, depthOf, byDepth, order, byId } = treeNav;
    const step = (row, dir) => {
      let i = row.indexOf(id) + dir;
      while (i >= 0 && i < row.length && !navOk(row[i])) i += dir;
      return i >= 0 && i < row.length ? row[i] : null;
    };
    switch (e.key) {
      case 'ArrowUp': { let p = parent[id]; while (p && !navOk(p)) p = parent[p]; return p || null; }
      case 'ArrowDown': return (kids[id] || []).find(navOk) || null;
      case 'ArrowLeft': return step(byDepth[depthOf[id]] || [], -1);
      case 'ArrowRight': return step(byDepth[depthOf[id]] || [], 1);
      case 'Home': return root && navOk(root.id) ? root.id : null;
      case 'n': case 'N': {
        const ready = order.filter((x) => navOk(x) && byId[x] && isAvailable(byId[x]));
        if (!ready.length) return null;
        const at = order.indexOf(id);
        if (e.shiftKey) { const before = ready.filter((x) => order.indexOf(x) < at); return before.length ? before[before.length - 1] : ready[ready.length - 1]; }
        return ready.find((x) => order.indexOf(x) > at) || ready[0];
      }
      default: return null;
    }
  }

  // ---- S92: the phone's focus view ---------------------------------------
  // One node and its daughters at reading size (mobile.jsx FocusStage), with
  // the rules in the dock. The node in focus is focusId, else the first ready
  // node, else the root. A ready node in focus is selected for composing by
  // itself; once it is composed the focus moves to its mother if she is
  // ready, else to the next ready node. Every derivation opens in the focus
  // view (S93); Whole tree is a map for the derivation in hand.
  const [phoneView, setPhoneViewState] = useState('focus');
  const focusMode = !!phone && phoneView === 'focus';
  focusModeRef.current = focusMode;
  const [focusId, setFocusId] = useState(null);
  useEffect(() => { setFocusId(null); setPhoneViewState('focus'); }, [problem.id]);
  const isBranchingNode = (n) => !!(n && n.children && n.children.length);
  // S91: a word with several entries is chosen from its mother, so the
  // mother is where the work is ready
  const needsChoiceBelow = (n) => isBranchingNode(n) && n.children.some((c) => needsEntry(c) && !getMeaning(c));
  const readyIds = treeNav.order.filter((id) => { const n = treeNav.byId[id]; return isBranchingNode(n) && (isAvailable(n) || needsChoiceBelow(n)); });
  const focusNode = (focusId && isBranchingNode(treeNav.byId[focusId]) && treeNav.byId[focusId])
    || (readyIds.length ? treeNav.byId[readyIds[0]] : root);
  const focusStatus = getMeaning(focusNode) ? 'done' : isAvailable(focusNode) ? 'ready' : 'wait';
  const wasReadyRef = useRef(null);
  const autoMovedRef = useRef(null);
  function goFocus(id) {
    autoMovedRef.current = null; wasReadyRef.current = null;
    focusIntoDockRef.current = true;
    setFocusId(id); setFb(null); setQrPick(null);
  }
  function setPhoneView(v) {
    if (v === 'whole') { setSelected(null); setChosen(null); setQrPick(null); }
    setPhoneViewState(v);
  }
  // On a phone the whole tree is a map: a node tapped there opens the focus
  // view on it (a leaf, on its mother).
  const mapMode = !!phone && !focusMode;
  function openInFocus(node) {
    const id = isBranchingNode(node) ? node.id : treeNav.parent[node.id];
    if (!id) return;
    setPhoneView('focus'); goFocus(id);
  }
  function stepReady(dir) {
    if (!readyIds.length) return;
    const order = treeNav.order, at = order.indexOf(focusNode.id);
    let to;
    if (dir > 0) to = readyIds.find((x) => order.indexOf(x) > at) || readyIds[0];
    else { const before = readyIds.filter((x) => order.indexOf(x) < at); to = before.length ? before[before.length - 1] : readyIds[readyIds.length - 1]; }
    goFocus(to);
  }
  function focusAdvanceTarget(id) {
    let p = treeNav.parent[id];
    while (p) {
      const pn = treeNav.byId[p];
      if (isAvailable(pn)) return p;
      if (!getMeaning(pn)) break;
      p = treeNav.parent[p];
    }
    const order = treeNav.order, at = order.indexOf(id);
    return readyIds.find((x) => order.indexOf(x) > at) || readyIds[0] || (getMeaning(root) ? root.id : null);
  }
  useEffect(() => {
    if (!focusMode || !focusNode) return;
    const id = focusNode.id;
    if (focusStatus === 'ready') { wasReadyRef.current = id; return; }
    if (focusStatus !== 'done') return;
    if (wasReadyRef.current !== id && autoMovedRef.current !== id) return;
    wasReadyRef.current = null;
    const next = focusAdvanceTarget(id);
    if (next && next !== id) { autoMovedRef.current = next; focusIntoDockRef.current = true; setFocusId(next); }
  }, [focusMode, focusNode && focusNode.id, focusStatus]);
  useEffect(() => {
    if (!focusMode || !focusNode) return;
    if (focusStatus === 'ready') {
      if (!(selected && selected.node.id === focusNode.id && selected.mode === 'compose')) {
        setSelected({ node: focusNode, mode: 'compose' });
        setChosen(null); setVal(''); setRejected({});
      }
    } else if (selected && selected.mode === 'compose') {
      // S94: only a stale compose selection goes; the shift or view panel of
      // a composed node in focus stays open
      setSelected(null); setChosen(null);
    }
  }, [focusMode, focusNode && focusNode.id, focusStatus, !selected]);
  // S114: the meanings with the marks links.js reads, and the part shown
  function focusLinked(n) {
    const r = linkModel && linkModel.at[n.id];
    return r && r.parts.length ? r.parts[r.parts.length - 1] : null;
  }
  function focusInfo(n) {
    const leaf = !n.children || !n.children.length;
    const tok = leafToken(n.word || '', set);
    const m = getMeaning(n);
    const avail = isAvailable(n);
    const shiftable = !!(m && allowedShiftsFor(m.type).length > 0);
    return {
      node: n, leaf, m, shiftable, shiftKey: m && m.op ? window.ComposeCards.shiftKey(set, m.op) : null, linked: m ? focusLinked(n) : null,
      // S91: a word with several entries waits for a choice; a node that
      // does not compose shows the red X here too
      altLeaf: leaf && needsEntry(n), toWrite: leaf && !!writeEntryOf(n), stuck: !leaf && stuckHere(n),
      index: leaf && tok.index ? tok.index : null,
      trace: leaf && tok.trace && !tok.pronoun ? tok.trace : null,
      marker: leaf && isMarkerLeaf(n),
      status: m ? 'done' : (avail || (!leaf && needsChoiceBelow(n))) ? 'ready' : leaf ? 'leaf' : 'wait',
      label: leaf ? (tok.sub ? tok.word : window.LCFormat.leafText(set, n.word)) : (n.label || '•'), sub: leaf ? tok.sub : null,
      span: leaf ? '' : spanOf(n, 5, set),
      a11y: nodeA11yLabel(n, m, leaf, avail, shiftable, tok) + (!leaf && stuckHere(n) ? '. This does not compose' : '') + (leaf && needsEntry(n) && !m ? (writeEntryOf(n) ? '. Write its entry' : '. Choose an entry') : ''),
      waitingFor: leaf ? [] : realChildren(n).filter((c) => !getMeaning(c)).map((c) => c.label || c.word || '•'),
      kids: leaf ? [] : n.children.map(ghostInfo),
    };
  }
  // S94: 'stuck' (S91's red X) and a word waiting for its entry show in the map and the faded neighbours
  const focusStatusOf = (n) => (isBranchingNode(n)
    ? (getMeaning(n) ? 'done' : stuckHere(n) ? 'stuck' : (isAvailable(n) || needsChoiceBelow(n)) ? 'ready' : 'wait')
    : (needsEntry(n) && !getMeaning(n) ? 'choose' : 'leaf'));
  // S94: a neighbour drawn faded round the focus (mother, sister, granddaughter)
  function ghostInfo(n) {
    const leaf = !n.children || !n.children.length;
    const tok = leafToken(n.word || '', set);
    return {
      id: n.id, leaf, status: focusStatusOf(n),
      label: leaf ? (tok.sub ? tok.word : window.LCFormat.leafText(set, n.word).replace(/_/g, ' ')) : (n.label || '•'), sub: leaf ? tok.sub : null,
      span: leaf ? '' : spanOf(n, 4, set),
      trace: leaf && tok.trace && !tok.pronoun ? tok.trace : null,
      index: leaf && tok.index ? tok.index : null,
      marker: leaf && isMarkerLeaf(n),
    };
  }
  const focusMother = (() => {
    const pid = focusNode && treeNav.parent[focusNode.id];
    const pn = pid && treeNav.byId[pid];
    if (!pn) return null;
    return Object.assign(ghostInfo(pn), { kids: pn.children.map((c) => Object.assign(ghostInfo(c), { isFocus: c.id === focusNode.id })) });
  })();
  const focusRoute = (() => {
    const out = [];
    let p = focusNode && focusNode.id;
    while (p) { out.unshift(p); p = treeNav.parent[p]; }
    return out;
  })();
  // which way the focus moved, for the slide (mobile.jsx FocusStage)
  const prevFocusRef = useRef(null);
  const focusMoveDir = React.useMemo(() => {
    const prev = prevFocusRef.current, cur = focusNode && focusNode.id;
    prevFocusRef.current = cur;
    if (!prev || !cur || prev === cur || !treeNav.byId[prev]) return 'none';
    const above = (a, b) => { let p = treeNav.parent[b]; while (p) { if (p === a) return true; p = treeNav.parent[p]; } return false; };
    if (above(prev, cur)) return 'down';
    if (above(cur, prev)) return 'up';
    return treeNav.order.indexOf(cur) > treeNav.order.indexOf(prev) ? 'right' : 'left';
  }, [focusNode && focusNode.id]);
  const focusLocation = (() => {
    if (!focusNode) return '';
    const names = focusRoute.slice(0, -1).reverse().map((id) => treeNav.byId[id].label || 'node');
    const here = (focusNode.label || 'node') + ', ' + spanOf(focusNode, 6, set);
    return 'Now at ' + here + (names.length ? ', inside ' + names.join(' inside ') : ', the root') + '.';
  })();
  // S94: on a short screen the focus view folds the header's buttons into a menu
  const [shortScreen, setShortScreen] = useState(() => { try { return window.matchMedia('(max-height: 760px)').matches; } catch (e) { return false; } });
  useEffect(() => {
    let mq; try { mq = window.matchMedia('(max-height: 760px)'); } catch (e) { return undefined; }
    const on = () => setShortScreen(mq.matches);
    if (mq.addEventListener) mq.addEventListener('change', on); else if (mq.addListener) mq.addListener(on);
    return () => { if (mq.removeEventListener) mq.removeEventListener('change', on); else if (mq.removeListener) mq.removeListener(on); };
  }, []);
  function focusKeys(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'n' || e.key === 'N') { e.preventDefault(); stepReady(e.shiftKey ? -1 : 1); }
    else if ((e.key === 'b' || e.key === 'B') && linkKeys.step(focusNode.id)) e.preventDefault();
    else if (e.key === 'u' || e.key === 'U') { const p = treeNav.parent[focusNode.id]; if (p) { e.preventDefault(); goFocus(p); } }
    // S151: I opens the card of the daughter that holds the keyboard, or of the node in focus
    else if ((e.key === 'i' || e.key === 'I') && !(e.target.closest && e.target.closest('[data-card], [data-card-key]'))) {
      const on = e.target.closest ? e.target.closest('.ft-tree [data-lkbox]') : null, id = on ? on.getAttribute('data-lkbox') : focusNode.id;
      const box = on || (stageRef.current && stageRef.current.querySelector('.ft-tree .ft-focus-box[data-lkbox]'));
      let at = null; (function go(n) { if (n.id === id) at = n; (n.children || []).forEach(go); })(root);
      if (box && at && linkKeys.more(id, box, alsoOf(at))) { e.preventDefault(); e.stopPropagation(); }
    }
  }

  // ---- answer tiles: the pieces of the formula (S93, S95; mobile.jsx) ----
  // The formula the step starts from, as the compose line shows it, becomes
  // selectable when the Answer tiles setting is on (app.jsx; on by default on
  // a phone). Only those formulas offer pieces: nothing comes from the result,
  // and what the result adds (∧, a new binder) is typed.
  const entryRef = useRef(null);
  const coarse = isCoarsePointer();
  const pieceSources = (() => {
    if (!chosen || !selected || chosen.orders) return [];
    if (chosen.idiom) return realChildren(selected.node).map((c) => { const m = getMeaning(c); return m ? m.term : null; });
    if (chosen.isPM) return (chosen.sisters || []).map((x) => (x ? x.term : null));
    if (chosen.isPA) return [chosen.result.inner];
    return [chosen.raw || chosen.result.term];
  });
  const pieceModels = React.useMemo(() => {
    if (!answerTiles || !chosen || !selected || !window.LCTiles) return null;
    try {
      const T = window.LCTiles;
      const srcs = pieceSources();
      const map = T.names(srcs.filter(Boolean), E);
      return srcs.map((t) => (t ? T.model(t, E, map) : null));
    } catch (e) { return null; }
  }, [answerTiles, chosen]);
  // S109: an entry is written with the same drawn answer and keys, with no
  // formula to take pieces from
  const writing = selected && selected.mode === 'write' && !chosen && entries ? selected : null;
  const pieces = usePieces({ models: writing ? null : pieceModels, free: !!(writing && answerTiles && window.LCTiles), merges: !!(chosen && chosen.idiom && chosen.rule.key === 'merge'), fieldRef: entryRef, touch: coarse, syntax: set && set.syntax,
    value: writing ? entries.draft(writing.k) : val, onChange: writing ? ((v) => entries.setDraft(writing.k, v)) : setVal });
  const writeFb = writing ? entries.fb(writing.k) : null;
  // S183: on a touch screen the keys under an answer are one panel with a switch
  const letters = React.useMemo(() => { try { return coarse && !isLCSet ? window.LCFormat.answerLetters(set, baseTree) : null; } catch (e) { return null; } }, [set, baseTree, coarse]);
  const answerKeys = (more, idiom) => pieces.panel({ more, letters,
    symbols: (strip) => <SymbolPalette enabledOps={allowed && allowed.ops} idiom={idiom} syntax={set && set.syntax} touch strip={strip} plain={!strip && !!letters} onInsert={(t) => api.current && api.current.insert(t)} /> });
  const formulaAt = (k, ast) => (pieces && pieceModels && pieceModels[k] ? pieces.formula(k) : <Notation ast={ast} />);

  // S119: steps that Show answer filled in, on the stage now
  const answerGiven = !shown && Rd.hasGiven(effectiveMeanings);
  const stuckNode = (layout.nodes.find(({ node }) => stuckHere(node)) || {}).node || null;
  const stuckName = stuckNode ? (stuckNode.label || spanOf(stuckNode, 4, set) || 'this node') : '';
  useEffect(() => {
    if (!stuckNode) return;
    setLive('This does not compose: no rule, type shift or raising this worksheet allows gives ' + stuckName + ' a meaning.' + (answerGiven ? '' : ' The exercise is complete.'));
    if (!answerGiven) study('done', { verdict: 'nocompose', node: studyNode(stuckNode) });
    if (!answerGiven && onComplete) onComplete();
    // eslint-disable-next-line
  }, [stuckNode && stuckNode.id, answerGiven]);
  const rootMeaning = getMeaning(root);
  // A Lambda Calculator tree is done when its root has a meaning, of any type.
  // Any other tree is done at type t, or at the type its answer has (S115): a
  // worksheet asks for phrases too, and those end in ⟨e,t⟩ or e.
  const goalTypes = React.useMemo(() => window.LCFormat.rootTypes(set, problem, allow), [set, problem, allowed]);
  const rootDone = rootMeaning && (isLCSet || goalTypes.indexOf(E.typeToStr(rootMeaning.type)) !== -1);
  const allNodesDone = layout.nodes.every(({ node }) => getMeaning(node) || indexOfChild(node) !== null || isVacuousLeaf(node) || isMarkerLeaf(node));

  /* S80: the "label: formula" split must not swallow a definedness condition.
     An H&K-style target is written  φ : ψ , which the engine parses to
     ∂(φ) ∧ ψ. Splitting at the first colon dropped the presupposition and
     graded against the assertion alone, so a student who derived exactly the
     right term was told the result did not match (hk4-definites, hk5-relatives,
     hk6-quantifiers: eight derivations that could not be completed at all).
     The left half is a formula rather than a label when it parses AND carries a
     bound binder or ∂. Calibrated against all 23 distinct label halves in the
     library, so every real label is untouched: "no > every",
     "every > some (inverse)", "inverse scope (¬ > ∀)", "de re",
     "him = the king, he = Boromir". */
  // S111: read and graded in lcformat.js, as the editor's own check does it
  function parseScopeTarget(str) {
    const t = window.LCFormat.readTarget(set, str);
    return { ...t, label: t.label.replace(/\s*\([^)]*\)\s*$/, '').trim() };
  }

  // W13d/e: returns true (match), false (no match), or the truthy string
  // 'target-error' (the target itself is unusable). 'target-error' counts as
  // matched for progress, but the UI must show a visible warning instead of a
  // green tick.
  function matchesTarget(meaning, targetStr) {
    return meaning ? window.LCFormat.reachesTarget(set, meaning.term, parseScopeTarget(targetStr).term) : false;
  }

  // S10/W15: staged hints
  const hintList = (!LC_ASSESSMENT && Array.isArray(problem.hints) && problem.hints.length) ? problem.hints : null;
  const [hintStage, setHintStage] = useState(0);
  hintStageRef.current = hintStage;
  useEffect(() => { setHintStage(0); }, [problem]);
  // S201, S203: one hint shows at a time, the newest once it is asked for, and folds it to one line
  const [hintAt, setHintAt] = useState(0);
  const [hintOpen, setHintOpen] = useState(true);
  const hintsOut = hintList ? Math.min(hintStage, hintList.length) : 0;
  useEffect(() => { if (hintStage > 0) { setHintAt(hintsOut - 1); setHintOpen(hintStage <= hintsOut); } }, [hintStage]);
  const allDone = allNodesDone && rootDone;
  // S136: what Settings asks of the tree on the screen: its LaTeX, once it is
  // finished, and the whole of it to take a picture of, which on a phone stands
  // in for the node in focus meanwhile
  React.useLayoutEffect(() => {
    if (!stageApi) return;
    stageApi.current = {
      latex: (teacherMode || (allDone && !LC_ASSESSMENT)) && shownSolution[root.id]
        ? () => window.LCFormat.derivationToLaTeX(root, shownSolution, { sentence: problem.gloss || '' }) : null,
      whole: async (run) => {
        const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
        if (focusMode) { setPhoneViewState('whole'); for (let i = 0; i < 20 && !canvasRef.current; i++) await frame(); await frame(); await frame(); }
        try { await run(wrapRef.current); } finally { if (focusMode) setPhoneViewState('focus'); }
      },
    };
  });
  React.useEffect(() => () => { if (stageApi) stageApi.current = null; }, [stageApi]);

  // S113: which reading the derivation on the stage gives. Once it is entered
  // among those found, `store.at` says which it is until it is changed.
  const way = React.useMemo(() => (store && allDone && !shown && !answerGiven ? Rd.wayOf(baseTree, slotTree, effectiveMeanings) : null), [store, allDone, shown, answerGiven, baseTree, slotTree]);
  const verdict = React.useMemo(() => {
    if (!way || !rootMeaning) return null;
    if (store.at !== null) return { kind: 'found', t: store.found[store.at].t, unchecked: !!store.found[store.at].unchecked };
    return Rd.judge(problem, set, store.found, rootMeaning.term, way.route);
  }, [way, rootMeaning, store, problem, set]);
  useEffect(() => {
    if (!verdict || verdict.kind !== 'new') return;
    const found = store.found.concat([Object.assign({ t: verdict.t, route: way.route, tree: slotTree, meanings: effectiveMeanings }, verdict.unchecked ? { unchecked: true } : {})]);
    onSetMeanings(Rd.pack(store.now, found, found.length - 1));
    study('done', { verdict: Rd.count(problem, found) === Rd.total(problem) ? 'readings' : 'reading', x: { found: Rd.count(problem, found), of: Rd.total(problem), route: String(way.route || '') } });
    if (Rd.count(problem, found) === Rd.total(problem) && onComplete) onComplete();
    // eslint-disable-next-line
  }, [verdict]);
  // Back to the tree as it was given, with what was composed before anything
  // was raised or shifted.
  function deriveAgain() {
    onSetMeanings(Rd.pack(Rd.keptOf(baseTree, slotTree, effectiveMeanings), store.found, null));
    if (onLfChange) onLfChange({});
    setSelected(null); setFocusId(null); setQrPick(null);
    setFb(null); setLive('The tree is as it was before raising and shifting. What was composed before that is kept.' + (set.lexAlts ? ' A word with several entries waits for one again.' : ''));
  }
  function showReading(at) {
    setShowing(at); setSelected(null); setChosen(null); setFb(null); setQrPick(null); setFocusId(null);
    setLive(at === null ? 'Back to the derivation in hand.' : '');
  }

  // S197: a phrase raised out of a relative clause or a conjunction, in words
  function islandHere() {
    const x = isIdiom && !problem.crossesIsland ? window.LCFormat.islandCrossedSL(root, set) : null;
    return x && { from: x.from, phrase: x.node.label === 'DP' ? '“' + spanOf(x.node, 6, set) + '”' : x.node.label ? 'the ' + x.node.label : 'a phrase' };
  }
  useEffect(() => {
    if (!allDone || hasReadings) return;
    if (answerGiven) { setSingleFb(null); return; }
    if (!hasSingleTarget) { study('done', { verdict: 'complete' }); onComplete && onComplete(); return; }
    // Single-target: check derivation matches
    let matched = false;
    if (anyTargets) {
      for (const t of problem.targets) {
        const m = matchesTarget(rootMeaning, t);
        if (m === true) { matched = true; break; }
        if (m === 'target-error') matched = 'target-error';
      }
    } else {
      matched = matchesTarget(rootMeaning, problem.targets[0]);
    }
    if (!matched) matched = (problem.equivalents || []).some((t) => matchesTarget(rootMeaning, t) === true);   // S197
    if (matched === 'target-error') {
      setSingleFb({ ok: true, targetError: true });
      study('done', { verdict: 'target' });
      onComplete && onComplete();
    } else if (matched) {
      const met = problem.targets.some((t) => window.LCFormat.meetsTarget(rootMeaning.term, parseScopeTarget(t).term) === true);
      setSingleFb({ ok: true, other: !met });   // S244: equivalent to a target, and another formula
      study('done', { verdict: 'target' });
      onComplete && onComplete();
    } else {
      study('done', { verdict: 'missed', input: printHere(rootMeaning.term) });
      // S137: what the worksheet allows that gives another meaning, or the variable left free
      setSingleFb({ ok: false, msg: window.ComposeFeedback.unmatched(set, rootMeaning.term, problem.targets, allow, [...new Set(layout.nodes.filter(({ node }) => hasEntries(node)).map(({ node }) => window.LCFormat.plainLeaf(node.word).replace(/_/g, ' ')))], islandHere()) });
    }
  }, [allDone, answerGiven]);

  // auto-propagate non-branching nodes (single real child) when enabled
  useEffect(() => {
    if (!allow.autoNN || shown) return;
    const work = Object.assign({}, effectiveMeanings);
    const localGet = (n) => work[n.id] || ((!n.children || !n.children.length) ? getMeaning(n) : null); // a word still without an entry gives nothing
    let again = true, changed = false, guard = 0;
    while (again && guard++ < 50) {
      again = false;
      for (const { node } of layout.nodes) {
        if (!node.children || node.children.length === 0) continue;
        if (work[node.id] || isPA(node)) continue;
        const kids = realChildren(node);
        if (kids.length !== 1) continue;
        const cm = localGet(kids[0]);
        if (cm) { work[node.id] = { term: cm.term, type: cm.type, rule: 'NN', auto: true }; again = true; changed = true; }
      }
    }
    if (changed) putMeanings(work);
  }, [effectiveMeanings, allow.autoNN, layout, solution, entries && entries.written]);

  const allowedShiftsFor = useCallback((type) => {
    if (type == null || shown) return [];
    return D.applicableShifts(type, set).filter((s) => allow.shift && allow.shift[s.key]);
  }, [allow, shown, set]);

  // Type-shifts are offered wherever they are applicable (the node's type
  // matches) AND the shift has been enabled in the exercise's settings — no
  // "last resort" / stuck gating.

  // clear a node's stored meaning and every ancestor's (they depended on it)
  function clearFrom(nodeId, base) {
    const next = Object.assign({}, base);
    let id = parentMap[nodeId];
    while (id) { delete next[id]; id = parentMap[id]; }
    return next;
  }
  function resetNode(node) {
    const next = clearFrom(node.id, effectiveMeanings);
    delete next[node.id]; // clear the node itself
    effectiveSetMeanings(next);
    setSelected(null); setFb(null);
  }

  // Teacher answer key: fill every node with its pre-solved meaning.
  function revealSolution() {
    study('show', {});
    const steps = new Set(layout.nodes.filter(({ node }) => node.children && node.children.length).map(({ node }) => node.id));
    // S195: where the rules alone do not reach the root, with the type shifts the worksheet has
    const open1 = (problem.targets || []).filter((t, i) => !(store && store.found.some((f) => f.t === i))).map((t) => window.LCFormat.readTarget(set, t).term).filter(Boolean);
    const withShifts = !shownSolution[root.id] && !failSet.size ? window.LCFormat.solveShifted(root, set, allow, open1) : null;
    effectiveSetMeanings(Rd.give(withShifts || shownSolution, (id) => steps.has(id)));
    setSelected(null); setFb(null);
    setSingleFb(null);
  }
  // The derivation from the beginning; the readings found stay until all are.
  function startAgain() {
    study('reset', {});
    setSingleFb(null); setShowing(null);
    if (store && store.found.length && !allFound) { onSetMeanings(Rd.pack({}, store.found, null)); if (onLfChange) onLfChange({}); }
    else if (onResetExercise) onResetExercise(); else onSetMeanings({});
    setSelected(null); setFb(null); setFocusId(null);
  }

  function resetByHand() {
    const had = Object.keys(meanings || {}).length > 0 || slotHistory.length > 0;
    startAgain();
    setBeforeReset(had ? { meanings, lf: lf || {} } : null);
  }
  function undoReset() {
    onSetMeanings(beforeReset.meanings); if (onLfChange) onLfChange(beforeReset.lf);
    setBeforeReset(null); setSelected(null); setFb(null); setFocusId(null);
    setLive('Your work on this derivation is back.');
  }

  // ---- Quantifier Raising: apply / undo, preserving prior compositions ----
  // After QR the tree is restructured but most node ids survive (the moved DP
  // and the clause it lands in keep their ids). Finished sub-derivations stay,
  // the raised phrase's own among them. A node over the new trace is composed
  // again (S113): its meaning was worked out with the phrase in place, and
  // Predicate Abstraction over it would bind nothing.
  function applyQRTree(newTree, what) {
    study('raise', { verdict: 'ok', x: what || {} });
    const keptMeanings = Rd.afterRaise(root, newTree, effectiveMeanings);
    // snapshot the pre-QR state for this reading so the raise can be undone
    const snapshot = { tree: slotTree, meanings: effectiveMeanings };
    writeSlot(newTree, [...slotHistory, snapshot]);
    effectiveSetMeanings(keptMeanings);
    setSelected(null); setFb(null);
  }
  function undoQR() {
    if (!slotHistory.length) return;
    study('raise', { verdict: 'undone' });
    const prev = slotHistory[slotHistory.length - 1];
    writeSlot(prev.tree || null, slotHistory.slice(0, -1));
    effectiveSetMeanings(prev.meanings || {});
    setSelected(null); setFb(null); setQrPick(null);
    setLive('Raise undone. The tree and the compositions you had before the raise are restored.');
  }

  // ---- pan: click-and-drag the empty canvas to scroll the tree -----------
  const [panning, setPanning] = useState(false);
  function onCanvasPointerDown(e) {
    if (qrDrag) return;               // QR drag owns the pointer
    if (e.button !== 0) return;       // left button only
    // don't hijack clicks that land on a node, handle, or button
    if (e.target.closest && (e.target.closest('.node-box') || e.target.closest('button'))) return;
    const canvas = canvasRef.current; if (!canvas) return;
    const start = { x: e.clientX, y: e.clientY, sl: canvas.scrollLeft, st: canvas.scrollTop, moved: false };
    setPanning(true);
    const onMove = (ev) => {
      const dx = ev.clientX - start.x, dy = ev.clientY - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) start.moved = true;
      canvas.scrollLeft = start.sl - dx;
      canvas.scrollTop = start.st - dy;
    };
    const onUp = () => {
      setPanning(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  // ---- zoom: pinch (ctrl/⌘ + wheel), plain wheel, and the +/- buttons -----
  const clampZoom = (z) => Math.max(0.15, Math.min(2.2, z));
  function zoomAt(clientX, clientY, factor) {
    const canvas = canvasRef.current; if (!canvas) return;
    const cr = canvas.getBoundingClientRect();
    const ox = clientX - cr.left, oy = clientY - cr.top;
    setZoom((old) => {
      const nz = clampZoom(old * factor);
      const ratio = nz / old;
      if (ratio !== 1) requestAnimationFrame(() => {
        canvas.scrollLeft = (canvas.scrollLeft + ox) * ratio - ox;
        canvas.scrollTop = (canvas.scrollTop + oy) * ratio - oy;
      });
      return nz;
    });
  }
  function zoomButton(dir) {
    const canvas = canvasRef.current;
    const cr = canvas ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
    zoomAt(cr.left + cr.width / 2, cr.top + cr.height / 2, dir > 0 ? 1.2 : 1 / 1.2);
  }
  // Attach a non-passive wheel listener so preventDefault works (React's
  // synthetic wheel handler is passive and would warn / no-op on preventDefault).
  // S105: a scroll (two fingers on a trackpad, the wheel of a mouse) moves the
  // tree, as in a map; a pinch, which the browser sends as a wheel event with
  // Ctrl held, or ⌘/Ctrl and the wheel, zooms. The Settings switch "Mouse
  // wheel zooms the tree" brings back the wheel zooming.
  const wheelZoomRef = useRef(!!wheelZoom);
  wheelZoomRef.current = !!wheelZoom;
  useEffect(() => {
    const el = canvasRef.current; if (!el) return;
    const onWheel = (e) => {
      if (!(e.ctrlKey || e.metaKey || wheelZoomRef.current)) return; // the canvas scrolls
      e.preventDefault();
      // A trackpad pinch arrives as ctrl+wheel with small deltas; a mouse
      // wheel's notch is about 100. Each is capped, so one notch zooms by
      // about a fifth whichever way it comes.
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
      const factor = e.ctrlKey ? Math.pow(0.99, Math.max(-20, Math.min(20, dy)))
        : Math.pow(0.9975, Math.max(-80, Math.min(80, dy)));
      zoomAt(e.clientX, e.clientY, factor);
    };
    // Safari sends a trackpad pinch as gesture events
    let lastScale = 1;
    const onGestureStart = (e) => { e.preventDefault(); lastScale = 1; };
    const onGestureChange = (e) => {
      e.preventDefault();
      const f = e.scale / (lastScale || 1); lastScale = e.scale;
      if (isFinite(f) && f > 0) zoomAt(e.clientX, e.clientY, f);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', onGestureStart, { passive: false });
    el.addEventListener('gesturechange', onGestureChange, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
    };
  }, [focusMode]); // S92: the canvas is not mounted in the focus view

  // ---- fit-to-view ---------------------------------------------------------
  // S105: a new exercise opens fitted to the stage, but never below READ_ZOOM,
  // where the words under the nodes stay readable; a bigger tree scrolls, and
  // the stage brings the first node ready to compose into view. The zoom
  // level button shows the whole tree, however small that makes it.
  const READ_ZOOM = 0.8;
  // S107: a small tree grows to fill a large stage, up to this
  const GROW_ZOOM = 1.25;
  // the zoom the whole tree was last shown at, while it is still shown so: the
  // percentage button then goes back to the reading size
  const [wholeZ, setWholeZ] = useState(null);
  const layoutNow = useRef(layout); layoutNow.current = layout;
  const fitTree = React.useCallback((opts) => {
    const whole = !!(opts && opts.whole);
    const canvas = canvasRef.current; if (!canvas) return;
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    const lw = layoutNow.current.width, lh = layoutNow.current.height;
    if (!cw || !ch || !lw || !lh) return;
    const pad = 48; // breathing room around the tree
    const fz = Math.min((cw - pad) / lw, (ch - pad) / lh);
    const z = Math.max(whole ? 0.15 : READ_ZOOM, Math.min(GROW_ZOOM, fz));
    setZoom(z);
    setWholeZ(whole ? z : null);
    requestAnimationFrame(() => {
      canvas.scrollLeft = Math.max(0, (lw * z - cw) / 2);
      canvas.scrollTop = 0;
      if (!whole && z > fz + 0.001) requestAnimationFrame(() => revealReady(true));
    });
  }, []);
  // Re-fit whenever the exercise or its tree changes. S178: and not when a step
  // makes a row taller (`unforeseen`): the student is at work there, and the
  // zoom and the place on the stage are theirs.
  React.useLayoutEffect(() => {
    const id = requestAnimationFrame(() => fitTree());
    return () => cancelAnimationFrame(id);
  }, [problem.id, fitTree, focusMode, solution, density, fontsReady]);

  // ---- S105: the stage follows the work -----------------------------------
  // A node chosen, and the node that comes up next, are brought into view with
  // their daughters, clear of the canvas's edges and of the dock below it.
  function revealNodes(ids, instant) {
    const canvas = canvasRef.current; if (!canvas || !ids || !ids.length) return;
    const cr = canvas.getBoundingClientRect();
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const id of ids) {
      const el = canvas.querySelector('.tree-wrap [data-nodeid="' + id + '"]');
      const box = el && (el.closest('.tree-node') || el);
      if (!box) continue;
      const rr = box.getBoundingClientRect();
      l = Math.min(l, rr.left); t = Math.min(t, rr.top); r = Math.max(r, rr.right); b = Math.max(b, rr.bottom);
    }
    if (l === Infinity) return;
    const m = 32;
    const vl = cr.left + m, vt = cr.top + m, vr = cr.right - m, vb = cr.bottom - m;
    let dx = 0, dy = 0;
    if (r - l > vr - vl) dx = (l + r) / 2 - (vl + vr) / 2;
    else if (l < vl) dx = l - vl; else if (r > vr) dx = r - vr;
    if (b - t > vb - vt) dy = t - vt;
    else if (t < vt) dy = t - vt; else if (b > vb) dy = b - vb;
    // keep the nodes clear of the zoom controls in the stage's corner
    const zc = canvas.parentNode && canvas.parentNode.querySelector(':scope > .zoom-controls');
    const zr = zc && zc.getBoundingClientRect();
    if (zr && zr.width && l - dx < zr.right + 8 && r - dx > zr.left - 8 && t - dy < zr.bottom + 8) {
      const down = t - (zr.bottom + 8); // dy that puts the top under the controls
      const left = r - (zr.left - 8); // dx that puts the right edge before them
      if (b - down <= vb) dy = Math.min(dy, down);
      else if (l - left >= vl) dx = Math.max(dx, left);
    }
    if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
    const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    canvas.scrollBy({ left: dx, top: dy, behavior: instant || reduce ? 'auto' : 'smooth' });
  }
  const withDaughters = (node) => [node.id].concat((node.children || []).map((c) => c.id));
  function revealReady(instant) {
    const ready = layout.nodes.find(({ node }) => isAvailable(node));
    if (ready) revealNodes(withDaughters(ready.node), instant);
  }
  // a node chosen: it and its daughters, once the dock has taken its height
  const lastSelRef = useRef(null);
  useEffect(() => {
    if (!selected || focusMode) return;
    lastSelRef.current = selected.node.id;
    const ids = withDaughters(selected.node);
    let id2 = 0;
    const id1 = requestAnimationFrame(() => { id2 = requestAnimationFrame(() => revealNodes(ids)); });
    return () => { cancelAnimationFrame(id1); cancelAnimationFrame(id2); };
  }, [selected && selected.node.id, focusMode]);
  // the node that comes up next: the mother of the node just composed when it
  // is ready, else the ready node nearest to it, so the stage moves no further
  // than the work does (and not at all when that node is already in view)
  const readyKey = layout.nodes.filter(({ node }) => isAvailable(node)).map(({ node }) => node.id).join(',');
  const readyKeyRef = useRef(readyKey);
  useEffect(() => {
    const before = readyKeyRef.current;
    readyKeyRef.current = readyKey;
    if (before === readyKey || selected || focusMode || !readyKey) return;
    const ready = readyKey.split(',');
    const mother = lastSelRef.current && parentMap[lastSelRef.current];
    let next = null;
    if (mother && ready.indexOf(mother) !== -1) next = layout.nodes.find(({ node }) => node.id === mother);
    if (!next) {
      const from = lastSelRef.current && layout.nodes.find(({ node }) => node.id === lastSelRef.current);
      const cands = layout.nodes.filter(({ node }) => ready.indexOf(node.id) !== -1);
      next = from ? cands.reduce((a, c) => (Math.hypot(c.px - from.px, c.py - from.py) < Math.hypot(a.px - from.px, a.py - from.py) ? c : a), cands[0]) : cands[0];
    }
    if (!next) return;
    let id2 = 0;
    const id1 = requestAnimationFrame(() => { id2 = requestAnimationFrame(() => revealNodes(withDaughters(next.node))); });
    return () => { cancelAnimationFrame(id1); cancelAnimationFrame(id2); };
  }, [readyKey]);

  // S109: write the entry of a word, in the dock; the Lexicon tab shows its
  // row. `from` is 'panel' when the row itself was entered, and then the
  // keyboard focus stays there.
  function openWriter(node, from) {
    const entry = writeEntryOf(node);
    if (!entry) return;
    const k = window.LCFormat.entryKey(entry);
    entries.open(k);
    if (from !== 'panel') entries.pointAt(k);
    setSelected({ node, mode: 'write', entry, k, from });
    setChosen(null); setVal(''); setFb(null); setRejected({}); setQrPick(null);
  }
  const requestRef = useRef(entries ? entries.request.n : 0);
  useEffect(() => {
    if (!entries || entries.request.n === requestRef.current) return;
    requestRef.current = entries.request.n;
    const k = entries.request.key;
    if (selected && selected.mode === 'write' && selected.k === k) return;
    const hit = layout.nodes.find(({ node }) => { const e = writeEntryOf(node); return e && window.LCFormat.entryKey(e) === k; });
    if (hit) openWriter(hit.node, entries.request.toDock ? undefined : 'panel');
  }, [entries && entries.request.n]);
  // accepted, from the dock or from the row: back to the tree
  const acceptedRef = useRef(entries ? entries.accepted.n : 0);
  useEffect(() => {
    if (!entries || entries.accepted.n === acceptedRef.current) return;
    acceptedRef.current = entries.accepted.n;
    if (!(selected && selected.mode === 'write' && selected.k === entries.accepted.key)) return;
    lastPickedRef.current = selected.node.id;
    const word = String(selected.node.word).replace(/_/g, ' ');
    setSelected(null);
    setFb({ kind: 'good', msg: 'Entry accepted. ⟨' + word + '⟩ has this meaning throughout the worksheet.' });
  }, [entries && entries.accepted.n]);
  // feedback or a hint makes the dock taller: keep the word in view above it
  const writeTall = writing ? (writeFb ? writeFb.msg : '') + '|' + entries.hint(writing.k) : '';
  useEffect(() => {
    if (!writing || focusMode) return;
    let id2 = 0;
    const id1 = requestAnimationFrame(() => { id2 = requestAnimationFrame(() => revealNodes([writing.node.id])); });
    return () => { cancelAnimationFrame(id1); cancelAnimationFrame(id2); };
  }, [writeTall]);
  function closeWriter() {
    if (selected && selected.mode === 'write') entries.close(selected.k);
    setSelected(null); setFb(null);
  }

  // S187: one of the entries of a word, for the first time or in place of another
  const hasEntries = (node) => (!node.children || !node.children.length) && !!(solution[node.id] && solution[node.id].alts);
  function chooseEntry(node) {
    const m = getMeaning(node);
    setSelected({ node, mode: 'lex', alts: solution[node.id].alts, now: m ? (m.shifted && m.baseMeaning ? m.baseMeaning : m).alt : undefined });
    setChosen(null); setVal(''); setFb(null); setRejected({});
  }
  function pickNode(node) {
    setLive(''); lastRefusalRef.current = '';
    const leaf = !node.children || node.children.length === 0;
    const m = getMeaning(node);
    const pa = isPA(node);
    if (leaf && writeEntryOf(node) && !m) { openWriter(node); return; }
    // a node that already has a meaning
    if (m) {
      const shifts = allowedShiftsFor(m.type);
      const canShift = shifts.length > 0;
      if ((canShift || m.shifted) && !shown) {
        setSelected({ node, mode: 'shift', m, shifts: canShift ? shifts : [] });
      } else {
        setSelected({ node, mode: 'view', m });
      }
      setChosen(null); setVal(''); setFb(null); setRejected({});
      return;
    }
    if (leaf && needsEntry(node)) { chooseEntry(node); return; }
    if (leaf || !isAvailable(node)) return;
    setSelected({ node, mode: 'compose' });
    setChosen(null); setVal(''); setFb(null); setRejected({});
  }
  // S142: the card on the red X: the types that do not fit, and what each rule says
  function stuckCard(node) {
    const types = realChildren(node).map(getMeaning).filter((k) => k && k.type !== undefined && k.type !== null).map((k) => E.typeToStr(k.type));
    let why = '';
    try { why = rulesFor(node).filter((r) => r && r.ok === false && typeof r.reason === 'string' && (r.key !== 'nn' || types.length < 2)).map((r) => r.name + ': ' + r.reason).join(' '); } catch (e) { why = ''; }
    // what was tried on the way is named only where the worksheet has it
    const shifts = !!allow.shift && Object.keys(allow.shift).some((k) => allow.shift[k]);
    const tried = allow.qr && shifts ? ', with or without a type shift or a raise' : allow.qr ? ', with or without a raise' : shifts ? ', with or without a type shift' : '';
    return JSON.stringify({ k: 'Type mismatch', t: 'This does not compose',
      s: (types.length === 2 ? 'The daughters have the types ' + types[0] + ' and ' + types[1] + '. ' : '') + 'No rule this worksheet allows gives the node a meaning' + tried + '.', d: why });
  }
  function rulesFor(node) {
    if (isIdiom) {
      // S86: the book's rules, each with its translation or the reason the
      // Wellformedness Filter refuses it. Non-branching Node only where a node
      // has one daughter: the book's trees branch everywhere.
      const kidsN = realChildren(node).length + (node.children || []).filter(isMarkerLeaf).length;
      return window.LCFormat.candidateRulesFor(set, node, getMeaning)
        .filter((r) => allow[r.key] !== false && (r.key !== 'nn' || kidsN === 1));
    }
    const pa = isPA(node);
    // A PA/index node is syntactically branching (index + clause); only
    // Predicate Abstraction may resolve it — never Non-branching Node.
    const kids = realChildren(node).map(getMeaning);
    const all = pa ? [] : D.candidateRules(kids);
    // S91: Function Composition, on a Lambda Calculator worksheet that asks for it
    if (!pa && allow.fc && D.candidateFC) all.push(D.candidateFC(kids));
    // S148: Extensionalizing Function Application, where the worksheet asks for it
    if (!pa && allow.efa && D.candidateEFA) all.push(D.candidateEFA(kids));
    const rules = all.filter((r) => allow[r.key] !== false);
    if (pa && allow.pa !== false) {
      const child = getMeaning(pa.child);
      if (child) {
        const from = idxTypes[pa.idx] || 'e', v = indexVar(pa.idx);
        const rawTerm = E.Lam(v, child.term);
        const paTerm = E.normalize(rawTerm);
        const paType = { from, to: child.type };
        // S154: the rule in the one wording, and then what it comes to at this node
        rules.unshift({ key: 'pa', abbr: 'PA', name: window.LCFormat.RULE_SAYS.pa.name, ok: true,
          isPA: true, paData: pa, result: { term: paTerm, type: paType, raw: rawTerm, inner: child.term },
          desc: window.LCFormat.ruleLine('pa') + ' Here the variable is ' + traceName(v) + ', and the node has type ' + E.typeToStr(paType) + '.' });
      }
    }
    return rules;
  }
  // S165: both potential translations of Merge, for the student to strike out what the filter discards
  function checkFilter() {
    const { orders, struck, rule } = chosen;
    const bad = orders.findIndex((o, i) => o.ok === !!struck[i]);
    study('rule', { node: studyNode(selected.node), rule: 'filter', verdict: bad === -1 ? 'ok' : 'refused', why: bad === -1 ? '' : String(orders[bad].why || ''), x: { struck: struck.map((k) => (k ? '1' : '0')).join('') } });
    if (bad !== -1) { setFb({ kind: 'bad', msg: (struck[bad] ? 'One you struck out stays. ' : 'One you kept is discarded. ') + orders[bad].why }); return; }
    setChosen(null); setFb(null);
    pickRule(rule, true);
  }
  function pickRule(entry, filtered) {
    const node = selected.node;
    if (asksFilter && !filtered && entry.key === 'merge' && entry.orders) {
      setLive('');
      setChosen({ rule: entry, orders: entry.orders, struck: entry.orders.map(() => false) });
      setFb(null);
      requestAnimationFrame(() => { const el = dockRef.current && dockRef.current.querySelector('.wf-order'); if (el) el.focus(); });
      return;
    }
    study('rule', { node: studyNode(node), rule: entry.key, verdict: entry.ok ? 'ok' : 'refused', why: entry.ok ? '' : (typeof entry.reason === 'string' ? entry.reason : '') });
    if (!entry.ok) {
      const nextRej = { ...rejected, [entry.key]: entry.reason };
      setRejected(nextRej);
      setFb(null);
      // S117 (SC 4.1.3): the reason is on the card, and is said as well
      lastRefusalRef.current = entry.name + ' does not apply. ' + (typeof entry.reason === 'string' ? entry.reason : '');
      setLive(lastRefusalRef.current);
      // S86: the book gives some structures no translation. Such a derivation
      // has no target, and it is done once every rule at the node where the
      // translation stops has been tried and refused.
      if (isIdiom && !(problem.targets && problem.targets.length)) {
        const rs = rulesFor(node);
        if (rs.length && rs.every((r) => !r.ok && nextRej[r.key])) {
          setFb({ kind: 'good', msg: 'Every rule is refused at ⟨' + (node.label || '•') + '⟩, so this structure has no translation.' });
          study('done', { verdict: 'notranslation', node: studyNode(node) });
          onComplete && onComplete();
        }
      }
      return;
    }
    setLive('');          // a refusal said before gives way to what this rule brings
    if (isIdiom) {
      // S86: a step that writes the daughters' translations side by side
      // resolves on choosing the rule, unless the exercise has it written out (S168); a step that puts an index into the
      // translation (IndexedDaughter, RelPro, EvExist, the Merge that gives a
      // quantifier its scope) is written out by the student.
      if (allow.autoCompose || !writesOut(entry) || (filtered && !entry.typed)) {   // what is left after the filter is the translation
        resolveNode(node.id, { term: entry.result.term, type: entry.result.type, rule: entry.abbr });
        setSelected(null); setChosen(null); setRejected({});
        setFb({ kind: 'good', msg: entry.name + (allow.autoCompose ? ' auto-applied.' : ' applied.') });
        return;
      }
      setChosen({ rule: entry, result: entry.result, raw: null, idiom: true });
      setVal(''); setFb(null);
      requestAnimationFrame(() => api.current && api.current.focus());
      return;
    }
    if (entry.key === 'pa') {
      if (allow.autoCompose) {
        resolveNode(node.id, { term: E.prettifyVars(entry.result.term), type: entry.result.type, rule: 'PA' });
        setSelected(null); setFb({ kind: 'good', msg: 'Predicate Abstraction auto-applied.' });
        return;
      }
      setChosen({ rule: entry, isPA: true, idx: entry.paData.idx, result: entry.result });
      setVal(''); setFb(null);
      requestAnimationFrame(() => api.current && api.current.focus());
      return;
    }
    const result = entry.result;
    const isPM = entry.key === 'pm';
    // auto-compose mode OR trivially-normal FA/NN: resolve immediately without prompting
    if (allow.autoCompose || (!isPM && E.isNormal(result.term) && (!entry.raw || E.alphaEqual(result.term, entry.raw)))) {
      resolveNode(node.id, { term: E.prettifyVars(result.term), type: result.type, rule: entry.abbr });
      setSelected(null); setChosen(null); setRejected({});
      setFb({ kind: 'good', msg: entry.name + (allow.autoCompose ? ' auto-applied.' : ' applied, with nothing to β-reduce.') });
      return;
    }
    const sisters = isPM ? realChildren(node).map(getMeaning) : null;
    setChosen({ rule: entry, result, raw: entry.raw, isPM, sisters }); setVal(''); setFb(null);
    requestAnimationFrame(() => api.current && api.current.focus());
  }
  function applyShift(op) {
    const node = selected.node;
    const base = getMeaning(node);
    const res = D.applyShift(op, base.term, base.type, set && set.constEnv || {});
    study('shift', { node: studyNode(node), rule: op.key, verdict: 'ok', x: { from: E.typeToStr(base.type), to: E.typeToStr(res.type) } });
    const baseMeaning = base.shifted ? base.baseMeaning : base;
    const prevChain = base.shifted ? (base.shiftChain || [{ term: base.term, type: base.type, rule: base.rule, op: base.op }]) : [];
    const step = { term: res.term, type: res.type, rule: op.name, op: op.key };
    const shiftChain = [...prevChain, step];
    const m = { term: res.term, type: res.type, rule: op.name, shifted: true, op: op.key,
      baseMeaning, fromType: base.type, shiftChain };
    effectiveSetMeanings(Object.assign(clearFrom(node.id, effectiveMeanings), { [node.id]: m }));
    setSelected(null); setChosen(null);
    setFb({ kind: 'good', msg: op.name + ' applied. This node’s meaning is type-shifted.' });
  }
  function revertShift() {
    const node = selected.node;
    const base = getMeaning(node);
    study('shift', { node: studyNode(node), rule: String((base && base.op) || ''), verdict: 'undone' });
    const next = clearFrom(node.id, effectiveMeanings);
    const chain = base && base.shiftChain ? base.shiftChain : [];
    if (chain.length > 1) {
      // pop the last shift, restoring the previous step in the chain
      const newChain = chain.slice(0, -1);
      const prev = newChain[newChain.length - 1];
      next[node.id] = { term: prev.term, type: prev.type, rule: prev.rule, shifted: true, op: prev.op,
        baseMeaning: base.baseMeaning, fromType: base.baseMeaning ? base.baseMeaning.type : prev.type, shiftChain: newChain };
    } else if (base && base.baseMeaning && !(!node.children || node.children.length === 0)) {
      next[node.id] = base.baseMeaning;
    } else {
      delete next[node.id];
    }
    effectiveSetMeanings(next);
    setSelected(null); setFb(null);
  }
  // The variable a quantifier binds: [Q u: φ] or [Q u: φ](ψ) → u.
  function slQuantVar(t) {
    if (E.slIsQuantified(t)) return t.fn.arg.v;
    if (E.slIsPrefix(t)) return t.arg.v;
    return null;
  }
  function checkIdiom() {
    const node = selected.node;
    const target = chosen.result;
    const parsed = E.tryParse(val, set.notation);
    const said = (verdict) => study('answer', { node: studyNode(node), rule: chosen.rule.abbr, input: val, want: printHere(target.term), verdict });
    if (!parsed.ok) {
      said('unreadable');
      setFb({ kind: 'bad', msg: window.ComposeFeedback.unreadable(set, val) + ' A quantifier is written [∃x: …], and ⊓ can be typed as ^.' });
      return;
    }
    // S197: a formula equivalent to the rule's is told so, and is not the step
    if (!window.LCFormat.sameSL(parsed.ast, target.term) && (E.equivACη(parsed.ast, target.term) || E.equivByLogic(parsed.ast, target.term))) {
      said('equivalent');
      setFb({ kind: 'bad', msg: 'That formula is equivalent to the one ' + chosen.rule.name + ' gives here, and it is written another way. ' + chosen.rule.desc });
      return;
    }
    if (!E.equivACη(parsed.ast, target.term)) {
      said('other');
      const parts = realChildren(node).filter((c) => !isMarkerLeaf(c)).map(getMeaning).filter(Boolean);
      const why = !chosen.rule.typed && parts.length === 2 ? window.LCFormat.slWhyNot(parsed.ast, chosen.rule, parts, set) : null;   // S168
      setFb({ kind: 'bad', msg: why || 'Not the translation ' + chosen.rule.name + ' gives here. ' + chosen.rule.desc });
      return;
    }
    const want = slQuantVar(target.term), got = slQuantVar(parsed.ast);
    if (want && got !== want) said('variable'); else said('ok');
    if (want && got !== want) {
      setFb({ kind: 'bad', msg: 'Right formula, wrong variable: the quantifier binds the index ' + want + ', so write [… ' + want + ': …].' });
      return;
    }
    // The rule's own translation is stored, so later steps read the book's form.
    resolveNode(node.id, { term: target.term, type: target.type, rule: chosen.rule.abbr });
    setSelected(null); setChosen(null); setVal('');
    setFb({ kind: 'good', msg: 'The node is translated by ' + chosen.rule.name + '.' });
  }
  function check() {
    setLive('');
    if (!chosen) return;
    if (chosen.idiom) { checkIdiom(); return; }
    const node = selected.node;
    const target = chosen.result;
    // S120: why an answer cannot be read, and what is wrong with one that can
    const Fbk = window.ComposeFeedback, src = isLCSet ? val : Fbk.tidy(val, target.term);
    const parsed = parseHere(src);
    const step = chosen.isPA ? 'PA' : chosen.isPM ? 'PM' : chosen.rule.abbr;
    const said = (verdict, x) => study('answer', { node: studyNode(node), rule: step, input: val, want: printHere(target.term), verdict, x });
    if (!parsed.ok) { said('unreadable'); setFb({ kind: 'bad', msg: Fbk.unreadable(set, src) }); return; }
    const judged = window.LCFormat.judgeAnswer(parsed.ast, target.term);
    said(judged, { normal: E.isNormal(parsed.ast) });
    if (judged === 'ok') {
      // Preserve the student's own variable choices / bare-predicate form
      // S155: and a presupposition stays one, so that the next steps go on as they should
      const resolved = { term: E.hasDef(target.term) ? E.presupposed(parsed.ast) : parsed.ast, type: target.type, rule: chosen.rule.abbr };
      resolveNode(node.id, resolved);
      setSelected(null); setChosen(null); setVal('');
      setFb({ kind: 'good', msg: 'Correct. Node resolved by ' + chosen.rule.name + '.' });
      return;
    }
    if (judged === 'reduce') {
      setFb({ kind: 'bad', msg: 'The meaning is right, but a function is still applied to its argument. Put the argument in for the variable (β-reduction) and write the result.' });
      return;
    }
    if (judged === 'equivalent') {
      // S244: the step is the reduction, so another formula is sent back, and told what it is
      setFb({ kind: 'bad', msg: Fbk.equivalent(step, chosen.isPA ? traceName(indexVar(chosen.idx)) : '') });
      return;
    }
    const found = LC_ASSESSMENT ? null : Fbk.diagnose(set, parsed.ast, target.term, {
      rule: chosen.isPA ? 'PA' : chosen.isPM ? 'PM' : chosen.rule.abbr, raw: chosen.raw, type: target.type, traces: idxTypes,
      sisters: chosen.isPM ? chosen.sisters.map((x) => x.term) : null, inner: chosen.isPA ? chosen.result.inner : null, v: chosen.isPA ? indexVar(chosen.idx) : null });
    if (found) {
      setFb({ kind: 'bad', msg: found.msg });
    } else if (chosen.isPA) {
      setFb({ kind: 'bad', msg: 'Not quite. Form λ' + traceName(indexVar(chosen.idx)) + '.[inner meaning], abstracting over the trace variable ' + traceName(indexVar(chosen.idx)) + '.' });
    } else if (!E.isNormal(parsed.ast)) {
      setFb({ kind: 'bad', msg: 'This is not yet the formula the step gives, and a function is still applied to its argument. Check which variable the argument replaces, and reduce it fully.' });
    } else if (chosen.isPM) {
      setFb({ kind: 'bad', msg: 'Not quite. Predicate Modification gives λx.[ A(x) ∧ B(x) ]: conjoin the two sisters under one variable.' });
    } else {
      // S237: a refused formula may be logically equivalent, so nothing is said of that
      setFb({ kind: 'bad', msg: 'This is not yet the formula the step gives. Check which variable each argument replaces.' });
    }
  }
  // S115: a refusal is brought into the dock's view, which on a phone (and more
  // so with its keyboard up) may be shorter than what it holds.
  useEffect(() => {
    const el = answerSaysRef.current;
    if (el && fb && chosen) el.scrollIntoView({ block: 'nearest' });
  }, [fb, chosen]);
  function reveal() {
    setVal(printHere(E.normalize(chosen.result.term)));
    requestAnimationFrame(() => api.current && api.current.focus());
  }

  /* S81 (SC 4.1.3): what the live regions say. The dock renders its feedback
     in several places and some of it is JSX carrying a TypeBadge, so the
     announcement is computed as plain text from the same conditions rather
     than scraped from the rendered nodes. A refusal is urgent and goes to
     role="alert"; everything else is polite and goes to role="status". */
  const shownHow = shown ? Rd.wayOf(baseTree, shown.tree, shown.meanings).how : '';
  const verdictSays = verdict && readingVerdict(problem, set, store.found, verdict, way, baseTree);
  // S115: the type the answer has, and what can still bring the root to it
  const goalType = E.parseType(goalTypes[goalTypes.length - 1]);
  const rootShifts = allNodesDone && !rootDone && rootMeaning ? allowedShiftsFor(rootMeaning.type) : [];
  const rootNext = !rootShifts.length ? 'Look at the steps below it: one of them can be done another way.'
    : 'Apply a type shift to it' + (rootShifts.some((s) => /^ec/.test(s.key)) ? ', such as Existential Closure (EC).' : rootShifts.some((s) => s.key === 'qc') ? ', such as Quantifier Closure.' : '.');
  const announce = React.useMemo(() => {
    const txt = (m, fallback) => (typeof m === 'string' ? m : fallback);
    if (live) return { kind: 'info', text: live };
    if (writeFb) return { kind: 'bad', text: 'Not accepted. ' + writeFb.msg };
    if (fb) {
      const lead = fb.kind === 'good' ? (/^Correct\b/.test(txt(fb.msg, '')) ? '' : 'Correct. ') : fb.kind === 'bad' ? 'Not accepted. ' : '';
      return { kind: fb.kind, text: lead + txt(fb.msg, '') };
    }
    if (shown) return { kind: 'info', text: 'Looking at a reading you found: ' + Rd.nameOf(problem, set, shown.t) + '. ' + shownHow + '.' };
    if (verdict) return { kind: verdictSays.tone === 'good' ? 'good' : verdictSays.tone === 'bad' ? 'bad' : 'info', text: verdictSays.title + ' ' + verdictSays.text };
    if (allDone && answerGiven) return { kind: 'info', text: 'This is the worked answer. It does not count as solving the exercise. Start again to work it out.' };
    if (allDone && hasSingleTarget && singleFb) {
      if (singleFb.ok && singleFb.targetError) {
        return { kind: 'info', text: 'Derivation complete, but the target could not be checked. Tell your instructor.' };
      }
      if (singleFb.ok) return { kind: 'good', text: singleFb.other ? FINISHED_OTHER : FINISHED };
      return { kind: 'bad', text: txt(singleFb.msg, 'The derivation does not match the target.') };
    }
    if (allDone) return { kind: 'good', text: 'Derivation complete. The root meaning is computed.' };
    if (allNodesDone && !rootDone && rootMeaning) {
      let ty = '';
      try { ty = window.LCSpeech ? window.LCSpeech.typeToSpeech(rootMeaning.type) : E.typeToStr(rootMeaning.type); } catch (e) { ty = ''; }
      return { kind: 'info', text: isIdiom
        ? 'All nodes are translated, but the sentence is not a formula. A node lower down took a rule that leaves a quantifier with no scope; reset and choose again.'
        : 'All nodes are resolved, but the root is type ' + ty + ', and the answer is type ' + (window.LCSpeech ? window.LCSpeech.typeToSpeech(goalType) : E.typeToStr(goalType)) + '. ' + rootNext };
    }
    return { kind: '', text: '' };
  }, [live, fb, writeFb, allDone, answerGiven, allNodesDone, rootDone, rootMeaning, verdict, shown,
      hasSingleTarget, singleFb, problem]);

  const availCount = layout.nodes.filter(({ node }) => isAvailable(node)).length;
  const toWriteCount = new Set(layout.nodes.filter(({ node }) => !getMeaning(node) && writeEntryOf(node)).map(({ node }) => window.LCFormat.entryKey(writeEntryOf(node)))).size;
  const sentence = problem.gloss || treeGloss(root);
  const allFound = !!store && Rd.count(problem, store.found) === Rd.total(problem);

  return (
    <div ref={stageRef} className={'stage' + (phone ? ' phone-stage' : '') + (focusMode ? ' focus-mode' : '') + (stuckNode ? ' stage-no-compose' : '')}>
      <div className="prob-head">
        <div className={'prob-eyebrow' + (mismatchNote ? ' eb-mismatch' : '')}>
          <span>{mismatchNote ? 'Type mismatch' : 'Derivation'}</span>
        </div>
        <div className={'prob-head-row' + (focusMode && shortScreen ? ' ph-folded' : '')}>
          <ExerciseLine nav={exNav} long={String(sentence || '').length > 34}><ProbTitle>{sentence ? sentence : <span className="q">Compute the meaning</span>}</ProbTitle></ExerciseLine>
          {(() => {
            const headActions = (<>
          {problem.targets && problem.targets.length >= 1 && !LC_ASSESSMENT && (teacherMode || !(hasReadings && problem.targetsShown === 'count')) && (
            <button className={'btn-ghost tc-toggle'+(showTC?' on':'')} title={showTC ? 'Hide target truth conditions' : 'Show target truth conditions'} onClick={() => setShowTC(v => !v)}>
              {icoL('denotation')}Truth conditions
            </button>
          )}
          <button className="btn-ghost reset-deriv-btn" title={store && store.found.length ? (allFound ? 'Reset this derivation and the readings found' : 'Reset this derivation. The readings found stay.') : 'Reset this derivation'} onClick={resetByHand}>{icoL('rotate-ccw')}Reset</button>
          {viewSwitches && viewSwitches.length > 0 && (
            <span className="view-wrap" ref={viewRef}>
              <button type="button" className={'btn-ghost view-btn' + (viewOpen ? ' on' : '')} aria-haspopup="true" aria-expanded={viewOpen}
                title="View: how the tree is shown and worked" onClick={() => setViewOpen(!viewOpen)}>{icoL('sliders')}View<span className="view-caret" aria-hidden="true">{ico('chevron-down', 15)}</span></button>
              {viewOpen && (() => {
                const rows = viewSwitches.map((sw) => (
                  <div className="settings-row" key={sw.id}>
                    <span className="settings-text">
                      <span className="settings-label" id={'vw-' + sw.id}>{sw.label}</span>
                      {sw.says && <span className="settings-says" id={'vws-' + sw.id}>{sw.says}</span>}
                    </span>
                    <button type="button" className={'beh-toggle' + (sw.on ? ' on' : '')} role="switch" aria-checked={!!sw.on}
                      aria-labelledby={'vw-' + sw.id} aria-describedby={sw.says ? 'vws-' + sw.id : undefined} onClick={sw.toggle}><span className="beh-knob" /></button>
                  </div>
                ));
                // a phone shows the View menu as a sheet, as it does the settings
                if (phone && typeof Sheet !== 'undefined') { const Sh = Sheet; return <Sh title="View" side="bottom" className="sheet-list view-sheet" onClose={() => setViewOpen(false)}><div className="view-sheet-body">{rows}
                  {viewSheet && <button type="button" className="mb-row view-more" onClick={viewSheet.more}><span className="mb-row-glyph" aria-hidden="true">{ico('settings', 18)}</span><span className="mb-row-label">Settings</span><span className="mb-caret" aria-hidden="true">{ico('chevron-right', 18)}</span></button>}
                </div></Sh>; }
                return <div className="view-pop" role="group" aria-label="View">{rows}</div>;
              })()}
            </span>
          )}
          {hintList && !shown && (
            <button className="btn-ghost hint-btn" title="Reveal the next hint"
              disabled={hintStage > hintList.length || (hintStage === hintList.length && LC_ASSESSMENT)}
              onClick={() => {
                if (hintStage < hintList.length) {
                  setLive('Hint ' + (hintStage + 1) + ' of ' + hintList.length + '. ' + hintList[hintStage]);
                  study('hint', { node: studyNode(selected && selected.node), hint: hintStage + 1, x: { of: hintList.length } });
                  setHintStage(hintStage + 1);
                } else {
                  revealSolution(); setHintStage(hintStage + 1);
                  setLive('The worked answer is now filled in. It does not count as solving the exercise.');
                }
              }}>
              {icoL('lightbulb')}{hintStage < hintList.length ? 'Hint (' + (hintStage + 1) + '/' + hintList.length + ')' : hintStage === hintList.length ? 'Show answer' : 'Answer shown'}
            </button>
          )}
          {teacherMode && !shown && (
            <button className="btn-ghost reveal-soln-btn" title="Fill in the full worked solution (teacher answer key)" onClick={revealSolution}>{icoL('key')}Reveal solution</button>
          )}
          {slotHistory.length > 0 && (
            <button className="btn-ghost reset-deriv-btn" title="Undo the last Quantifier Raising. Restores the tree and the compositions you had before raising" onClick={undoQR}>{icoL('corner-up-left')}Undo raise</button>
          )}
            </>);
            // S94: a short screen in the focus view has no room for this row
            if (!(focusMode && shortScreen)) return <div className="deriv-bar">{headActions}</div>;
            return (
              <details className="ph-more" onClick={(e) => { if (e.target.closest && e.target.closest('.ph-more-menu button')) e.currentTarget.removeAttribute('open'); }}>
                <summary className="btn-ghost ph-more-btn" aria-label="More: truth conditions, reset, hints">⋯</summary>
                <div className="ph-more-menu">{headActions}</div>
              </details>
            );
          })()}
        </div>
        {beforeReset && !shown && <ResetNotice what="derivation" onUndo={undoReset} />}
        {mismatchNote && <p className="prob-sent-text mismatch-note">{mismatchNote}</p>}
        {hintList && hintStage > 0 && (() => {
          const at = Math.min(hintAt, hintsOut - 1), turn = (to) => { setHintAt(to); setLive('Hint ' + (to + 1) + '. ' + hintList[to]); };
          return (
            <div className="hint-one" role="group" aria-label="Hints">
              <div className="hint-head">
                <button type="button" className="hint-fold" aria-expanded={hintOpen} aria-controls="hint-body" onClick={() => setHintOpen(!hintOpen)}>
                  <span className="fi">{ico('lightbulb', 16)}</span><b>Hint {at + 1} of {hintList.length}</b><span className="hint-chev">{ico(hintOpen ? 'chevron-down' : 'chevron-right', 18)}</span>
                </button>
                {hintOpen && hintsOut > 1 && <>
                  <button type="button" className="hint-turn" aria-label="Previous hint" disabled={at === 0} onClick={() => turn(at - 1)}>{ico('chevron-left', 18)}</button>
                  <button type="button" className="hint-turn" aria-label="Next hint" disabled={at === hintsOut - 1} onClick={() => turn(at + 1)}>{ico('chevron-right', 18)}</button>
                </>}
              </div>
              <div id="hint-body" className="hint-body" hidden={!hintOpen}><Glossed text={hintList[at]} /></div>
            </div>
          );
        })()}
        <div className="prob-instr">
          {problem.instructions && <span className="prob-sent-text">{problem.instructions}</span>}
          {store ? (
            <ReadingSlots slots={Rd.slots(problem, set, store.found)} found={store.found} base={baseTree} notation={set && set.notation} compact={!!phone}
              showing={shown ? showing : null} onShow={showReading} formulas={showTC && !LC_ASSESSMENT} reached={reachedTarget} rootId={root.id} />
          ) : problem.targets && problem.targets.length === 1 && showTC && !LC_ASSESSMENT ? (
            <div className="prob-targets">
              {(() => {
                const rt = window.LCFormat.readTarget(set, problem.targets[0]), lt = reachedTarget(rt.term);
                const says = inWords(rt.term);
                const line = lt
                  ? <div className="prob-target-line reached" data-fn={root.id} data-part="t">{rt.label ? <span className="prob-target-label">{rt.label}: </span> : null}<Notation ast={lt} /></div>
                  : <div className="prob-target-line">{problem.targets[0]}</div>;
                return says ? <>{line}{says}</> : line;
              })()}
            </div>
          ) : null}
        </div>
      </div>

      {focusMode ? (
        <FocusStage
          self={focusInfo(focusNode)}
          mother={focusMother}
          daughters={(focusNode.children || []).map(focusInfo)}
          layout={layout} statusOf={focusStatusOf} routeIds={focusRoute} sites={qrPick ? qrPick.sites.map((x) => x.id) : null} onSite={commitQRPick}
          onGo={goFocus} onWhole={() => setPhoneView('whole')}
          onShift={(n) => { focusIntoDockRef.current = true; pickNode(n); }}
          onSwipe={stepReady} onKeyNav={focusKeys}
          showLeaves={showLeaves !== false} highlightReady={allow.highlightReady !== false}
          moveDir={focusMoveDir} location={focusLocation} compact={shortScreen || !!(pieces && coarse)} />
      ) : (
      <div className="canvas-shell">
        {phone && (
          <button className="focus-back" onClick={() => setPhoneView('focus')}>Focus view</button>
        )}
        <div className="zoom-controls" role="group" aria-label="Zoom">
          <button className="zoom-btn" title="Zoom out" onClick={() => zoomButton(-1)}>−</button>
          {(() => {
            const inWhole = wholeZ != null && Math.abs(zoom - wholeZ) < 0.002;
            return (
              <button className="zoom-btn zoom-level" title={inWhole ? 'Back to the reading size' : 'Show the whole tree'}
                onClick={() => fitTree(inWhole ? undefined : { whole: true })}>{Math.round(zoom * 100)}%</button>
            );
          })()}
          <button className="zoom-btn" title="Zoom in" onClick={() => zoomButton(1)}>+</button>
        </div>
        <div className={'canvas' + (panning ? ' panning' : '')} ref={canvasRef}
        onPointerDown={onCanvasPointerDown}
        onPointerMove={qrDrag ? onQRPointerMove : undefined}
        onPointerUp={qrDrag ? onQRPointerUp : undefined}
        onPointerCancel={qrDrag ? () => setQrDrag(null) : undefined}>

        {/* drag ghost */}
        {qrDrag && <div className="qr-ghost" style={{ left: qrDrag.x, top: qrDrag.y }}>
          {qrDrag.label}
        </div>}
        {/* compute per-node extra downward push for shift-chain display */}
        {(() => {
          const SHIFT_STEP_H = 82; // px per shift step (meaning + type + arrow)
          // S178: that is with a formula of one line; a longer one needs what it has over that
          const stepH = (term) => { let h = null; try { h = fontsReady && term ? treeFormulaHeight(E.toHTML(term)) : null; } catch (e) {} return SHIFT_STEP_H + Math.max(0, (h || 27) - 27); };
          // S141: a shifted node stands lower by its chain, which is drawn over
          // it, and so does every row under its own: the rows are too close for
          // the chain to fit between two of them
          const ownExtra = {}, rowExtra = [];
          drawLayout.nodes.forEach(({ node, depth }) => {
            const m = getMeaning(node);
            const leaf = !node.children || node.children.length === 0;
            if (m && m.shifted && m.shiftChain && !leaf) {
              ownExtra[node.id] = m.shiftChain.reduce((sum, x) => sum + stepH(x.term), 0);
              rowExtra[depth] = Math.max(rowExtra[depth] || 0, ownExtra[node.id]);
            }
          });
          const pushed = []; // what the rows above a depth add up to
          let extraHTotal = 0;
          for (let d = 0; d < rowExtra.length; d++) { pushed[d] = extraHTotal; extraHTotal += rowExtra[d] || 0; }
          const nodeExtraY = {};
          drawLayout.nodes.forEach(({ node, depth }) => {
            const y = (depth < pushed.length ? pushed[depth] : extraHTotal) + (ownExtra[node.id] || 0);
            if (y) nodeExtraY[node.id] = y;
          });
          const nodeById = {};
          drawLayout.nodes.forEach(n => nodeById[n.node.id] = n);
          const adjPy = (id, base) => base + (nodeExtraY[id] || 0);

          return (
        <div className="tree-zoom" style={{ width: drawLayout.width * zoom, height: (drawLayout.height + extraHTotal) * zoom }}>
        <span id="tree-keys-hint" className="sr-only">Arrow keys move between nodes. N goes to the next node ready to compose, Shift and N to the previous one. Enter or Space composes a ready node. On a composed node, B steps through what its formula binds and I opens a card on the step, with the rule, its terms and the node’s type. On a node with no meaning yet, I opens a card on its label.</span>
        <div className={'tree-wrap' + (allow.highlightReady !== false ? ' hl-ready' : '') + (qrDrag || qrPick ? ' qr-dragging' : '')} role="group" aria-label={'Derivation tree' + (problem && problem.sentence ? ' for: ' + problem.sentence : '')} aria-describedby="tree-keys-hint" ref={wrapRef} style={{ width: drawLayout.width, height: drawLayout.height + extraHTotal, transform: 'scale(' + zoom + ')', transformOrigin: 'top left', '--tree-zoom': zoom }}>
          <svg className="tree-svg" aria-hidden="true" width={drawLayout.width} height={drawLayout.height + extraHTotal}>
            {drawLayout.edges.map((e, i) => {
              const pn = nodeById[e.parentId], cn = nodeById[e.childId];
              const y1 = pn ? adjPy(e.parentId, pn.py) + 30 : e.y1;
              const y2 = cn ? adjPy(e.childId, cn.py) - 4 : e.y2;
              // S108: a path, so its ends can glide with the nodes when a
              // raise opens a slot (CSS transitions d where the browser can)
              const d = 'M' + e.x1 + ' ' + y1 + 'L' + e.x2 + ' ' + y2;
              const fresh = qrPreview && (qrPreview.fresh.has(e.parentId) || qrPreview.fresh.has(e.childId));
              return (
                <path key={e.parentId + '>' + e.childId} d={d} className={fresh ? 'qr-new-edge' : undefined}
                  style={Object.assign({ d: 'path("' + d + '")' }, (allow.collapseResolved && e.parentId && collapsedSet.has(e.childId))
                    ? { opacity: 0.11 } : {})} />
              );
            })}
          </svg>
          {drawLayout.nodes.map(({ node, px, py }) => {
            const tok = leafToken(node.word || '', set);
            const leaf = !node.children || node.children.length === 0;
            const isIndex = leaf && tok.index;
            // S108: in the raise preview the reopened nodes have no meaning yet
            const inPreview = !!qrPreview;
            const reopened = inPreview && (qrPreview.hide.has(node.id) || qrPreview.fresh.has(node.id));
            const m = reopened ? null : getMeaning(node);
            const avail = !inPreview && isAvailable(node);
            const sel = selected && selected.node.id === node.id;
            const shiftable = m && allowedShiftsFor(m.type).length > 0;
            const cls = ['node-box'];
            if (leaf) cls.push('node-leaf'); else cls.push('selectable');
            if (avail) cls.push('available'); if (sel) cls.push('selected'); if (m && !leaf) cls.push('done');
            if (shiftable) cls.push('shiftable'); if (m && m.shifted) cls.push('shifted');
            const isCollapsed = allow.collapseResolved && collapsedSet.has(node.id);
            const dim = !leaf && !avail && !m && !sel;
            const altLeaf = leaf && needsEntry(node);
            const stuck = !leaf && stuckHere(node);
            if (stuck) cls.push('no-compose');
            const toWrite = altLeaf && !m && !!writeEntryOf(node);
            if (toWrite) cls.push('to-write');
            if (inPreview && node.id === qrPreview.moved) cls.push('qr-slot');
            if (inPreview && qrPreview.fresh.has(node.id)) cls.push('qr-new');
            const qrCand = !inPreview && qrSiteIds.indexOf(node.id) !== -1;
            if (qrCand) cls.push('qr-cand');
            if (wayOn && !qrPick && wayOn.ids.has(node.id)) cls.push('way-at');
            const clickable = !isCollapsed && (mapMode || (!leaf && (avail || m)) || (leaf && (shiftable || altLeaf)));
            const extraY = nodeExtraY[node.id] || 0;
            return (
              <div key={node.id} className={'tree-node' + (dim ? ' node-locked' : '')}
                style={{ left: px, top: py + extraY, opacity: isCollapsed ? 0.16 : 1, pointerEvents: isCollapsed ? 'none' : undefined, transition: qrDrag ? undefined : 'opacity 0.35s' }}>
                {m && m.shifted && m.baseMeaning && !leaf && ownExtra[node.id] > 0 && (
                  <div className="shift-above-box" style={{ position: 'absolute', bottom: '100%', left: '50%', transform: 'translateX(-50%)', marginBottom: 4 }}>
                    {(m.shiftChain && m.shiftChain.length > 1
                      ? [...m.shiftChain].reverse()
                      : [{ term: m.term, type: m.type, rule: m.rule }]
                    ).map((step, si) => (
                      <React.Fragment key={si}>
                        <span className="node-meaning shift-top" data-fn={node.id} data-part={'s' + ((m.shiftChain ? m.shiftChain.length : 1) - 1 - si)}><Notation ast={linkedTerm(node.id, 's' + ((m.shiftChain ? m.shiftChain.length : 1) - 1 - si), step.term)} /></span>
                        <span className="node-type-badge shift-top-type"><TypeBadge type={step.type} /></span>
                        <div className="shift-uparrow">⇑<span className="shift-op-name" data-card={(step.op || m.op) ? window.ComposeCards.shiftKey(set, step.op || m.op) : 'shift'}>{step.rule}</span></div>
                      </React.Fragment>
                    ))}
                  </div>
                )}
                <div className="node-box-wrap">
                {qrCand && <span className="qr-cand-slot" aria-hidden="true">{qrMovedLabel}</span>}
                <div className={cls.join(' ')}
                  /* S81: a node that cannot be clicked was a plain div
                     carrying aria-label, which is what axe reports as
                     aria-prohibited-attr: a generic element has no role that
                     a name can attach to. S90: every node can now take focus
                     (the arrow keys reach it), and a focusable group is not
                     a role meant for focus, so a node that cannot be clicked
                     is a disabled button: named, focusable, and announced as
                     unavailable. */
                  role="button"
                  aria-disabled={clickable ? undefined : 'true'}
                  tabIndex={!isCollapsed && node.id === rovingFocusId ? 0 : -1}
                  data-nodeid={node.id} data-lkbox={node.id}
                  onFocus={() => { if (rovingId !== node.id) setRovingId(node.id); }}
                  aria-label={nodeA11yLabel(node, m, leaf, avail, shiftable, tok) + (stuck ? '. This does not compose' : '') + (mapMode ? '. Opens in the focus view' : '')}
                  aria-pressed={clickable ? !!sel : undefined}
                  onKeyDown={(e) => {
                    const to = treeNavTarget(e, node.id);
                    if (to) { e.preventDefault(); e.stopPropagation(); focusTreeNode(to); return; }
                    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home'].includes(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); return; }
                    if (clickable && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); if (mapMode) { openInFocus(node); return; } lastPickedRef.current = node.id; pickNode(node); return; }
                    // S114: B steps through what the node's formula binds
                    if ((e.key === 'b' || e.key === 'B') && !e.ctrlKey && !e.metaKey && !e.altKey && linkKeys.step(node.id)) { e.preventDefault(); e.stopPropagation(); return; }
                    // S139: I opens the card on what the node shows
                    // S151: with its type and its shifts as links, and for a node with no meaning yet the card of its label
                    if ((e.key === 'i' || e.key === 'I') && !e.ctrlKey && !e.metaKey && !e.altKey) {
                      const box = e.currentTarget, inner = (box.closest('.tree-node, .ft-node') || box).querySelector('[data-card]:not(button)');
                      if (linkKeys.more(node.id, box, alsoOf(node)) || (inner && window.ComposeCards.openAt(inner, box))) { e.preventDefault(); e.stopPropagation(); return; }
                    }
                    // S81: R raises a quantifier from the keyboard
                    if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey && !e.altKey && isRaisable(node)) {
                      e.preventDefault(); e.stopPropagation(); lastPickedRef.current = node.id; startQRPick(node);
                    }
                  }}
                  onClick={(e) => { if (clickable) { e.stopPropagation(); if (mapMode) { openInFocus(node); return; } lastPickedRef.current = node.id; pickNode(node); } }}>
                  {m && !m.shifted && !leaf && m.rule && m.rule !== 'lex' && <span className={'node-rule-tag' + (isRaisable(node) && !(shiftable && !sel) ? ' tag-left' : '') + (String(m.rule).length > 5 ? ' tag-long' : '')}>{m.rule}</span>}
                  {shiftable && !sel && <span className="shift-dot" data-card="shift">{ico('type-shift', 14)}</span>}
                  {leaf
                    ? (tok.pronoun ? <span className="node-word">{tok.pronoun}<sub>{tok.trace}</sub></span>
                      : tok.trace ? <span className="node-word"><i>t</i><sub>{tok.trace}</sub></span>
                      : isIndex ? <span className={`node-word node-index${node.id.startsWith('qridx-') ? ' qr-index' : ''}`}>{tok.relative ? <>{tok.relative}<sub>{tok.index}</sub></> : tok.index}</span>
                      : tok.vacuous ? <span className="node-word node-vacuous">{node.word}</span>
                      : <span className="node-word"><LeafWord set={set} word={node.word} /></span>)
                    : qrDrag && qrDrag.nodeId === node.id && !inPreview
                      ? isIdiom ? <span className="node-label qr-trace-preview">{slIndexAt(node.id)}</span> : <span className="node-label qr-trace-preview">t<sub>{qrDrag.bindIdx != null ? qrDrag.bindIdx : (root.__qrIndex||0)+1}</sub></span>
                      : <><span className="node-label">{node.label || '•'}</span>
                          {allow.showSpans && !m && <span className="node-span-label">{spanOf(node, 4, set)}</span>}
                         </>}
                </div>
                {/* S81: the drag handle is a SIBLING of the node box, not a child of it.
                    axe reported nested-interactive (a button inside role="button");
                    24px square satisfies SC 2.5.8 target size. */}
                {isRaisable(node) && !qrDrag && (
                  <button className="qr-handle" data-card="raising" aria-label={'Raise ' + (spanOf(node, 4, set) || node.word || node.label || 'this phrase') + ' (Quantifier Raising). Drag to a clause node, or press R on the node.'}
                    onPointerDown={e => startQRDrag(e, node)}
                    onClick={(e) => { e.stopPropagation(); if (e.detail === 0) startQRPick(node); /* Enter or Space; a press is handled on pointerup */ }}>{ico('raise', 17)}</button>
                )}
                </div>
                {(() => {
                  if (isIndex) return null;
                  if (m && (!leaf || showLeaves !== false)) {
                    if (m.shifted && m.baseMeaning) {
                      // base meaning below the node box (shift result is rendered above inside node-box)
                      return <>
                        <span className="node-meaning shift-base" data-fn={node.id} data-part="b"><Notation ast={linkedTerm(node.id, 'b', m.baseMeaning.term)} /></span>
                        <span className="node-type-badge node-type-base"><TypeBadge type={m.baseMeaning.type} m={m.baseMeaning} /></span>
                      </>;
                    }
                    return <><span className="node-meaning" data-fn={node.id} data-part="m"><Notation ast={linkedTerm(node.id, 'm', m.term)} /></span>
                      <span className="node-type-badge"><TypeBadge type={m.type} m={m} /></span></>;
                  }
                  if (reopened || (inPreview && !m)) return null;
                  if (stuck) return <span className="node-nocompose" aria-hidden="true" data-card={stuckCard(node)}><span className="nc-x">✕</span><span className="nc-text">This does not compose</span></span>;
                  if (!leaf && !m) return <span className={'node-meaning pending' + (avail ? ' is-ready' : '')} data-card={avail ? READY_CARD : WAITING_CARD}>{avail ? 'ready' : 'awaiting children'}</span>;
                  if (altLeaf && !m) return <span className="node-meaning pending is-ready">{toWrite ? 'write its entry' : 'choose an entry'}</span>;
                  return null;
                })()}
              </div>
            );
          })}
        </div>
        </div>
          );
        })()}
      </div>
      </div>
      )}

      <div className="link-note-at"><div className="link-note" ref={linkNoteRef} aria-hidden="true" hidden /></div>
      <div className="dock" ref={dockRef}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.stopPropagation();
          if (qrPick) { cancelQRPick(); }
          else if (chosen) { if (selected && selected.pa) setSelected(null); setChosen(null); setFb(null); }
          else if (selected && selected.mode === 'write') { closeWriter(); }
          else if (selected && !(focusMode && selected.mode === 'compose')) { setSelected(null); setFb(null); setRejected({}); }
        }}>
        {/* S81: both regions are always present, so a screen reader is
            already watching them when their text changes. */}
        <div className="sr-only" role="status" aria-live="polite">
          {announce.kind !== 'bad' ? announce.text : ''}
        </div>
        <div className="sr-only" role="alert" aria-live="assertive">
          {announce.kind === 'bad' ? announce.text : ''}
        </div>
        {/* S81: the keyboard route to QR. Offered for a raisable node whatever
            dock panel it opened (a resolved DP lands in view or shift mode, an
            unresolved NN-presolved one in compose mode). */}
        {selected && !chosen && !qrPick && !focusMode && isRaisable(selected.node) && (
          <div className="rule-row qr-raise-row">
            <button className="rule-card qr-raise-card" onClick={() => startQRPick(selected.node)}>
              <span className="rc-name">Raise{'\u2026'} <span className="rc-abbr">QR</span></span>
              <span className="rc-desc">{isIdiom ? 'Adjoin this phrase to a node above it, leaving a copy of its index behind.' : 'Move this quantifier to a clause node, leaving a trace behind.'} Shortcut: press R on a node in the tree.</span>
            </button>
          </div>
        )}

        {qrPick && (
          <>
            <div className="dock-label" id="qr-pick-label">Choose a landing site for {qrPick.label}</div>
            <div className="rule-row qr-site-row" role="group" aria-labelledby="qr-pick-label"
              onKeyDown={(e) => {
                const btns = Array.from(e.currentTarget.querySelectorAll('button.qr-site'));
                if (!btns.length) return;
                const i = btns.indexOf(document.activeElement);
                if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); btns[Math.min(i + 1, btns.length - 1)].focus(); }
                else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); btns[Math.max(i - 1, 0)].focus(); }
                else if (e.key === 'Home') { e.preventDefault(); btns[0].focus(); }
                else if (e.key === 'End') { e.preventDefault(); btns[btns.length - 1].focus(); }
              }}>
              {qrPick.sites.map((site, si) => (
                <button key={site.id} className="rule-card qr-site" onClick={() => commitQRPick(site.id)}
                  onMouseEnter={() => setQrPick((q) => (q ? Object.assign({}, q, { hover: site.id }) : q))}
                  onMouseLeave={() => setQrPick((q) => (q && q.hover === site.id ? Object.assign({}, q, { hover: null }) : q))}
                  onFocus={() => setQrPick((q) => (q ? Object.assign({}, q, { hover: site.id }) : q))}>
                  <span className="rc-name">{site.label} <span className="rc-abbr">{si + 1} of {qrPick.sites.length}</span></span>
                  <span className="rc-desc">{site.gloss || (isIdiom ? 'this node' : 'this clause')}</span>
                </button>
              ))}
              <button className="btn-ghost" style={{ alignSelf: 'center' }} onClick={cancelQRPick}>Cancel</button>
            </div>
            <div className="dock-hint" style={{ fontSize: 13 }}>{focusMode ? (qrPick.sites.length > 1 ? 'Choose here, or tap a numbered node of the map.' : 'The map marks where it lands.') : 'Arrow keys move between sites, Enter raises, Escape cancels.'} {isIdiom ? 'A copy of the index ' + slIndexAt(qrPick.nodeId) + ' stays' : 'The trace stays'} where the phrase was.</div>
          </>
        )}

        {stuckNode && !selected && !qrPick && (
          <Feedback kind="bad">This does not compose. No rule, type shift or raising this worksheet allows gives ⟨{stuckName}⟩ a meaning{problem.composes === false ? ', as the worksheet intends' : ''}. Select the node to see why each rule fails.</Feedback>
        )}
        {focusMode && !qrPick && !chosen && (!selected || selected.mode === 'compose') && (() => {
          // S94: what can be done to the node in focus, here in the dock
          const fm = getMeaning(focusNode);
          const canShift = !!(fm && allowedShiftsFor(fm.type).length > 0);
          const acts = [];
          if (fm && canShift) acts.push(<button key="sh" className="btn-ghost focus-act" onClick={() => { focusIntoDockRef.current = true; pickNode(focusNode); }}>{icoL('type-shift')}Type-shift</button>);
          if (fm && fm.shifted && !canShift) acts.push(<button key="un" className="btn-ghost focus-act" onClick={() => { focusIntoDockRef.current = true; pickNode(focusNode); }}>Undo shift</button>);
          for (const c of (focusNode.children || []).filter((c) => !getMeaning(c) && writeEntryOf(c))) {
            acts.push(<button key={'w' + c.id} className="btn-ghost focus-act" onClick={() => { focusIntoDockRef.current = true; openWriter(c); }}>Write the entry for ⟨{String(c.word).replace(/_/g, ' ')}⟩</button>);
          }
          if (isRaisable(focusNode)) acts.push(<button key="qr" className="btn-ghost focus-act" onClick={() => startQRPick(focusNode)}>{icoL('raise')}Raise <i>{(spanOf(focusNode, 4, set) || '').replace(/_/g, ' ')}</i></button>);
          if (fm && !shown) acts.push(<button key="rs" className="btn-ghost focus-act" onClick={() => resetNode(focusNode)}>{icoL('rotate-ccw')}Reset this node</button>);
          return acts.length ? <div className="focus-acts" role="group" aria-label={'Actions for ' + (focusNode.label || 'this node')}>{acts}</div> : null;
        })()}
        {!stuckNode && !selected && !qrPick && !allDone && !focusMode && (
          <div className="dock-hint">
            {mapMode ? 'Tap a node to work on it.'
              : toWriteCount > 0 ? (toWriteCount > 1 ? toWriteCount + ' words have no entry yet. Select one to write it.' : 'One word has no entry yet. Select it to write its entry.')
              : availCount > 0 ? 'Select a highlighted node to compute its meaning.'
              : 'Work bottom-up. The next node lights up once its children are resolved.'}
          </div>
        )}
        {answerGiven && (allDone || stuckNode) && !selected && !qrPick && (
          <div className="reading-says">
            <Feedback kind="info">This is the worked answer. It does not count as solving the exercise.</Feedback>
            <button type="button" className="btn btn-primary reading-next" onClick={() => { startAgain(); setHintStage(0); setLive('The derivation starts again.'); }}>Start again</button>
            {exNav && <ExerciseOn nav={exNav} quiet />}
          </div>
        )}
        {allDone && !answerGiven && !hasReadings && !hasSingleTarget && <Feedback kind="good">Derivation complete. The root meaning is computed.{phone ? '' : ' Pick the next exercise on the left.'}</Feedback>}
        {allDone && hasSingleTarget && singleFb && singleFb.ok && !singleFb.targetError && <Feedback kind="good">{singleFb.other ? FINISHED_OTHER : FINISHED}</Feedback>}
        {allDone && hasSingleTarget && singleFb && singleFb.ok && singleFb.targetError && <Feedback kind="warn">Derivation complete, but the target could not be checked. Tell your instructor.</Feedback>}
        {allDone && hasSingleTarget && singleFb && !singleFb.ok && <Feedback kind="bad">{singleFb.msg}</Feedback>}
        {allDone && !answerGiven && !selected && !qrPick && rootMeaning && inWords(rootMeaning.term)}
        {verdict && !qrPick && (
          <div className="reading-says">
            <Feedback kind={verdictSays.tone}><b>{verdictSays.title}</b> {verdictSays.text}</Feedback>
            {verdictSays.next && <button type="button" className="btn btn-primary reading-next" onClick={deriveAgain}>{verdictSays.next}</button>}
          </div>
        )}
        {shown && !selected && (
          <div className="reading-says">
            <Feedback kind="info"><b>{Rd.nameOf(problem, set, shown.t)}:</b> {shownHow}. This is the derivation you found.</Feedback>
            <button type="button" className="btn btn-primary reading-next" onClick={() => showReading(null)}>Back to the derivation</button>
          </div>
        )}
        {exNav && exNav.done && (allDone || stuckNode) && !answerGiven && !shown && !selected && !qrPick && <ExerciseOn nav={exNav} />}
        {allNodesDone && !rootDone && rootMeaning && (isIdiom
          ? <Feedback kind="info">All nodes are translated, but the sentence is not a formula. A node lower down took a rule that leaves a quantifier with no scope; reset and choose again.</Feedback>
          : <Feedback kind="info">All nodes resolved, but the root is type <TypeBadge type={rootMeaning.type} />, and the answer is type <TypeBadge type={goalType} />. {rootNext}</Feedback>)}

        {selected && !qrPick && selected.mode === 'view' && (
          <>
            <div className="dock-label">⟨{selected.node.label || window.LCFormat.leafText(set, selected.node.word) || '•'}⟩ · resolved by <span style={{color:'var(--good)',fontWeight:600}}>{selected.m.rule}</span></div>
            <div className="compose-line" style={{fontSize:18}}>
              <Notation ast={selected.m.term} />
              <TypeBadge type={selected.m.type} m={selected.m} />
            </div>
            {inWords(selected.m.term)}
            <div style={{display:'flex',gap:10}}>
              {shown ? null : writeEntryOf(selected.node) ? <button className="btn-ghost" onClick={() => openWriter(selected.node)}>Change the entry</button> : hasEntries(selected.node) ? <button className="btn-ghost" onClick={() => chooseEntry(selected.node)}>Choose another entry</button> : <button className="btn-ghost" onClick={() => resetNode(selected.node)}>↺ Reset this node</button>}
              <button className="btn-ghost" onClick={() => { setSelected(null); setFb(null); }}>Close</button>
            </div>
          </>
        )}

        {writing && !qrPick && (() => {
          const { k, entry } = writing, src = entries.draft(k);
          const word = String(writing.node.word).replace(/_/g, ' ');
          const others = entry.words.filter((w) => w !== writing.node.word).map((w) => w.replace(/_/g, ' '));
          const hintLabel = LC_ASSESSMENT ? null : entryHintLabel(entries, k, entry);
          const vars = window.LCFormat.declaredVariables(set);
          return (
            <div className="entry-writer" role="group" aria-labelledby="entry-writer-label">
              <div className="dock-label" id="entry-writer-label">Write the entry for <span className="ew-word">⟨{word}⟩</span>{others.length > 0 && <span className="dock-sub"> it serves {others.join(', ')} too</span>}</div>
              <div className={'entry-row' + (pieces ? ' pc-on' : '')} ref={entryRef}>
                {pieces && pieces.answer({ status: writeFb ? 'err' : '', placeholder: coarse ? 'Write the entry here' : 'The entry, drawn as you type' })}
                <ExpressionInput value={src} onChange={pieces ? pieces.onType : ((v) => entries.setDraft(k, v))} onSubmit={() => entries.submit(k)} apiRef={api}
                  autoFocus={writing.from !== 'panel'} syntax={set && set.syntax} placeholder={'The entry for ' + word + ', a λ-term'} status={writeFb ? 'err' : ''} go={coarse} />
                <button className="btn btn-primary" onClick={() => entries.submit(k)}>Check<span className="ck-what"> entry</span></button>
              </div>
              <div className="ew-info">
                <EntryType set={set} src={src} />
                {vars.length > 0 && (
                  <div className="ew-vars">Variables {vars.map((v, i) => (
                    <span key={i} className="ew-var"><span className="lx">{v.names.join(', ')}</span>: <TypeBadge type={v.type} /></span>
                  ))}</div>
                )}
              </div>
              {writeFb && <Feedback kind={writeFb.kind}>{writeFb.msg}</Feedback>}
              {!LC_ASSESSMENT && <EntryHints entries={entries} k={k} entry={entry} />}
              {(() => {
                const acts = (<>
                  {hintLabel && <button className="btn-ghost ew-hint-btn" onClick={() => { entries.nextHint(k); if (!coarse) requestAnimationFrame(() => api.current && api.current.focus()); }}>{icoL('lightbulb')}{hintLabel}</button>}
                  <button className="btn-ghost" onClick={closeWriter}>{entries.written[k] ? 'Keep the entry as it was' : 'Cancel'}</button>
                </>);
                if (pieces && coarse) return answerKeys(acts, null);
                return (<>
                  {pieces && pieces.keys}
                  <div className="dock-tools">
                    <SymbolPalette enabledOps={allowed && allowed.ops} idiom={null} syntax={set && set.syntax} touch={coarse} onInsert={(t) => api.current && api.current.insert(t)} />
                    <span style={{ flex: 1 }} />
                    {acts}
                  </div>
                </>);
              })()}
            </div>
          );
        })()}

        {selected && !qrPick && selected.mode === 'lex' && (
          <>
            <div className="dock-label">Choose the entry for ⟨{window.LCFormat.plainLeaf(selected.node.word).replace(/_/g, ' ')}⟩ <span className="dock-sub">{selected.now === undefined ? 'the worksheet has ' + (selected.alts.length === 2 ? 'two' : selected.alts.length) + ' for this word' : 'what stands over it is composed again'}</span></div>
            <div className="rule-row">
              {selected.alts.map((a, i) => (
                <button key={i} className={'rule-card lex-card' + (selected.now === i ? ' on' : '')} aria-current={selected.now === i ? 'true' : undefined}
                  onClick={() => {
                    study('lex', { node: studyNode(selected.node), verdict: 'ok', x: { choice: i, of: selected.alts.length, type: E.typeToStr(a.type) } });
                    if (selected.now !== i) effectiveSetMeanings(Object.assign(clearFrom(selected.node.id, effectiveMeanings), { [selected.node.id]: { term: a.term, type: a.type, rule: 'lex', alt: i } }));
                    setLive('Entry ' + (i + 1) + ' chosen for ' + selected.node.word + '.');
                    setSelected(null); setFb(null);
                  }}>
                  <span className="rc-name"><Notation ast={a.term} /></span>
                  <span className="rc-desc"><TypeBadge type={a.type} /></span>
                </button>
              ))}
              <button className="btn-ghost" style={{ alignSelf: 'center' }} onClick={() => { setSelected(null); setFb(null); }}>Cancel</button>
            </div>
          </>
        )}

        {selected && !qrPick && selected.mode === 'shift' && (
          <>
            <div className="dock-label">Type-shift ⟨{selected.node.label || window.LCFormat.plainLeaf(selected.node.word) || '•'}⟩ <span className="dock-sub">current type <TypeBadge type={selected.m.type} /></span></div>
            <div className="rule-row">
              {selected.shifts.length === 0 && <Feedback kind="info">No type-shifting operations are enabled for a node of this type.</Feedback>}
              {selected.shifts.map((op) => {
                // S146: the card says what the shift is and what it makes of this node
                const card = () => window.ComposeCards.shiftCard(op.key, getMeaning(selected.node), op);
                return (
                  <button key={op.key} className="rule-card shift-card" data-card-key="*" ref={holdCard(card)} onClick={() => applyShift(op)}>
                    <span className="rc-name"><span data-card="*" ref={holdCard(card)}>{op.name}</span> <span className="rc-abbr shift-abbr">{shiftArrow(op, selected.m && selected.m.type)}</span></span>
                    <span className="rc-desc"><Glossed plain text={op.desc} /></span>
                  </button>
                );
              })}
              {selected.m.shifted && <button className="btn-ghost" style={{ alignSelf: 'center' }} onClick={revertShift}>Undo shift</button>}
              {!selected.m.shifted && writeEntryOf(selected.node) && <button className="btn-ghost" style={{ alignSelf: 'center' }} onClick={() => openWriter(selected.node)}>Change the entry</button>}
              {!selected.m.shifted && hasEntries(selected.node) && <button className="btn-ghost" style={{ alignSelf: 'center' }} onClick={() => chooseEntry(selected.node)}>Choose another entry</button>}
              <button className="btn-ghost" style={{ alignSelf: 'center' }} onClick={() => { setSelected(null); setFb(null); }}>Cancel</button>
            </div>
            <div className="dock-hint" style={{ fontSize: 13 }}>A type-shift rewrites this node’s denotation in place, so it can combine with its sister.</div>
          </>
        )}

        {selected && !qrPick && selected.mode === 'compose' && !chosen && (() => {
          const rules = rulesFor(selected.node);
          // S146: the daughters a refusal's two types belong to, in their order
          const sisters = isPA(selected.node) ? null : realChildren(selected.node).map((c) => { const m = getMeaning(c); return { id: c.id, type: m ? m.type : null }; });
          return (
            /* S81: a NON-modal dialog. It is named, takes focus on open,
               Escape dismisses it and focus returns to the node it came from.
               aria-modal is deliberately absent: the chooser is a panel under
               the tree, not an overlay, and claiming modality would hide the
               derivation the student is reasoning about from a screen reader. */
            <div role="dialog" aria-labelledby="rule-chooser-label" className="rule-chooser">
              <div className="dock-label" id="rule-chooser-label">Choose a composition rule for ⟨{selected.node.label || '•'}⟩</div>
              {stuckHere(selected.node) && <Feedback kind="bad">This node does not compose: every rule below is refused, and no type shift or raising this worksheet allows changes that.</Feedback>}
              {/* S184: the exercise ends here, with the node still chosen */}
              {stuckHere(selected.node) && exNav && exNav.done && !answerGiven && !shown && <ExerciseOn nav={exNav} />}
              {wayOn && (() => {
                const name = (n) => <i>{(spanOf(n, 5, set) || n.word || n.label || '•').replace(/_/g, ' ')}</i>;
                const act = (n, k, glyph, word, go) => <button type="button" key={k + n.id} className="btn-ghost focus-act way-act" onClick={go}>{icoL(glyph)}{word} {name(n)}</button>;
                const shift = (n) => () => { focusIntoDockRef.current = true; pickNode(n); };
                return (
                  <div className="way-on" ref={wayRef}>
                    <Feedback kind="info"><Glossed text={wayOn.says} /></Feedback>
                    <div className="focus-acts" role="group" aria-label="Ways on">
                      {wayOn.back && <button type="button" className="btn-ghost focus-act way-act" onClick={undoQR}>{icoL('corner-up-left')}Undo raise</button>}
                      {(wayOn.entry || []).map((n) => act(n, 'e', 'edit-3', 'Another entry for', () => { focusIntoDockRef.current = true; chooseEntry(n); }))}
                      {wayOn.raise.map((n) => act(n, 'r', 'raise', 'Raise', () => startQRPick(n)))}
                      {wayOn.shift.map((n) => act(n, 's', 'type-shift', 'Type-shift', shift(n)))}
                      {wayOn.undo.map((n) => act(n, 'u', 'type-shift', 'Change the shift on', shift(n)))}
                    </div>
                  </div>
                );
              })()}
              <div className="rule-row">
                {rules.map((entry) => {
                  const rej = rejected[entry.key];
                  const reasonId = 'rc-reason-' + entry.key;
                  // S90: with Auto-resolve non-branching on, a one-daughter
                  // node resolves as soon as its daughter does, so the card is
                  // never the one to pick: faded, unavailable, and saying why
                  const autoNN = allow.autoNN && entry.key === 'nn' && !rej;
                  return (
                    <button key={entry.key} data-card-key={rej ? '*' : 'rule:' + entry.abbr} ref={holdCard(rej ? refusedCard(entry, rej, sisters) : null)} className={'rule-card' + (rej ? ' rejected' : '') + (autoNN ? ' auto-faded' : '')}
                      /* refused rules are marked, so the ✕ and the red are not
                         the only carriers of the refusal */
                      aria-disabled={rej || autoNN ? 'true' : undefined}
                      aria-describedby={rej ? reasonId : undefined}
                      onClick={() => { if (!autoNN) pickRule(entry); }}>
                      <span className="rc-name">
                        <span className="rc-mark" aria-hidden="true">{rej ? '✕' : ''}</span>
                        {rej && <span className="sr-only">Does not apply. </span>}
                        <span data-card={'rule:' + entry.abbr}>{entry.name}</span>{entry.abbr !== entry.name && <> <span className="rc-abbr">{entry.abbr}</span></>}
                      </span>
                      {!rej && entry.from && <span className="rc-rule"><RuleSchema rule={entry} /></span>}
                      <span className="rc-desc" id={rej ? reasonId : undefined}><Glossed plain text={rej || (entry.from ? entry.line : entry.desc)} sisters={rej && !isIdiom ? sisters : null} /></span>
                      {autoNN && <span className="rc-auto">Applied automatically: Auto-resolve non-branching is on.</span>}
                    </button>
                  );
                })}
                {!focusMode && <button className="btn-ghost" style={{ alignSelf: 'center' }} onClick={() => { setSelected(null); setFb(null); setRejected({}); }}>Cancel</button>}
              </div>
              <div className="dock-hint" style={{ fontSize: 13 }}>Pick the rule you think applies. Invalid choices are marked in red with the reason.</div>
              {fb && <Feedback kind={fb.kind}>{fb.msg}</Feedback>}
            </div>
          );
        })()}

        {selected && !qrPick && chosen && chosen.orders && (
          <div className="wf-step">
            <div className="dock-label">Merge: two potential translations</div>
            <div className="dock-hint"><Glossed text="Strike out each one that the Wellformedness Filter discards. It may discard one of them, or both." /></div>
            <div className="wf-orders">
              {chosen.orders.map((o, i) => (
                <button key={i} type="button" className={'rule-card wf-order' + (chosen.struck[i] ? ' struck' : '')} aria-pressed={chosen.struck[i]} aria-label={'Strike out ' + o.text}
                  onClick={() => { setFb(null); setChosen({ ...chosen, struck: chosen.struck.map((x, j) => (j === i ? !x : x)) }); }}>
                  <span className="wf-term"><Notation ast={o.f} />(<Notation ast={o.a} />)</span>
                  <span className="wf-says" aria-hidden="true">{chosen.struck[i] ? '✕ discarded' : 'Strike out'}</span>
                </button>
              ))}
            </div>
            {fb && <div className="answer-says"><Feedback kind={fb.kind}><Glossed text={fb.msg} /></Feedback></div>}
            <div className="wf-acts">
              <button type="button" className="btn btn-primary" onClick={checkFilter}>Check answer</button>
              <button type="button" className="btn-ghost dock-back" onClick={() => { setChosen(null); setFb(null); }}>Back</button>
            </div>
          </div>
        )}
        {selected && !qrPick && chosen && !chosen.orders && (() => {
            const answerSays = fb && <div className="answer-says" ref={answerSaysRef}><Feedback kind={fb.kind}><Glossed text={fb.msg} /></Feedback></div>;
            const back = <button className="btn-ghost dock-back" onClick={() => { if (selected.pa) { setSelected(null); } setChosen(null); setFb(null); }}>{pieces && coarse ? 'Other rules' : 'Back'}</button>;
            return (<>
            <div className="dock-label">{chosen.rule.name}: {chosen.idiom ? 'write the translation' : chosen.isPA ? 'enter the λ-abstraction over ' + traceName(indexVar(chosen.idx)) : chosen.isPM ? 'write the modified predicate' : 'apply β-reduction'}</div>
            {/* S229: as the book sets it out: the rule on a line, and under it each daughter ↝ its translation */}
            <div className={'compose-line' + (chosen.idiom ? ' sl-line' : '')}>
              {chosen.idiom
                ? <>{chosen.rule.from && <span className="sl-rule"><span data-card={'rule:' + chosen.rule.abbr} {...cardStop} className="sl-rule-card"><RuleSchema rule={chosen.rule} /></span></span>}
                    {realChildren(selected.node).map((c, i) => (
                      <React.Fragment key={c.id}>
                        <span className="sl-name">{c.word ? <LeafWord set={set} word={c.word} /> : c.label}</span>
                        <span className="sl-to">↝</span>
                        <span className="sl-formula">{formulaAt(i, getMeaning(c).term)}</span>
                      </React.Fragment>
                    ))}</>
              : chosen.isPM
                ? <><span className="lead">conjoin the sisters →</span>
                    <span className="pm-sisters">
                      {formulaAt(0, chosen.sisters[0].term)}
                      <span className="pm-op" aria-hidden={pieces ? 'true' : undefined}>⊓</span>
                      {formulaAt(1, chosen.sisters[1].term)}
                    </span></>
                : chosen.isPA
                    ? <><span className="lead">abstract over the index <b>{chosen.idx}</b> in →</span>
                        {formulaAt(0, chosen.result.inner)}
                        <span className="lead" style={{marginLeft:6}}>i.e. bind {traceName(indexVar(chosen.idx))} with λ</span></>
                    : <>
                        <span className="lead">combine →</span>
                        {formulaAt(0, chosen.raw || chosen.result.term)}
                      </>
              }
            </div>
            {phone && answerSays}
            <div className={'entry-row' + (pieces ? ' pc-on' : '')} ref={entryRef}>
              {pieces && pieces.answer({ status: fb ? (fb.kind === 'good' ? 'ok' : 'err') : '' })}
              <ExpressionInput value={val} onChange={pieces ? pieces.onType : setVal} onSubmit={check} apiRef={api} autoFocus syntax={set && set.syntax}
                placeholder={pieces ? 'The answer, drawn above: drag pieces of the formula in, or type' : chosen.idiom ? (chosen.rule.key === 'relpro' ? 'Enter λx.…' : chosen.rule.typed ? 'Enter the translation, e.g. [∃x: …](…)' : 'Enter the translation') : chosen.isPA ? 'Enter λ' + traceName(indexVar(chosen.idx)) + '.[…]' : chosen.isPM ? 'Enter the modified predicate λx.[ … ]' : 'Enter the β-reduced result…'}
                status={fb ? (fb.kind === 'good' ? 'ok' : 'err') : ''} go={coarse} />
              <button className="btn btn-primary" onClick={check}>Check<span className="ck-what"> answer</span></button>
            </div>
            {/* S115: under the answer, above the keys. Below them it was out of sight on a phone.
                S183: over it on a phone, where the answer keeps its place over the keys. */}
            {!phone && answerSays}
            {pieces && coarse ? answerKeys(back, isIdiom ? set.idiom : null) : (<>
              {pieces && pieces.keys}
              <div className="dock-tools dt-answer">
                <SymbolPalette enabledOps={allowed && allowed.ops} idiom={isIdiom ? set.idiom : null} syntax={set && set.syntax} touch={coarse} onInsert={(t) => api.current && api.current.insert(t)} />
                <span className="dock-space" style={{ flex: 1 }} />
                {onToggleAnswerTiles && <button className={'btn-ghost tiles-toggle' + (answerTiles ? ' on' : '')} aria-pressed={!!answerTiles} onClick={onToggleAnswerTiles}>{icoL('grid')}Tiles</button>}
                {back}
              </div>
            </>)}
          </>);
        })()}

        {/* S153: at the foot of the dock, so that the rule buttons are off the edge of the screen */}
        {focusMode && !qrPick && !chosen && !((allDone || stuckNode) && !readyIds.length) && (() => {
          const i = readyIds.indexOf(focusNode.id);
          const title = <><i className="fpg-node">{focusNode.label || '•'}</i> <span className="fpg-span">{spanOf(focusNode, 5, set)}</span></>;
          const sub = i > -1 ? 'ready node ' + (i + 1) + ' of ' + readyIds.length
            : readyIds.length ? readyIds.length + (readyIds.length === 1 ? ' node is' : ' nodes are') + ' ready: use the arrows'
            : '';
          return <FocusPager title={title} sub={sub} disabled={!readyIds.length || (readyIds.length === 1 && i === 0)}
            onPrev={() => stepReady(-1)} onNext={() => stepReady(1)} />;
        })()}
      </div>
    </div>
  );
}

/* ---- S91: the Lambda Calculator's other two kinds of exercise ---------- */
// A semantic-types exercise asks for the type of an expression; a
// lambda-conversion exercise asks for its reduction, one conversion at a time,
// with an alphabetic variant first wherever a conversion would capture a
// variable (LCFormat.conversionStep). Both come from Lambda Calculator files
// and keep their work in the same store as a derivation:
// { answer, done } for a type, { steps: [source, …], done } for a conversion.
const lcAssessment = () => { try { const a = window.COMPOSE_CONFIG && window.COMPOSE_CONFIG.assignment; return !!(a && a.mode === 'assessment'); } catch (err) { return false; } };
// a type as the Lambda Calculator writes it: <e,t>, <'a,t>, e*e
function typeToLC(t) {
  if (typeof t === 'string') return t;
  if (!t) return '';
  if (t.var) return "'" + t.var;
  if (t.prod) return typeToLC(t.prod[0]) + '*' + typeToLC(t.prod[1]);
  return '<' + typeToLC(t.from) + ',' + typeToLC(t.to) + '>';
}
function LCExerciseHead({ eyebrow, title, group, problem, onReset, onUndoReset, exNav }) {
  return (
    <div className="prob-head">
      <div className="prob-eyebrow"><span>{eyebrow}</span></div>
      <div className="prob-head-row">
        <ExerciseLine nav={exNav}><ProbTitle><span className="q">{title}</span></ProbTitle></ExerciseLine>
        {onReset && <button className="btn-ghost reset-deriv-btn" title="Reset this exercise" onClick={onReset}>{icoL('rotate-ccw')}Reset</button>}
      </div>
      {onUndoReset && <ResetNotice what="exercise" onUndo={onUndoReset} />}
      {(group && group.directions) || problem.gloss ? (
        <div className="prob-instr">
          {group && group.directions && <span className="prob-sent-text">{group.directions}</span>}
          {problem.gloss && <span className="prob-sent-text"> {problem.gloss}</span>}
        </div>
      ) : null}
    </div>
  );
}
function TypesView({ set, group, problem, work, onWork, onComplete, teacherMode, exNav }) {
  const parsed = React.useMemo(() => D.parseIn(set, problem.src), [set, problem.src]);
  const done = !!(work && work.done);
  const [val, setVal] = useState((work && work.answer) || '');
  const [fb, setFb] = useState(null);
  const [before, setBefore] = useState(null); // S129: what a Reset took away
  useEffect(() => { setVal((work && work.answer) || ''); setFb(null); setBefore(null); }, [problem.id]);
  const typed = D.readType(val);
  function check() {
    setBefore(null);
    if (!typed) { setFb({ kind: 'bad', msg: 'Could not read that type. Write it as <e,t>, as et, or with a type variable as <\'a,t>.' }); return; }
    if (!problem.answerType) { setFb({ kind: 'info', msg: 'COMPOSE could not work out the type of this expression' + (problem.err ? ' (' + problem.err + ')' : '') + ', so it cannot check an answer.' }); return; }
    const right = D.typeAlphaEqual(typed, problem.answerType);
    if (window.StudyLog) window.StudyLog.record('types', { input: val, want: E.typeToStr(problem.answerType), verdict: right ? 'ok' : 'no' });
    if (right) {
      onWork({ answer: val, done: true });
      setFb({ kind: 'good', msg: 'Correct. The expression has type ' + E.typeToStr(problem.answerType) + '.' });
      onComplete && onComplete();
    } else {
      onWork({ answer: val, done });
      setFb({ kind: 'bad', msg: 'That is not the type of this expression.' });
    }
  }
  return (
    <div className="stage lcx-stage">
      <LCExerciseHead exNav={exNav} eyebrow="Semantic type" title="Give the type of the expression" group={group} problem={problem}
        onReset={() => { setBefore(val || done ? { answer: val, done } : null); onWork({ answer: '', done: false }); setVal(''); setFb(null); }}
        onUndoReset={before && (() => { onWork(before); setVal(before.answer); setBefore(null); })} />
      <div className="canvas lcx-canvas">
        <div className="expr-stack">
          <div className="expr-line start">
            {parsed.ok ? <Notation ast={parsed.ast} /> : <span className="lx">{problem.src}</span>}
          </div>
          {!parsed.ok && <Feedback kind="info">COMPOSE could not read this expression: {parsed.error}</Feedback>}
          {done && !fb && <Feedback kind="good">Solved. The expression has type {problem.answerType ? <TypeBadge type={problem.answerType} /> : null}.</Feedback>}
        </div>
      </div>
      <div className="dock">
        <div className="dock-label">Type</div>
        <div className="entry-row">
          <div className={'entry ' + (fb ? (fb.kind === 'good' ? 'ok' : fb.kind === 'bad' ? 'err' : '') : '')}>
            <input value={val} placeholder="<e,t>" aria-label="Type of the expression" spellCheck={false} autoCapitalize="off" autoComplete="off"
              onChange={(e) => setVal(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); check(); } }} />
            {typed && <span className="live"><TypeBadge type={typed} /></span>}
          </div>
          <button className="btn btn-primary" onClick={check}>Check</button>
          {teacherMode && !lcAssessment() && problem.answerType && (
            <button className="btn-ghost" onClick={() => setVal(typeToLC(problem.answerType))}>Show the answer</button>
          )}
        </div>
        {fb && <Feedback kind={fb.kind}>{fb.msg}</Feedback>}
        {exNav && exNav.done && <ExerciseOn nav={exNav} />}
        <div className="sr-only" aria-live="polite">{fb ? fb.msg : ''}</div>
      </div>
    </div>
  );
}
function ConversionView({ set, group, problem, work, onWork, onComplete, teacherMode, exNav }) {
  const start = React.useMemo(() => { const r = D.parseIn(set, problem.src); return r.ok ? r.ast : null; }, [set, problem.src]);
  const steps = (work && Array.isArray(work.steps)) ? work.steps : [];
  const done = !!(work && work.done);
  // the expressions reached: the exercise, then each accepted step
  const chain = React.useMemo(() => {
    const out = start ? [start] : [];
    for (const st of steps) { const r = D.parseIn(set, st); if (r.ok) out.push(r.ast); }
    return out;
  }, [start, steps.join('\n'), set]);
  const current = chain[chain.length - 1];
  const [val, setVal] = useState('');
  const [fb, setFb] = useState(null);
  const api = useRef(null);
  const [before, setBefore] = useState(null); // S129: what a Reset took away
  useEffect(() => { setVal(''); setFb(null); setBefore(null); }, [problem.id]);
  function check() {
    if (!current) return;
    const r = D.parseIn(set, val);
    if (!r.ok) { setFb({ kind: 'bad', msg: window.ComposeFeedback.unreadable(set, val) }); return; }
    const res = D.conversionStep(current, r.ast);
    if (window.StudyLog) window.StudyLog.record('convert', { input: val, verdict: res.ok ? (res.done ? 'done' : String(res.kind || 'ok')) : 'no', why: res.ok ? '' : String(res.msg || ''), x: { step: steps.length } });
    if (!res.ok) { setFb({ kind: 'bad', msg: res.msg }); return; }
    setBefore(null);
    onWork({ steps: res.kind === 'same' ? steps : steps.concat(val.trim()), done: !!res.done });
    setVal(''); setFb({ kind: 'good', msg: res.msg });
    if (res.done) onComplete && onComplete();
    else requestAnimationFrame(() => api.current && api.current.focus());
  }
  // the next step, for the instructor: an alphabetic variant where the first
  // redex would capture a variable, else its conversion
  function showNext() {
    if (!current) return;
    const paths = E.redexPaths(current);
    if (!paths.length) { setVal(D.printIn(set, current)); return; }
    const p0 = paths[0];
    const next = E.betaCaptures(E.nodeAt(current, p0)) ? E.alphaVariantAt(current, p0) : E.reduceAt(current, p0);
    setVal(D.printIn(set, next));
    requestAnimationFrame(() => api.current && api.current.focus());
  }
  const reset = () => { setBefore(steps.length ? { steps, done } : null); onWork({ steps: [], done: false }); setVal(''); setFb(null); };
  return (
    <div className="stage lcx-stage">
      <LCExerciseHead exNav={exNav} eyebrow="Lambda conversion" title="Simplify the expression one lambda conversion at a time" group={group} problem={problem} onReset={reset}
        onUndoReset={before && (() => { onWork(before); setBefore(null); setFb(null); })} />
      <div className="canvas lcx-canvas">
        <div className="expr-stack" aria-label="Conversion steps">
          {!start && <Feedback kind="info">COMPOSE could not read this expression: {problem.err || problem.src}</Feedback>}
          {chain.map((t, i) => (
            <React.Fragment key={i}>
              {i > 0 && <div className="expr-conn" aria-hidden="true" />}
              <div className={'expr-line' + (i === 0 ? ' start' : '')}>
                <span className="step-no">{i === 0 ? 'start' : i}</span>
                <Notation ast={t} />
              </div>
            </React.Fragment>
          ))}
          {done && <><div className="expr-conn" aria-hidden="true" /><Feedback kind="good">Done. No lambda conversion remains.</Feedback>{exNav && <ExerciseOn nav={exNav} />}</>}
        </div>
      </div>
      {!done && current && (
        <div className="dock">
          <div className="dock-label">Next expression</div>
          <div className="entry-row">
            <ExpressionInput value={val} onChange={setVal} onSubmit={check} apiRef={api} syntax={set && set.syntax}
              placeholder="The expression after one conversion"
              status={fb ? (fb.kind === 'good' ? 'ok' : fb.kind === 'bad' ? 'err' : '') : ''} />
            <button className="btn btn-primary" onClick={check}>Check</button>
            {teacherMode && !lcAssessment() && <button className="btn-ghost" onClick={showNext}>Show the next step</button>}
          </div>
          <SymbolPalette syntax={set && set.syntax} enabledOps={set && set.config && set.config.ops} onInsert={(t) => api.current && api.current.insert(t)} />
          {fb && <Feedback kind={fb.kind}>{fb.msg}</Feedback>}
        </div>
      )}
      <div className="sr-only" aria-live="polite">{fb ? fb.msg : ''}</div>
    </div>
  );
}

Object.assign(window, { ExercisePlace, TreeView, layoutTree, TypesView, ConversionView });

/* span: collect leaf words under a node as a compact string */
function spanOf(node, maxWords, set) {
  const words = [];
  (function walk(n) {
    if (!n.children || !n.children.length) {
      const w = window.LCFormat.plainLeaf(n.word); if (!w || /^\d+$/.test(w)) return;
      if (/^t_?\d+$/i.test(w)) { words.push('t'); return; }
      const ix = window.LCFormat.slIndexed(set, w);   // S159: the index stands on the leaf
      const ft = ix ? null : window.LCFormat.slFeature(set, w);
      words.push(ix ? ix.word : ft ? ft.word : w);
    } else { (n.children || []).forEach(walk); }
  })(node);
  const max = maxWords || 5;
  return words.length > max ? words.slice(0, max-1).join(' ') + '…' : words.join(' ');
}

/* readable sentence from the ordered leaf words (skip labels/indices/traces) */
function shiftArrow(op, nodeType) {
  const fmt = (s) => String(s).replace(/</g, '⟨').replace(/>/g, '⟩');
  if (op.computeOutput && nodeType) {
    try {
      const out = op.computeOutput(nodeType);
      if (out != null) return E.typeToStr(nodeType) + ' → ' + E.typeToStr(out);
    } catch (err) {}
  }
  if (op.matchPred) return '⟨α,t⟩ → t';
  if (op.input && op.output) return fmt(op.input) + ' → ' + fmt(op.output);
  return '→';
}
function treeGloss(root) {
  const words = [];
  (function walk(n) {
    if (!n.children || n.children.length === 0) {
      const w = window.LCFormat.plainLeaf(n.word);
      if (w && !/^\d+$/.test(w) && !/^[tw]_?[\d₀-₉]+$/i.test(w)) words.push(w.replace(/-/g, ' '));
      return;
    }
    n.children.forEach(walk);
  })(root);
  return words.join(' ');
}
