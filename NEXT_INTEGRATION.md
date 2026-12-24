# Next.js Site Integration Contract

This document defines the ownership boundary between `@phis/ui` and a generated or deployed Next.js
Site Skeleton (`phis-site init`, `phis-site-skeleton`). Areas, the CMS tree, and node identity are
[CMS.md](./CMS.md).

For the complete package and Site-composition walkthrough for an installed third-party Module, start
with [THIRD_PARTY_MODULES.md](./THIRD_PARTY_MODULES.md).

## Ownership

`@phis/ui` owns all reusable Site runtime behavior:

- root metadata and document-shell orchestration;
- locale redirect and request proxy policy;
- CMS Site bridge creation and resolved-request loading;
- static Area and dynamic Public route factories;
- metadata, not-found, and parallel-slot rendering;
- proxy runtime configuration and forwarded-header construction;
- one immutable Server catalog and one separate Client manifest boundary per Area.

The Site Skeleton owns only deployment and App Router registration:

- `config/site-runtime.json`, read once per Site process: a changed Site key or API base takes effect when
  the Site restarts, and tooling that rewrites the file restarts the Site's services. It holds no token
  (`phis.internalToken` is refused);
- the Site's transport key, from its systemd credential only: `$CREDENTIALS_DIRECTORY/phis-site-credential`,
  loaded by the unit (`LoadCredential=phis-site-credential:<file>`, `phis site config systemd`) and read once
  per process (`helpers/phis-server-credentials.ts`). It opens this Site's routes in Core and no other's;
- the physical Next.js `app` directory and its required parallel-route directories;
- `dynamic`, `runtime`, and statically analyzable route configuration exports;
- thin API and proxy entrypoints;
- deployment assets and global CSS.

The Skeleton must not copy shared CMS resolution, locale selection, metadata derivation, proxy policy,
viewer redirects, fallback behavior, or optional Module composition. The Skeleton is the versioned base
for every Site and remains an updateable wrapper layer after Site creation. Installing, upgrading, or
removing a Module must not patch the Skeleton source or generate Module-specific route/runtime files.

## Forwarded headers

A proxy door states to the Server who is asking; nothing the caller sent under those names survives it.
`x-forwarded-*`, `x-real-ip` and `forwarded` are dropped with `x-phis-*` and `authorization`, and the
Site sets its own:

- `x-forwarded-for` is one entry: the address the outermost reverse proxy we run observed, counted from
  the right of the incoming list by `TRUST_PROXY` -- the variable and convention the Server uses (unset
  or `true` is one proxy, `false` or `0` none, a number that many). Where nothing vouches for an address,
  none is sent. The Server, reading its own `TRUST_PROXY` of one, takes that entry.
- `x-forwarded-proto` is what the nearest trusted proxy stated, else the request's own scheme.

The Site runtime unit binds `127.0.0.1` behind the nginx profile, which appends `$remote_addr`; that is
the one proxy the default assumes. A Site behind a further proxy (a CDN in front of nginx) sets
`TRUST_PROXY` in its unit to the number of hops.

## Encoding

Encoding is each hop's own, and a proxy door passes none of it on.

- Request: the browser's `accept-encoding` is not forwarded (`buildPhiNextProxyHeaders`). The hop from the
  Site to Core negotiates for itself: `fetch` sends its own and decodes the answer. A request with a
  `range` is the one exception and asks Core for `accept-encoding: identity`, because a range names bytes
  of the stored representation and must not be cut out of a compressed stream.
- Response: the body is passed on decoded, so the hop headers (`connection`, `keep-alive`,
  `transfer-encoding`) of Core's answer are dropped, and `content-encoding` with the `content-length`
  that counted the encoded bytes (`buildPhiProxyResponseHeaders`). An answer without an encoding keeps
  its `content-length`; `content-range`, `accept-ranges`, `etag`, `vary`, `cache-control` and
  every `set-cookie` are kept. Compression towards the browser is the runtime's (Next compresses route
  handler responses from 16.4.6 on) or nginx's. Passing Core's `content-encoding` on instead produced a
  body labelled twice, or compressed and unlabelled, depending on the Next patch release.
- Towards the browser, the web server in front of the Site compresses. The snippets `phis site config
  nginx|apache|caddy` prints do not pass the browser's `accept-encoding` on, so the Site answers
  uncompressed and the web server picks the encoding -- Brotli where it has it, which Next does not
  offer. `/_next/static/` does not reach the Site at all: the web server sends it from the release on
  disk, where `phis-site update` wrote a `.br` and a `.gz` beside every file worth one. A Site run without a
  web server in front falls back to Next's own gzip.
