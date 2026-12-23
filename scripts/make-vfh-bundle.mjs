/* Generate the companion bundle to von Fintel & Heim, Intensional Semantics, from
   packages/von-fintel-heim/source.mjs:  npm run bundle:vfh

   It stands beside its source and outside compose/bundles and the library: the
   library's unlock codes never change, and the notes ask to be told of their
   use (packages/von-fintel-heim/README.md). test/von-fintel-heim.mjs fails on a
   stale bundle. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHEETS } from '../packages/von-fintel-heim/source.mjs';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'packages', 'von-fintel-heim', 'von-fintel-heim.compose-bundle.json');
const CHAPTERS = [
  { prefix: 'vfh1', label: '§1', title: 'Beginnings' },
  { prefix: 'vfh2', label: '§2', title: 'Attitudes, Conditionals, Modals' },
  { prefix: 'vfh3', label: '§3', title: 'Restricting and Ordering' },
  { prefix: 'vfh4', label: '§4', title: 'Specificity and Transparency' },
  { prefix: 'vfh5', label: '§5', title: 'The Third Reading' },
  { prefix: 'vfh6', label: '§6', title: 'Tense and Aspect' },
  { prefix: 'vfh8', label: '§8', title: 'Interrogative Clauses' },
];
export const bundle = {
  compose_bundle: 1,
  title: 'Companion to von Fintel & Heim: Intensional Semantics',
  authors: 'Exercises after Kai von Fintel & Irene Heim (MIT lecture notes, 1997–2023)',
  chapters: CHAPTERS,
  exercises: SHEETS.map((content) => ({ key: content.id, title: content.title, content })),
};
export const text = JSON.stringify(bundle, null, 2) + '\n';
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(OUT, text);
  console.log('wrote ' + SHEETS.length + ' worksheets → packages/von-fintel-heim/von-fintel-heim.compose-bundle.json');
}
