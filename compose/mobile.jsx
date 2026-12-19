/* ===========================================================================
   COMPOSE — mobile / responsive primitives
   Shared by ALL four builds (loaded before app.jsx). Nothing here is build-
   specific: app.jsx decides WHEN to use these based on useIsMobile(). Keeping
   the phone layout in the same codebase means every future edit to a view or
   style lands on desktop and mobile at once — no second build to maintain.

   Classic-script scope: these top-level declarations are visible to app.jsx
   (same global lexical environment as components.jsx / views.jsx).
   =========================================================================== */

/* Reactive "are we on a phone-sized screen?" with a manual override.
   The override (lc2-force-layout = 'mobile' | 'desktop') powers the
   "Desktop site" / "Mobile site" switch in the More sheet / Settings. */
function useIsMobile(breakpoint) {
  const bp = breakpoint || 760;
  const compute = () => {
    let forced = null;
    try { forced = localStorage.getItem('lc2-force-layout'); } catch (e) {}
    if (forced === 'desktop') return false;
    if (forced === 'mobile') return true;
    const w = (typeof window !== 'undefined') ? window.innerWidth : 1200;
    return w <= bp;
  };
  const [mobile, setMobile] = React.useState(compute);
  React.useEffect(() => {
    const on = () => setMobile(compute());
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    window.addEventListener('storage', on); // sync across the force-layout toggle
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('orientationchange', on);
      window.removeEventListener('storage', on);
    };
  }, [bp]);
  return mobile;
}

/* Read / set the layout override. Writing dispatches a storage-like event so
   useIsMobile re-evaluates in the same tab (native 'storage' only fires in
   *other* tabs). */
/* Three-way layout mode: 'phone' | 'tablet' | 'desktop'. The forced-layout
   override collapses to phone/desktop only (the More-sheet toggle offers those
   two). S55: tablet gets its own adaptive-drawer chrome between the phone
   breakpoint and the desktop three-column layout. */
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

/* ---- S94: the map strip ---------------------------------------------------
   The whole tree in miniature above the focus view, drawn from the tree's own
   layout: node labels in boxes coloured as in the tree (ready, composed,
   waiting), the words under them, the route from the root to the node in
   focus in the accent colour, and a frame round what the focus view shows.
   A tree too crowded for labels drops the words, then the labels (dots).
   The strip is one control: a tap goes to the nearest node (a word, to its
   mother); Enter, or the corner button, opens the whole tree. */