- Every method takes this one way (`net/phi-next-proxy.ts`): a body is streamed to `fetch`, never read
  into memory first, and the answer streams back -- Assets and ranges (`206`, `content-range`), `304`
  with validators, and long answers are passed on as they come. `/api/site/forms` and the Signet route
  read Core's JSON or an Asset through `fetch` as well and build their own answer.

## Static graph boundary

Next.js discovers filesystem routes and parallel slots at build time, so the physical route files remain
in the Site Skeleton. They delegate immediately to `@phis/ui/next/*`.

Each Area has separate Server and Client package entrypoints:

```text
@phis/ui/next/areas/public
@phis/ui/next/areas/public-client
@phis/ui/next/areas/admin
@phis/ui/next/areas/admin-client
...
```

A Site builds with Next's default bundler, Turbopack, for both `next dev` and `next build`.

The Site's `next.config` goes through `withPhiNextConfig` (`@phis/ui/next/config`), which also sets
Turbopack's client chunking: `experimental.turbopackChunking.minChunkSize` is `PHI_TURBOPACK_MIN_CHUNK_SIZE`,
16,000 bytes. Since Next 16.5 Turbopack minifies every module before chunking
(`experimental.turbopackMinifyBeforeChunking`, on by default and left on) and counts its thresholds in
minified bytes, Next's default of 20,000 included. Code below that size that several lazily loaded Widgets
share is no longer a chunk of its own but copied into each of them: the menu behind every Dropdown
(`@rc-component/menu`, 19,280 bytes minified) was copied three times on a page with the locale switch, the
account Widget and the header navigation (+39.5 kB raw on the contact page, measured 06.12.2026). 16,000
keeps such shared Control code apart with some margin and changes nothing for shared code above 20,000 or
below 16,000. A Site's own `turbopackChunking` keys win over it, and a Site that turns minification before
chunking off gets Next's own (unminified, 2.5 times larger) defaults instead.

A threshold only moves the problem, so the large Control stacks that several Widgets draw are loaded through
one lazy boundary each. Every Widget is a lazily loaded Render Client, a chunk group of its own, and a
primitive two of them import statically is code both groups contain: Turbopack keeps it in a shared chunk
only as long as no small piece of either group is merged into that chunk, and then copies it into each.
The contact page loaded Ant Design's Input stack (about 51 kB minified) once for the search box and once
for the Form, and the Menu with its Dropdown three and two times. Now `PhiTextControl` and `PhiOtpControl`
load the Input stack from `components/controls/phi-text-control-adapter.tsx`, and `PhiMenuControl` and
`PhiDropdownControl` load Menu and Dropdown from `components/controls/phi-menu-control-adapter.tsx`, each
with `next/dynamic`: one `import()` of one file is one chunk group, the same files for every Widget that
asks for it, and a server render preloads them with the page. Until a stack has loaded in the browser, the
Control draws what holds its place -- the field's element with its classes, the trigger alone, the row's
height. A new Control over a stack this size that more than one Widget draws follows the same shape.

One `import()` is one set of files only where it is written once for the whole page. Turbopack works out an
`import()` for every chunk group the importing file stands in, leaving out what that group already holds,
and the server's preload is worked out without any of them. Written in `PhiTextControl`, which stands in the
search box's group, the Form's and the code Form's, the Input stack's `import()` came out as a different
set of files in each -- the groups held different few modules of it already (the input kinds, Ant Design's
clear icon) -- and the contact page loaded the stack twice, once for the search box and once as the
server's preload (06.12.2026). So the `next/dynamic` calls live in a file of their own,
`components/controls/phi-text-control-lazy.ts`, which the common render client manifest holds
(`client-manifests/common.ts`, a side-effect import listed in `package.json#sideEffects`): standing in the
first load, the import is worked out once, and every field and the preload name the same files. A lazy
boundary that several Widgets reach is held there too, or it forks again the first time one of them imports
a piece of it itself. The Menu adapter's import has not forked so far; it is not held yet.

Two Render Clients that are always drawn together load through one file: the Form Widget's frame and
descriptor share the Form's layout code, and as two `import()`s Turbopack merged it into both groups
(`components/forms/form-widget-render-clients.ts`).

`experimental.turbopackClientSideNestedAsyncChunking: false` would work an `import()` out once without any of
this, but a production build with it on Next 16.5.0 stopped making progress after 48 s of CPU and never
finished (06.12.2026); it is not set.

These entrypoints must remain physically separate. A generic Area switch, namespace import, or shared
index that statically reaches every manifest would merge Admin/Builder implementations back into the
Public Client graph under App Router and Turbopack.

Third-party Modules contribute all optional code through their own physically separated package exports.
`phis-site module` records installed packages and generates the projection files under `src/generated/`, which
the Skeleton's `src/runtime-modules/` files hand to the package factories. The generic Module host places
each installed Module into its eligible Area Server catalogs, Client manifests, and the Builder authoring
union.

