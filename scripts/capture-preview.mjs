/* ===========================================================================
   COMPOSE — build/preview.png, the picture of a link to the site (S223).

   What Slack, Bluesky, Teams and the rest show beside a link: 1200×630, with
   the name and a derivation of the Getting Started worksheet as the app draws
   it. Run it again when the look of the tree changes:

     npm run build:server
     node scripts/capture-preview.mjs http://localhost:8090

   Needs the site served at that address and Playwright's Chromium.
   =========================================================================== */
import fs from 'node:fs';
import { chromium } from 'playwright';

const B = process.argv[2] || 'http://localhost:8090', OUT = 'build/preview.png';
const SENTENCE = 'Frodo greets Gandalf.';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })).newPage();
await p.goto(B + '/');
await p.locator('.colx-item', { hasText: SENTENCE }).first().click();
await p.locator('.tree-wrap [data-nodeid]').first().waitFor();
// the steps, worked out by the page's own engine, and done as a student does them
const steps = await p.evaluate((said) => {
  const F = window.LCFormat, set = F.parseFile(window.COMPOSE_SAMPLE.text, 'sample');
  const one = set.groups.flatMap((g) => g.problems).find((x) => x.gloss === said), tree = F.parseTree(one.tree), sol = F.solveTree(tree, set), out = [];
  (function go(n) { const kids = n.children || []; if (!kids.length) return; kids.forEach(go); out.push([n.id, kids.length > 1 ? 'Function Application' : 'Non-branching', F.printIn(set, sol[n.id].term)]); })(tree);
  return out;
}, SENTENCE);
for (const [id, rule, answer] of steps) {
  await p.waitForTimeout(700);
  await p.locator('.tree-wrap [data-nodeid="' + id + '"]').first().click();
  await p.locator('.rule-card:has-text("' + rule + '")').first().click();
  const field = p.locator('.dock input').first();
  if (await field.count()) { await field.fill(answer); await p.keyboard.press('Enter'); }
  await p.locator('.tree-wrap .node-meaning[data-fn="' + id + '"]').first().waitFor();
}
await p.locator('[aria-label="Settings"], .sb-nav-row:has-text("Settings")').first().click();
const [file] = await Promise.all([p.waitForEvent('download'), p.locator('.sp-act:has-text("Save as a picture")').click()]);
const tree = 'data:image/png;base64,' + fs.readFileSync(await file.path()).toString('base64');

await p.setViewportSize({ width: 1200, height: 630 });
await p.goto(B + '/'); // for the site's fonts
await p.evaluate(async (tree) => {
  document.body.innerHTML = '<div id="pv"><div class="l"><div class="m">λ</div><h1>COMPOSE</h1><p>Practise compositional semantics in the browser, one step of the derivation at a time.</p><b>compose.tstephen.com</b></div><div class="r"><img></div></div>';
  // the margin of the saved picture goes, and its ground is that of the half it stands on
  const i = new Image(); i.src = tree; await i.decode();
  const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data, at = (k) => Math.abs(d[k] - d[0]) + Math.abs(d[k + 1] - d[1]) + Math.abs(d[k + 2] - d[2]) > 24;
  let l = c.width, r = 0, t = c.height, b = 0;
  for (let yy = 0; yy < c.height; yy++) for (let xx = 0; xx < c.width; xx++) if (at((yy * c.width + xx) * 4)) { l = Math.min(l, xx); r = Math.max(r, xx); t = Math.min(t, yy); b = Math.max(b, yy); }
  const cut = document.createElement('canvas'); cut.width = r - l + 1; cut.height = b - t + 1; cut.getContext('2d').drawImage(c, l, t, cut.width, cut.height, 0, 0, cut.width, cut.height);
  document.querySelector('#pv img').src = cut.toDataURL('image/png');
  document.querySelector('#pv .r').style.background = 'rgb(' + [d[0], d[1], d[2]].join() + ')';
  const s = document.createElement('style');
  s.textContent = 'html,body{margin:0;padding:0;background:#fffdf8;max-width:none}#pv{position:fixed;inset:0;display:flex;align-items:stretch;background:#fffdf8;color:#2b211b;font-family:Spectral,Georgia,serif}'
    + '#pv .l{width:430px;box-sizing:border-box;padding:64px 20px 56px 60px;display:flex;flex-direction:column;background:#f4ecdc}'
    + '#pv .m{width:84px;height:84px;border-radius:18px;background:#b5532f;color:#fff;font-size:56px;line-height:80px;text-align:center}'
    + '#pv h1{font:600 60px/1 Spectral,Georgia,serif;letter-spacing:.01em;margin:34px 0 20px;color:#2b211b;border:0;padding:0}#pv p{font-size:27px;line-height:1.35;margin:0}#pv b{margin-top:auto;font-weight:600;font-size:23px;color:#94401f}'
    + '#pv .r{flex:1;display:flex;align-items:center;justify-content:center;padding:44px}#pv img{width:100%;height:100%;object-fit:contain}';
  document.head.appendChild(s);
}, tree);
await p.evaluate(() => Promise.all([document.fonts.load('600 60px Spectral'), document.fonts.load('27px Spectral'), document.querySelector('#pv img').decode()]));
const shot = await p.screenshot();
// taken at twice the size and drawn at 1200×630
const small = await p.evaluate(async (src) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = 1200; c.height = 630; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, 1200, 630); return c.toDataURL('image/png'); }, 'data:image/png;base64,' + shot.toString('base64'));
fs.writeFileSync(OUT, Buffer.from(small.split(',')[1], 'base64'));
console.log(OUT + ', ' + Math.round(fs.statSync(OUT).size / 1024) + ' kB');
await b.close();
