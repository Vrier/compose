/* ===========================================================================
   COMPOSE — shared modal components (RulesModal + RulesContent)
   Used by app.jsx in both desktop and mobile layouts (the UI is responsive —
   there is no separate mobile shell). Defines window-global React components.

   N3 (S31): the rule inventory itself lives in RulesContent so the desktop
   right panel's Rules tab and the (mobile) RulesModal render the SAME
   information from one source — student read-only cards, or the teacher
   toggles when readOnly is false.
   ========================================================================= */

/* ---- RulesContent — the shared rule inventory ------------------------- */
function RulesContent({ allowed, setAllowed, toggleRule, toggleShift, readOnly }) {
  // S86: a worksheet in the aps idiom lists the book's rules of translation,
  // as set in its file; the FA/PM/PA toggles do not apply to it.
  if (allowed && allowed.idiom === 'aps' && window.LCFormat && window.LCFormat.SL_RULES) {
    const R = window.LCFormat.SL_RULES;
    const WHEN = {
      merge: 'Resolves on choosing the rule. Where a quantifier takes its scope, you write the translation.',
      predcon: 'Resolves on choosing the rule.',
      conj: 'Resolves on choosing the rule.',
      idx: 'You write the translation, with the index as the variable.',
      relpro: 'You write the translation, abstracting over the index.',
      evex: 'You write the translation, with the index as the variable.',
    };
    return (
      <div className="rules-student-view">
        {['merge', 'predcon', 'idx', 'conj', 'relpro', 'evex'].filter((k) => allowed[k]).map((k) => (
          <div key={k} className="rsv-rule-card">
            <div className="rsv-rule-hdr"><span className="rsv-name">{R[k].name}</span></div>
            <div className="rsv-rule-desc">{R[k].desc}</div>
            <div className="rsv-rule-when"><span className="rsv-when-label">How to use:</span> {WHEN[k]}</div>
          </div>
        ))}
        <div className="rsv-rule-card">
          <div className="rsv-rule-hdr"><span className="rsv-name">Wellformedness Filter</span></div>
          <div className="rsv-rule-desc">A potential translation is a translation only if it is a well-formed expression of SL (3). A rule the filter refuses is marked in red with the reason.</div>
        </div>
      </div>
    );
  }
  const shiftOnCount = window.LCData.SHIFTERS.filter(s => allowed.shift && allowed.shift[s.key]).length;
  const groups = {};
  for (const s of window.LCData.SHIFTERS) { if (!groups[s.group]) groups[s.group] = []; groups[s.group].push(s); }
  const [openGrps, setOpenGrps] = React.useState(() => Object.fromEntries(Object.keys(groups).map(g => [g, false])));
  if (readOnly) return (
    <div className="rules-student-view">
      {[['fa','Function Application','FA','A function of type ⟨A,B⟩ combines with its argument of type A, producing type B — the fundamental composition rule.','Select a parent node once both children have meanings; FA triggers when types compose correctly.'],
        ['pm','Predicate Modification','PM','Two sisters of the same predicate type ⟨A,t⟩ combine conjunctively: λx.[F(x) ∧ G(x)].','For intersective adjectives modifying nouns. Select the parent, choose PM, then enter the conjoined predicate.'],
        ['nn','Non-branching Node','NN','A single-child node automatically inherits its child’s meaning.','Select a node with one daughter once the daughter has a meaning, then choose NN. Nothing has to be typed.'],
        ['pa','Predicate Abstraction','PA','At a λ-binder (LP) node, abstracts over the variable of the trace, such as x₁, to produce a predicate of type ⟨e,t⟩.','After Quantifier Raising: select the LP node, choose PA, then enter λx₁.[inner meaning], with the index of the trace.'],
        ['ifa','Intensional Function Application','IFA','One sister has type ⟨⟨s,σ⟩,τ⟩ — it takes the intension of its sister, wrapping it as λw₀.β. Applies to attitude verbs (believes, seeks) and modal heads.','Select the parent once both children have meanings. IFA fires when a head requires an intensional argument ⟨s,σ⟩.']]
        .filter(([k]) => allowed[k])
        .map(([k,name,abbr,desc,when]) => {
          // S90: Auto-resolve non-branching does this rule's work
          const auto = k === 'nn' && allowed.autoNN;
          return (
          <div key={k} className={'rsv-rule-card' + (auto ? ' auto-faded' : '')}>
            <div className="rsv-rule-hdr"><span className="rsv-abbr">{abbr}</span><span className="rsv-name">{name}</span>{auto && <span className="rsv-auto-tag">Automatic</span>}</div>
            <div className="rsv-rule-desc">{desc}</div>
            <div className="rsv-rule-when"><span className="rsv-when-label">How to use:</span> {auto ? 'Applied automatically while Auto-resolve non-branching is on (the View menu, above the tree).' : when}</div>
          </div>
          );
        })}
      {window.LCData.SHIFTERS.some(s => allowed.shift && allowed.shift[s.key]) && <>
        <div className="rsv-section-head">Type-shifting</div>
        {window.LCData.SHIFTERS.filter(s => allowed.shift && allowed.shift[s.key]).map(s => (
          <div key={s.key} className="rsv-shift-card">
            <div className="rsv-rule-hdr"><span className="rsv-abbr rsv-abbr-shift">{s.abbr||s.key.toUpperCase()}</span><span className="rsv-name">{s.name}</span></div>
            <div className="rsv-rule-desc">{s.desc}</div>
          </div>
        ))}
      </>}
      {allowed.qr && (
        <div className="rsv-rule-card">
          <div className="rsv-rule-hdr"><span className="rsv-abbr">QR</span><span className="rsv-name">Quantifier Raising</span></div>
          <div className="rsv-rule-desc">Moves a generalized-quantifier DP above an S node, leaving a coindexed trace and an LP binder for Predicate Abstraction.</div>
          <div className="rsv-rule-when"><span className="rsv-when-label">How to use:</span> Once a DP has a generalized-quantifier meaning, a drag handle appears. Drag it to the ⇑ QR site above S.</div>
        </div>
      )}
    </div>
  );
  return (
    <div className="rules-body">
      <div className="rules-sec-label">Composition rules</div>
      {[['fa','Function Application','Apply a function ⟨A,B⟩ to its argument A.'],
        ['pm','Predicate Modification','Conjoin two ⟨A,t⟩ predicates pointwise. Answer is always prompted.'],
        ['nn','Non-branching Node','A one-child node inherits its child’s meaning.'],
        ['pa','Predicate Abstraction','λ-abstract over a trace’s index (movement / QR).'],
        ['ifa','Intensional Function Application','Head of type ⟨⟨s,σ⟩,τ⟩ takes the intension λw₀.β of its sister — for modals, attitude verbs, intensional objects.']
      ].map(([k,name,desc]) => (
        <label key={k} className={'rule-opt'+(allowed[k]?' on':'')+(k === 'nn' && allowed.autoNN ? ' auto-faded' : '')}>
          <input type="checkbox" checked={!!allowed[k]} onChange={() => toggleRule(k)} />
          <span className="ro-box" /><span className="ro-text"><span className="ro-name">{name}</span><span className="ro-desc">{desc}{k === 'nn' && allowed.autoNN ? ' Applied automatically while Auto-resolve non-branching is on.' : ''}</span></span>
        </label>
      ))}
      <label className={'rule-opt'+(allowed.qr?' on':'')}>
        <input type="checkbox" checked={!!allowed.qr} onChange={() => setAllowed({...allowed, qr: !allowed.qr, pa: allowed.qr ? allowed.pa : true })} />
        <span className="ro-box" /><span className="ro-text"><span className="ro-name">Quantifier Raising</span><span className="ro-desc">Drag a generalized-quantifier DP above S, leaving a coindexed trace and an LP binder for Predicate Abstraction.</span></span>
      </label>
      <div className="rules-sec-label">Type-shifting <span className="ro-count">{shiftOnCount} on</span></div>
      {Object.entries(groups).map(([grp, shifters]) => {
        const onCount = shifters.filter(s => allowed.shift && allowed.shift[s.key]).length;
        return (
          <div key={grp} className="shift-group">
            <button className="shift-group-hdr" onClick={() => setOpenGrps(o => ({...o, [grp]: !o[grp]}))}>
              <span className="sg-name">{grp}</span>
              <span className="sg-count">{onCount}/{shifters.length} on</span>
              <button className="ro-selall sg-selall" onClick={ev => {
                ev.stopPropagation();
                const allOn = onCount === shifters.length;
                const sh = {...(allowed.shift||{})};
                shifters.forEach(s => { sh[s.key] = !allOn; });
                setAllowed({...allowed, shift: sh});
              }}>{onCount === shifters.length ? 'Deselect all' : 'Select all'}</button>
              <span className="sg-arrow">{openGrps[grp] ? '▾' : '▸'}</span>
            </button>
            {openGrps[grp] && <div className="shift-group-items">
              {shifters.map(s => (
                <label key={s.key} className={'rule-opt compact'+(allowed.shift && allowed.shift[s.key]?' on':'')}>
                  <input type="checkbox" checked={!!(allowed.shift && allowed.shift[s.key])} onChange={() => toggleShift(s.key)} />
                  <span className="ro-box" /><span className="ro-text"><span className="ro-name">{s.name}</span><span className="ro-desc">{s.desc}</span></span>
                </label>
              ))}
            </div>}
          </div>
        );
      })}

    </div>
  );
}

/* ---- RulesModal component -------------------------------------------- */
function RulesModal({ allowed, setAllowed, toggleRule, toggleShift, lib, custom, onClose, readOnly, onReset }) {
  const label = custom ? 'this custom exercise' : (lib && lib.title);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal rules-modal" onClick={e => e.stopPropagation()}>
        <h3>Rules available in this exercise</h3>
        {!readOnly && <div className="sub">Choose which rules and type-shifts are active for <b>{label}</b>.</div>}
        <RulesContent allowed={allowed} setAllowed={setAllowed} toggleRule={toggleRule} toggleShift={toggleShift} readOnly={readOnly} />
        <div className="editor-foot">
          {!readOnly && <button className="btn-ghost" onClick={() => onReset && onReset()}>Reset to defaults</button>}
          <span style={{flex:1}} />
          <button className="btn btn-primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