Apart from that generated projection, Site source never imports an optional package name, reconstructs
Module manifests, or gains Module-specific routes. Request and database values may select only Module ids
already present in the build; they never become package import targets. Builder alone may consume the installed target-Area
authoring union for its isolated Canvas, without activating those Modules in the outer Builder runtime.

## Area route graph

Every Area is routed through two branches, because the root of an Area draws no Shell. It is either a
landing page -- whose point is to arrive without the Area's chrome and the cost of resolving it -- or a
redirect, which draws nothing at all. The Public Area is addressed by locale rather than by an Area
segment, so `/de` is its root exactly as `/builder` is the Builder's; there is no separate rule for it.

`<area>` is the Area key for every Area but Public, which is routed as `[root]` (its locale). `<slot>` is
each of the five page-owned slots: `@headerBottom`, `@hero`, `@siderRight`, `@footerTop`, and `@drawer`.

```text
src/app/(site)/layout.tsx                     the request-reading document shell
src/app/(site)/<area>/layout.tsx              guards, providers, Area Overlays, Client boundary
src/app/(site)/<area>/(root)/layout.tsx       chrome "none"   -- the Area root
src/app/(site)/<area>/(root)/page.tsx
src/app/(site)/<area>/(root)/@<slot>/page.tsx
src/app/(site)/<area>/(root)/@<slot>/default.tsx
src/app/(site)/<area>/(pages)/layout.tsx      chrome "shell"  -- everything below it
src/app/(site)/<area>/(pages)/[...path]/page.tsx
src/app/(site)/<area>/(pages)/@<slot>/[...path]/page.tsx
src/app/(site)/<area>/(pages)/@<slot>/default.tsx
```

**Every slot carries a `default.tsx`.** Next holds one active segment per slot beside the children
segment, and a client navigation that leaves the branch -- the Area root to a Page below it, or one Area
to the next -- moves children to something the slots have no counterpart for. The file is what Next puts
there instead; without it, the leaving branch's slot segment stays and is asked to serve an address it
was never resolved for.

It is Next's own contract and nothing more. It was added while hunting the Area-switch navigation loop and
**measured not to affect it** -- a full 2x2 against the slots' second defect below, every cell of which
runs away (TODOS.md). So it earns its place as correctness, not as a fix.

It draws nothing, which is the answer rather than a placeholder: a slot draws one Region of one Page, and
an address that does not reach that Page has no Region for it.

The static tree is the exception and must not be given one. Only the proxy reaches it, with a document
request, so nothing ever navigates within it -- and there its slots sit *inside* the catch-all
(`(pages)/[...path]/@<slot>/page.tsx`) rather than beside it. A `default.tsx` there resolves to a route
with `[...path]` in the middle, which Next refuses outright: `Catch-all must be the last part of the URL`,
thrown as an unhandled rejection that takes the whole route manifest with it. Adding the file for
symmetry was tried, and every Public address answered 404 until the files were removed and the process
restarted.

**A slot never navigates.** It does not forward a forwarding Page and it does not refuse an Area the
viewer may not see -- it returns nothing and lets the Layout beside it answer, once, with a status line.
Six segments resolve the same request in parallel, so a `redirect`, `unauthorized` or `forbidden` raised
in a slot is raised six times over; and each of the three reaches the client as a navigation, which the
arriving tree asks for again as soon as it renders that slot. Existence, access and forwarding are
decided above the split for exactly this reason.

This too was measured against the Area-switch loop and does not move it either. It stands as what it is:
a refusal answered once instead of six times.

The Public Area is routed a second time, for anonymous visitors, in a tree that reads nothing of the
request and whose renders Next keeps ([STATIC_RENDERING.md](./STATIC_RENDERING.md)). It has its own
root Layout, which is why both trees sit in route groups:

```text
src/app/(static)/static-render/[marker]/[mode]/[root]/layout.tsx          document shell
src/app/(static)/static-render/[marker]/[mode]/[root]/not-found.tsx       locale from next/root-params, Public Client boundary
src/app/(static)/static-render/[marker]/[mode]/[root]/(root)/layout.tsx   boundary and chrome "none"
src/app/(static)/static-render/[marker]/[mode]/[root]/(root)/page.tsx, @<slot>/page.tsx
src/app/(static)/static-render/[marker]/[mode]/[root]/(pages)/[...path]/layout.tsx   boundary and chrome "shell"
src/app/(static)/static-render/[marker]/[mode]/[root]/(pages)/[...path]/page.tsx, @<slot>/page.tsx
```

Its Layouts sit inside the catch-all, where they are given the page's segments; the dynamic tree's
Layouts derive them from a request header the static tree may not read. Only the proxy reaches this tree.

