/* Generate compose/bundles/von-fintel-heim.compose-bundle.json from the vfh*
   worksheets, so the companion to Intensional Semantics loads as a single
   .compose-bundle.json. Reproducible from source (no hand-editing): run after
   adding or editing a vfh* sheet:  npm run bundle:vfh

   Companion to make-aps-bundle.mjs; same bundle format (inline `content`).
   Added S148. compose/docs/VON-FINTEL-HEIM.md says what the worksheets follow.
   test/von-fintel-heim.mjs fails when this bundle and its sources differ.

     node scripts/make-vfh-bundle.mjs --check    exit 1 if the bundle is stale */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRCDIR = path.join(ROOT, 'compose', 'exercises');
const OUTDIR = path.join(ROOT, 'compose', 'bundles');
const NAME = 'von-fintel-heim.compose-bundle.json';
const OUT = path.join(OUTDIR, NAME);

/* The notes' chapters, under their own titles. Chapter 7 is a stub. */
const CHAPTERS = [
  { prefix: 'vfh1', label: '§1', title: 'Beginnings' },
  { prefix: 'vfh2', label: '§2', title: 'Attitudes, Conditionals, Modals' },
  { prefix: 'vfh3', label: '§3', title: 'Restricting and Ordering' },
  { prefix: 'vfh4', label: '§4', title: 'Specificity and Transparency' },
  { prefix: 'vfh5', label: '§5', title: 'The Third Reading' },
  { prefix: 'vfh6', label: '§6', title: 'Beginnings of Tense and Aspect' },
  { prefix: 'vfh8', label: '§8', title: 'Interrogative Clauses' },
];

/* The notes' order. Every vfh* sheet in SRCDIR has to be listed here and fall under
   exactly one chapter, so a new sheet cannot be left out without an error. */
const ORDER = [
  'vfh1-intensions',
  'vfh2.1-attitudes',
  'vfh2.2-conditionals',
  'vfh2.3-modals',
  'vfh2.4-backgrounds',
  'vfh3.1-if-and-modals',
  'vfh3.2-restrictors',
  'vfh3.3-ordering',
  'vfh4.1-specificity',
  'vfh4.2-raised-subjects',
  'vfh5.1-world-variables',
  'vfh5.2-more-variables',
  'vfh6.1-tense',
  'vfh6.2-aspect',
  'vfh8.1-interrogatives',
  'vfh8.2-embedded-questions',
  'vfh8.3-how-many',
];

const inChapter = (key, c) => key === c.prefix || key.startsWith(c.prefix + '.') || key.startsWith(c.prefix + '-');
const onDisk = fs.readdirSync(SRCDIR).filter((f) => /^vfh.*\.compose\.json$/.test(f)).map((f) => f.replace('.compose.json', '')).sort();
const unlisted = onDisk.filter((k) => !ORDER.includes(k));
const absent = ORDER.filter((k) => !onDisk.includes(k));
if (unlisted.length) throw new Error(`vfh sheets on disk but not in ORDER: ${unlisted.join(', ')}`);
if (absent.length) throw new Error(`vfh sheets in ORDER but not on disk: ${absent.join(', ')}`);
for (const key of ORDER) {
  const hits = CHAPTERS.filter((c) => inChapter(key, c));
  if (hits.length !== 1) throw new Error(`${key}: expected 1 chapter, found ${hits.length}`);
}
const rank = (key) => CHAPTERS.findIndex((c) => inChapter(key, c));
if (ORDER.some((k, i) => i > 0 && rank(k) < rank(ORDER[i - 1]))) throw new Error('ORDER does not follow the chapters');

const exercises = ORDER.map((key) => {
  const content = JSON.parse(fs.readFileSync(path.join(SRCDIR, key + '.compose.json'), 'utf8'));
  return { key, title: content.title || key, content };
});

const bundle = {
  compose_bundle: 1,
  title: 'von Fintel & Heim: Intensional Semantics',
  authors: 'Exercises after Kai von Fintel & Irene Heim (MIT lecture notes, 1997–2023)',
  chapters: CHAPTERS,
  exercises,
};
const text = JSON.stringify(bundle, null, 2) + '\n';

if (process.argv.includes('--check')) {
  const have = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : null;
  if (have !== text) { console.error(`✗ compose/bundles/${NAME} is stale: run npm run bundle:vfh`); process.exit(1); }
  console.log(`✓ compose/bundles/${NAME} matches its ${exercises.length} sources`);
} else {
  fs.mkdirSync(OUTDIR, { recursive: true });
  fs.writeFileSync(OUT, text);
  console.log(`wrote ${exercises.length} sets across ${CHAPTERS.length} chapters → compose/bundles/${NAME}`);
}
