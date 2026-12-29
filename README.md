# COMPOSE

**Compositional Meaning Practice · Online Semantics Engine**

COMPOSE is a browser-based companion for learning compositional formal
semantics in the Heim & Kratzer / Coppock & Champollion tradition. Every
exercise is a syntactic tree; the task is to compose its meaning from the
bottom up, choosing the right rule at each node until the root yields a truth
condition. Denotations are genuine typed λ-terms: the engine infers types,
β-reduces, and recognises α-equivalent answers, so it grades *meaning*, not
surface strings.

**Use it now: [compose.tstephen.com](https://compose.tstephen.com)**, one
app, one address. It opens with a sample worksheet; the whole built-in
library loads on demand through fixed six-character **unlock codes** (typed
into the app, or carried by `/?code=…` links and QR codes), with no login, no
install; progress lives in the browser, in one store. Navigation is a left
sidebar (the exercise in hand, a search and the library, and at its foot
progress, help, settings and the account) with a ⌘K command palette; a phone opens on Home, from which one goes into a worksheet
and into an exercise. Accounts are
optional: a free student account syncs progress across devices and redeems
class codes; anyone who teaches can make an instructor account.

| Entry point | Contents |
|---|---|
| [compose.tstephen.com](https://compose.tstephen.com) | the app: demo worksheet, unlock codes, the whole library on demand, and the editor (at [`/?editor=1`](https://compose.tstephen.com/?editor=1), or sidebar → For instructors once signed in as an instructor) |
| [`/?code=KT6WF4`](https://compose.tstephen.com/?code=KT6WF4) | Coppock & Champollion, *Invitation to Formal Semantics*, all worksheets (per-chapter codes in the guide) |
| [`/?code=CETGZ4`](https://compose.tstephen.com/?code=CETGZ4) | Heim & Kratzer, *Semantics in Generative Grammar*, all worksheets |
| [`/?code=JEF75G`](https://compose.tstephen.com/?code=JEF75G) | Altshuler, Parsons & Schwarzschild, *A Course in Semantics*, chapters 3–5 |
| [`/?code=QIPYVM`](https://compose.tstephen.com/?code=QIPYVM) | classic papers: Partee 1986, Partee & Rooth 1983, Montague's PTQ (two parts), Davidson 1967, Stalnaker 1975, Carlson 1977, Karttunen 1977, Barwise & Cooper 1981, Kratzer 1981, Link 1983, Bach 1986, Krifka 1989 and 1998 |
| [/files](https://compose.tstephen.com/files/) | every worksheet + bundle as downloadable .compose.json, plus the site map |
| [/guide](https://compose.tstephen.com/guide/) | the instructor guide, with screenshots, all the codes, and the notes input reference |
| [/help](https://compose.tstephen.com/help/) | student help: rules, symbols, grading, with [/help/guides](https://compose.tstephen.com/help/guides/), worked walkthroughs with videos |

Old-style URLs (`/cc`, `/cc/ch7`, `/hk`, `/aps`, `/papers/...`, `/editor`) survive as
redirects into the app. The full catalogue is listed on
[compose.tstephen.com/about](https://compose.tstephen.com/about/).

## For instructors

Start with the [instructor guide](https://compose.tstephen.com/guide/).
Make an account from the app's sign-in page (sidebar → Account → Create an
account → I teach). You create a **version** (your own hosted
worksheet collection) on the in-app **My versions** page, choose what the
class sees on the **Assign & share** page, and hand students the version's
six-character **unlock code**: they sign in, enter it once, and the class
appears in their sidebar with progress kept on their account. Author or
adapt worksheets in the editor with live validation (any built-in from
[/files](https://compose.tstephen.com/files/) works as a template) and
attach **notes** students see alongside the exercises (Markdown + LaTeX:
expex, forest/qtree, stmaryrd). The version's direct `/v/` link, with its QR
code and printable A4 handout, still works without any account. Everything
is live: mid-semester fixes update what students see at the same address.

Everything an instructor saves is validated server-side by the real engine:
broken denotations, unparseable targets, and malformed trees are rejected
with messages naming the exact location.

## Offline use

Hosted pages are a PWA: a version you have visited keeps working without
connectivity (conference wifi, trains), and live edits still propagate the
next time you are online. There is also a **Scratchpad**
page (sidebar → For instructors) for free composition with an ad-hoc lexicon, with no
worksheet, no target.

## Offline / single-file builds

The original distribution survives as a fallback: `npm run build` produces
four self-contained HTML files in `dist/` (teacher/student × with/without the
built-in library) that run from a double-click with no server at all.

## Repository tour

    compose/            the app: engine.js (λ-calculus core), lcformat.js
                        (format/solver), *.jsx UI, lingdown.js (notes renderer:
                        Markdown + LaTeX input; internal filename only),
                        exercises/ (74 published worksheets), reading/, bundles/
    build/              page assembler + server-artifact builder
    server/             PocketBase: migrations, hooks (serving, validation), pin script
    deploy/             Caddyfile, systemd unit, provision/deploy/backup scripts
    schemas/            JSON Schemas for the worksheet & companion formats
    test/               golden regression suite, schema checker, live server suite
    FORMAT.md           the worksheet/companion file format (compose/FORMAT.md)
    DEPLOY.md           how the hosted service is provisioned and operated

## Development

    npm install
    npm test              # every suite; the last one runs the server and needs the
                          # PocketBase binary: bash server/get-pocketbase.sh
    npm run test:browser  # the site in three browser engines, once
                          # npx playwright install chromium firefox webkit
    npm run stress        # the equivalence check against variants of every target,
                          # the table in the paper on arXiv
    npm run build         # offline single-file builds → dist/
    npm run build:server  # server templates, root instance, dash, about → server/

Pushes to `main` run the full test suite in CI and auto-deploy to the live
service. The architecture and multi-session build history live in `PLAN.md`
and `IMPLEMENTATION.md`.

## Citation & credits

See [compose.tstephen.com/about](https://compose.tstephen.com/about/) for
citation formats, or `CITATION.cff`. COMPOSE is inspired by the Lambda Calculator
(Champollion, Tauberer & Romero). The bundled notes follow the cited textbooks
in their own words and quote them briefly, with section references. The worksheets
on textbooks and papers are unofficial companions: the authors and publishers have
not endorsed them. MIT licensed.