Three properties of that shape are load-bearing and must not be flattened back:

- **The Public Client boundary sits in the Area's Layouts, not in the root Layout**, in both trees. The
  Widget clients it loads with `next/dynamic` are split against the segment that imports it; from the
  root, every one carried its own copy of what the deeper Layouts already load -- 37 kB gzip on an
  anonymous `/de`, 72 kB on `/de/contact` (AUDIT-2026-10-13, PM14). The static `not-found` is outside
  both Layouts and mounts it itself.

- **The branch decides the chrome, not a condition inside a Layout.** Next only mounts and unmounts a
  Layout when the branch it belongs to changes, so a Layout that decided per path would keep drawing
  chrome after a client navigation that was supposed to remove it.
- **The catch-all is required, not optional.** An optional catch-all matches the Area root as well, so
  it would collide with the root branch's own page -- and Next refuses both catch-all kinds at one
  level outright.

The Area's own Layout holds what is true of the Area regardless of which branch answers: the access and
existence guards, the signal partition, the Runtime Module providers, the data provider host and the
Area Overlays. Keeping them above the split is what makes a navigation across it rebuild the Shell
without rebuilding the Area.

## What an Area puts in the document head

Two levels answer, and they answer different questions. The Root Layout states the Site's own
metadata once, including a title template of `%s | <site name>`. Each Area route then states its
Page's head through `buildPhiAreaPageMetadata`, reading the Area's stored answers out of
`config.shell.meta` -- a title template, a default title, and whether the Area may be indexed.

The title an Area route returns is **absolute**. Next has no way to replace an inherited template,
only to opt out of one, and an Area that stated its own template has to replace the Site's rather
than be wrapped by it. That is why the fallback is restated rather than inherited: an Area that never
opened the dialog still gets `%s | <site name>`, which is what the Root Layout always did.

A Page that names no title of its own gets the Area's default title, ungrouped by the template --
that is the whole reason a template and a default are two answers and not one.

`robots` is decided in the same place, because the answer is a fact about the Area rather than about
the Page: every Area but Public is authenticated and is `noindex` whatever is stored, and Public
follows its stored switch. A Site that never opened the Area settings dialog still keeps its Admin
out of the index.

## Page metadata, indexing, and sitemap

- A Page's title and description come from its record (`titleMsgId`, `descriptionMsgId`). A code-owned
  route preset returns them through `pageMeta`; where the tree states none, its descriptor's `title` and
  `description` are translated through the Site-scoped path. The Area's defaults fill in where the Page states nothing, as described
  above; the Site name is the last fallback.
- Whether a Page may be indexed is the `PhiCmsFlags.NoIndex` bit on the Page record, set in the Builder's
  page-meta dialog. A route preset only states what a new Page starts as, through `defaultPageFlags`,
  which is copied onto the Page when it is instantiated. Area and Page only add up: every authenticated
  Area is `noindex`, and inside Public a Page may withdraw itself but never reopen an Area that is off.
- An indexable Public Page states `alternates.canonical` (its own absolute URL in its own locale) and
  `alternates.languages` (one entry per Site locale with the same path, plus `x-default` for the default
  locale). A language version is never canonical to another (`helpers/phi-seo.ts`). A Site without an
  absolute public base (`site.publicUrl`, else `config/site-runtime.json`) states no canonical, no
  alternates, and has no sitemap.
- `/sitemap.xml` and `/robots.txt` are route handlers from `@phis/ui/next/seo-routes`, answered from the
  Public bridge. The sitemap exists when the Site has a public base and the Public Area has `index` and
  `sitemap` on; otherwise it answers `404`. Its candidates are the Area root, exact Module routes, and the
  published Public Pages; each is listed only when its anonymous view is not a redirect, not refused, and
  not `noindex`, once per locale with the full hreflang set.
- The finished sitemap is cached per Site process and rebuilt when its fingerprint changes (live revision
  ids, Area preset, active Modules, locales, public base), which every request reads.
- `robots.txt` allows everything and names the sitemap when there is one. It lists no staff Area --
  those stay out of the index through `noindex` -- and answers even when the Site cannot be read.

## Link previews

A link to a Public Page shared in a messenger or a feed shows what the Page's head says in Open Graph
tags. `buildPhiAreaPageMetadata` states them for every Public Page with an address, indexable or not --
a link is shared whether a search engine may file it or not -- through Next's Metadata API, so they are
server-rendered head and nothing reaches the browser bundle. No other Area states a preview.

- `og:type` is `website`, `og:site_name` the Site's name, `og:url` the Page's canonical address in its
  locale, `og:locale` that locale and `og:locale:alternate` the Site's others, spelt `pt_BR` for `pt-BR`.
