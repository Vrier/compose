/* ===========================================================================
   COMPOSE — mobile / responsive primitives
   Shared by ALL four builds (loaded before app.jsx). Nothing here is build-
   specific: app.jsx decides WHEN to use these based on useLayoutMode(). Keeping
   the phone layout in the same codebase means every future edit to a view or
   style lands on desktop and mobile at once — no second build to maintain.

   Classic-script scope: these top-level declarations are visible to app.jsx
   (same global lexical environment as components.jsx / views.jsx).
   =========================================================================== */

/* Read / set the layout override. Writing dispatches a storage-like event so
   useLayoutMode re-evaluates in the same tab (native 'storage' only fires in
   *other* tabs). */
/* Three-way layout mode: 'phone' | 'tablet' | 'desktop'. The forced-layout
   override collapses to phone/desktop only (the More-sheet toggle offers those
   two). S55: tablet gets its own adaptive-drawer chrome between the phone
   breakpoint and the desktop three-column layout. */
function sidewaysPhone() {
  try {
    return window.innerHeight < 500 && window.innerWidth > window.innerHeight
      && Math.min(window.screen.width, window.screen.height) < 540 && window.matchMedia('(pointer: coarse)').matches;
  } catch (e) { return false; }
}
function useLayoutMode(phoneBp, tabletBp) {
  const pbp = phoneBp || 760;
  const tbp = tabletBp || 1180;
  const compute = () => {
    let forced = null;
    try { forced = localStorage.getItem('lc2-force-layout'); } catch (e) {}
    if (forced === 'desktop') return 'desktop';
    if (forced === 'mobile') return 'phone';
    const w = (typeof window !== 'undefined') ? window.innerWidth : 1200;
    if (w <= pbp) return 'phone';
    // S124: a phone held sideways is wide enough for the tablet's layout and
    // far too low for it
    if (w < tbp && sidewaysPhone()) return 'phone';
    if (w < tbp) return 'tablet';
    return 'desktop';
  };
  const [mode, setMode] = React.useState(compute);
  React.useEffect(() => {
    const on = () => setMode(compute());
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('orientationchange', on);
      window.removeEventListener('storage', on);
    };
  }, [pbp, tbp]);
  return mode;
}

function setForceLayout(val) {
  try {
    if (val == null) localStorage.removeItem('lc2-force-layout');
    else localStorage.setItem('lc2-force-layout', val);
  } catch (e) {}
  try { window.dispatchEvent(new Event('resize')); } catch (e) {}
}
function getForceLayout() {
  try { return localStorage.getItem('lc2-force-layout'); } catch (e) { return null; }
}

/* Slide-in panel with a dimmed backdrop.
   side: 'bottom' (default) | 'left' | 'right' | 'full'
   Locks body scroll while open; closes on backdrop tap, ✕ or Esc.
   N6: basic focus management — the first control inside the sheet takes
   focus on open, and focus returns to the opener on close. */