function treeMapGeometry(layout, W, compact) {
  const nodes = layout.nodes;
  const ys = Array.from(new Set(nodes.map((n) => n.py))).sort((a, b) => a - b);
  const R = ys.length;
  const row = {}; ys.forEach((y, i) => { row[y] = i; });
  const xs = nodes.map((n) => n.px);
  const minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
  const padL = 18, padR = 46;
  const span = Math.max(maxX - minX, 1);
  const usable = Math.max(W - padL - padR, 60);
  const sx = (x) => (maxX === minX ? padL + usable / 2 : padL + (x - minX) / span * usable);
  // the smallest gap between neighbours on one row decides how much is drawn
  let minDx = Infinity, minLeafDx = Infinity;
  const byRow = {};
  nodes.forEach((n) => { (byRow[row[n.py]] = byRow[row[n.py]] || []).push(n); });
  Object.keys(byRow).forEach((r) => {
    const list = byRow[r].slice().sort((a, b) => a.px - b.px);
    for (let i = 1; i < list.length; i++) {
      const d = sx(list[i].px) - sx(list[i - 1].px);
      minDx = Math.min(minDx, d);
      const leafA = !list[i].node.children || !list[i].node.children.length;
      const leafB = !list[i - 1].node.children || !list[i - 1].node.children.length;
      if (leafA && leafB) minLeafDx = Math.min(minLeafDx, d);
    }
  });
  const leafCount = nodes.filter((n) => !n.node.children || !n.node.children.length).length;
  // a short screen (compact) gets a lower strip with smaller boxes
  const HMAX = compact ? 108 : 136, boxH = compact ? 13 : 15, padT = compact ? 7 : 9, padB = compact ? 7 : 9;
  const pitchMax = compact ? 16 : 19, pitchMin = compact ? 14 : 16.5;
  const pitchLabels = R > 1 ? Math.min(pitchMax, (HMAX - padT - padB - boxH) / (R - 1)) : pitchMax;
  let mode = (pitchLabels >= pitchMin && minDx >= 27) ? 'labels' : 'dots';
  const words = mode === 'labels' && leafCount <= 8 && minLeafDx >= 34 && minDx >= 27;
  const dotPitch = compact ? 10 : 13;
  const pitch = mode === 'labels' ? pitchLabels : (R > 1 ? Math.min(dotPitch, (HMAX - padT - padB - 8) / (R - 1)) : dotPitch);
  const top = mode === 'labels' ? padT + boxH / 2 : padT + 4;
  const H = Math.round(top + (R - 1) * pitch + (mode === 'labels' ? boxH / 2 : 4) + padB);
  const pos = {};
  nodes.forEach((n) => {
    const leaf = !n.node.children || !n.node.children.length;
    const label = leaf ? '' : String(n.node.label || '•');
    const bw = mode === 'labels' ? (leaf ? (words ? 40 : 6) : Math.max(24, 8 + 6.4 * Array.from(label).length)) : 8;
    const bh = mode === 'labels' ? (leaf ? (words ? 11 : 6) : boxH) : 8;
    pos[n.node.id] = { x: sx(n.px), y: top + row[n.py] * pitch, leaf, label, bw: compact && !leaf && mode === 'labels' ? bw - 2 : bw, bh, node: n.node };
  });
  return { pos, H, mode, words };
}

