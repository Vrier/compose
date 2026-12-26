/* Copies the reading notes (compose/reading/<key>.md, the source of truth) into
 * the worksheets that carry them, `reading.markdown`. Nothing else in a
 * worksheet changes. test/notes.mjs fails when a copy is out of date.
 *
 *   node scripts/embed-readings.mjs [<key> ...]
 *
 * Then rebuild the bundles: npm run bundle:cc && npm run bundle:hk && npm run bundle:aps */
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.join(process.cwd(), 'compose');
const keys = process.argv.slice(2);
let n = 0;
for (const f of fs.readdirSync(path.join(SRC, 'reading')).filter((x) => x.endsWith('.md')).sort()) {
  const key = f.slice(0, -3), file = path.join(SRC, 'exercises', key + '.compose.json');
  if ((keys.length && !keys.includes(key)) || !fs.existsSync(file)) continue;
  const md = fs.readFileSync(path.join(SRC, 'reading', f), 'utf8');
  const text = fs.readFileSync(file, 'utf8'), set = JSON.parse(text);
  const was = set.reading && set.reading.markdown;
  if (typeof was !== 'string') { console.log('  ' + key + ': has no reading of its own yet, set `reading` by hand first'); continue; }
  if (was.trim() === md.trim()) continue;
  const from = JSON.stringify(was);
  if (text.split(from).length !== 2) throw new Error(key + ': its reading is not where it was expected');
  const out = text.split(from).join(JSON.stringify(/\n$/.test(was) ? md : md.replace(/\n$/, '')));
  JSON.parse(out);
  fs.writeFileSync(file, out); n++;
}
console.log(n + ' worksheet' + (n === 1 ? '' : 's') + ' brought up to date');