function Sheet({ title, side, onClose, children, footer, className }) {
  const s = side || 'bottom';
  const rootRef = React.useRef(null);
  React.useEffect(() => {
    const opener = document.activeElement;
    try {
      const root = rootRef.current;
      const first = root && (root.querySelector('.sheet-body button, .sheet-body a[href], .sheet-body input, .sheet-body select, .sheet-body textarea')
        || root.querySelector('.sheet-close'));
      if (first && first.focus) first.focus();
    } catch (e) {}
    return () => { try { if (opener && opener.focus) opener.focus(); } catch (e) {} };
  }, []);
  React.useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose && onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  // S61: aria-modal declared it, now make it true — Tab cycles inside the
  // sheet (forward wraps last→first, Shift+Tab first→last) instead of
  // escaping into the background tree.
  const trapTab = (e) => {
    if (e.key !== 'Tab') return;
    const root = rootRef.current;
    if (!root) return;
    const focusables = Array.prototype.slice.call(root.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
      .filter((el) => !el.disabled && !el.hidden && el.getClientRects().length > 0);
    if (!focusables.length) { e.preventDefault(); return; }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const cur = document.activeElement;
    if (e.shiftKey) {
      if (cur === first || !root.contains(cur)) { e.preventDefault(); last.focus(); }
    } else if (cur === last || !root.contains(cur)) { e.preventDefault(); first.focus(); }
  };
  return (
    <div className={'sheet-backdrop sheet-back-' + s} onClick={onClose}>
      <div ref={rootRef} className={'sheet sheet-' + s + (className ? ' ' + className : '')}
        onClick={(e) => e.stopPropagation()} onKeyDown={trapTab}
        role="dialog" aria-modal="true" aria-label={title || 'Panel'}>
        {s === 'bottom' && <div className="sheet-grip" aria-hidden="true"><span /></div>}
        <div className="sheet-head">
          <span className="sheet-title">{title}</span>
          <button className="sheet-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer != null && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>
  );
}

/* S135: how much of a worksheet is solved, as a ring beside its name; a tick
   once it all is. The number stands in words beside it. */
function MbRing({ at, of }) {
  const r = 10, c = 2 * Math.PI * r, all = of > 0 && at >= of;
  return (
    <span className={'mb-ring' + (all ? ' all' : '')} aria-hidden="true">
      <svg viewBox="0 0 26 26" width="26" height="26">
        <circle cx="13" cy="13" r={r} className="mb-ring-in" />
        {at > 0 && !all && <circle cx="13" cy="13" r={r} className="mb-ring-at" strokeDasharray={(c * at / of) + ' ' + c} transform="rotate(-90 13 13)" />}
        {all && <path d="M8.5 13.4l3 3 6-6.4" className="mb-ring-tick" />}
      </svg>
    </span>
  );
}
function MbBar({ at, of }) {
  return <span className="mb-bar" aria-hidden="true"><span style={{ width: (of ? 100 * at / of : 0) + '%' }} /></span>;
}

/* The old MobileTabBar (Exercises/Sets/Lexicon/Rules/More) retired in N6 —
   the tab bar is now app.jsx's mb-tabbar (Derive · Exercises · Reference ·
   Menu, per the mobile prototype). */

/* ===========================================================================
   S92: the phone's focus view and tile answers.

   A tree drawn whole on a phone is shrunk until its nodes are hard to hit
   (a four-leaf tree fits a 390 px screen at about 39%). The focus view shows
   one node and its daughters at reading size instead, drawn as a piece of the
   tree with its neighbours faded round it (S94), under a map strip of the
   whole tree, and the composition rules in the dock below.
   Composing a node moves on to its mother when she is ready, else to the next
   ready node. The whole tree stays one tap away. TreeView (views.jsx) owns
   the state; these components only draw it.

   Answer tiles (S93, the pieces of the formula since S95, usePieces below)
   help with the step that asks for a result: the formula the step starts
   from becomes selectable, and its pieces are dragged or put into the answer
   field, which stays a text field; what the result adds is typed. A setting
   (on by default on a phone, off elsewhere) in app.jsx turns it on. The
   pieces and the editing come from LCTiles (tiles.js).
   =========================================================================== */

/* ---- S94, S181: the map strip ----------------------------------------------
   The whole tree in miniature above the focus view: every node with its
   category, every leaf with its word, the boxes coloured as in the tree
   (ready, composed, waiting), the route from the root to the node in focus in
   the accent colour, and a frame round what the focus view shows.
   The strip lays the tree out for itself, as close as the labels allow, at the
   largest size of type that fits. A tree that does not fit at the smallest is
   drawn at that size, and the strip scrolls to the node in focus.
   The strip is one control: a tap goes to the nearest node (a word, to its
   mother); Enter, or the corner button, opens the whole tree. */
// type size, the most characters of a word, and whether a mother keeps the whole
// width of her daughters clear beside her, so that a frame round them meets no other node
const MAP_SIZES = [[13, 14, true], [12, 12, true], [12, 12], [11, 10, true], [11, 10], [10.5, 9]];
let mapPen = null;
function mapTextWidth(text, font) {
  if (mapPen === null) { try { mapPen = document.createElement('canvas').getContext('2d') || false; } catch (e) { mapPen = false; } }
  const size = parseFloat(font.match(/([\d.]+)px/)[1]);
  if (!mapPen) return Array.from(text).length * size * 0.54;
  mapPen.font = font;
  return mapPen.measureText(text).width;
}
function mapWord(node, most) {
  const w = window.LCFormat.plainLeaf(node.word).replace(/_[A-Z]{2,}$/, '');
  const tr = w.match(/^t_?(\d+)$/i);
  const t = Array.from(tr ? 't' + tr[1] : w.replace(/_/g, ' '));
  return t.length > most ? t.slice(0, most - 1).join('') + '…' : t.join('');
}
function treeMapGeometry(layout, W, compact) {
  const under = new Set(layout.edges.map((e) => e.childId));
  const root = (layout.nodes.find((n) => !under.has(n.node.id)) || layout.nodes[0]).node;
  const isLeaf = (n) => !n.children || !n.children.length;
  // each level is as close to the one above as its type allows, and a level of words closer still
  const levels = [];
  (function walk(n, d) { (levels[d] = levels[d] || []).push(n); (n.children || []).forEach((c) => walk(c, d + 1)); })(root, 0);
  const HMAX = compact ? 112 : 186, PAD = 9, SEP = 8;
  let best = null;
  for (let k = compact ? 1 : 0; k < MAP_SIZES.length; k++) {
    const [size, most, roomy] = MAP_SIZES[k];
    const boxH = Math.round(size + (compact ? 3 : 5));
    const text = {}, w = {};
    levels.forEach((row) => row.forEach((n) => {
      text[n.id] = isLeaf(n) ? mapWord(n, most) : String(n.label || '•');
      w[n.id] = isLeaf(n) ? Math.max(10, mapTextWidth(text[n.id], size + 'px Spectral, serif') + 2)
        : Math.max(boxH + 4, mapTextWidth(text[n.id], 'italic 600 ' + size + 'px Spectral, serif') + 10);
    }));
    // the daughters side by side, as near as their outlines let them stand, the mother over their middle
    const rel = {};
    const place = (n) => {
      const half = w[n.id] / 2, kids = (n.children || []).map(place);
      if (!kids.length) return { l: [-half], r: [half] };
      const at = [0], L = kids[0].l.slice(), R = kids[0].r.slice();
      for (let i = 1; i < kids.length; i++) {
        let x = at[i - 1];
        kids[i].l.forEach((v, d) => { if (d < R.length) x = Math.max(x, R[d] - v + SEP); });
        at.push(x);
        kids[i].l.forEach((v, d) => { L[d] = d < L.length ? Math.min(L[d], v + x) : v + x; R[d] = d < R.length ? Math.max(R[d], kids[i].r[d] + x) : kids[i].r[d] + x; });
      }
      const mid = (at[0] + at[at.length - 1]) / 2;
      n.children.forEach((c, i) => { rel[c.id] = at[i] - mid; });
      if (roomy) return { l: [Math.min(-half, L[0] - mid)].concat(L.map((v) => v - mid)), r: [Math.max(half, R[0] - mid)].concat(R.map((v) => v - mid)) };
      return { l: [-half].concat(L.map((v) => v - mid)), r: [half].concat(R.map((v) => v - mid)) };
    };
    const c = place(root);
    const left = Math.min.apply(null, c.l), wide = Math.max.apply(null, c.r) - left;
    const pitchMin = boxH + (compact ? 5 : 6), pitchMax = boxH + (compact ? 8 : 12);
    const words = levels.map((row) => row.every(isLeaf));
    const gaps = levels.length - 1, less = words.filter(Boolean).length * 3;
    const pitch = gaps ? Math.max(pitchMin, Math.min(pitchMax, (HMAX - 2 * PAD - boxH + less) / gaps)) : pitchMax;
    const ys = []; levels.forEach((row, d) => { ys[d] = d ? ys[d - 1] + pitch - (words[d] ? 3 : 0) : PAD + boxH / 2; });
    const tall = Math.round(ys[ys.length - 1] + boxH / 2 + PAD);
    // the corner button stands over the first 46px of the right-hand side: a tree
    // that reaches it there keeps clear of it all the way down
    const draw = (room) => {
      const k2 = Math.max(1, Math.min(1.5, room / wide));
      const x0 = PAD + Math.max(0, (room - wide * k2) / 2) - left * k2;
      const pos = {};
      (function put(n, x, d) {
        const leaf = isLeaf(n);
        pos[n.id] = { x, y: ys[d], leaf, label: text[n.id], bw: w[n.id], bh: boxH, node: n };
        (n.children || []).forEach((ch) => put(ch, x + rel[ch.id] * k2, d + 1));
      })(root, x0, 0);
      return pos;
    };
    const full = W - 2 * PAD, clear = full - 40;
    const reaches = (pos) => Object.keys(pos).some((id) => pos[id].y - boxH / 2 < 46 && pos[id].x + pos[id].bw / 2 > W - 48);
    let pos = draw(full), fits = wide <= full;
    if (tall > HMAX || reaches(pos)) { pos = draw(clear); fits = wide <= clear; }
    const width = fits ? W : Math.ceil(wide + 2 * PAD + 40);
    best = { pos, W: width, tall, H: Math.min(tall, HMAX), size };
    if (fits && tall <= HMAX) break;
  }
  return best;
}

// S162: `sites` are the landing sites while a phrase is being raised, in the order
// the dock lists them. The map marks each with its number, and a tap goes to the nearest.
function TreeMap({ layout, statusOf, focusId, routeIds, frameIds, onPick, onExpand, focusName, compact, sites, onSite }) {
  const boxRef = React.useRef(null), scrollRef = React.useRef(null), shown = React.useRef(false);
  const [W, setW] = React.useState(358);
  React.useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const measure = () => { const w = el.clientWidth; if (w) setW((old) => (Math.abs(old - w) > 1 ? w : old)); };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // the page's fonts may arrive after the first drawing: measure again
  const [fonts, setFonts] = React.useState(0);
  React.useEffect(() => { const f = document.fonts; if (f && f.status !== 'loaded' && f.ready) f.ready.then(() => setFonts(1)); }, []);
  const g = React.useMemo(() => (layout && layout.nodes && layout.nodes.length ? treeMapGeometry(layout, W, compact) : null), [layout, W, compact, fonts]);
  // the frame: the node in focus and its daughters
  let fx0 = Infinity, fy0 = Infinity, fx1 = -Infinity, fy1 = -Infinity;
  (g ? frameIds || [] : []).forEach((id) => {
    const p = g.pos[id];
    if (!p) return;
    fx0 = Math.min(fx0, p.x - p.bw / 2); fx1 = Math.max(fx1, p.x + p.bw / 2);
    fy0 = Math.min(fy0, p.y - p.bh / 2); fy1 = Math.max(fy1, p.y + p.bh / 2);
  });
  const frame = isFinite(fx0) ? { left: fx0 - 5, top: fy0 - 4, width: fx1 - fx0 + 10, height: fy1 - fy0 + 8 } : null;
  // a tree larger than the strip: the strip follows the node in focus
  const over = !!g && (g.W > W || g.tall > g.H);
  const midX = frame ? frame.left + frame.width / 2 : 0, midY = frame ? frame.top + frame.height / 2 : 0;
  React.useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !over || !frame) return;
    const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    el.scrollTo({ left: midX - el.clientWidth / 2, top: midY - el.clientHeight / 2, behavior: shown.current && !reduce ? 'smooth' : 'auto' });
    shown.current = true;
  }, [over, midX, midY]);
  if (!g) return null;
  const route = new Set(routeIds || []);
  const parentOf = {};
  layout.edges.forEach((e) => { if (e.parentId && e.childId) parentOf[e.childId] = e.parentId; });

  function pick(e) {
    if (e.detail === 0) { onExpand(); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bestD = Infinity;
    const landing = sites && sites.length ? sites.filter((id) => g.pos[id]) : null;
    (landing || Object.keys(g.pos)).forEach((id) => {
      const p = g.pos[id];
      const d = Math.hypot(p.x - x, (p.y - y) * 1.4);
      if (d < bestD) { bestD = d; best = id; }
    });
    if (!best) return;
    if (landing) { onSite(best); return; }
    const target = g.pos[best].leaf ? parentOf[best] : best;
    if (target) onPick(target);
  }

  return (
    <div className={'tmap' + (over ? ' tmap-over' : '') + (g.tall > g.H ? ' tmap-tall' : '')} ref={boxRef} style={{ height: g.H }}>
      <div className="tmap-scroll" ref={scrollRef}>
      <button type="button" className="tmap-hit" onClick={pick} style={{ width: g.W > W ? g.W : '100%', height: g.tall }}
        aria-label={'Map of the tree, with ' + focusName + ' marked. ' + (sites && sites.length ? 'Tap a numbered node to raise the phrase to it.' : 'Tap a node to go to it; Enter opens the whole tree.')}>
        <svg width={g.W} height={g.tall} style={{ fontSize: g.size }} aria-hidden="true" focusable="false">
          {layout.edges.map((e, i) => {
            const a = g.pos[e.parentId], b = g.pos[e.childId];
            if (!a || !b) return null;
            const on = route.has(e.childId) && route.has(e.parentId);
            return <line key={i} className={on ? 'tm-edge tm-route' : 'tm-edge'}
              x1={a.x} y1={a.y + a.bh / 2} x2={b.x} y2={b.y - b.bh / 2} />;
          })}
          {Object.keys(g.pos).map((id) => {
            const p = g.pos[id];
            const st = statusOf(p.node);
            const at = sites ? sites.indexOf(id) : -1;
            const cls = 'tm-node tm-' + st + (id === focusId ? ' tm-focus' : '') + (at !== -1 ? ' tm-site' : '');
            const num = at === -1 ? null : <g className="tm-num"><circle cx={p.x + p.bw / 2 + 2} cy={p.y - p.bh / 2 + 1} r="6.5" /><text x={p.x + p.bw / 2 + 2} y={p.y - p.bh / 2 + 4} textAnchor="middle">{at + 1}</text></g>;
            if (p.leaf) return <text key={id} className="tm-word" x={p.x} y={p.y + g.size * 0.32} textAnchor="middle">{p.label}</text>;
            return (
              <g key={id} className={cls}>
                <rect x={p.x - p.bw / 2} y={p.y - p.bh / 2} width={p.bw} height={p.bh} rx="3.5" />
                <text x={p.x} y={p.y + g.size * 0.32} textAnchor="middle">{p.label}</text>
                {num}
              </g>
            );
          })}
        </svg>
        {frame && <span className="tmap-frame" aria-hidden="true" style={frame} />}
      </button>
      </div>
      <button type="button" className="tmap-expand" onClick={onExpand} aria-label="Open the whole tree" title="Whole tree">
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></svg>
      </button>
    </div>
  );
}

