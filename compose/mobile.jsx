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
   one node and its daughters at reading size instead, with the path to it, a
   thumbnail of the whole tree, and the composition rules in the dock below.
   Composing a node moves on to its mother when she is ready, else to the next
   ready node. The whole tree stays one tap away. TreeView (views.jsx) owns
   the state; these components only draw it.

   The tile answer is for the step that asks for a result: the pieces of the
   unreduced term and of the result, once each, tapped in order, so the phone
   keyboard never covers the tree. Typing stays one tap away. The pieces come
   from LCTiles (tiles.js).
   =========================================================================== */

/* A thumbnail of the whole tree, one dot per node: filled when composed,
   outlined in the accent when ready, ringed where the focus is. */
function MiniTree({ layout, statusOf, focusId }) {
  if (!layout || !layout.nodes || !layout.nodes.length) return null;
  const W = 72, H = 34;
  const xs = layout.nodes.map((n) => n.px), ys = layout.nodes.map((n) => n.py);
  const minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
  const minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
  const spanX = Math.max(maxX - minX, 1), spanY = Math.max(maxY - minY, 1);
  const s = Math.min((W - 12) / spanX, (H - 12) / spanY);
  const ox = (W - spanX * s) / 2, oy = (H - spanY * s) / 2;
  const at = {};
  layout.nodes.forEach((n) => { at[n.node.id] = [ox + (n.px - minX) * s, oy + (n.py - minY) * s]; });
  return (
    <svg className="mini-tree" width={W} height={H} viewBox={'0 0 ' + W + ' ' + H} aria-hidden="true" focusable="false">
      {layout.edges.map((e, i) => {
        const a = at[e.parentId], b = at[e.childId];
        return a && b ? <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} /> : null;
      })}
      {layout.nodes.map(({ node }) => {
        const p = at[node.id];
        const st = statusOf(node);
        return (
          <React.Fragment key={node.id}>
            <circle className={'mt-' + st} cx={p[0]} cy={p[1]} r={node.id === focusId ? 3.6 : 2.6} />
            {node.id === focusId && <circle className="mt-ring" cx={p[0]} cy={p[1]} r={6} />}
          </React.Fragment>
        );
      })}
    </svg>
  );
}

/* One node and its daughters. `self` and each of `daughters` is
   { node, leaf, index, trace, marker, m, status, label, span, shiftable,
     a11y, waitingFor } from TreeView's focusInfo. */
