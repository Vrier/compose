/* ===========================================================================
   COMPOSE — RulesContent, the rule inventory of the Rules tab in every
   layout: read-only cards for a student, or the teacher's switches when
   readOnly is false.
   ========================================================================= */

/* ---- RulesContent — the shared rule inventory ------------------------- */
function RulesContent({ allowed, setAllowed, toggleRule, toggleShift, readOnly, set }) {
  const SHIFTERS = window.LCFormat.shiftersOf(set);      // S188: the worksheet's own among them
  // S86: a worksheet in the aps idiom lists the book's rules of translation,
  // as set in its file; the FA/PM/PA toggles do not apply to it.
  if (allowed && allowed.idiom === 'aps' && window.LCFormat && window.LCFormat.SL_RULES) {
    const R = window.LCFormat.SL_RULES;
    // S168: some worksheets have every step written out, or those of some groups
    const plain = allowed.writeOut === true ? 'You write the translation.' : Array.isArray(allowed.writeOut) ? 'You write the translation in some of the exercises. In the others the rule resolves when you choose it.' : 'Resolves on choosing the rule.';
    const WHEN = {
      merge: (allowed.filter ? 'You strike out what the Wellformedness Filter discards, in the exercises that show both potential translations. ' : '')
        + (allowed.writeOut === true ? (allowed.filter ? 'In the others you write the translation.' : plain)
          : (allowed.filter && !allowed.writeOut ? 'In the others the rule resolves when you choose it.' : plain) + ' Where a quantifier takes its scope, you write the translation.'),
      predcon: plain,
      conj: plain,
      idx: 'You write the translation, with the index as the variable.',
      relpro: 'You write the translation, abstracting over the index.',
      evex: 'You write the translation, with the index as the variable.',
    };
    return (
      <div className="rules-student-view">
        {['merge', 'predcon', 'idx', 'conj', 'relpro', 'evex'].filter((k) => allowed[k]).map((k) => (
          <div key={k} className="rsv-rule-card">
            <div className="rsv-rule-hdr"><span className="rsv-name">{R[k].name}</span></div>
            <div className="rsv-rule-schema"><RuleSchema rule={R[k]} /></div>
            <div className="rsv-rule-desc">{R[k].line}{k === 'evex' && allowed.states && allowed.states.length ? ' An index of states, such as ' + allowed.states[0] + ', gives [∃' + allowed.states[0] + ': State(' + allowed.states[0] + ')] in place of Event.' : ''}</div>
            <div className="rsv-rule-when"><span className="rsv-when-label">How to use:</span> {WHEN[k]}</div>
          </div>
        ))}
        {allowed.qr && <div className="rsv-rule-card">
          <div className="rsv-rule-hdr"><span className="rsv-name">Quantifier Raising</span></div>
          <div className="rsv-rule-desc">A phrase with an indexed determiner is adjoined to a node above it, and a copy of its index stays where it stood. The result is an LF of the sentence.</div>
          <div className="rsv-rule-when"><span className="rsv-when-label">How to use:</span> Drag the handle of the phrase to a node above it, or select the handle and choose a node. A phrase can be raised before it is translated.</div>
        </div>}
        <div className="rsv-rule-card">
          <div className="rsv-rule-hdr"><span className="rsv-name">Wellformedness Filter</span></div>
          <div className="rsv-rule-desc">A potential translation is a translation only if it is a well-formed expression of SL (3). A rule the filter refuses is marked in red with the reason.</div>
        </div>
      </div>
    );
  }
  const shiftOnCount = SHIFTERS.filter(s => allowed.shift && allowed.shift[s.key]).length;
  const groups = {};
  for (const s of SHIFTERS) { if (!groups[s.group]) groups[s.group] = []; groups[s.group].push(s); }
  const [openGrps, setOpenGrps] = React.useState(() => Object.fromEntries(Object.keys(groups).map(g => [g, false])));
  if (readOnly) return (
    <div className="rules-student-view">
      {/* S154: what a rule says is the one wording (`RULE_SAYS` in lcformat.js); how it is used here is this tab's own */}
      {[['fa','Select a node once both daughters have meanings and choose FA. It applies where the types of the two fit.'],
        ['pm','For an adjective that modifies a noun. Select the node, choose PM, then write the conjoined predicate.'],
        ['nn','Select a node with one daughter once the daughter has a meaning, then choose NN. Nothing has to be typed.'],
        ['pa','After Quantifier Raising: select the node over the index, choose PA, then write λ, the variable of the trace and the meaning below, as in λx₁.[…].'],
        ['ifa','Select the node once both daughters have meanings. IFA is for a head that takes an intension, of type ⟨s,σ⟩: attitude verbs and modals.'],
        ['efa','Select the node once both daughters have meanings. EFA is for a trace or a pronoun of an intensional type, such as ⟨s,⟨⟨e,t⟩,t⟩⟩.']]
        .map(([k, when]) => [k, window.LCFormat.RULE_SAYS[k].name, window.LCFormat.RULE_SAYS[k].abbr, window.LCFormat.ruleText(k), when])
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
      {SHIFTERS.some(s => allowed.shift && allowed.shift[s.key]) && <>
        <div className="rsv-section-head">Type-shifting</div>
        {SHIFTERS.filter(s => allowed.shift && allowed.shift[s.key]).map(s => (
          <div key={s.key} className="rsv-shift-card">
            <div className="rsv-rule-hdr">{!s.own && <span className="rsv-abbr rsv-abbr-shift">{s.abbr||s.key.toUpperCase()}</span>}<span className="rsv-name">{s.name}</span>{s.own && <span className="rsv-own-tag">this worksheet’s own</span>}</div>
            <div className="rsv-rule-desc">{s.desc}</div>
          </div>
        ))}
      </>}
      {allowed.qr && (
        <div className="rsv-rule-card">
          <div className="rsv-rule-hdr"><span className="rsv-abbr">QR</span><span className="rsv-name">Quantifier Raising</span></div>
          <div className="rsv-rule-desc">{window.LCFormat.ruleText('qr')}</div>
          <div className="rsv-rule-when"><span className="rsv-when-label">How to use:</span> Once a DP has a generalized-quantifier meaning, a drag handle appears. Drag it to the ⇑ QR site above S.</div>
        </div>
      )}
    </div>
  );
  return (
    <div className="rules-body">
      <div className="rules-sec-label">Composition rules</div>
      {/* S154: the sentence that states each rule, from the one wording; the second entry is a note for the one who sets the rules */}
      {[['fa', ''], ['pm', ' The answer is always asked for.'], ['nn', ''], ['pa', ''], ['ifa', '']/*if:vfh*/, ['efa', '']/*end:vfh*/
      ].map(([k, note]) => [k, window.LCFormat.RULE_SAYS[k].name, window.LCFormat.ruleLine(k) + note]).map(([k,name,desc]) => (
        <label key={k} className={'rule-opt'+(allowed[k]?' on':'')+(k === 'nn' && allowed.autoNN ? ' auto-faded' : '')}>
          <input type="checkbox" checked={!!allowed[k]} onChange={() => toggleRule(k)} />
          <span className="ro-box" /><span className="ro-text"><span className="ro-name">{name}</span><span className="ro-desc">{desc}{k === 'nn' && allowed.autoNN ? ' Applied automatically while Auto-resolve non-branching is on.' : ''}</span></span>
        </label>
      ))}
      <label className={'rule-opt'+(allowed.qr?' on':'')}>
        <input type="checkbox" checked={!!allowed.qr} onChange={() => setAllowed({...allowed, qr: !allowed.qr, pa: allowed.qr ? allowed.pa : true })} />
        <span className="ro-box" /><span className="ro-text"><span className="ro-name">Quantifier Raising</span><span className="ro-desc">{window.LCFormat.ruleText('qr')}</span></span>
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
