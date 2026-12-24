# Gateway Caches

This document collects the cache and invalidation touchpoints in `gateway/*`.

## Site Read Cache

- `readPhiSiteReadCache(key, load)` / `clearPhiSiteReadCache()`
  - File: `gateway/site-read-cache.ts`
  - Per-process cache of what a Site reads from Core on every render. Used outside development by:
    - `getResolvedSiteConfig(...)` in `gateway/site-config.ts`, refreshed every `PHI_SITE_CONFIG_REFRESH_MS` (3 s). Its `localeCapabilities` answer a request that names a served locale (`server-helpers/request-locale.ts`), so `/api/v1/site/locale` is only asked where the visitor's preference decides
    - `fetchSiteNavigationOverlay(...)` in `gateway/site-nav.ts` (not for `revision` or review requests), with the 60 s TTL
    - `resolveSiteInternalReferences(...)` in `gateway/internal-references.ts`, one entry per Page reference (by Area) and per Asset id, an Asset that did not come back kept as absent; only what is not kept goes into the turn's batch. 60 s TTL
    - `fetchPhiPublicAuthManifest(...)` in `gateway/auth-public-manifest.ts`, one entry per Site, 60 s TTL
    - `getPhiCapabilitySnapshot(...)` in `gateway/server-capabilities.ts`, one entry per Site, 60 s TTL. The marker does not see it: the snapshot comes from the installed Add-on manifest and the Add-ons' stored capability states, which no marker trigger watches, so a changed capability reaches a process through the TTL
    - `getPhiModuleMediaMapping(...)` in `gateway/server-module-media.ts`, one entry per Site, 60 s TTL, read on the first question of a preset's `media` resolver only. Like the capability snapshot, no marker sees it (it changes on `phis-site module media sync` and a rebind), so the TTL carries a hand binding to a running Site. A Core without the route, or unreachable, gives the empty mapping (logged once per process); that empty answer is not kept, so the next reader asks again
  - Cleared by `buildPhiSiteProxyHandlers(...)` (`gateway/site-proxy.ts`) after every POST/PUT/PATCH/DELETE through `/api/site` that Core accepted *through this door*, so the author sees the change at once in the process the write passed through. A write the Site answers locally (`/api/site/forms`, which relays a Form to Core through its own resolution) does not clear it; what such a write changes reaches this process the way it reaches every other one, through the marker on the next config refresh.
  - Cleared in every other process when a config refresh finds that `readMarker` moved: everything but the fresh config goes. Core moves the marker on any change to the Site row, on every publish of a Page, Area, Navigation or Theme, and on a change to the Site's auth config; drafts do not move it (phis-server DB.md, `phis.site_read_marker`). A publish through any process thus reaches all of them within about the refresh interval.
  - A value written after its read (`writePhiSiteReadCache`: references, Area root doors) carries the clear count from before the read and is dropped where the cache was cleared since.
  - The TTL ends what the marker does not see, such as a Logo Asset whose content was replaced under the same id.
  - The underlying fetches are `no-store`. Next cache tags are not used: `revalidateTag` reaches only the Site process that ran it.

## Rendered Public Pages

- `next/cache-handler.mjs`, wired by a Site as `cacheHandler` with `cacheMaxMemorySize: 0`
  - Per-process memory, bounded (128 MB, `PHIS_RENDER_CACHE_MB`), least recently read first out. Never the filesystem: several processes run from one build directory.
  - Holds what the static route tree renders: `static-render/<marker>/<mode>/<locale>/<path>`. `next/site-proxy.ts` rewrites a Public read there when it is a GET or HEAD, carries no `phis_session` cookie and no query other than `utm_*`, `gclid`, `fbclid` and `_rsc`, and names its locale exactly. Everything else renders dynamically as before.
  - The render reads nothing of the request (`server-helpers/static-render.ts`): the path from the route's segments, no query, no cookie, so Core sees an anonymous visitor.
  - `<marker>` joins the config's `readMarker` with both translation markers. A publish or a translation write names a new address in every process within the config refresh; entries under the old one are never asked for again and leave by the bound. Nothing is invalidated.
  - `<mode>` is the colour scheme from the `phis_color_scheme` hint cookie, `light` until the browser has reported one: one entry per mode, so a dark visitor is not served a light page. The hint lasts the visit and is written only for `dark` ([design/CONSENT.md](../design/CONSENT.md)), so the first request of a session is served the light entry and the bootstrap script corrects the root; every later one is quiet.
  - The Site's static route layouts declare `revalidate = 60`, which renders a page again after a minute for what the marker does not see, such as an Asset replaced under the same id or a Module switched on.
  - The browser keeps a page it navigated to for `staleTimes.static` (30 s), so an open tab sees a publish after at most that long; a reload sees it at once.
  - Only in production. `next dev` keeps no rendered pages, so the proxy sends nothing to the static tree there.

## Request Memo

- `definePhiRequestMemo(load)`
  - File: `server-helpers/request-memo.ts`
  - One answer per request for options that say the same thing: the key is the options' plain values (nested plain objects included, key order ignored); anything that is not plain data is refused. Scope and lifetime are `React.cache`'s, one server render; outside a render every call loads. Nothing outlives the request, so nothing is invalidated.
  - Used by the Gateway reads that take an options object: `getExactSiteArea` and `getSiteAreaStructures` (`site-area.ts`), `getResolvedCmsPage`, `getCurrentCmsPageDraft` and `getSiteCmsPageCatalog` (`site-page.ts`), `getSiteThemeRevision`, `fetchFormRegistry`, `getPhiUserState`, `getPhiThreadInboxStats`, and the admin reads of Site settings, auth settings, media settings and stats.
  - Why not `React.cache` directly: it compares arguments by identity, and every caller builds the options object fresh, so these reads were wrapped in `cache(...)` and never once answered from it. Duplicate GETs were absorbed only where Next's fetch memo happened to see the same request (AUDIT-2026-10-13, PU10). `scripts/validate-request-memo.ts` refuses `cache(...)` around a function with a destructured parameter.
  - `React.cache` stays where the parameters are positional: strings compare by value, and an object passed positionally (`cmsBridge`, `runtime`, a catalog) is the caller's own instance for the request.

