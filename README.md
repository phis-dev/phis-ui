# @phis/ui

`@phis/ui` is the shared UI, CMS renderer, and Runtime Module host for Phi Sites: Next.js App Router
applications built on Ant Design and served by a `phis` server. It renders the Areas, Pages, Regions,
Layouts, Widgets, Overlays, and Forms a Site stores in `phis`, hosts the Runtime Modules installed into
the Site, and provides the Builder that edits them.

The package is pre-v1. Contracts change without compatibility layers; see [Stability](#stability).

## What it owns and does not own

`@phis/ui` owns:

- CMS resolution and rendering: Areas, shells, Regions, Layouts, Widgets, Overlays, and Page metadata;
- the Runtime Module host: catalogs, activation, lazy loading, and per-Area Client manifests;
- the first-party Modules (Core, the six Area base Modules, Auth, Assets, Theme, Builder tooling, and
  others -- [MODULES.md](./MODULES.md#first-party-modules));
- the signal bus and Controllers, Forms and their gateway relay, Tables, Trees, and Collections;
- the Phi Controls around Ant Design, Theme resolution, and translation helpers;
- the `@phis/ui/next/*` factories a Site's route files delegate to.

It does not own:

- App Router route registration: route files live in the Site;
- Site branding, content, and copy: those are stored in `phis`;
- backend state: sessions, authentication, CSRF and Form guards, storage, and authorization belong to
  `@phis/server`;
- server extensions: those are `phis` Add-ons.

## Requirements

- A Next.js 16 App Router Site. Start from `phis-site init` (`@phis/site-cli`; the `phis-site-skeleton`).
- A running `@phis/server` (`phis`) that serves the Site.
- Peer dependencies:

| Package | Range |
| --- | --- |
| `next` | `^16.5.0` |
| `react`, `react-dom` | `^19.2.8` |
| `antd` | `^6.7.2` |
| `@ant-design/icons` | `^6.3.2` |

The ranges say what the package accepts. The exact versions it is built and tested with stand in
`package.json#phis.testedWith`, which ships with the package; `phis-site init` pins a new Site to them. The
field is read from node_modules, never typed: locally `pnpm tested-with:write` writes it and `pnpm verify`
fails while it says anything else. The release workflow writes it again from what its own install
resolved, right before verify, build and publish, so a patch released upstream since the last commit is
recorded as the version the published package was actually built and verified with, not a reason to fail.

## For Site operators

- Create a Site with `phis site add` on the Core host, then, on the Site's host, with `phis-site` (package
  `@phis/site-cli`): `phis-site credential generate <site key>`, `phis site credential add --site <site key>
  --sha256 <digest>` on the Core host, and `phis-site init <site key> --api-base-url <url>`. The generated
  Site is the Skeleton: route files, deployment config, and a generated Module projection.
- The Site's `next.config` sets `transpilePackages: ["@phis/ui"]`.
- Route files are thin wrappers over `@phis/ui/next/*` factories (`createPhiNextStaticAreaBoundary`,
  `createPhiNextStaticAreaLayout`, and the Area bridges in `@phis/ui/next/areas/<area>`). They hold no CMS,
  locale, or access logic. Behavior fixes arrive by updating the package, not by editing the Site.
- Install Module packages with `phis-site module add --site <site key> --package <name>` on the Site's host,
  build and switch with `phis-site update <site key> --use`, and enable the Module per Area in the Builder.
  `--spec <version or workspace:*>` also writes the package into the Site's dependencies (without it the
  package must already resolve; nothing is fetched). `--site` may be left out inside the Site, and `--path
  <site directory>` names the Site's directory instead of the host file's source path. A package resolves through
  its `exports`, which point into `dist`, so a local or workspace package must be built (`pnpm build`)
  before it is added, and rebuilt after every change for the Site to see it.
- The Site boundary, the route graph, fonts, and metadata are [NEXT_INTEGRATION.md](./NEXT_INTEGRATION.md).

## For Module authors

- Start with [THIRD_PARTY_MODULES.md](./THIRD_PARTY_MODULES.md): package layout, fixed exports, building,
  and installing.
- The Module contract is [MODULES.md](./MODULES.md); signals are [SIGNALS.md](./SIGNALS.md).
- Read [STATIC_RENDERING.md](./STATIC_RENDERING.md) before building anything for the Public Area: Public
  pages are rendered once for every anonymous visitor.

## Entry points

The root export (`@phis/ui`) is not an integration surface; import from the grouped subpaths below
(`package.json#exports`).

| Group | Entry points |
| --- | --- |
| Next.js Site | `next/config` (`withPhiNextConfig` for the Site's `next.config`), `next/area-route`, `next/areas/<area>`, `next/areas/<area>-client`, `next/root-route`, `next/root-error-page`, `next/global-error`, `next/site-bridge`, `next/site-proxy`, `next/proxy-runtime`, `next/route-handlers`, `next/seo-routes`, `next/overlay-zones`, `next/overlay-zones-client`, `next/cache-handler`, `next/runtime-module-client-boundary` |
| CMS rendering | `cms`, `cms/root-layout`, `cms/root-page`, `cms/root-slot-page`, `cms/error-page`, `cms/request`, `cms/plugins`, `cms/plugins/<area>` |
| Module packages | `module`, `module/client`, `module/authoring-client`, `module/labels`, `module/dashboard-cards`, `module/records`, `module/page-check`, `module/package-check`, `module/references`, `module/projection`, `module/projection/client`, `module/projection/authoring-client`, `module/site-modules`, `module/site-modules-client` |
| Runtime Clients | `runtime`, `runtime/controller-client`, `runtime/render-client`, `runtime/signal-client`, `runtime/data-provider-client`, `runtime/authoring-client`, `runtime/authoring-manifest-client`, `runtime/calendar-adapter-client`, `runtime/user-state-client`, `runtime/client-manifests/<area>` |
| UI | `widgets`, `core-widgets`, `widget-config`, `controls`, `controls/config`, `controls/date-time`, `layouts`, `shells`, `root`, `navigation`, `forms`, `forms/client`, `media`, `references`, `state`, `theme` |
| Builder | `builder-api-route` |
| Contracts and helpers | `types`, `constants`, `helpers`, `helpers/site-runtime`, `server-helpers`, `net` |
| Plugin helpers | `plugins/factories/widget-builder-plugin`, `plugins/registries/runtime-controller-core`, `plugins/registries/runtime-controllers` |

`<area>` is `public`, `app`, `admin`, `builder`, `editor`, `accounting`, or `intra` (`cms/plugins/<area>` exists
for all but `builder`). Import only the Area entry points a route needs; each Area is a separate module
graph.

## Contract documents

| Topic | Document |
| --- | --- |
| Areas, CMS tree, renderable blocks, node identity | [CMS.md](./CMS.md) |
| Runtime Modules | [MODULES.md](./MODULES.md) |
| Building a Module package | [THIRD_PARTY_MODULES.md](./THIRD_PARTY_MODULES.md) |
| Signals and the Core Runtime Controller | [SIGNALS.md](./SIGNALS.md) |
| Next.js Site integration | [NEXT_INTEGRATION.md](./NEXT_INTEGRATION.md) |
| Static rendering of Public pages | [STATIC_RENDERING.md](./STATIC_RENDERING.md) |
| Shell | [SHELL.md](./SHELL.md) |
| Layouts and Regions | [LAYOUTING.md](./LAYOUTING.md) |
| Theme | [THEME.md](./THEME.md) |
| Widgets and Controls | [components/widgets/README.md](./components/widgets/README.md) |
| Forms | [FORMS.md](./FORMS.md) |
| Tables, Trees, Collections | [TABLES.md](./TABLES.md), [TREES.md](./TREES.md), [COLLECTIONS.md](./COLLECTIONS.md) |
| Overlays | [OVERLAYS.md](./OVERLAYS.md) |
| Conversation surfaces | [THREADS.md](./THREADS.md) |
| Area Dashboards and Module cards | [DASHBOARD.md](./DASHBOARD.md) |
| Content entries (blog, news) and their Pages | [CONTENT_ENTRIES.md](./CONTENT_ENTRIES.md) |
| Builder | [BUILDER.md](./BUILDER.md) |
| Settings | [SETTINGS.md](./SETTINGS.md) |
| Access and visibility | [ACCESS.md](./ACCESS.md) |
| Authentication | [AUTHENTICATION.md](./AUTHENTICATION.md) |
| References and Page paths | [REFERENCES.md](./REFERENCES.md) |
| Translations | [TRANSLATIONS.md](./TRANSLATIONS.md) |
| Gateway caches | [gateway/CACHES.md](./gateway/CACHES.md) |
| Designs (not contracts) | [design/](./design/README.md) |
| Open work | [TODOS.md](./TODOS.md) |
| Rules for contributors and agents | [AGENTS.md](./AGENTS.md) |

## Stability

`@phis/ui` is pre-v1 (`0.x`). Any release may change a contract, an export, or a stored shape without a
compatibility layer or migration path; callers and stored data are updated together with the package.
Pin an exact version and upgrade `@phis/ui`, `phis`, and installed Module packages together.

## License

Apache-2.0. See [LICENSE](./LICENSE) and [NOTICE](./NOTICE).