function FocusStage({ self, path, daughters, layout, statusOf, onGo, onWhole, onShift, onReset,
  canRaise, onRaise, onSwipe, onKeyNav, showLeaves }) {
  const swipe = React.useRef(null);
  const suppressClick = React.useRef(false);
  const n = self.node;
  const word = (d) => (d.trace ? <><i>t</i><sub>{d.trace}</sub></> : d.label);
  const meaning = (m) => (m ? <span className="fc-meaning"><Notation ast={m.term} /><TypeBadge type={m.type} /></span> : null);
  const ruleTag = (m) => (m && m.rule && m.rule !== 'lex' ? <span className="fc-rule">{m.rule}</span> : null);
  const crumbs = path.length > 2 ? [path[0], null].concat(path.slice(-1)) : path;
  const kids = daughters.filter((d) => !d.marker);
  const statusText = self.status === 'done' ? 'composed' : self.status === 'ready' ? 'ready' : 'waiting';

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

  return (
    <div className="focus-shell" onPointerDown={onPointerDown} onPointerUp={onPointerUp}
      onPointerCancel={() => { swipe.current = null; }}
      onClickCapture={(e) => { if (suppressClick.current) { e.stopPropagation(); e.preventDefault(); } }}
      onKeyDown={onKeyNav}>
      <span className="sr-only">Focus view: one node and its daughters. N goes to the next node ready to compose, Shift and N to the previous one, U to the mother.</span>
      <div className="focus-top">
        <nav className="focus-path" aria-label="Path to this node">
          {crumbs.map((p, i) => (p
            ? <React.Fragment key={p.id}>
                <button className="fp-step" onClick={() => onGo(p.id)}
                  aria-label={'Go up to ' + (p.label || 'node') + (p.span ? ', ' + p.span : '')}>{p.label || '•'}</button>
                <span className="fp-sep" aria-hidden="true">›</span>
              </React.Fragment>
            : <React.Fragment key={'gap' + i}><span className="fp-gap" aria-hidden="true">…</span><span className="fp-sep" aria-hidden="true">›</span></React.Fragment>))}
          <span className="fp-here" aria-current="location">{n.label || '•'}</span>
        </nav>
        <button className="focus-whole" onClick={onWhole}>
          <MiniTree layout={layout} statusOf={statusOf} focusId={n.id} />
          <span>Whole tree</span>
        </button>
      </div>

      <div className="focus-body">
        <section className={'focus-mother fm-' + self.status} aria-labelledby="focus-mother-head">
          <div className="fm-head" id="focus-mother-head">
            <span className="fm-label">{n.label || '•'}</span>
            <span className="fm-span">{self.span}</span>
            <span className="fm-status">{ruleTag(self.m)}<span>{statusText}</span></span>
          </div>
          {self.m
            ? <div className="fm-meaning">{meaning(self.m)}</div>
            : self.status === 'ready'
              ? <div className="fm-slot">its meaning goes here</div>
              : <div className="fm-wait">Waiting for {self.waitingFor.join(' and ') || 'its daughters'}. Tap a daughter to go to it.</div>}
          {(self.m || canRaise) && (
            <div className="fm-actions">
              {self.m && self.shiftable && <button className="btn-ghost fm-act" onClick={() => onShift(n)}>⇅ Type-shift</button>}
              {self.m && self.m.shifted && !self.shiftable && <button className="btn-ghost fm-act" onClick={() => onShift(n)}>Undo shift</button>}
              {canRaise && <button className="btn-ghost fm-act" onClick={onRaise}>⤒ Raise</button>}
              {self.m && <button className="btn-ghost fm-act" onClick={() => onReset(n)}>↺ Reset this node</button>}
            </div>
          )}
        </section>

        {kids.length > 0 && (
          <svg className="focus-edges" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            {kids.map((d, i) => <line key={d.node.id} x1="50" y1="0" x2={(i + 0.5) * 100 / kids.length} y2="20" />)}
          </svg>
        )}
        <div className={'focus-kids fk-n' + Math.min(kids.length, 4)}>
          {kids.map((d) => {
            const body = (
              <>
                <span className="fk-head">
                  <span className={d.leaf ? 'fk-word' : 'fk-label'}>{d.index ? 'index ' + d.index : word(d)}</span>
                  {ruleTag(d.m)}
                </span>
                {!d.leaf && <span className="fk-span">{d.span}</span>}
                {d.m && (!d.leaf || showLeaves) && meaning(d.m)}
                {!d.m && !d.leaf && <span className={'fk-status fk-' + d.status}>{d.status === 'ready' ? 'ready' : 'waiting'}</span>}
                {!d.leaf && <span className="fk-go" aria-hidden="true">›</span>}
                {d.leaf && (d.shiftable || (d.m && d.m.shifted)) && <span className="fk-go" aria-hidden="true">⇅</span>}
              </>
            );
            const cls = 'fk-card fk-' + d.status + (d.leaf ? ' fk-leaf' : '') + (d.index ? ' fk-index' : '');
            if (!d.leaf) return <button key={d.node.id} className={cls} onClick={() => onGo(d.node.id)} aria-label={'Go to ' + d.a11y}>{body}</button>;
            if (d.shiftable || (d.m && d.m.shifted)) return <button key={d.node.id} className={cls} onClick={() => onShift(d.node)} aria-label={d.a11y + (d.shiftable ? '. Choose a type-shift' : '. Undo the type-shift')}>{body}</button>;
            return <div key={d.node.id} className={cls} role="group" aria-label={d.a11y}>{body}</div>;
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

/* A tile's face: a name as the term printer draws it (italic variables,
   subscript indices, the notation's own spelling), anything else as text. */
function tileFaceHTML(t) {
  const E = window.LC;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const first = Array.from(t)[0];
  const isName = (s) => /^[A-Za-z][A-Za-z0-9_'‘’′]*$/.test(s);
  try {
    if ('λ∀∃ι'.indexOf(first) > -1 && isName(t.slice(first.length))) return esc(first) + E.toHTML({ t: 'sym', name: t.slice(first.length) });
    if (isName(t)) return E.toHTML({ t: 'sym', name: t });
  } catch (e) { /* plain text below */ }
  return esc(t);
}

/* Builds an answer from tiles. `placed` is the list of tiles in order; each
   placed tile removes itself when tapped. */
function TileAnswer({ tiles, placed, onChange, onCheck, onType, onBack, status }) {
  const T = window.LCTiles;
  const trayRef = React.useRef(null);
  React.useEffect(() => {
    const el = trayRef.current && trayRef.current.querySelector('button');
    if (el) el.focus({ preventScroll: true });
  }, []);
  const add = (t) => onChange(placed.concat([t]));
  const removeAt = (i) => onChange(placed.slice(0, i).concat(placed.slice(i + 1)));
  const spoken = placed.map((t) => T.speak(t)).join(' ');
  return (
    <div className="tile-answer" onKeyDown={(e) => {
      if (e.key === 'Backspace' && placed.length) { e.preventDefault(); onChange(placed.slice(0, -1)); }
    }}>
      <div className="tile-entry-row">
        <div className={'tile-slot ' + (status || '')} role="group" aria-label={placed.length ? 'Your answer: ' + spoken : 'Your answer is empty'}>
          {placed.length === 0 && <span className="tile-empty">Tap the tiles in order</span>}
          {placed.map((t, i) => (
            <button key={i} className="tile tile-placed" onClick={() => removeAt(i)} aria-label={'Remove ' + T.speak(t)}>
              <span className="lx" aria-hidden="true" dangerouslySetInnerHTML={{ __html: tileFaceHTML(t) }} />
            </button>
          ))}
          <span className="tile-caret" aria-hidden="true" />
        </div>
        <button className="tile-del" onClick={() => onChange(placed.slice(0, -1))} disabled={!placed.length} aria-label="Delete the last tile">⌫</button>
      </div>
      <div className="tile-tray" role="group" aria-label="Tiles" ref={trayRef}>
        {tiles.map((t) => (
          <button key={t} className="tile" onClick={() => add(t)} aria-label={T.speak(t)}>
            <span className="lx" aria-hidden="true" dangerouslySetInnerHTML={{ __html: tileFaceHTML(t) }} />
          </button>
        ))}
      </div>
      <div className="tile-actions">
        <button className="btn btn-primary tile-check" onClick={onCheck} disabled={!placed.length}>Check answer</button>
        <button className="btn-ghost tile-type" onClick={onType}>⌨ Type it</button>
        <button className="btn-ghost tile-back" onClick={onBack}>Back</button>
      </div>
    </div>
  );
}

Object.assign(window, { MiniTree, FocusStage, FocusPager, TileAnswer });