## Core Reads

- `fetchPhiCoreRead(url, headers)`
  - File: `gateway/core-read.ts`
  - Every server-side GET to Core: `fetchPhiSiteApi` without a write method, `/auth/me`, `/auth/workflow`, `/site/locale` and a media folder's pictures. Bounded by `network.internalApiTimeoutMs`, headers and body together.
  - One request to Core per server render for the same address and headers; each caller gets its own copy of the payload. It replaces React's `fetch` deduplication, which skips a request that carries a signal. Outside a render every call asks. Nothing outlives the request.

## Per-Request Rendering Work

Work a render repeats for every Widget or slot, done once per request. Nothing here outlives the request, so nothing is invalidated (audit K15, R9, B37).

- Active navigation surfaces: `resolveActiveNavigationSurfaces` in `components/widgets/navigation-descriptor-resolver.server.ts`, `React.cache` keyed by the request's navigation context, the Area and the viewer. Every navigation Widget of a page picks its surface from the one answer instead of resolving all of the Area's surfaces itself.
- Page render base: `resolvePhiCmsPageRenderBase` in `components/cms/phi-cms-page-render-scope.tsx`, `React.cache` keyed by the bridge and the memoized root request. The Page and its six slots share the Module scope, the Tour, the viewer-filtered tree, the registry and the Controller config overlays; only the Controllers of the slot's Regions are resolved per slot.
- Prepared CMS tree: `preparePhiCmsTree` in `components/cms/phi-cms-prepared-tree.ts`, `React.cache` keyed by the tree, the registry and the runtime. The viewer filter, features, record fields, link targets and Widget texts run once for all Regions and Overlays drawn from one tree; the Layout renderer keeps the node maps built from it the same way.
- Markdown documents: `readMarkdownDocument` in `components/widgets/shared/markdown-render.ts`, a request memo keyed by the text and how it is read. A table of contents reads the headings of the document its Markdown Widget parses and translates.
- Module load and check: `loadCheckedModule` in `plugins/runtime-modules/resolver.ts`, `React.cache` keyed by the catalog entry.
- Builder preview nodes: `buildPreviewSnapshotNodes` in `plugins/runtime-modules/builder/render-root-node-preview.server.tsx`, a `WeakMap` keyed by the preview snapshot. Every Region preview reads every Region's nodes from one build instead of building them again.

## Translation Caching

- `readPhiTranslationCache(key)` / `writePhiTranslationCache(key, value, generation?)` / `clearPhiTranslationCache(options?)` / `syncPhiTranslationChangeMarkers(...)`
  - File: `helpers/translation-cache.ts`
  - Per-process cache per message, at most 5,000 entries (least recently read evicted), each kept a day plus up to four hours (`PHI_TRANSLATION_CACHE_MAX_AGE_MS`). The age is not for freshness, which the markers handle: it makes a text the Site still shows reach Core once a day, which notes when a message was last read (phis-server TRANSLATIONS.md, "When a message was last read"). Filled by `tr` and `trBulk` in `gateway/tr.ts`, whose requests to `/api/v1/tr` are `no-store`. A failed request and a `provisional` answer are not kept; neither is an answer whose request began before a clear.
  - Emptied by `getResolvedSiteConfig(...)` whenever Core's `translationMarkers` differ from the ones the process saw last: the global entries for the global marker, the Site's entries for its own. Core moves them on every translation write (phis-server TRANSLATIONS.md, "Change markers").
  - Label sets (`gateway/label-set.ts`) are not cached as sets; they read their texts through this cache.
  - Module titles and descriptions (`plugins/runtime-modules/module-labels.server.ts`) and the Builder's plugin texts (`plugins/runtime-modules/builder/plugin-meta-labels.server.ts`) are not kept apart from it either. Each once had a per-process map of its own on top of `trBulk`, and those maps knew no marker: a provisional answer or the source text of a failed batch stood until the process restarted. A translation that is worth keeping is kept here, where every process empties it.

## Theme Resolution

- `resolvePhiRootThemeState(...)` / `clearPhiRootThemeStates()`
  - File: `components/root/phi-root-theme-resolver.ts`
  - Per-process, at most 16 resolved root Themes (least recently read evicted), keyed by a hash of what they are resolved from: the Theme record, the fonts and the palette block it follows. A changed Theme is a new key, so nothing invalidates it and nothing can go stale; the bound only keeps it small, since a Site has one published Theme and Builder drafts are resolved in the browser.
  - The state is frozen: every page that resolves the same Theme is handed the same object.

## Form Guard Fetching

- `GET /api/site/forms?phase=guard` (`gateway/site-form-route.ts`), called by the browser when a form whose descriptor declares `guard` mounts (`components/forms/form-guard-client.ts`).
  - Always `no-store`, and never part of a render: each visitor needs their own `issuedAt`/`formToken`, which phis-server refuses once `maxSubmitMs` has passed. A page with a guarded form is therefore the same for every visitor.

## Rule

Published data a Site reads from Core is not kept in Next's data cache (`force-cache`, `revalidateTag`): no invalidation reaches every Site process. Keep it in the per-process read cache, which the config's `readMarker` empties in every process and the `/api/site` proxy in the one a write passed through, with a TTL for what the marker does not see.