- `og:title` is the Page's own title without the Area's template (the tab says `Contact | phis.dev`, the
  preview `Contact` beside the site name). `og:description` is the Page's description, else the Theme's
  slogan, else the starter's placeholder (`PHI_DEFAULT_SITE_DESCRIPTION`): "Default description of the
  PhiS starter. Set your own in the Page meta or as the Theme's slogan." The Root Layout's
  `<meta name="description">` falls back the same way.
- A Page about a record ([MODULES.md](./MODULES.md#the-fields-of-a-record-and-the-record-a-page-is-about))
  answers first where its Provider marks fields for it (`record.share`): their title and description
  take the place of the Page's.
- `og:image`, with `og:image:width`, `og:image:height`, `og:image:alt` and `og:image:type`, is the first of
  these that names a picture the Site delivers publicly: the record's marked picture, the Page's own
  setting (`page.layoutConfig.shareImage`, `{ assetId, alt? }`), the Theme's (`brand.shareImage`). It is
  served as the Asset's share variant (`PhiImageAssetVariantKey.Share`, 1200 x 630, cropped around the
  focal rectangle, a JPEG, always exactly that size) at its normal delivery address on the Site's public
  base. The candidates are asked about in one request to the public reference projection, which answers
  only ready, publicly delivered images of the Site Space: anything else -- a private Asset, a record
  picture that is no Media address of the Site, a Site without a public base -- gives way to the next,
  and none states no picture. The answer is kept in the Site's read cache like every other reference.
- `twitter:card` is `summary_large_image` with a picture and `summary` without; `twitter:site` is the
  Theme's `brand.xAccount` where it is an X account name. Nothing else is stated for X: it reads the Open
  Graph tags, and Next copies title, description and picture into `twitter:title`, `twitter:description`
  and `twitter:image` on its own, which the Metadata API offers no way to leave out.

The Page's setting has no field in the Builder's page-meta dialog yet. A route preset states it -- the
tree as `page.layoutConfig.shareImage`, or the route descriptor as `shareImage: { asset: "<media key>" }`
([THIRD_PARTY_MODULES.md](./THIRD_PARTY_MODULES.md)) -- and so does any writer of the Page's tree; the
Builder carries it into every save of the Page, so editing the Page keeps it.

## Fonts

`next/font` is a build-time loader, and that is the whole shape of the problem. The call stands at
module scope with literal arguments; Next evaluates it while compiling, fetches the files once, and
serves them from this origin. A font named by a Theme record can therefore never be *loaded* by it.

What a Theme does decide, per request, is which of the declared families a page **uses** -- that is a
`font-family` resolving to a CSS variable, and nothing about it is static. Declaration is build time,
selection is request time, and the two are easy to confuse because they usually sit in the same file.
They do not have to: any module may declare fonts, not only the Root Layout.

`theme/phi-font-catalogue.ts` is that module. It declares the families a Site may name, exports the
class names that put their variables in scope, and maps a family name to its variable for
`resolveThemeFont`. Every class goes on the root element of every page, which costs nothing: a class
says where a variable may be read, not that bytes must be fetched.

### Preload is the part that cannot be deferred

`next/font` returns a class name, a style object, and a variable -- never a file URL. A
`<link rel="preload">` for the family a Theme happened to pick can therefore not be written by hand,
and preload stays a per-declaration, build-time decision.

So it is taken by what a page needs before it paints. The body family preloads; the code face and the
serif do not, and arrive with `font-display: swap` instead. Measured in the Skeleton's build, that is
236 KB of preloaded Latin faces before the split and 53 KB after -- the 183 KB difference was two
families that a Site running on the body font alone never names. Both are still built and self-hosted;
what falls away is the browser being told to fetch them before anything asks.

A font file that only exists at runtime -- one an operator uploads into the Media library -- cannot go
through `next/font` at all; see "Site-owned fonts" below.

### Modules bring their own families

A Theme preset that ships its own look can ship its own lettering, in two parts that live at two
different times.

**The choice is a Theme block.** `fonts` is the fourth block kind beside palette, style and ground
(theme/phi-theme-blocks.ts): a key, a title, and the family each of the five slots names. A Set names
one, the composition resolves it like the others and falls back to the core block -- Fira Sans, Fira
Mono, Lora -- when the Module that shipped it is gone, and the runtime payload folds it under the
author's `fonts` slot by slot, so the root layout never learns which of the two named a family. A block
kind of its own rather than a field on the style block, because every Theme of the example package
reuses the core style and would otherwise have needed a near-empty copy of it to name two typefaces.

**The declaration is a package boundary.** A Module exports `phiModuleFontContributions` from `./fonts`
(THIRD_PARTY_MODULES.md section 8a): `next/font/local` calls at module scope in a file nothing else in
the package imports, because the call throws outside a Next build and the Server boundary is read by
tools that are not one. Each contribution is a `PhiFontCatalogueEntry` -- family name, the variable in
the Module's own namespace, the scoping class -- and `composePhiFontCatalogue` in
theme/phi-font-catalogue.ts lays them after the core families, refusing a name declared twice. The root
route composes the catalogue once from the generated list of installed `./fonts` boundaries and hands it
to the root layout, which stops knowing about Fira or Lora and puts every class on the root element.

Two things follow from the section above and are not negotiable by the design:

- A contributed family carries `preload: false`. The active Theme is known per request, the preload
  link is not writable per request, and preloading every family a Module might contribute would undo
  exactly what the catalogue split just bought.
- A Module that is installed but switched off still contributes its declaration to the build. The
  files are downloaded and hosted; only the `@font-face` rule, a few hundred bytes, reaches the page.
  A Site pays for a Module's lettering in deploy size, never in fetches.

The generated list is `src/generated/site-modules-fonts.ts`: one import per installed package that
exports `./fonts`, gathered into the second argument of `createPhiNextRootLayout`. The third argument
is the provider of the Site's Server Action for Overlay zones; `createPhiNextStaticRootLayout` takes it
before the Public boundary. The scaffold writes two files for it. `src/runtime-modules/overlay-zones.ts` is
the `"use server"` Action around `loadPhiCmsOverlayZones` (`@phis/ui/next/overlay-zones`) and the Site's
`loadPhiSiteAreaBridge` -- the Site's, because only the Site holds its Area bridges (OVERLAYS.md,
"mountPolicy"). `src/runtime-modules/overlay-zones-client.tsx` is the only file that imports it, a Client
file building the provider with `createPhiOverlayZonesLoaderProvider` (`@phis/ui/next/overlay-zones-client`).
That second file is not ceremony: imported by a root layout, the Action brings every Area's bridge into
that layout's server graph, and with it every Area's Widget clients onto every page. `phis-site module` writes
it with the rest of the projection, from the `exports` of the packages installed in the Site. A package installed from a tarball rather than a workspace link has to be listed in
`transpilePackages`, because the font loader runs only over modules Next compiles; `phis-site module` writes
the installed package names to `src/generated/site-module-packages.json`, and the scaffold's
`next.config.ts` spreads them there.

