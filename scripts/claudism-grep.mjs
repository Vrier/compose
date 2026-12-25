/* Lint the house voice of worksheet text and reading notes.
 *
 * Checks the standing style rules (Thomas, est. 2026-09): no em-dashes, no
 * "X, not Y" contrasts, no caps-for-emphasis, no first-person, no rhetorical
 * nudges or payoff lines, British spelling. Advisory, not a gate: run it and
 * read the hits. Scope: exercises[].title/instructions, .subtitle,
 * items[].note/instructions/hints, and compose/reading/*.md.
 *
 *   node scripts/claudism-grep.mjs [--readings] [<key> ...]
 */
import fs from 'fs';
import path from 'path';

const SRC = path.join(process.cwd(), 'compose');
const args = process.argv.slice(2);
const withReadings = args.includes('--readings');
const keys = args.filter((a) => !a.startsWith('--'));

/* Acronyms, rule names and lexeme names that are legitimately upper-case. */
const OK_CAPS = new Set(`FA PM PA NN IFA EC QR LF PL DP VP NP AP PP CP NegP ConjP ModP AspP TenseP
GQ GQs MOD CUM QUA TEL SINC BE THE PRES PAST PROG PFV WOLL PERFECT MP MP2 MP3 MP4 MP9 TY2 PTQ
RaiseO RaiseS SUPR SUM LP CN CNs NP NPs S9 T1 T1b T1c T2 T5 S5 S7 S8 ACD SEP OK ASCII JSON HTML
B C D E F G A I II III IV V N P Q R S T U X Y Z COMPOSE NAME LATEX
IND IOTA FREE RAISE PERF NPERF AspIncP AspOrdP PRED EXP REL PRO MASC FEM INAN SELF1 SELF2 SELF3
RGGU OUP CUP MIT OCR AGENT PATIENT THEME INI FIN MSE MSO SINC S14 S15 S16 S17 MP1 LIFT IL`.split(/\s+/).filter(Boolean));

const RULES = [
  ['em-dash',            /—/g],
  ['contrastive X-not-Y', /\b(?:,\s*not\s+(?:a\s|an\s|the\s|just\s)?[a-z]|not\s+\w+\s+but\s+|rather than\b)/g],
  ['rhetorical nudge',   /\b(?:Notice|Note that|Note the|Note how|Observe that|Crucially|Importantly|worth noting|Remember that)\b/g],
  ['evaluative',         /\b(?:disastrously|wrongly|merely|simply|obviously|clearly|of course|exactly what|the whole point|the key evidence|far-too|near-contradiction)\b/g],
  ['first person',       /\b(?:we|our|ours|us|let's|We|Our|Us)\b/g],
  ['payoff line',        /\b(?:This is exactly why|which is why|falls out of|the upshot|in other words|turns out)\b/gi],
  // S184: meanings that eat, ride and want things, and lines that announce themselves
  ['figure of speech',   /\b(?:feeds|peels? off|rides? up|hands? (?:it|the|in)\b|hands \*|does the work|do the rest|does real work|meets? (?:a|an|its|the)\b|wants? (?:a|an|type)\b|comes? apart|come into its own|cares about|lives in|looks ahead|the hard case|the centrepiece|same recipe|same pipeline|puts it to work|[Ss]eam:|syntactic sugar|read as sugar|falls? out in situ|as it should be|plainly|nothing is lost)/gi],
  // -ize/-yze and the usual American forms. QUA_TERMS below are the papers' own
  // defined vocabulary (Krifka's quantized reference) and are left alone.
  ['American spelling',  /\b\w*(?:ize|izes|ized|izing|ization|izations|yze|yzed|yzes)\b|\b(?:flavor|flavors|behavior|behaviors|color|colors|neighbor|center|centers|modeled|labeled)\b/g],
  ['rhetorical question', /\?/g],
];

function capsHits(text) {
  const out = [];
  for (const m of text.matchAll(/\b[A-Z][A-Z0-9]{2,}\b/g)) {
    if (!OK_CAPS.has(m[0])) out.push(m[0]);
  }
  return out;
}

let total = 0;
const report = (file, field, label, hits) => {
  if (!hits.length) return;
  total += hits.length;
  const uniq = [...new Set(hits)].slice(0, 8).join(', ');
  console.log(`  ${file}  ${field}  [${label}] ${hits.length}×  ${uniq}`);
};

/* Verbatim quotes must be reproduced exactly (the S22 sourcing standard), so
 * their wording and punctuation is the source's and not ours. Blank quoted
 * spans out before checking, and count them so the exemption stays visible. */
let quotedSkipped = 0;
/* Krifka's defined vocabulary, and "simply typed" (the lambda-calculus term, not
 * the evaluative "simply"). */
const QUA_TERMS = /\b(?:quantized|quantization|quantizes)\b|\bsimply typed\b/g;
function deQuote(text) {
  return text
    .replace(/"[^"]{3,}"|“[^”]{3,}”/g, (m) => { quotedSkipped++; return ' '.repeat(m.length); })
    .replace(QUA_TERMS, (m) => ' '.repeat(m.length));
}

/* Bibliographic data is not ours to respell: a Credits section is a reference
 * list, and a capitalised -ize/-yze token is part of a work's title ("Generalized
 * Quantifiers and Natural Language"). Both are exempt from the spelling rule only. */
function deSource(text) {
  return text.replace(/\n#{1,3} Credits[\s\S]*$/, '')
             .replace(/\b[A-Z]\w*(?:ize|ized|izes|izing|ization|yze|yzed)\b/g, (m) => ' '.repeat(m.length));
}

function scan(file, field, text) {
  if (!text) return;
  const t = deQuote(text);
  const tSrc = deSource(t);
  for (const [label, re] of RULES) {
    report(file, field, label, (label === 'American spelling' ? tSrc : t).match(re) || []);
  }
  report(file, field, 'caps-emphasis', capsHits(t));
}

const exDir = path.join(SRC, 'exercises');
for (const f of fs.readdirSync(exDir).filter((x) => x.endsWith('.compose.json')).sort()) {
  const key = f.replace('.compose.json', '');
  if (keys.length && !keys.includes(key)) continue;
  const d = JSON.parse(fs.readFileSync(path.join(exDir, f), 'utf8'));
  scan(key, 'worksheet.title', d.title);
  scan(key, 'subtitle', d.subtitle);
  for (const ex of d.exercises || []) {
    const g = (ex.title || '?')[0];
    scan(key, `${g}.title`, ex.title);
    scan(key, `${g}.instr`, ex.instructions);
    for (const [i, it] of (ex.items || []).entries()) {
      scan(key, `${g}.item${i + 1}.note`, it.note);
      scan(key, `${g}.item${i + 1}.instr`, it.instructions);
      scan(key, `${g}.item${i + 1}.hints`, (it.hints || []).join(' '));
    }
  }
}

if (withReadings) {
  const rDir = path.join(SRC, 'reading');
  for (const f of fs.readdirSync(rDir).filter((x) => x.endsWith('.md')).sort()) {
    const key = f.replace('.md', '');
    if (keys.length && !keys.includes(key)) continue;
    scan(key + '.md', 'reading', fs.readFileSync(path.join(rDir, f), 'utf8'));
  }
}

console.log(`\n${quotedSkipped} quoted span(s) exempt (verbatim source wording).`);
console.log(total ? `${total} hits to review.` : 'clean — no hits.');