/* ---- S94: the focus view, drawn as a piece of the tree --------------------
   The node in focus and its daughters use the tree's own boxes, rule tags,
   meaning chips, types and ready pills (the classes of views.jsx), at reading
   size. Round them, faded and dashed: the mother and the nearest sister on
   each side above, and the granddaughters below; a tap on one goes there.
   The map strip sits on top. On a move the piece slides in from the side the
   new node lies on (not under reduced motion). TreeView owns the state:
   `self` and each daughter are focusInfo records, `mother` a ghost record
   with its daughters (`kids`, the one in focus marked isFocus). */
function FocusStage({ self, mother, daughters, layout, statusOf, sites, onSite, routeIds, onGo, onWhole, onShift,
  onSwipe, onKeyNav, showLeaves, highlightReady, moveDir, location, compact }) {
  const swipe = React.useRef(null);
  const suppressClick = React.useRef(false);
  const n = self.node;
  const kids = daughters.filter((d) => !d.marker);

  function onPointerDown(e) {
    if (e.pointerType === 'mouse') return;
    swipe.current = { x: e.clientX, y: e.clientY };
  }
  function onPointerUp(e) {
    const s = swipe.current; swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 56 && Math.abs(dy) < 44) {
      suppressClick.current = true;
      setTimeout(() => { suppressClick.current = false; }, 350);
      onSwipe(dx < 0 ? 1 : -1);
    }
  }

  const word = (d) => (d.trace ? <><i>t</i><sub>{d.trace}</sub></> : d.index ? d.index : <><Notation {...window.LC.wordSource(d.label)} />{d.sub && <sub className="leaf-ix">{d.sub}</sub>}</>);
  const chip = (d) => {
    // S114: the formula with the marks the links read (useLinks in views.jsx)
    const shown = d.linked || { part: undefined, term: d.m && d.m.term };
    if (d.index) return null;
    // S91: the red X where no rule, shift or raising composes the node
    if (d.stuck) return <span className="node-nocompose" aria-hidden="true"><span className="nc-x">✕</span><span className="nc-text">This does not compose</span></span>;
    if (d.altLeaf && !d.m) return <span className="node-meaning pending is-ready">{d.toWrite ? 'write its entry' : 'choose an entry'}</span>;
    if (d.m && (!d.leaf || showLeaves)) {
      return <><span className="node-meaning" data-fn={d.node.id} data-part={shown.part}><Notation ast={shown.term} /></span>
        <span className="node-type-badge"><TypeBadge type={d.m.type} m={d.m} /></span></>;
    }
    if (!d.leaf && !d.m) return <span className={'node-meaning pending' + (d.status === 'ready' ? ' is-ready' : '')}>{d.status === 'ready' ? 'ready' : 'awaiting children'}</span>;
    return null;
  };
  const boxClass = (d, extra) => {
    const c = ['node-box'];
    if (d.status === 'ready' && !d.stuck) c.push('available');
    if (d.stuck) c.push('no-compose');
    if (d.altLeaf && !d.m) c.push('available');
    if (d.toWrite && !d.m) c.push('to-write');
    if (d.m && !d.leaf) c.push('done');
    if (d.leaf && (d.shiftable || (d.m && d.m.shifted))) c.push(d.m && d.m.shifted ? 'shifted' : 'shiftable');
    if (extra) c.push(extra);
    return c.join(' ');
  };
  const boxInner = (d) => (
    <>
      {d.m && !d.m.shifted && !d.leaf && d.m.rule && d.m.rule !== 'lex' && <span className="node-rule-tag">{d.m.rule}</span>}
      {d.m && d.m.shifted && <span className="node-rule-tag shift-tag" data-card={d.shiftKey || 'shift'}>{d.m.rule}</span>}
      {d.leaf
        ? <span className={'node-word' + (d.index ? ' node-index' : '')}>{word(d)}</span>
        : <><span className="node-label">{d.label}</span><span className="node-span-label">{d.span}</span></>}
    </>
  );
  const ghost = (g, extraClass) => {
    const face = g.leaf ? (g.trace ? <><i>t</i><sub>{g.trace}</sub></> : (g.index || g.label)) : g.label;
    const cls = 'ft-ghost ftg-' + g.status + (g.leaf ? ' ftg-leaf' : '') + (extraClass ? ' ' + extraClass : '');
    if (g.leaf) return <span key={g.id} data-lkbox={g.id} className={cls} aria-hidden="true">{face}</span>;
    return (
      <button key={g.id} type="button" data-lkbox={g.id} className={cls} onClick={() => onGo(g.id)}
        aria-label={'Go to ' + g.label + (g.span ? ', ' + g.span : '') + (g.status === 'ready' ? ', ready' : g.status === 'done' ? ', composed' : '')}>
        {face}
      </button>
    );
  };

  // above: the mother, and the nearest sister on each side
  let up = null;
  if (mother) {
    const sibs = mother.kids.filter((k) => !k.marker);
    const at = sibs.findIndex((k) => k.isFocus);
    const leftSis = at > 0 ? sibs[at - 1] : null;
    const rightSis = at > -1 && at < sibs.length - 1 ? sibs[at + 1] : null;
    const LX = 13, RX = 87, FX = 50;
    const xs = [FX].concat(leftSis ? [LX] : [], rightSis ? [RX] : []);
    const MX = xs.reduce((a, b) => a + b, 0) / xs.length;
    up = (
      <div className="ft-up" aria-label="Above this node" role="group">
        <svg className="ft-up-lines" viewBox="0 0 100 62" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <line x1={MX} y1="28" x2={FX} y2="46" />
          {leftSis && <line x1={MX} y1="28" x2={LX} y2="62" />}
          {rightSis && <line x1={MX} y1="28" x2={RX} y2="62" />}
        </svg>
        <span className="ft-at" style={{ left: MX + '%', top: 0 }}>{ghost(mother, 'ft-mother')}</span>
        {leftSis && <span className="ft-at" style={{ left: LX + '%', top: 62 }}>{ghost(leftSis, 'ft-sister')}</span>}
        {rightSis && <span className="ft-at" style={{ left: RX + '%', top: 62 }}>{ghost(rightSis, 'ft-sister')}</span>}
      </div>
    );
  }

  return (
    <div className="focus-shell" onPointerDown={onPointerDown} onPointerUp={onPointerUp}
      onPointerCancel={() => { swipe.current = null; }}
      onClickCapture={(e) => { if (suppressClick.current) { e.stopPropagation(); e.preventDefault(); } }}
      onKeyDown={onKeyNav}>
      <span className="sr-only">Focus view: one node and its daughters, with the map of the tree above. N goes to the next node ready to compose, Shift and N to the previous one, U to the mother. I opens a card on the node, or on the daughter that holds the keyboard.</span>
      <div className="ft-mapbar">
        <TreeMap layout={layout} statusOf={statusOf} sites={sites} onSite={onSite} focusId={n.id} routeIds={routeIds}
          frameIds={[n.id].concat(kids.map((d) => d.node.id))} onPick={onGo} onExpand={onWhole}
          focusName={(self.label || 'the node') + (self.span ? ', ' + self.span : '')} compact={compact} />
      </div>
      <div key={n.id} className={'ft-tree tree-wrap' + (highlightReady ? ' hl-ready' : '') + (compact ? ' ft-compact' : '') + ' ft-enter-' + (moveDir || 'none')}
        data-focus-label={self.label} data-focus-span={self.span}>
        <p className="sr-only" aria-live="polite">{location}</p>
        {up}
        <div className={'ft-focus' + (mother ? ' has-up' : '')} role="group" aria-label={self.a11y}>
          <div className="node-box-wrap"><div className={boxClass(self, 'ft-focus-box')} data-lkbox={n.id}>{boxInner(self)}</div></div>
          {chip(self)}
        </div>
        {kids.length > 0 && (
          <svg className="ft-fan" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            {kids.map((d, i) => <line key={d.node.id} x1="50" y1="0" x2={(i + 0.5) * 100 / kids.length} y2="30" />)}
          </svg>
        )}
        <div className="ft-kids" style={{ gridTemplateColumns: 'repeat(' + Math.max(kids.length, 1) + ', minmax(0, 1fr))' }}>
          {kids.map((d) => {
            const grand = (d.kids || []).filter((g) => !g.marker);
            let box;
            if (!d.leaf) box = <button type="button" data-lkbox={d.node.id} className={boxClass(d)} onClick={() => onGo(d.node.id)} aria-label={'Go to ' + d.a11y}>{boxInner(d)}</button>;
            else if (d.altLeaf) box = <button type="button" data-lkbox={d.node.id} className={boxClass(d)} onClick={() => onShift(d.node)} aria-label={d.a11y}>{boxInner(d)}</button>;
            else if (d.shiftable || (d.m && d.m.shifted)) box = <button type="button" data-lkbox={d.node.id} className={boxClass(d)} onClick={() => onShift(d.node)} aria-label={d.a11y + (d.shiftable ? '. Choose a type-shift' : '. Undo the type-shift')}>{boxInner(d)}{d.shiftable && <span className="shift-dot" aria-hidden="true">{ico('type-shift', 14)}</span>}</button>;
            else box = <div data-lkbox={d.node.id} className={boxClass(d)} role="group" aria-label={d.a11y}>{boxInner(d)}</div>;
            return (
              <div key={d.node.id} className={'ft-col' + (d.leaf ? ' node-leaf' : '')}>
                <div className="node-box-wrap">{box}</div>
                {chip(d)}
                {grand.length > 0 && (
                  <>
                    <svg className="ft-fan ft-fan-ghost" viewBox="0 0 100 22" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                      {grand.map((g, i) => <line key={g.id} x1="50" y1="0" x2={(i + 0.5) * 100 / grand.length} y2="22" />)}
                    </svg>
                    <div className="ft-grand" style={{ gridTemplateColumns: 'repeat(' + grand.length + ', minmax(0, 1fr))' }}>
                      {grand.map((g) => <span key={g.id} className="ft-grand-cell">{ghost(g)}</span>)}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* The dock's first row in the focus view: the ready nodes, one after another. */
function FocusPager({ title, sub, onPrev, onNext, disabled }) {
  return (
    <div className="focus-pager">
      <button className="fpg-btn" onClick={onPrev} disabled={disabled} aria-label="Previous node ready to compose">{ico('chevron-left', 22)}</button>
      <div className="fpg-text" aria-live="off">
        <div className="fpg-title">{title}</div>
        {sub && <div className="fpg-sub">{sub}</div>}
      </div>
      <button className="fpg-btn" onClick={onNext} disabled={disabled} aria-label="Next node ready to compose">{ico('chevron-right', 22)}</button>
    </div>
  );
}

/* A token of the formula drawn as the term printer draws it: a name in the
   notation's own spelling (italic variables, subscript indices), a binder's
   variable, an operator, a bracket. */
function pieceTokHTML(text) {
  const E = window.LC;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const first = Array.from(text)[0];
  const isName = (s) => /^[A-Za-z][A-Za-z0-9_'‘’′]*$/.test(s);
  try {
    if ('λ∀∃ι'.indexOf(first) > -1 && isName(text.slice(first.length))) return '<span class="lx-binder">' + esc(first) + E.toHTML({ t: 'sym', name: text.slice(first.length) }) + '</span>';
    if (isName(text)) return E.toHTML({ t: 'sym', name: text });
  } catch (e) { /* plain text */ }
  if ('()[]'.indexOf(text) > -1) return '<span class="lx-paren">' + esc(text) + '</span>';
  if ('∧∨→↔=≠<>≤⊆⊕⊓¬∂∗'.indexOf(text) > -1) return '<span class="lx-op">' + esc(text) + '</span>';
  return esc(text);
}
function pieceHTML(M, a, b, piece) {
  let html = '';
  for (let k = a; k <= b; k++) {
    if (k > a) html += M.text.slice(M.toks[k - 1].e, M.toks[k].s).replace(/ /g, '&nbsp;');
    html += pieceTokHTML(M.toks[k].text);
  }
  if (piece && piece.kind === 'functor') html += '<span class="tile-brackets">' + (piece.gaps && piece.gaps !== '()' ? piece.gaps.replace(/\((?=[,)])/g, '( ').replace(/, (?=\))/g, ',  ') : '( )').replace(/ /g, '&nbsp;') + '</span>';
  return html;
}

function isCoarsePointer() {
  try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; }
}

/* The answer, arranged in place (S96). Drawn as the formula above is drawn,
   from the text of the answer field, which stays in the page (hidden, still
   the one the screen reader and the keyboard use, and the one checked): its
   cursor and its selection are drawn here, typing lands at the cursor, and
   the pointer works on the drawing (usePieces). Each token carries its
   character offsets (data-s, data-e) for the drop place. */
function PieceAnswer({ value, input, status, placeholder, boxRef, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, dragSpan }) {
  const [, setTick] = React.useState(0);
  React.useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    document.addEventListener('selectionchange', bump);
    const el = input();
    const evs = ['select', 'keyup', 'focus', 'blur', 'input', 'mouseup'];
    if (el) evs.forEach((ev) => el.addEventListener(ev, bump));
    return () => { document.removeEventListener('selectionchange', bump); if (el) evs.forEach((ev) => el.removeEventListener(ev, bump)); };
  }, []);
  const T = window.LCTiles;
  const el = input();
  const focused = !!el && document.activeElement === el;
  let s = el && el.selectionStart != null ? el.selectionStart : value.length;
  let e = el && el.selectionEnd != null ? el.selectionEnd : s;
  if (s > value.length || e > value.length) s = e = value.length;
  const range = e > s;
  const toks = T.tokensAt(value);
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const out = [];
  let caretDone = range;
  const caret = (k) => <span key={'c' + k} className={'pa-caret' + (focused ? ' on' : '')} />;
  const inDrag = (a, b) => dragSpan && a >= dragSpan[0] && b <= dragSpan[1];
  // a stretch of the text from a to b: a token (typeset) or the space between
  const piece = (a, b, i) => {
    const text = value.slice(a, b);
    const sel = range && a >= s && b <= e;
    const cls = (i == null ? 'pa-gap' : 'pa-tok') + (sel ? ' pa-sel' : '') + (inDrag(a, b) ? ' pa-dragging' : '');
    const data = i == null ? {} : { 'data-i': i, 'data-s': a, 'data-e': b };
    if (!caretDone && s >= a && s < b) {
      caretDone = true;
      if (s === a) return [caret(a), <span key={a} className={cls} {...data} dangerouslySetInnerHTML={{ __html: i == null ? esc(text) : pieceTokHTML(text) }} />];
      return [<span key={a} className={cls + ' pa-split'} {...data}>{text.slice(0, s - a)}{caret(a)}{text.slice(s - a)}</span>];
    }
    return [<span key={a} className={cls} {...data} dangerouslySetInnerHTML={{ __html: i == null ? esc(text) : pieceTokHTML(text) }} />];
  };
  let at = 0;
  toks.forEach((t, i) => {
    if (t.s > at) out.push(...piece(at, t.s, null));
    // empty brackets show a slot to drop the argument in, with the cursor
    // in it when it is there; so does each gap of a predicate of several places
    const prev = toks[i - 1];
    if (prev && ((prev.e === t.s && prev.text === '[' && t.text === ']') || ((prev.text === '(' || prev.text === ',') && (t.text === ')' || t.text === ',')))) {
      const here = !caretDone && s === t.s;
      if (here) caretDone = true;
      out.push(<span key={'slot' + t.s} className="pa-slot" data-s={t.s} data-e={t.s}>{here && caret('slot')}</span>);
    }
    out.push(...piece(t.s, t.e, i));
    at = t.e;
  });
  if (at < value.length) out.push(...piece(at, value.length, null));
  if (!caretDone) out.push(caret('end'));
  return (
    <div ref={boxRef} className={'pa-answer lx' + (status ? ' ' + status : '') + (focused ? ' focus' : '')} aria-hidden="true"
      onMouseDown={(ev) => ev.preventDefault()}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}>
      {!value && <span className="pa-placeholder">{placeholder}</span>}
      {out}
    </div>
  );
}

/* Pieces of the formula (S95), arranged in the answer (S96). The formula a
   step starts from, as the dock shows it, becomes selectable: a tap (or
   click) selects the piece under it, a tap on the selection widens it to the
   part of the formula around it, shift-click selects from the selection to
   the click. The selection is dragged into the answer, put in at the cursor
   with ↓, or put in by a tap on its place in the answer. The answer is drawn
   as the formula is (PieceAnswer): a tap there places the cursor or selects a
   piece of the answer (a tap on the selection widens it), and a piece of the
   answer is dragged to another place or out of the answer to take it away.
   Only the formula offers pieces; whatever the result adds is typed, at the
   cursor, and & ~ -> \lambda become their symbols as they are typed. The
   answer field stays in the page underneath: `fieldRef` holds the entry row
   and the input is found inside it, so ExpressionInput needs no change. On a
   touch screen it keeps the phone keyboard down (inputmode none) until a tap
   on the answer's free space or ⌨ asks for it (S106), and ◀ ▶ move the cursor; ⇥ steps out of brackets, ⌫ deletes
   the selection or the piece before the cursor. The models and the editing
   are LCTiles (tiles.js).

   A hook, since the formula sits in the dock's compose line and the answer
   and keys below it: it returns { formula(i), answer(opts), keys, onType },
   or null when the setting is off. `models` are LCTiles.model()s, one per
   formula on the line. With `free` (S109, an entry the student writes) there
   is no formula to take pieces from: the answer and its keys work alone. */
function usePieces({ models, value, onChange, fieldRef, touch, syntax, free, merges }) {
  const T = window.LCTiles;
  const E = window.LC;
  const active = !!(T && (free || (models && models.some(Boolean))));
  const [sel, setSel] = React.useState(null);
  const [focusTok, setFocusTok] = React.useState(null);
  const [keyboard, setKeyboard] = React.useState(false);
  const [drag, setDrag] = React.useState(null);
  const [said, setSaid] = React.useState('');
  const dragRef = React.useRef(null);
  const suppressClick = React.useRef(false);
  const pending = React.useRef(null);
  const tokRefs = React.useRef({});
  const ansRef = React.useRef(null);
  const input = () => (fieldRef.current ? fieldRef.current.querySelector('.entry input') : null);
  // S106: the phone keyboard. It stays down while pieces are dragged and comes
  // up when the answer is tapped to type (or with ⌨); it stays up while
  // pieces are dragged too, and goes when the phone's own key hides it or the
  // answer loses focus. While it is up the page is fitted to the part of the
  // screen the keyboard leaves (html.kb-up, --vvh, --vvt; themes.css S106).
  const raisingRef = React.useRef(false);
  const shrunkRef = React.useRef(false);
  function showKeyboard(on) {
    const el = input();
    setKeyboard(on);
    if (!el) return;
    raisingRef.current = true;
    if (on) { el.removeAttribute('inputmode'); el.blur(); el.focus({ preventScroll: true }); }
    // S183: the cursor stays in the answer, so that the keys go on from it
    else { el.setAttribute('inputmode', 'none'); el.blur(); el.focus({ preventScroll: true }); }
    raisingRef.current = false;
  }
  React.useEffect(() => {
    const row = fieldRef.current;
    if (!row || !touch || !active) return;
    const onOut = () => {
      if (raisingRef.current) return;
      setTimeout(() => { const el = input(); if (el && document.activeElement === el) return; setKeyboard(false); }, 0);
    };
    row.addEventListener('focusout', onOut);
    return () => row.removeEventListener('focusout', onOut);
  }, [active, touch]);
  // S183: the sentence and the map stay over the answer while there is room;
  // where the formula and the answer need it, they step aside (html.kb-tight)
  function tighten() {
    const root = document.documentElement, row = fieldRef.current, dock = row && row.closest('.dock');
    if (!dock || !root.classList.contains('kb-up')) return;
    root.classList.remove('kb-tight');
    if (dock.scrollHeight > dock.clientHeight + 1) root.classList.add('kb-tight');
  }
  React.useLayoutEffect(() => { if (keyboard && touch) tighten(); });
  React.useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    if (!(keyboard && touch && active)) return;
    root.classList.add('kb-up');
    shrunkRef.current = false;
    // S183: the screen is fitted to the keyboard's last height at once, and to
    // its real one when it has come, so that the answer moves once
    let guess = 0;
    try { guess = Number(localStorage.getItem('lc2-kb-height')) || 0; } catch (e) { /* private mode */ }
    if (!vv || vv.height < window.innerHeight * 0.85 || guess > window.innerHeight * 0.6) guess = 0;
    const wait = guess ? setTimeout(() => { guess = 0; fit(); }, 900) : 0;
    const fit = () => {
      const real = vv ? vv.height : window.innerHeight;
      if (vv && real < window.innerHeight * 0.85 && vv.scale === 1) { guess = 0; try { localStorage.setItem('lc2-kb-height', String(Math.round(window.innerHeight - real))); } catch (e) { /* private mode */ } }
      const h = guess ? window.innerHeight - guess : real;
      root.style.setProperty('--vvh', Math.round(h) + 'px');
      root.style.setProperty('--vvt', Math.round(vv ? vv.offsetTop : 0) + 'px');
      // the keyboard came up and has gone again by the phone's own key
      const full = window.innerHeight;
      if (real < full * 0.85) shrunkRef.current = true;
      else if (shrunkRef.current && real > full * 0.92) { shrunkRef.current = false; showKeyboard(false); }
      tighten();
    };
    fit();
    if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
    return () => {
      if (vv) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); }
      clearTimeout(wait);
      root.classList.remove('kb-up', 'kb-tight');
      root.style.removeProperty('--vvh'); root.style.removeProperty('--vvt');
    };
  }, [keyboard, touch, active]);

  // S183: with the tiles off the field is an ordinary one, and the page is fitted
  // to the keyboard for as long as that one covers a part of it
  React.useEffect(() => {
    const vv = window.visualViewport, root = document.documentElement;
    if (active || !touch || !vv) return;
    const off = () => { root.classList.remove('kb-up', 'kb-tight'); root.style.removeProperty('--vvh'); root.style.removeProperty('--vvt'); };
    const fit = () => {
      const el = input();
      if (!el || document.activeElement !== el || vv.height > window.innerHeight * 0.85) { off(); return; }
      root.classList.add('kb-up');
      root.style.setProperty('--vvh', Math.round(vv.height) + 'px'); root.style.setProperty('--vvt', Math.round(vv.offsetTop) + 'px');
      tighten();
    };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); off(); };
  }, [active, touch]);

  React.useEffect(() => { setSel(null); setFocusTok(null); setSaid(''); }, [models]);
  React.useEffect(() => {
    const el = input();
    if (!el) return;
    if (active && touch && !keyboard) el.setAttribute('inputmode', 'none'); else el.removeAttribute('inputmode');
  });
  React.useEffect(() => () => { const el = input(); if (el) el.removeAttribute('inputmode'); }, []);

  function selection() {
    const el = input();
    if (!el || el.selectionStart == null) return [value.length, value.length];
    return [Math.min(el.selectionStart, value.length), Math.min(el.selectionEnd, value.length)];
  }
  // The cursor (or a selection) is placed as soon as the new value is in the
  // field, before the next keystroke can arrive.
  const place = (a, refocus, b) => {
    const el = input();
    if (!el) return;
    if (refocus || document.activeElement !== el) el.focus({ preventScroll: true });
    try { el.setSelectionRange(a, b == null ? a : b); } catch (e) { /* not focusable */ }
  };
  React.useLayoutEffect(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    place(p.caret, p.refocus, p.end);
  }, [value]);
  function apply(r, refocus) {
    if (r.value === value) { place(r.caret, refocus); return; }
    pending.current = { caret: r.caret, refocus };
    onChange(r.value);
  }
  const put = (piece, at, refocus) => {
    const [s, e] = at != null ? [at, at] : selection();
    apply((merges && T.beside(value, s, e, piece, models)) || T.insert(value, s, e, piece), refocus);
  };
  const moveTo = (caret) => apply({ value, caret: Math.max(0, Math.min(value.length, caret)) }, true);
  // typing in the field: & ~ -> \lambda … become their symbols as typed
  function onType(v) {
    const el = input();
    const c = el && el.selectionStart != null ? el.selectionStart : v.length;
    // S185: the comma or the bracket that stands there already. The field takes
    // its old text back after this event, and the cursor is placed then.
    const over = T.typeOver(value, v, c);
    if (over) { onChange(value); queueMicrotask(() => place(over.caret)); return; }
    const conv = syntax === 'lc' ? E.lcToUnicode : E.asciiToUnicode;
    const r = T.convertTyped(v, c, conv);
    if (r.value !== v) pending.current = { caret: r.caret, refocus: false };
    onChange(r.value);
  }

  // the place in the answer nearest a point: the edge of a token
  function dropAt(x, y, force) {
    const box = ansRef.current;
    if (!box) return null;
    const r = box.getBoundingClientRect();
    if (!force && (x < r.left - 12 || x > r.right + 12 || y < r.top - 24 || y > r.bottom + 24)) return null;
    const els = box.querySelectorAll('[data-s]');
    const pad = parseFloat(getComputedStyle(box).paddingLeft) || 10;
    if (!els.length) return { idx: value.length, left: r.left + pad, top: r.top + 8, height: Math.max(20, r.height - 16) };
    let best = null;
    els.forEach((tok) => {
      const tr = tok.getBoundingClientRect();
      const dy = Math.max(0, Math.abs((tr.top + tr.bottom) / 2 - y) - tr.height / 2);
      const a = +tok.dataset.s, b = +tok.dataset.e;
      // an empty slot is one place, at its middle
      const edges = a === b ? [[(tr.left + tr.right) / 2, a]] : [[tr.left, a], [tr.right, b]];
      for (const [xx, o] of edges) {
        const d = Math.abs(xx - x) + 3 * dy;
        if (!best || d < best.d) best = { d, idx: o, left: xx, top: tr.top, height: tr.height };
      }
    });
    return best;
  }

  const pieceFor = (s) => (s && models[s.src] ? T.pieceOf(models[s.src], s.a, s.b) : null);
  const inside = (s, src, i) => !!(s && s.src === src && i >= s.a && i <= s.b);
  function choose(next) {
    setSel(next);
    const p = pieceFor(next);
    setSaid(p ? 'Selected: ' + p.spoken + '. Drag it into the answer, tap its place there, or put it in.' : 'Nothing selected.');
  }
  function tapToken(src, i, shift) {
    const M = models[src];
    if (!M) return;
    if (shift && sel && sel.src === src) { const c = T.cover(M, sel.a, sel.b, i, i); choose({ src, a: c.a, b: c.b }); return; }
    if (inside(sel, src, i)) {
      const g = T.grow(M, sel.a, sel.b);
      choose(g ? { src, a: g.a, b: g.b } : null);
      return;
    }
    const p = T.pieceAt(M, i);
    choose(p ? { src, a: p.a, b: p.b } : null);
  }
  function putSelected(refocus, at) {
    const p = pieceFor(sel);
    if (!p) return;
    put(p, at, refocus);
    setSel(null);
    setSaid('Put in: ' + p.spoken + '.');
  }
  // a tap in the answer: put the selected piece of the formula there, or
  // select a piece of the answer (widening the selection), or place the cursor
  function tapAnswer(i, x, y) {
    if (sel) { const hit = dropAt(x, y, true); putSelected(true, hit ? hit.idx : null); return; }
    if (i == null) {
      // a tap on the answer's free space places the cursor there to type
      const hit = dropAt(x, y, true);
      if (touch && !keyboard) showKeyboard(true);
      place(hit ? hit.idx : value.length, true);
      return;
    }
    const L = T.loose(value);
    const [s, e] = selection();
    const t = L.toks[i];
    if (!t) return;
    if (e > s && t.s >= s && t.e <= e) {
      const cur = T.tokensIn(L, s, e);
      const g = cur && T.grow(L, cur.a, cur.b);
      if (g) { const [a, b] = T.offsets(L, g.a, g.b); place(a, true, b); }
      else place(e, true);
      return;
    }
    const p = T.loosePiece(L, i);
    const [a, b] = T.offsets(L, p.a, p.b);
    place(a, true, b);
  }

  function onPointerDown(e, origin, src, i) {
    if (e.button != null && e.button !== 0) return;
    suppressClick.current = false; // a click after a drag comes before any new press
    if (origin === 'ans') {
      const t = e.target.closest && e.target.closest('[data-i]'); i = t ? +t.dataset.i : null;
      // S106: no mouse events after a touch here. A tap that brings the
      // keyboard up moves the dock, and its mousedown would land beside the
      // answer and take the focus (and the keyboard) away again.
      if (e.pointerType === 'touch') e.preventDefault();
    }
    dragRef.current = { origin, src, i, x0: e.clientX, y0: e.clientY, id: e.pointerId, active: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* old browser */ }
  }
  function onPointerMove(e) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.active && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 8) return;
    if (!d.active) {
      if (d.origin === 'ans' && d.i == null) { dragRef.current = null; return; }
      d.active = true;
      if (d.origin === 'src') {
        // a drag takes the selection when it starts on it, else the piece under it
        if (inside(sel, d.src, d.i)) d.sel = sel;
        else { const p = T.pieceAt(models[d.src], d.i); d.sel = { src: d.src, a: p.a, b: p.b }; setSel(d.sel); }
        d.piece = pieceFor(d.sel);
        d.html = pieceHTML(models[d.src], d.sel.a, d.sel.b, d.piece);
      } else {
        // a piece of the answer: the selection when it starts on it
        const L = T.loose(value);
        const [s, en] = selection();
        const t = L.toks[d.i];
        let span;
        if (en > s && t.s >= s && t.e <= en) { const c = T.tokensIn(L, s, en); span = c ? T.offsets(L, c.a, c.b) : [s, en]; }
        else { const p = T.loosePiece(L, d.i); span = T.offsets(L, p.a, p.b); }
        d.span = span;
        const c = T.tokensIn(L, span[0], span[1]);
        d.html = c ? pieceHTML(L, c.a, c.b) : '';
        place(span[0], false, span[1]);
      }
    }
    const hit = dropAt(e.clientX, e.clientY);
    setDrag({ origin: d.origin, html: d.html, span: d.span, x: e.clientX, y: e.clientY, hit });
  }
  function onPointerUp(e) {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    if (!d.active) {
      if (d.origin === 'ans') tapAnswer(d.i, e.clientX, e.clientY);
      return;
    }
    suppressClick.current = true;
    const hit = dropAt(e.clientX, e.clientY);
    setDrag(null);
    if (d.origin === 'src') {
      if (hit && d.piece) { put(d.piece, hit.idx, true); setSel(null); setSaid('Put in: ' + d.piece.spoken + '.'); }
      return;
    }
    if (hit) apply(T.moveSpan(value, d.span[0], d.span[1], hit.idx), true);
    else { apply(T.removeSpan(value, d.span[0], d.span[1]), true); setSaid('Taken out of the answer.'); }
  }
  const cancel = () => { dragRef.current = null; setDrag(null); };
  function onClick(e, src, i) {
    if (suppressClick.current) { suppressClick.current = false; return; }
    tapToken(src, i, e.shiftKey);
  }
  function onKeyDown(e, src, i) {
    const M = models[src];
    const go = (j) => { e.preventDefault(); const k = Math.max(0, Math.min(M.toks.length - 1, j)); setFocusTok({ src, i: k }); const el = tokRefs.current[src + ':' + k]; if (el) el.focus(); };
    if (e.key === 'ArrowRight') go(i + 1);
    else if (e.key === 'ArrowLeft') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(M.toks.length - 1);
    else if (e.key === 'Escape' && sel) { e.preventDefault(); e.stopPropagation(); choose(null); } // else the dock's Escape goes back
  }
  if (!active) return null;

  const firstSrc = (models || []).findIndex(Boolean);
  const isStop = (src, i) => (focusTok ? focusTok.src === src && focusTok.i === i : src === firstSrc && i === 0);
  function formula(src) {
    const M = models && models[src];
    if (!M) return null;
    const tok = (t, i) => {
      const on = inside(sel, src, i), bd = M.bound && M.bound[i];
      return (
        <button key={i} type="button" ref={(el) => { tokRefs.current[src + ':' + i] = el; }} data-b={bd ? bd.b : undefined}
          className={'pc-tok' + (bd ? ' lk' : '') + (on ? ' pc-sel' : '') + (on && i === sel.a ? ' pc-first' : '') + (on && i === sel.b ? ' pc-last' : '')}
          tabIndex={isStop(src, i) ? 0 : -1} aria-label={T.speak(t.text)} aria-pressed={on}
          onMouseDown={(e) => e.preventDefault()} onFocus={() => setFocusTok({ src, i })}
          onPointerDown={(e) => onPointerDown(e, 'src', src, i)} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
          onPointerCancel={cancel}
          onClick={(e) => onClick(e, src, i)} onKeyDown={(e) => onKeyDown(e, src, i)}
          dangerouslySetInnerHTML={{ __html: pieceTokHTML(t.text) }} />
      );
    };
    // tokens with no space between them stay on one line, as a word does;
    // a line breaks only where the printed formula has a space
    const out = [];
    let run = [];
    M.toks.forEach((t, i) => {
      const gap = i > 0 ? M.text.slice(M.toks[i - 1].e, t.s) : '';
      if (gap) {
        out.push(<span key={'w' + i} className="pc-word">{run}</span>);
        out.push(<span key={'g' + i} className={'pc-gap' + (inside(sel, src, i) && sel.a < i ? ' pc-sel' : '')} aria-hidden="true">{gap}</span>);
        run = [];
      }
      run.push(tok(t, i));
    });
    out.push(<span key="wend" className="pc-word">{run}</span>);
    return (
      <span className="pc-formula lx" role="group" aria-label="The formula, in pieces: select a piece, then drag it into the answer or put it in with the put in key">{out}</span>
    );
  }
  const answer = (opts) => (
    <PieceAnswer value={value} input={input} status={opts && opts.status} boxRef={ansRef}
      placeholder={(opts && opts.placeholder) || (touch ? 'Drag pieces here' : 'Drag pieces of the formula here')}
      dragSpan={drag && drag.origin === 'ans' ? drag.span : null}
      onPointerDown={(e) => onPointerDown(e, 'ans')} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={cancel} />
  );

  const key = (label, text, onPress, extra) => (
    <button type="button" className="tile-key" aria-label={label} onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => onPress(e)} {...(extra || {})}>{text}</button>
  );
  const cur = () => selection()[0];
  const prevLen = (p) => { const ch = Array.from(value.slice(0, p)).pop(); return ch ? ch.length : 0; };
  const nextLen = (p) => { const ch = Array.from(value.slice(p))[0]; return ch ? ch.length : 0; };
  const del = (e) => { const [s, en] = selection(); apply(en > s ? T.removeSpan(value, s, en) : T.deleteBack(value, s, en), e.detail !== 0); };
  const putKey = !free && key('Put the selected piece in at the cursor', <>↓<span className="tile-key-word"> put in</span></>, (e) => putSelected(e.detail !== 0), { disabled: !sel, className: 'tile-key pc-put' });
  const outKey = key('Go to the next gap, or out of the brackets', <>⇥<span className="tile-key-word"> out</span></>, () => moveTo(T.stepOut(value, cur())));
  const leftKey = touch && key('Move the cursor left', '◀', () => moveTo(cur() - prevLen(cur())));
  const rightKey = touch && key('Move the cursor right', '▶', () => moveTo(cur() + nextLen(cur())));
  const moving = (
    <>
      <span className="sr-only" aria-live="polite">{said}</span>
      {drag && (
        <div className={'tile-ghost tile' + (drag.origin === 'ans' && !drag.hit ? ' pa-out' : '')} style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <span className="lx" dangerouslySetInnerHTML={{ __html: drag.html }} />
          {drag.origin === 'ans' && !drag.hit && <span className="pa-out-mark">✕</span>}
        </div>
      )}
      {drag && drag.hit && <div className="tile-drop" style={{ left: drag.hit.left, top: drag.hit.top, height: drag.hit.height }} aria-hidden="true" />}
    </>
  );
  const keys = (
    <div className="pc-tray">
      <div className="tile-keys" role="group" aria-label={free ? 'The cursor and deleting' : 'Putting pieces in, the cursor and deleting'}>
        {putKey}{leftKey}{rightKey}{outKey}{key('Delete', '⌫', del)}
      </div>
      {!touch && moving}
    </div>
  );
  /* S183: on a touch screen one switch under the answer says what stands below
     it, in the same place both ways: the tiles, or the phone's keyboard with a
     row of the symbols it lacks. `more` are the step's other buttons, `symbols`
     draws the palette, `letters` is LCFormat.answerLetters. */
  const swap = (label, icon, on, to) => (
    <button type="button" className={'ak-way' + (on ? ' on' : '')} aria-pressed={on} onMouseDown={(e) => e.preventDefault()} onClick={() => { if (!on) showKeyboard(to); }}>{icon}{label}</button>
  );
  const letterKey = (n, kind) => (
    <button key={n} type="button" className={'ak-letter ak-' + kind} aria-label={'Insert ' + T.speak(n)} onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => { const [s, en] = selection(); apply(T.insert(value, s, en, { kind: 'name', insert: n, spoken: T.speak(n) }), e.detail !== 0); }}><span className="lx" dangerouslySetInnerHTML={{ __html: pieceTokHTML(n) }} /></button>
  );
  const panel = ({ more, symbols, letters }) => (
    <div className={'ak' + (keyboard ? ' ak-kb' : '')}>
      <div className="ak-bar">
        <div className="ak-switch" role="group" aria-label="Answer with">
          {swap('Tiles', ico('grid', 16), !keyboard, false)}
          {swap('Keyboard', ico('keyboard', 18), keyboard, true)}
        </div>
        <div className="ak-more">{more}</div>
      </div>
      {keyboard ? (
        <div className="ak-strip">
          <div className="ak-scroll">{symbols(true)}{leftKey}{rightKey}</div>
          {sel ? putKey : outKey}
        </div>
      ) : (
        <>
          {keys}
          <div className="ak-symbols">{symbols(false)}</div>
          {letters && letters.vars.length + letters.names.length > 0 && (
            <div className="ak-letters" role="group" aria-label="Letters: the variables, then the names in this sentence">
              {letters.vars.map((n) => letterKey(n, 'var'))}{letters.names.map((n) => letterKey(n, 'name'))}
            </div>
          )}
        </>
      )}
      {moving}
    </div>
  );
  return { formula, answer, keys, panel, onType, keyboard };
}

Object.assign(window, { treeMapGeometry, TreeMap, FocusStage, FocusPager, PieceAnswer, usePieces, isCoarsePointer });
