/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — the files of the site, and an address that has none (S208).

   PocketBase serves pb_public by itself, and answers any address it does not
   know with the app and status 200, so that a search engine keeps a page that
   does not exist and a mistyped address says nothing. This route stands in the
   place of its own: the same files, and a page with status 404 where there is
   none. PocketBase leaves its own out when it finds this one.

   A handler written here holds one of a few virtual machines until the last byte
   has gone. So what is large or asked for often is served by PocketBase's own
   handler, handed over as it is: the app, the worksheets, the fonts, the videos.
   Under those a missing file gets PocketBase's own 404.
   =========================================================================== */
routerAdd('GET', '/{$}', $apis.static(__hooks + '/../pb_public', false));
for (const dir of ['files/worksheets', 'fonts', 'guide']) {
  routerAdd('GET', '/' + dir + '/{path...}', $apis.static(__hooks + '/../pb_public/' + dir, false));
}

routerAdd('GET', '/{path...}', (e) => {
  try {
    return $apis.static(__hooks + '/../pb_public', false)(e);
  } catch (err) {
    const gone = (err && (err.status === 404 || (err.value && err.value.status === 404))) || /not found|no such file/i.test(String(err));
    // what asks for a file (a worksheet, a font) gets PocketBase's own answer
    if (!gone || String(e.request.header.get('Accept')).indexOf('text/html') < 0) throw err;
    const lib = require(__hooks + '/compose_serve_lib.js');
    e.response.header().set('Cache-Control', 'no-cache');
    e.response.header().set('X-Robots-Tag', 'noindex, nofollow');
    return e.html(404, lib.NO_PAGE_HTML);
  }
});
