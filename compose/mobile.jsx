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

   The tile tray (S93, TileTray below) helps with the step that asks for a
   result: the pieces of the unreduced term and of the result, tapped or
   dragged into the answer field, which stays a text field. A setting (on by
   default on a phone, off elsewhere) in app.jsx turns it on. The pieces and
   the editing come from LCTiles (tiles.js).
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
  const statusText = self.stuck ? 'does not compose' : self.status === 'done' ? 'composed' : self.status === 'ready' ? 'ready' : 'waiting';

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
        <section className={'focus-mother fm-' + self.status + (self.stuck ? ' fm-nocompose' : '')} aria-labelledby="focus-mother-head">
          <div className="fm-head" id="focus-mother-head">
            <span className="fm-label">{n.label || '•'}</span>
            <span className="fm-span">{self.span}</span>
            <span className="fm-status">{ruleTag(self.m)}<span>{statusText}</span></span>
          </div>
          {self.m
            ? <div className="fm-meaning">{meaning(self.m)}</div>
            : self.stuck
              ? <div className="fm-slot fm-nocompose-slot"><span className="nc-x" aria-hidden="true">✕</span><span>This does not compose</span></div>
            : self.status === 'ready'
              ? <div className="fm-slot">its meaning goes here</div>
              : kids.some((d) => d.altLeaf && !d.m)
                ? <div className="fm-wait">Choose an entry for {kids.filter((d) => d.altLeaf && !d.m).map((d) => d.label).join(' and ')}: tap the word below.</div>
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
                {!d.m && !d.leaf && <span className={'fk-status fk-' + d.status}>{d.stuck ? 'does not compose' : d.status === 'ready' ? 'ready' : 'waiting'}</span>}
                {!d.m && d.altLeaf && <span className="fk-status fk-ready">choose an entry</span>}
                {!d.leaf && <span className="fk-go" aria-hidden="true">›</span>}
                {d.leaf && (d.shiftable || (d.m && d.m.shifted)) && <span className="fk-go" aria-hidden="true">⇅</span>}
              </>
            );
            const cls = 'fk-card fk-' + d.status + (d.leaf ? ' fk-leaf' : '') + (d.index ? ' fk-index' : '');
            if (!d.leaf) return <button key={d.node.id} className={cls} onClick={() => onGo(d.node.id)} aria-label={'Go to ' + d.a11y}>{body}</button>;
            if (d.altLeaf) return <button key={d.node.id} className={cls} onClick={() => onShift(d.node)} aria-label={d.a11y + '. Choose an entry'}>{body}</button>;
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
   subscript indices, the notation's own spelling), a predicate with its
   brackets, anything else as text. */
function tileFaceHTML(tile) {
  const E = window.LC;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const t = tile.face;
  const first = Array.from(t)[0];
  const isName = (s) => /^[A-Za-z][A-Za-z0-9_'‘’′]*$/.test(s);
  let html = esc(t);
  try {
    if (tile.kind === 'binder' && isName(t.slice(first.length))) html = esc(first) + E.toHTML({ t: 'sym', name: t.slice(first.length) });
    else if (isName(t)) html = E.toHTML({ t: 'sym', name: t });
  } catch (e) { /* plain text */ }
  if (tile.kind === 'functor') html += '<span class="tile-brackets">( )</span>';
  return html;
}

function isCoarsePointer() {
  try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; }
}

/* Answer tiles under the answer field (S93). A tile is tapped or clicked to
   go in at the cursor, or dragged to a place in the field; the field stays a
   text field, so typing works throughout. `fieldRef` holds the entry row; the
   input is found inside it, so ExpressionInput needs no change. On a touch
   screen the field keeps the phone keyboard down (inputmode none) until ⌨
   asks for it, and ◀ ▶ move the cursor. ⇥ steps out of brackets, ⌫ deletes by
   pieces. Editing is LCTiles (tiles.js). */