On save, `adoptPhiThemeModuleFonts` (theme/phi-theme-adoption.ts) copies the family names of a Module's
fonts block into the Theme record, slot by slot under the author's. The name is copied, not the file:
the family still resolves against the Module's declaration. Copying the file into the Media library is
designed in [design/FONTS.md](./design/FONTS.md).

### Site-owned fonts

A Theme font slot holds either a family name or a `phis:asset/<id>` reference to a font Asset in the
Site's Media library. The Builder's font slots offer the catalogue's families and the Site's font Assets
as one closed list. `resolvePhiSiteThemeFonts` (theme/phi-theme-fonts.server.ts) resolves each referenced
Asset to its delivery URL and the metrics read at upload; a reference that does not resolve to a font
leaves the slot as it was. An Asset cannot be deleted while a Theme revision names it.

For each Site-owned face, theme/phi-font-face.ts writes two rules: the face itself, and a local
substitute re-proportioned with `size-adjust` and ascent, descent and line-gap overrides, so the swap does
not move the page. The metrics come from the file's own tables at upload and are kept in the Asset's
`meta`.

At upload the server also records `meta.font.coverage`: the named unicode ranges the font maps at least
one codepoint in, plus a `rest` cut for codepoints outside all of them. Every cut is packed as woff2
and delivered from `/api/site/media/[id]/subsets/[key]`. `buildPhiFontSubsetFaces`
writes one `@font-face` per cut with its `unicode-range`; a font without `coverage` gets a single face
over the whole file. The page's locale decides what is preloaded -- the body slot's `Latin` cut and the
cut its script needs (`resolvePhiFontPreloadSubsetKeys`) -- never which glyphs survive, because content
routinely carries characters outside the interface languages.

A font is not an inline-safe content type and is served as an attachment. That does not affect a
stylesheet's fetch: `Content-Disposition` governs navigations and downloads, not subresource loads.

## Required Skeleton entrypoint shape

A Site binds each Area once, in `src/runtime-modules/`, handing the generated Module projection to the
package factories:

```ts
// src/runtime-modules/admin.ts
import { createPhiAdminCmsSiteBridge } from "@phis/ui/next/areas/admin";
import { PHI_SITE_MODULES } from "@/generated/site-modules";

export const PHI_ADMIN_CMS_SITE_BRIDGE = createPhiAdminCmsSiteBridge(PHI_SITE_MODULES);
```