function TreeMap({ layout, statusOf, focusId, routeIds, frameIds, onPick, onExpand, focusName, compact }) {
  const boxRef = React.useRef(null);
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
  const g = React.useMemo(() => (layout && layout.nodes && layout.nodes.length ? treeMapGeometry(layout, W, compact) : null), [layout, W, compact]);
  if (!g) return null;
  const route = new Set(routeIds || []);
  const parentOf = {};
  layout.edges.forEach((e) => { if (e.parentId && e.childId) parentOf[e.childId] = e.parentId; });
  const wordOf = (node) => {
    const w = String(node.word || '');
    const tr = w.match(/^t_?(\d+)$/i);
    const t = tr ? 't' + tr[1] : w.replace(/_/g, ' ');
    // (a word is cut to nine characters so neighbours do not run together)
    return Array.from(t).length > 9 ? Array.from(t).slice(0, 8).join('') + '…' : t;
  };
  // the frame: the node in focus and its daughters
  let fx0 = Infinity, fy0 = Infinity, fx1 = -Infinity, fy1 = -Infinity;
  (frameIds || []).forEach((id) => {
    const p = g.pos[id];
    if (!p) return;
    fx0 = Math.min(fx0, p.x - p.bw / 2); fx1 = Math.max(fx1, p.x + p.bw / 2);
    fy0 = Math.min(fy0, p.y - p.bh / 2); fy1 = Math.max(fy1, p.y + p.bh / 2);
  });
  const frame = isFinite(fx0) ? { left: fx0 - 6, top: fy0 - 5, width: fx1 - fx0 + 12, height: fy1 - fy0 + 10 } : null;

  function pick(e) {
    if (e.detail === 0) { onExpand(); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bestD = Infinity;
    Object.keys(g.pos).forEach((id) => {
      const p = g.pos[id];
      const d = Math.hypot(p.x - x, (p.y - y) * 1.4);
      if (d < bestD) { bestD = d; best = id; }
    });
    if (!best) return;
    const target = g.pos[best].leaf ? parentOf[best] : best;
    if (target) onPick(target);
  }

  return (
    <div className={'tmap tmap-' + g.mode + (compact ? ' tmap-compact' : '')} ref={boxRef} style={{ height: g.H }}>
      <button type="button" className="tmap-hit" onClick={pick}
        aria-label={'Map of the tree, with ' + focusName + ' marked. Tap a node to go to it; Enter opens the whole tree.'}>
        <svg width={W} height={g.H} aria-hidden="true" focusable="false">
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
            const cls = 'tm-node tm-' + st + (id === focusId ? ' tm-focus' : '');
            if (p.leaf) {
              return g.words
                ? <text key={id} className="tm-word" x={p.x} y={p.y + 3.5} textAnchor="middle">{wordOf(p.node)}</text>
                : <circle key={id} className="tm-leafdot" cx={p.x} cy={p.y} r={g.mode === 'labels' ? 2.2 : 2} />;
            }
            if (g.mode === 'dots') return <circle key={id} className={cls} cx={p.x} cy={p.y} r={id === focusId ? 4.6 : 3.6} />;
            return (
              <g key={id} className={cls}>
                <rect x={p.x - p.bw / 2} y={p.y - p.bh / 2} width={p.bw} height={p.bh} rx="3.5" />
                <text x={p.x} y={p.y + (compact ? 3 : 3.4)} textAnchor="middle">{p.label}</text>
              </g>
            );
          })}
        </svg>
        {frame && <span className="tmap-frame" aria-hidden="true" style={frame} />}
      </button>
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
function FocusStage({ self, mother, daughters, layout, statusOf, routeIds, onGo, onWhole, onShift,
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

  const word = (d) => (d.trace ? <><i>t</i><sub>{d.trace}</sub></> : d.index ? d.index : <Notation src={d.label} />);
  const chip = (d) => {
    if (d.index) return null;
    // S91: the red X where no rule, shift or raising composes the node
    if (d.stuck) return <span className="node-nocompose" aria-hidden="true"><span className="nc-x">✕</span><span className="nc-text">This does not compose</span></span>;
    if (d.altLeaf && !d.m) return <span className="node-meaning pending is-ready">choose an entry</span>;
    if (d.m && (!d.leaf || showLeaves)) {
      return <><span className="node-meaning"><Notation ast={d.m.term} /></span>
        <span className="node-type-badge"><TypeBadge type={d.m.type} /></span></>;
    }
    if (!d.leaf && !d.m) return <span className={'node-meaning pending' + (d.status === 'ready' ? ' is-ready' : '')}>{d.status === 'ready' ? 'ready' : 'awaiting children'}</span>;
    return null;
  };
  const boxClass = (d, extra) => {
    const c = ['node-box'];
    if (d.status === 'ready' && !d.stuck) c.push('available');
    if (d.stuck) c.push('no-compose');
    if (d.altLeaf && !d.m) c.push('available');
    if (d.m && !d.leaf) c.push('done');
    if (d.leaf && (d.shiftable || (d.m && d.m.shifted))) c.push(d.m && d.m.shifted ? 'shifted' : 'shiftable');
    if (extra) c.push(extra);
    return c.join(' ');
  };
  const boxInner = (d) => (
    <>
      {d.m && !d.m.shifted && !d.leaf && d.m.rule && d.m.rule !== 'lex' && <span className="node-rule-tag">{d.m.rule}</span>}
      {d.m && d.m.shifted && <span className="node-rule-tag shift-tag">{d.m.rule}</span>}
      {d.leaf
        ? <span className={'node-word' + (d.index ? ' node-index' : '')}>{word(d)}</span>
        : <><span className="node-label">{d.label}</span><span className="node-span-label">{d.span}</span></>}
    </>
  );
  const ghost = (g, extraClass) => {
    const face = g.leaf ? (g.trace ? <><i>t</i><sub>{g.trace}</sub></> : (g.index || g.label)) : g.label;
    const cls = 'ft-ghost ftg-' + g.status + (g.leaf ? ' ftg-leaf' : '') + (extraClass ? ' ' + extraClass : '');
    if (g.leaf) return <span key={g.id} className={cls} aria-hidden="true">{face}</span>;
    return (
      <button key={g.id} type="button" className={cls} onClick={() => onGo(g.id)}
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
      <span className="sr-only">Focus view: one node and its daughters, with the map of the tree above. N goes to the next node ready to compose, Shift and N to the previous one, U to the mother.</span>
      <div className="ft-mapbar">
        <TreeMap layout={layout} statusOf={statusOf} focusId={n.id} routeIds={routeIds}
          frameIds={[n.id].concat(kids.map((d) => d.node.id))} onPick={onGo} onExpand={onWhole}
          focusName={(self.label || 'the node') + (self.span ? ', ' + self.span : '')} compact={compact} />
      </div>
      <div key={n.id} className={'ft-tree tree-wrap' + (highlightReady ? ' hl-ready' : '') + (compact ? ' ft-compact' : '') + ' ft-enter-' + (moveDir || 'none')}
        data-focus-label={self.label} data-focus-span={self.span}>
        <p className="sr-only" aria-live="polite">{location}</p>
        {up}
        <div className={'ft-focus' + (mother ? ' has-up' : '')} role="group" aria-label={self.a11y}>
          <div className="node-box-wrap"><div className={boxClass(self, 'ft-focus-box')}>{boxInner(self)}</div></div>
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
            if (!d.leaf) box = <button type="button" className={boxClass(d)} onClick={() => onGo(d.node.id)} aria-label={'Go to ' + d.a11y}>{boxInner(d)}</button>;
            else if (d.altLeaf) box = <button type="button" className={boxClass(d)} onClick={() => onShift(d.node)} aria-label={d.a11y}>{boxInner(d)}</button>;
            else if (d.shiftable || (d.m && d.m.shifted)) box = <button type="button" className={boxClass(d)} onClick={() => onShift(d.node)} aria-label={d.a11y + (d.shiftable ? '. Choose a type-shift' : '. Undo the type-shift')}>{boxInner(d)}{d.shiftable && <span className="shift-dot" aria-hidden="true">⇅</span>}</button>;
            else box = <div className={boxClass(d)} role="group" aria-label={d.a11y}>{boxInner(d)}</div>;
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
      <button className="fpg-btn" onClick={onPrev} disabled={disabled} aria-label="Previous node ready to compose">‹</button>
      <div className="fpg-text" aria-live="off">
        <div className="fpg-title">{title}</div>
        {sub && <div className="fpg-sub">{sub}</div>}
      </div>
      <button className="fpg-btn" onClick={onNext} disabled={disabled} aria-label="Next node ready to compose">›</button>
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
  if (piece && piece.kind === 'functor') html += '<span class="tile-brackets">( )</span>';
  return html;
}

function isCoarsePointer() {
  try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; }
}

/* Pieces of the formula (S95; S93's tile tray before it). The formula a step
   starts from, as the dock shows it, becomes selectable: a tap (or click)
   selects the piece under it, a tap on the selection widens it to the part
   of the formula around it, shift-click selects from the selection to the
   click. The selection is dragged into the answer field or put in at the
   cursor with ↓. Only the formula offers pieces; whatever the result adds is
   typed. The field stays a text field throughout. `fieldRef` holds the entry
   row; the input is found inside it, so ExpressionInput needs no change. On a
   touch screen the field keeps the phone keyboard down (inputmode none) until
   ⌨ asks for it, and ◀ ▶ move the cursor; ⇥ steps out of brackets, ⌫
   deletes by pieces. The piece model and the editing are LCTiles (tiles.js).

   A hook, since the formula sits in the dock's compose line and the keys
   under the field: it returns { formula(i), keys }, or null when the setting
   is off. `models` are LCTiles.model()s, one per formula on the line. */
function usePieces({ models, value, onChange, fieldRef, touch }) {
  const T = window.LCTiles;
  const active = !!(T && models && models.some(Boolean));
  const [sel, setSel] = React.useState(null);
  const [focusTok, setFocusTok] = React.useState(null);
  const [keyboard, setKeyboard] = React.useState(false);
  const [drag, setDrag] = React.useState(null);
  const [said, setSaid] = React.useState('');
  const dragRef = React.useRef(null);
  const suppressClick = React.useRef(false);
  const pending = React.useRef(null);
  const tokRefs = React.useRef({});
  const input = () => (fieldRef.current ? fieldRef.current.querySelector('input') : null);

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
    return [el.selectionStart, el.selectionEnd];
  }
  // The cursor is placed as soon as the new value is in the field, before the
  // next keystroke can arrive (a frame later, a typed letter could land
  // after the brackets).
  const place = (caret, refocus) => {
    const el = input();
    if (!el) return;
    if (refocus) el.focus({ preventScroll: true });
    try { el.setSelectionRange(caret, caret); } catch (e) { /* not focusable */ }
  };
  React.useLayoutEffect(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    place(p.caret, p.refocus);
  }, [value]);
  function apply(r, refocus) {
    if (r.value === value) { place(r.caret, refocus); return; }
    pending.current = { caret: r.caret, refocus };
    onChange(r.value);
  }
  const put = (piece, at, refocus) => {
    const [s, e] = at != null ? [at, at] : selection();
    apply(T.insert(value, s, e, piece), refocus);
  };
  const moveTo = (caret) => apply({ value, caret: Math.max(0, Math.min(value.length, caret)) }, true);

  // where in the field a point falls: the nearest place between characters
  function dropAt(x, y) {
    const el = input();
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (x < r.left - 8 || x > r.right + 8 || y < r.top - 16 || y > r.bottom + 16) return null;
    const cs = getComputedStyle(el);
    const c = dropAt.canvas || (dropAt.canvas = document.createElement('canvas'));
    const ctx = c.getContext('2d');
    ctx.font = cs.font || (cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily);
    const padL = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.borderLeftWidth) || 0);
    const rel = x - r.left - padL + el.scrollLeft;
    const chars = Array.from(value);
    let acc = '', pos = 0, best = 0, bestW = 0, bestD = Infinity;
    for (let i = 0; i <= chars.length; i++) {
      const w = ctx.measureText(acc).width;
      if (Math.abs(w - rel) < bestD) { bestD = Math.abs(w - rel); best = pos; bestW = w; }
      if (i < chars.length) { acc += chars[i]; pos += chars[i].length; }
    }
    return { idx: best, left: r.left + padL + bestW - el.scrollLeft, top: r.top + 6, height: r.height - 12 };
  }

  const pieceFor = (s) => (s && models[s.src] ? T.pieceOf(models[s.src], s.a, s.b) : null);
  const inside = (s, src, i) => !!(s && s.src === src && i >= s.a && i <= s.b);
  function choose(next) {
    setSel(next);
    const p = pieceFor(next);
    setSaid(p ? 'Selected: ' + p.spoken + '.' : 'Nothing selected.');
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
  function putSelected(refocus) {
    const p = pieceFor(sel);
    if (!p) return;
    put(p, null, refocus);
    setSel(null);
    setSaid('Put in: ' + p.spoken + '.');
  }

  function onPointerDown(e, src, i) {
    if (e.button != null && e.button !== 0) return;
    dragRef.current = { src, i, x0: e.clientX, y0: e.clientY, id: e.pointerId, active: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* old browser */ }
  }
  function onPointerMove(e) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.active && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 8) return;
    if (!d.active) {
      d.active = true;
      // a drag takes the selection when it starts on it, else the piece under it
      if (inside(sel, d.src, d.i)) d.sel = sel;
      else { const p = T.pieceAt(models[d.src], d.i); d.sel = { src: d.src, a: p.a, b: p.b }; setSel(d.sel); }
      d.piece = pieceFor(d.sel);
    }
    setDrag({ sel: d.sel, piece: d.piece, x: e.clientX, y: e.clientY, hit: dropAt(e.clientX, e.clientY) });
  }
  function onPointerUp(e) {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || !d.active) return;
    suppressClick.current = true;
    setTimeout(() => { suppressClick.current = false; }, 400);
    const hit = dropAt(e.clientX, e.clientY);
    setDrag(null);
    if (hit && d.piece) { put(d.piece, hit.idx, true); setSel(null); setSaid('Put in: ' + d.piece.spoken + '.'); }
  }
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
  function toggleKeyboard() {
    const el = input();
    const next = !keyboard;
    setKeyboard(next);
    if (!el) return;
    if (next) { el.removeAttribute('inputmode'); el.blur(); el.focus(); }
    else { el.setAttribute('inputmode', 'none'); el.blur(); }
  }
  if (!active) return null;

  const firstSrc = models.findIndex(Boolean);
  const isStop = (src, i) => (focusTok ? focusTok.src === src && focusTok.i === i : src === firstSrc && i === 0);
  function formula(src) {
    const M = models[src];
    if (!M) return null;
    const tok = (t, i) => {
      const on = inside(sel, src, i);
      return (
        <button key={i} type="button" ref={(el) => { tokRefs.current[src + ':' + i] = el; }}
          className={'pc-tok' + (on ? ' pc-sel' : '') + (on && i === sel.a ? ' pc-first' : '') + (on && i === sel.b ? ' pc-last' : '')}
          tabIndex={isStop(src, i) ? 0 : -1} aria-label={T.speak(t.text)} aria-pressed={on}
          onMouseDown={(e) => e.preventDefault()} onFocus={() => setFocusTok({ src, i })}
          onPointerDown={(e) => onPointerDown(e, src, i)} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
          onPointerCancel={() => { dragRef.current = null; setDrag(null); }}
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

  const key = (label, text, onPress, extra) => (
    <button type="button" className="tile-key" aria-label={label} onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => onPress(e)} {...(extra || {})}>{text}</button>
  );
  const cur = () => selection()[0];
  const prevLen = (p) => { const ch = Array.from(value.slice(0, p)).pop(); return ch ? ch.length : 0; };
  const nextLen = (p) => { const ch = Array.from(value.slice(p))[0]; return ch ? ch.length : 0; };
  const dm = drag && models[drag.sel.src];
  const keys = (
    <div className="pc-tray">
      <div className="tile-keys" role="group" aria-label="Putting pieces in, the cursor and deleting">
        {key('Put the selected piece in at the cursor', <>↓<span className="tile-key-word"> put in</span></>, (e) => putSelected(e.detail !== 0), { disabled: !sel, className: 'tile-key pc-put' })}
        {touch && key('Move the cursor left', '◀', () => moveTo(cur() - prevLen(cur())))}
        {touch && key('Move the cursor right', '▶', () => moveTo(cur() + nextLen(cur())))}
        {key('Step out of the brackets', <>⇥<span className="tile-key-word"> out</span></>, () => moveTo(T.stepOut(value, cur())))}
        {key('Delete', '⌫', (e) => { const [s, en] = selection(); apply(T.deleteBack(value, s, en), e.detail !== 0); })}
        {touch && key(keyboard ? 'Hide the keyboard' : 'Type with the keyboard', '⌨', toggleKeyboard, { 'aria-pressed': keyboard, className: 'tile-key' + (keyboard ? ' on' : '') })}
      </div>
      <span className="sr-only" aria-live="polite">{said}</span>
      {drag && dm && (
        <div className="tile-ghost tile" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <span className="lx" dangerouslySetInnerHTML={{ __html: pieceHTML(dm, drag.sel.a, drag.sel.b, drag.piece) }} />
        </div>
      )}
      {drag && drag.hit && <div className="tile-drop" style={{ left: drag.hit.left, top: drag.hit.top, height: drag.hit.height }} aria-hidden="true" />}
    </div>
  );
  return { formula, keys };
}

Object.assign(window, { TreeMap, FocusStage, FocusPager, usePieces, isCoarsePointer });
