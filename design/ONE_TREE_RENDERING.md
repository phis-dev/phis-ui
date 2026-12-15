# One rendering tree for Public pages

A direction, not built and not approved for building. The investigation behind it ran on 2026-12-15
(replica of the Site's route structure on Next 16.5, measured with Playwright).

## The problem

- An anonymous Public page without a query is served from the prerendered `static-render` tree; with a
  query it is served from the dynamic `(site)` tree (`next/site-proxy.ts`, `helpers/static-render-path.ts`).
- The two trees have separate root layouts. When only the query changes, the router detects the new root
  layout and makes a full document load (`location.assign` after the RSC fetch). Scroll position, open
  dialogs and typed input are lost.
- Inside one tree a query-only navigation is soft: layouts stay mounted, the page and every parallel-route
  slot (`@hero`, `@siderRight`, `@footerTop`, `@drawer`, `@headerBottom`) are rendered again in one RSC
  payload. Next does not pick single slots by itself; a slot that read no query was rendered again too.
- Using the slots to replace only parts does not work today: both trees carry their own set of slots under
  their own root layout, and the document reload happens before any slot is reached. A shared root layout
  alone only saves the reload; everything below it is still remounted.

## The direction: Next 16 Cache Components

`cacheComponents` (formerly Partial Prerendering, stable only since Next 16) gives one tree: a prerendered
shell, with the parts that read the query rendered dynamically behind `<Suspense>`. Next remembers per
segment whether it read `searchParams` and re-renders only those -- so the slots become the natural
boundaries of what reloads. Derived from source and docs, not measured in a production build.

What it would take:

- about 130 route files export `dynamic`/`revalidate`, which Cache Components refuse;
- three `generateStaticParams` return `[]`, which is an error there;
- the CMS root request (`loadPhiCmsRootRequest`) reads `headers()`/`cookies()` at the top;
- the query would have to reach Widgets as `runtime.request.searchParams` -- a contract change;
- `use cache` needs a cache handler of a different shape than the Site's current one (`next/cache-handler*`);
- `useSearchParams`/`usePathname` need Suspense boundaries (22 files);
- the switch is global, so Builder and Editor are affected as well, and the production measurement setup
  has to be redone.

First step: a spike of a few days with a production measurement, then a decision.

## Until then

- Public pages keep query state in the browser: `history.pushState`/`replaceState` stays in the static tree
  without a request, `useSearchParams` follows, Back works; only a reload with a query goes dynamic. The Shop
  checkout does this since 0.15. Rule in [STATIC_RENDERING.md](../STATIC_RENDERING.md), "Query state on
  Public pages".
- Query-dependent Widgets read `useSearchParams` on the client and load their data themselves; the static
  cache stays fully effective.
- Rejected: keeping a visitor in the dynamic tree once there (the first switch is still a reload, the visitor
  loses the cache, other tabs reload on every navigation); encoding the query as a path segment (Providers
  and Shell sit in the static tree's catch-all `[...path]`, so a path change remounts them anyway, and it
  needs a Core contract).

## Related finding

Providers and Shell sit inside the static tree's catch-all `[...path]`, so a guest loses Shell state (open
Drawer, menus, the search field) on every page change, query or not. Signed-in visitors are not affected.
