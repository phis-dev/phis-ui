# CMS Tree and Identity

How `@phis/ui` models a Site: Areas, the CMS tree an Area and a Page draw, the renderable-block base every
node shares, and the identity every node carries. Shell topology is [SHELL.md](./SHELL.md), Layouts and
Regions are [LAYOUTING.md](./LAYOUTING.md), Overlays are [OVERLAYS.md](./OVERLAYS.md), the physical
route files are [NEXT_INTEGRATION.md](./NEXT_INTEGRATION.md), and preset descriptors are
[MODULES.md](./MODULES.md#descriptor-identity-and-instantiation).

## Areas

The Areas are the rows of the registry `PHI_CMS_AREAS` in `@phis/contracts/cms`: `public`, `app`,
`admin`, `builder`, `editor`, `accounting` and `intra` (contracts 0.12). `constants/cms-areas.ts` derives
every list, mask, label, address root and entry rule from it ([ACCESS.md](./ACCESS.md#5a-the-area-registry)).
Each Area is defined in `plugins/runtime-modules/area-definitions.ts` with one locked base Module, one
shell preset, who may bring its shell (`shellProviders`) and its navigation surfaces; who may enter it is
the registry's, not the definition's:

| Area | Addressed as | Who enters (registry `admits`) |
| --- | --- | --- |
| `public` | `/<locale>/...` | anyone |
| `app` | `/app/...` | authenticated |
| `admin` | `/admin/...` | Admin, Maintainer |
| `builder` | `/builder/...` | Admin, Maintainer, Builder |
| `editor` | `/editor/...` | Admin, Maintainer, Author, Publisher |
| `accounting` | `/accounting/...` | Admin, Accountant |
| `intra` ("Internal") | `/intra/...` | every Core role, Staff included |

- A root segment is either a Public locale or an Area key, never both: an Area other than Public carries
  no locale prefix and takes its locale from the resolved request.
- `builder` is structure and design authoring, `editor` content and publishing, `admin` the control
  plane, `accounting` money, `intra` the staff's daily work (customer file, product directory, the
  Add-ons' staff Pages), `app` the signed-in Site application. Authentication, commerce, and Site-specific behavior are
  Modules, not Areas.
- Outside Public, a Module route answers under its package path (`/admin/phis/ui/settings/general`);
  see [MODULES.md](./MODULES.md#who-owns-an-address).
- An Area resolves only its own Pages. A path with no Page is a `404`.
- A live request reads published revisions. Authoring and preview requests (a `revision` or
  `reviewRevision` read, the Builder Canvas) pay for Draft reads; live requests never do.
- A Public page requested anonymously is rendered once for everybody ([STATIC_RENDERING.md](./STATIC_RENDERING.md)).

## The CMS tree

- An Area draws its shell: Area-owned Regions (`header_top`, `header_main`, `sider_left`, `footer_main`,
  `footer_bottom`) plus Area Overlays. The shell is the base Module's, or -- in Public and App, whose
  definitions say `shellProviders: "module"` -- the shell an active Module brings in its place; one
  provider per Area ([MODULES.md](./MODULES.md#a-modules-own-area-shell)).
- A Page supplies payload for the page-owned Regions `header_bottom`, `hero`, `sider_right`, `footer_top`,
  `drawer_right`, and `content` (`PhiCmsPageNode`). A `null` root for one of them is a valid empty state.
  Placement belongs to the stable shell slots, not to the Page. The Shell may state a frame for the
  Page's `header_bottom` and `footer_top` on its main bands; the Page takes it, turns it off or states its
  own (SHELL.md "The Shell's frame for a Page band").
- Every active Region points to exactly one root Layout. Layouts contain Layouts and Widgets; Widgets are
  leaves; a slot holds at most one direct child. A Region never holds a Widget directly
  ([LAYOUTING.md](./LAYOUTING.md)).
- Widget instance config lives on the node in the revision tree, never in `site.theme`. A Widget that
  persists canonical content declares `contentBinding`
  ([components/widgets/README.md](./components/widgets/README.md#definition-metadata)); that field is
  content, drafted and published apart from structure (phis-server `CONTENT.md`). A tree read for the
  live Site carries the published content (`resolvedContent`), a tree read for editing the current one,
  in the field itself and with the version it builds on (`contentVersionId`). Preset trees never reach
  phi-server; their bound content is asked for by instance (`server-helpers/cms-bound-content.ts`).
- Region and region-type values are `PhiCmsRegionType` in `@phis/contracts/cms`.
- A Page of type `Redirect` (`PhiCmsPageType.Redirect`) carries `{ target: { area, path }, status? }` with
  a status of `301`, `302`, `307`, or `308`. Deleting a Page publishes a revision with status `Deleted`;
  the path then resolves as not found and the history remains.
- Renderers receive only request-resolved active registries. A node whose type is unavailable renders the
  node-local diagnostic ([MODULES.md](./MODULES.md#render-modes-and-diagnostics)).


## The page's heading

Every page has one `h1`, and the page frame draws it: `PhiCmsPageRenderer`
(`components/cms/phi-cms-page-renderer.tsx`), which every Page, a revision preview and an error page
render through, puts the Page's title in the reader's language (`runtime.page.title`, a record's title on
a record route) at the start of the content, visually hidden (`.phi-visually-hidden`, `styles/root.css`).
No title, no `h1`. An error page's title is its code, so its `h1` is the title of its `result` Widget,
translated. The Builder canvas and a slot Page draw none; the plain refusal copy
(`phi-cms-error-fallback.tsx`) and the global error page are documents of their own and keep theirs.

- Nothing in a page's content draws an `h1`. A heading a Widget draws is `h2` to `h6`
  (`PhiTypographyControl presentation="title"`, whose `level` is the element and `size` the step of the
  heading scale, THEME.md "Ground"); a Markdown `#` is an `h2`, and the HTML Widget reads a stored `<h1>`
  as `<h2>`.
- A Markdown Widget's `headingSize` (`normal`, `smaller`, `small`) makes its headings look one or two
  steps smaller, never below step 5. It moves the look only: the element, what folds under `##`, the FAQ
  data and the table of contents stay as written, and it adds to an entry's own offset.
- Where the design shows the title, it is shown, not announced: the Page title Widget and an entry's
  header on its own detail Page draw it at the scale's first step, as no heading and hidden from a screen
  reader, since the frame's `h1` says the same words.

## The Area's Module selection

An Area stores two things apart, each with its own drafts and publishes (phis-server `DB.md`):

- **The Module selection**: a Modules revision whose tree is `{ area, preset: { config: { modules } } }`
  -- `runtimeModules`, `publicRoutePaths` and what the Builder derives from them. It names no shell
  identity. `PhiCmsAreaModulesSelection` (`types/cms.ts`) is what phis-ui reads of it, and
  `readPhiAreaSelectionRuntimeModuleIds` reads its Modules: no selection stored is the Area's default list
  (`createPhiDefaultAreaRuntimeModuleIds`), `[]` is everything off.
- **The structure**: Regions, Layouts, Widgets, Overlays and `config.shell`, under the `sourcePreset`
  identity of the shell it was saved from. A structure tree never carries `config.modules`; Core refuses
  it there, as the Modules write refuses `config.shell`.

The selection decides which shell the Area takes, so it is read first:

1. A page view makes one live Area read without an identity (`GET /api/v1/site/area?path=...`, gateway
   `getExactSiteArea`). Core answers the selection (`modules`) and the one stored structure under
   whatever identity it stands on (`preset`, with that identity as `sourcePreset`), each or neither.
2. `resolvePhiAreaRouteScope` (`server-helpers/cms-request.ts`) derives the active Modules from the
   selection (`resolveActivePresetModuleKeys`), the effective shell from them
   (`resolvePhiCmsAreaShellPresetBinding`), and keeps the stored structure only when its identity is the
   effective shell's. Without one, the effective shell's preset answers (`buildPhiLocalCmsAreaPayload`).
3. A revision or review read of the Area (`revision`, `reviewKind=area`) answers a structure only under
   the identity it names. `readPhiCmsAreaForRequest` reads the live Area first, asks the reviewed revision
   under the shell the live selection chooses, and takes, under the shell the reviewed selection chooses,
   the reviewed structure or else the live one. Only previews pay this second read.

Clearing an Area's structure ("Clear Area" in Revisions, `DELETE /api/site/cms/area/override`) removes the
structure only; the selection stays. A selection has no reset: it is changed and published.
## The Editor Area's texts

An Author changes words and images without structure tools; content and its states are phis-server's
(`CONTENT.md`). Two Pages of the Editor Module, beside Releases:

- **Texts** (`/editor/phis/ui/texts`): every Widget text of the Site, searched in its words, corrected in a
  dialog, submitted or published per row.
- **Pages** (`/editor/phis/ui/pages?area=&page=`, `page` a Page reference or `chrome` for header and footer;
  a path where Releases names a Site Page): a Page drawn as a Preview in the source language. A Widget with a
  `contentBinding` is replaced by a field for that content, chosen by its storage; every other Widget is
  `inert`. The fields keep their own state and write through the content routes alone, so nothing reaches
  the Builder's store or a tree.

The Pages workspace lists what the Site stores for an Area and every Module Page the Area answers on for
which it stores nothing (parameter routes left out; a deleted Page is not listed). A stored Page shows its
Working Draft, else what is published. One that nobody saved, and a header and footer nobody saved, shows the
tree its Module ships, with the current content of its Widgets over it; an edit writes a content row for that
preset node, never a structure (phis-server `CONTENT.md`). The list, the routes and these trees come from the
target Area's catalog, which the Editor's Area host loads on the server
(`PhiRuntimeModuleCatalog.loadTargetAreaCatalog`); it puts no Client code of that Area into the browser. The
canvas draws with the Editor Area's catalog, and a Widget of a Module that Area does not carry is named in its
place.

## Renderable blocks

Layouts, Widgets, and Regions share `PhiRenderableBlockBase` (`types/renderable-block.ts`):

- `renderMode` is a transient hint set by the render path (`render`, `renderPreview`, `renderEditor`); it
  is never persisted and never a signal channel.
- `visibility` is `visible` (default), `collapsed` (reduced participation, using `collapsedSizeHint`), or
  `hidden` (no layout participation). `enabled: false` keeps the block but blocks interaction.
- `size` is the preferred geometry; `minSize` and `maxSize` constrain it. Renderers emit longhand CSS
  properties only, and read the three through `resolvePhiRenderableBlockGeometry`
  (LAYOUTING.md, "Block geometry is read once"); nothing draws them by field.
- `zIndex`, `opacity`, `surface`, `effects`, `anchor`, `accessPolicy`, and `viewportFlags` are the shared
  chrome and visibility fields. A Layout's, a Region's and an Overlay's look is its `surface` (LAYOUTING.md,
  "Surface"); the Widget frame's `background`, `border`, `shadow` move to the same `surface` next.
- `className` is the supported styling hook; inline `style` is not part of the block contract.
- `capabilities` (`selectable`, `draggable`, `hoverable`, `activatable`, `focusable`, `droppable`)
  declares interaction participation; `runtime` carries the host context (`siteKey`, `area`, `pageKey`,
  `regionKey`, `blockId`) and transient interaction state (`selected`, `hovered`, `dragging`, `focused`,
  `active`).
- Runtime changes to these fields travel as renderable-block signals
  ([SIGNALS.md](./SIGNALS.md#renderable-block-channels)).

## Instance identity

Every Layout, Widget, Overlay, and resolved Navigation item has exactly one `PhiCmsInstanceId`. The codec
lives in `@phis/contracts/cms`, because `phis` derives the same ids.

- The id is 12 bytes, serialized as exactly 16 Base64URL characters, and always handled as text. Byte 0
  holds the codec version and the origin (`preset` or `draft`); byte 1 the domain (`area`, `page`, or
  `navigation`).
- A preset-origin id hashes `(version, domain, ownerModuleId, presetKey, nodeKey)`
  (`createPhiPresetCmsInstanceId`), so the same preset node has the same id before any row exists and
  after every republish.
- A draft-origin id encodes the owning Draft revision id (6 bytes) and a Draft-local sequence (4 bytes)
  (`createPhiDraftCmsInstanceId`). Inserting or duplicating a node takes the next sequence of the owning
  Area, Page, or Navigation Draft; the Builder allocates through its central allocator.
- The same id is used in Draft, preview, published runtime, persistence, history, structural references
  (Layout parents, Page and Region roots), and signal addresses (`cms:<instanceId>`). Moving, editing,
  saving, and publishing preserve it; publish never remaps ids.
- A Module Page is addressed by `createPhiPresetCmsPageId({ ownerModuleId, presetKey })`; a Site Page by
  its path ([REFERENCES.md](./REFERENCES.md)).
- No preset spells out an id. A preset builder names its nodes by local keys and derives their ids from
  its identity with `createPhiPresetCmsInstanceIdMap` (`@phis/ui/types`); a Region in a Page tree carries
  a synthetic negative id instead ([MODULES.md](./MODULES.md#descriptor-identity-and-instantiation)).
  Node type never takes part in addressing, because several instances share a type.
- Duplicate node keys in a preset, invalid encodings, unresolved references, and collisions are errors;
  there are no compatibility ids or collision retries.