function TileTray({ tiles, value, onChange, fieldRef, touch }) {
  const T = window.LCTiles;
  const [keyboard, setKeyboard] = React.useState(false);
  const [drag, setDrag] = React.useState(null);
  const dragRef = React.useRef(null);
  const suppressClick = React.useRef(false);
  const input = () => (fieldRef.current ? fieldRef.current.querySelector('input') : null);

  React.useEffect(() => {
    const el = input();
    if (!el) return;
    if (touch && !keyboard) el.setAttribute('inputmode', 'none'); else el.removeAttribute('inputmode');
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
  const pending = React.useRef(null);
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
  const put = (tile, at, refocus) => {
    const [s, e] = at != null ? [at, at] : selection();
    apply(T.insert(value, s, e, tile), refocus);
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

  function onPointerDown(e, tile) {
    if (e.button != null && e.button !== 0) return;
    dragRef.current = { tile, x0: e.clientX, y0: e.clientY, id: e.pointerId, active: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* old browser */ }
  }
  function onPointerMove(e) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.active && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 8) return;
    d.active = true;
    setDrag({ tile: d.tile, x: e.clientX, y: e.clientY, hit: dropAt(e.clientX, e.clientY) });
  }
  function onPointerUp(e) {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || !d.active) return;
    suppressClick.current = true;
    setTimeout(() => { suppressClick.current = false; }, 400);
    const hit = dropAt(e.clientX, e.clientY);
    setDrag(null);
    if (hit) put(d.tile, hit.idx, true);
  }
  function onClick(e, tile) {
    if (suppressClick.current) { suppressClick.current = false; return; }
    put(tile, null, e.detail !== 0);
  }
  function toggleKeyboard() {
    const el = input();
    const next = !keyboard;
    setKeyboard(next);
    if (!el) return;
    if (next) { el.removeAttribute('inputmode'); el.blur(); el.focus(); }
    else { el.setAttribute('inputmode', 'none'); el.blur(); }
  }
  const key = (label, text, onPress, extra) => (
    <button type="button" className="tile-key" aria-label={label} onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => onPress(e)} {...(extra || {})}>{text}</button>
  );
  const cur = () => selection()[0];
  const prevLen = (p) => { const ch = Array.from(value.slice(0, p)).pop(); return ch ? ch.length : 0; };
  const nextLen = (p) => { const ch = Array.from(value.slice(p))[0]; return ch ? ch.length : 0; };

  return (
    <div className="tile-tray-wrap">
      <div className="tile-tray" role="group" aria-label="Answer tiles, inserted at the cursor">
        {tiles.map((t) => (
          <button key={t.key} type="button" className={'tile tile-' + t.kind} aria-label={t.spoken}
            onMouseDown={(e) => e.preventDefault()}
            onPointerDown={(e) => onPointerDown(e, t)} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
            onPointerCancel={() => { dragRef.current = null; setDrag(null); }}
            onClick={(e) => onClick(e, t)}>
            <span className="lx" aria-hidden="true" dangerouslySetInnerHTML={{ __html: tileFaceHTML(t) }} />
          </button>
        ))}
      </div>
      <div className="tile-keys" role="group" aria-label="Cursor and deleting">
        {touch && key('Move the cursor left', '◀', () => moveTo(cur() - prevLen(cur())))}
        {touch && key('Move the cursor right', '▶', () => moveTo(cur() + nextLen(cur())))}
        {key('Step out of the brackets', <>⇥<span className="tile-key-word"> out</span></>, () => moveTo(T.stepOut(value, cur())))}
        {key('Delete', '⌫', (e) => { const [s, en] = selection(); apply(T.deleteBack(value, s, en), e.detail !== 0); })}
        {touch && key(keyboard ? 'Hide the keyboard' : 'Type with the keyboard', '⌨', toggleKeyboard, { 'aria-pressed': keyboard, className: 'tile-key' + (keyboard ? ' on' : '') })}
      </div>
      {drag && (
        <div className="tile-ghost tile" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <span className="lx" dangerouslySetInnerHTML={{ __html: tileFaceHTML(drag.tile) }} />
        </div>
      )}
      {drag && drag.hit && <div className="tile-drop" style={{ left: drag.hit.left, top: drag.hit.top, height: drag.hit.height }} aria-hidden="true" />}
    </div>
  );
}

Object.assign(window, { MiniTree, FocusStage, FocusPager, TileTray, isCoarsePointer });