```tsx
// src/runtime-modules/admin-client.tsx
"use client";

import { createPhiAdminRuntimeModuleClientBoundary } from "@phis/ui/next/areas/admin-client";
import { PHI_SITE_MODULES_CLIENT } from "@/generated/site-modules-client-admin";

export const PhiAdminRuntimeModuleClientBoundary =
  createPhiAdminRuntimeModuleClientBoundary(PHI_SITE_MODULES_CLIENT);
```

Each Area's Client boundary takes its own generated file. `phis-site module` writes one per Area, importing
only the Client doors of packages with a Module for that Area, so one Area's bundle never carries
another's Module code.

An Area's own layout is then limited to static registration, importing the bridge and boundary from
`@/runtime-modules/<area>`:

```tsx
// src/app/(site)/admin/layout.tsx
import { createPhiNextStaticAreaBoundary } from "@phis/ui/next/area-route";
import { PHI_ADMIN_CMS_SITE_BRIDGE } from "@/runtime-modules/admin";
import { PhiAdminRuntimeModuleClientBoundary } from "@/runtime-modules/admin-client";

export const dynamic = "force-dynamic";
export default createPhiNextStaticAreaBoundary(
  "admin",
  PHI_ADMIN_CMS_SITE_BRIDGE,
  PhiAdminRuntimeModuleClientBoundary,
);
```

Each branch layout registers the same factory and differs only in how much it draws:

```tsx
// src/app/(site)/admin/(pages)/layout.tsx
import { createPhiNextStaticAreaLayout } from "@phis/ui/next/area-route";
import { PHI_ADMIN_CMS_SITE_BRIDGE } from "@/runtime-modules/admin";

export const dynamic = "force-dynamic";
export default createPhiNextStaticAreaLayout("admin", PHI_ADMIN_CMS_SITE_BRIDGE, "shell");
```

The `(root)` branch passes `"none"`. Route handlers a Site mounts come from
`@phis/ui/next/route-handlers`; `/sitemap.xml` and `/robots.txt` come from `@phis/ui/next/seo-routes`.

One door per kind of traffic, and never one per address. A Site's route files are written when it is
installed and belong to the installation from then on, so an address spelled as a file there is one that
can never be revised, while this package arrives through the dependency and is replaced with it. The
paths under `/api/site` whose answer is in the Site rather than in Core -- `forms`, `module-diagnostics`,
`navigation-target`, `link-targets` (COLLECTIONS.md, "Links in rows") and the others `gateway/site-proxy.ts`
lists -- are therefore not mounted: `buildPhiSiteProxyHandlers` recognises them and answers
them from the Site's own Modules. The Site hands it `loadAreaBridge`, a loader for one Area's Bridge, and
that is the whole of what it contributes; adding another such path adds nothing to a Site.

