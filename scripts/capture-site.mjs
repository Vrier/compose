/* ===========================================================================
   COMPOSE — the site's own address in the guide's pictures and videos (S226).

   The capture scripts photograph a copy on this computer. What a page says of
   its address (the Share box, its QR code, the student link) would then read
   127.0.0.1, so the browser is told that the copy is the site: it opens
   https://compose.tstephen.com, and every request for it is answered by the
   copy. Nothing reaches the real server: the browser is given no way to it.
   =========================================================================== */
export const SITE = 'https://compose.tstephen.com';

/* for puppeteer.launch: no proxy, and no address of any host but this computer */
export const SITE_ARGS = ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'];

/* every request of `page` for the site is answered by the copy at `local` */
export async function asSite(page, local) {
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  page.on('request', async (q) => {
    const url = q.url();
    if (!url.startsWith(SITE + '/')) { q.continue().catch(() => {}); return; }
    try {
      const headers = { ...q.headers() };
      delete headers.host; delete headers.origin; delete headers.referer; delete headers['accept-encoding'];
      const body = q.hasPostData() ? (q.postData() ?? await q.fetchPostData()) : undefined;
      const a = await fetch(local + url.slice(SITE.length), { method: q.method(), headers, body, redirect: 'manual' });
      const h = Object.fromEntries(a.headers); delete h['content-encoding']; delete h['content-length']; delete h['transfer-encoding'];
      await q.respond({ status: a.status, headers: h, body: Buffer.from(await a.arrayBuffer()) });
    } catch (e) { q.abort().catch(() => {}); }
  });
}