The Site's own Signet is one of those paths and needs no file in the Site either: `GET /api/site/signet`
(`gateway/signet-route.ts`) delivers `theme.brand.signet` of the published Theme as a picture, and the Site
proxy (`next/site-proxy.ts`) rewrites the three addresses a browser asks for without reading the head --
`/favicon.ico`, `/apple-touch-icon.png`, `/apple-touch-icon-precomposed.png` -- to it. The route reads only
that record field and resolves no Theme Set, so it carries none of the Theme blocks. The root head names
`/api/site/signet?v=<identifier>` as `icons.icon`, and as `icons.apple` where the picture is a PNG of at
least 180 px, **once the Site owns the Signet**. A Site that only follows a Set with a Signet has the Set's
data URL in its head (Chrome and Firefox show it, Safari does not): a favicon at a real address comes into
being when the Theme is saved ([THEME.md](./THEME.md#signet)). The rewrite stands in front of a file of
the Site's own at one of those three paths: a Site that keeps its own `favicon.ico` in `public/` or `app/`
is shadowed by it.

The Site's readiness is one of those paths as well: `GET /api/site/ready` (`gateway/ready-route.ts`) answers
`200 { "ready": true, "instance": <n> | null, "release": "<release id>" | null }`, or `503` with
`"ready": false` while the process is drained -- `phis-site drain` left the file `drain` in its unit's
`RuntimeDirectory` (`$RUNTIME_DIRECTORY`), which systemd removes when the process stops -- or cannot read
its transport key. `instance` is `PHIS_SITE_INSTANCE` from the template unit, `release` the `releaseId` of
the `release.json` beside the server (`phis-site update`). No token and no call to Core: an unreachable Core
must not take every instance out of a balancer at once. Apache's `mod_proxy_hcheck` and Caddy's health
checks probe it (Apache with `hcmethod=GET` or `HEAD`, not Apache's default `OPTIONS`, which Next answers itself, so it would stay healthy while the instance is drained); a rollout script waits on it (PhiS docs/CLI.md, "Several instances of a Site on one host").

The Site process also reports itself to Core every five minutes (`POST /api/v1/site/runtime-metrics`,
`gateway/site-runtime-report.ts`), from its first request on: its resident memory, and the kills for lack of
memory its units recorded in the file `PHIS_SITE_MEMORY_KILLS_FILE` names (set by the units Core renders). The
file is renamed, sent and removed once Core has answered, so an unreachable Core only delays it. The journal
gets one warning when the unit's memory in use, not counting file cache the kernel can free, reaches 90 % of its
limit (`memory.max`), the next
only after a report found it below again, and one where the kernel held the process at its soft memory limit
since the last report. Without the variable and without cgroup files, as in development, only the memory figure
is sent; without a limit nothing is warned about.

Asset bytes need no route of their own. Every delivery address this package builds is
`/api/site/media/{id}/content|variants|subsets`, which the Site's `/api/site` proxy already forwards, and
`images.localPatterns` admits exactly that prefix. A Site mounting a shorter public media address would be
mounting a second thing to keep pointing at Core.

The Skeleton may adapt a Next route parameter name or provide route-specific logging labels and user
agents. Such adapters must remain transport-only and must not interpret CMS, role, module, or locale
semantics. A Module installation must not change this entrypoint shape.

## Versions side by side

While a rollout runs, instances on two releases answer one browser (PhiS docs/CLI.md, "Several instances
of a Site on one host"). A page loaded from release A loads A's chunks; whatever reaches it from an
instance on B must not name B's.

What Next 16.5 does by itself:

- **Navigation.** A route payload names the build that rendered it, and the router compares it with its
  own (`fetch-server-response.js`, `segment-cache/cache.js`): another build turns the navigation into a
  document load. Nothing to do.
- **A Server Action the answering build does not know.** The server answers `x-nextjs-action-not-found`,
  and the client throws `UnrecognizedActionError` (`server-action-reducer.js`). Every release of a Site is
  built with one Server Actions key (`phis-site update`), so an Action that did not change keeps its id across
  releases and is found; one that changed or went is not.
- **A Server Action the answering build does know.** Next compares the build here too, but drops only the
  route payload of a redirect or revalidation (`response.t`); the Action's result (`response.a`) reaches
  the caller whatever build answered. It is decoded before the caller sees it, so a result that is rendered
  -- Client references into B's chunks -- has the page load B's modules beside A's: duplicate contexts,
  modules A never had.
- **Its own skew protection** -- `deploymentId`, the `x-deployment-id` request header it then sends with
  every Action and navigation, `x-nextjs-deployment-id` on navigation answers -- is for a host that routes
  each request to the deployment it names. Next's own server reads none of it, compares nothing for an
  Action, and `deploymentId` replaces the `BUILD_ID` Next writes with a constant (`build/index.js`), which
  `phis-site update` and the search index read as the build's identity. A Site sets none of it.

So the Actions that render carry the page's build themselves: an Overlay's deferred zones
(`loadPhiCmsOverlayZones`, `PhiCmsOverlayZonesRequest.build`) and the root error page
(`renderPhiCmsRootErrorPage`, `PhiCmsRootErrorPageRequest.build`). The build is Next's `BUILD_ID`
(`server-helpers/site-build-id.ts`), read once per process -- the same id in a page rendered while
`next build` ran (Next writes the file before it renders any) and in the process serving that build.
`release.json` is no source for it: `phis-site update` writes it after the build, and only for Sites it built.
A production build without the file fails rather than name a build of its own; outside one (`next dev`,
tests) each process names its own, so a tab left open across a restart of the development server is
loaded again once and never after.

An instance whose build is not the one a request names answers `{ "skew": true }` (`PhiDeploymentSkew`)
before rendering anything, so the answer names no Client module. `reloadOnPhiDeploymentSkew`
(`helpers/deployment-skew.ts`) takes that answer or an `UnrecognizedActionError` and loads the page again,
once a minute per tab at most; a second time within the minute the Overlay shows that the page is out of
date and the error page keeps its plain copy, so a rollout that has not reached every instance yet does
not turn into a loop. Without session storage it cannot tell, and reloads nothing. An Action that answers
data only, nothing rendered, needs no build: what it returns means the same to both releases.

## Patchability

Behavioral fixes belong in `@phis/ui` so a package update patches deployed Sites without
regenerating their Skeleton. Module behavior belongs in its Module package. `phis` may update packages,
the external immutable build manifest, and deployment artifacts, but it must not edit Skeleton source as an
installation mechanism. A Skeleton source update is reserved for an explicitly approved change to the
physical Next.js route graph, deployment configuration, or another genuinely Site-owned entrypoint.

If a Module needs `@phis/server` implementation code, that implementation is the Add-on half of the same
package, under `@scope/name/addon/…`. The Site never imports those entrypoints.
