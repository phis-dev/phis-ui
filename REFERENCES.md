# Internal Reference and Page Path Contract

This document defines the `@phis/ui` contract for mutable Site Page paths,
structured internal Page and Asset references, navigation targets, and references embedded in Markdown
or HTML. Persistence, authorization, reference indexing, and authoritative resolution are owned by
`@phis/server`; see [phis-server REFERENCES.md](https://github.com/phis-dev/phis-server/blob/main/REFERENCES.md).

## Identity and canonical Page paths

A Page path is routing data, not Page identity. Site-authored Pages use their immutable positive Page
Scope id as identity. Module-owned Pages use their immutable `(ownerModuleId, presetKey)` identity. A
Builder `pageKey`, a CMS node id, a title, a path, a navigation item id, and a revision id must never be
substituted for either Page identity.

For a Site-authored Page, the canonical normalized path is the relational Page Scope path owned by
`@phis/server`. It is independent of Page revision JSON, Builder history, Undo/Redo, and publish pointers.
A serialized Page render model may carry the currently resolved path as transport data, but
`tree_json.page.path` must not remain an independently writable or authoritative persistence path.

A Page path change is an explicit structural command addressed by Page Scope id. It is never inferred
from an ordinary Page Form save. The server normalizes and validates the destination, locks the Scope,
rejects collisions against the live and pending paths of the Area, and records the request as a pending
path -- it does not move the Page. The address changes when the Page is published, which is also where
the move is audited. Asking for the path the Page already answers on cancels a pending change, and
discarding a Page draft discards one. The command creates no Undo/Redo entry and cannot be reverted by
restoring a Page revision.

Builder must therefore show a pending path wherever it shows a path, and must keep routing on the live
one: a pending path is what the Page will answer on, not what it answers on now.

Module-owned Page paths remain owned by the active route descriptor. A Page Scope with Module preset
identity must reject path mutation even when the Site has a Draft derived from that preset. The Page
Meta Form presents the path as disabled with an ownership reason for a Module Page and as editable for a
Site-authored Page; this presentation is not authorization and the server repeats the ownership check.

## Stable internal targets

All Phi-owned controls that select an internal Page persist a stable Page reference rather than a path.
The canonical logical reference variants (`PhiPageTarget` in `types/references.ts`) are:

- Site Page: the current Site plus Area and positive Page Scope id;
- Module Page: the current Site plus Area and `(ownerModuleId, presetKey)`.

The Site and Area are validated resolution context and must not be accepted as authority from arbitrary
browser input. A serialized reference value is opaque to Controls and Widgets: it is issued and parsed by
`createPhiPageReference` and its parser in `types/references.ts` and must not be assembled from labels, paths, package titles, or indexes.

Navigation authoring creates an internal link only by inserting or dragging a Page from the active
Area's Page source Tree. That source node supplies the stable Page reference; its displayed path and
optional Page title are resolved metadata and are never the persisted value. The Navigation Table shows
the resolved current path read-only and must not render a second Page SelectBox or another internal-target
editor. A free text field is available only for an explicitly external target. Root-relative or
locale-relative strings are not a second internal-target format. Module and Site targets share the same
source/resolver contract.

A Widget that offers a link persists a structured target rather than an href. A target is either an
internal Page, carrying the stable Page reference and an optional fragment, or an explicitly external
address, carrying a literal URL. There is no third form: root-relative and locale-relative strings are
rejected on write, and a Widget that needs to reach a Page reaches it by reference. A Widget may offer
more than one link, and each target carries its own new-tab decision rather than pairing with a flag
stored beside it. Whether a target opens through client navigation or a plain anchor is decided by its
kind and never inferred from the shape of a string.

A Page target may name the Area to resolve its reference in. A reference names a Page and not where to
look for it, so the Area is resolution context; absent, it is the Area doing the asking, which is what
nearly every link means. Naming another one is how a link leads out of its Area, and it changes nothing
about the reference: the same Page, asked about somewhere else. Whether the reader may follow it remains
the target Area's own answer, and a resolver that cannot establish what answers in that Area resolves
nothing rather than guessing an address.

### Resolving a target a Widget chose itself

The render resolves, once and before anything draws, every target the stored configs name, and hands a
Widget the answers as `links`. A target the Widget decides on while rendering is not among them, because
no config states it: a Module that offers the same Page in several Areas has one preset per Area (a preset
belongs to exactly one, MODULES.md), and a Widget that should lead to "this Module's Page of the Area I
stand in" picks the reference by `runtime.area`. The Search Box does that for its results Page.

Such a Widget resolves what it chose with `resolvePhiLinkTargetReferences(references, runtime)` and turns
the answer into an address with `resolvePhiLinkHref`, the same pair the render uses. A Module package
outside `@phis/ui` takes the resolver from `@phis/ui/module/references`, a one-file Server door. It is one
round trip per call, so a Widget asks only for what the batch could not know -- a target the config does
state is read from `links`.

Rows a Collection View loads in the browser are not part of a render either. Their link fields may carry
a `PhiLinkTarget` as their Provider stores it, the opaque reference included, and the browser has the
Site resolve it for the page it stands on, at `POST /api/site/link-targets` -- with the same resolver,
the Area and language read from the page's path, and nothing a render of that page would not have
answered (COLLECTIONS.md, "Links in rows").

A Page whose route has parameters (`/news/:slug`, `/subscribe/:slug/:plan`, MODULES.md) is a family of
addresses, and a target names one of them with `params`, one value per parameter:
`{ kind: "page", reference, params: { slug: "launch" } }`. The resolver
answers the route's pattern, and `resolvePhiLinkHref` fills it -- from the target's `params` and from what
its caller adds, so a list that links each of its entries states the route once and the value per entry.
Each value fills one segment and is encoded as one. A parameter nobody fills -- any one of several --
leaves no link, the same answer as a reference that does not resolve. Parameter values are not part of Page identity and are not
indexed.

Changing a Site Page path therefore does not rewrite structured internal links. Navigation, Markdown,
HTML, and other typed reference consumers resolve the same identity to the new canonical path. The path
command must still consult the reference index and return affected-reference counts for audit and
operator feedback. Runtime path fallbacks are forbidden.

Deleting a referenced Site Page is a logical tombstone operation: it retains the Page Scope, its
immutable id, and its canonical `(Site, Area, path)` ownership. It does not rewrite or discard the stable
reference in a Navigation Draft. Authoring resolves it as a deleted target and renders an explicit
deleted diagnostic in that row; Live navigation omits the unresolved link entirely.

Creating or restoring a Site Page at a tombstoned canonical path reactivates that retained Page Scope
and therefore its original id. It must not allocate a second Page identity. Existing structured links
then become valid again through normal id resolution. This reuse belongs exclusively to the
transactional Page-create/restore workflow; runtime resolvers must not add a path-based identity
fallback. If the Page still exists and only its path changes, both Draft and Live resolve the same
reference to the new current path without a navigation mutation.

External URLs remain literal URLs and are never converted into an internal Page reference implicitly.
Fragment-only document links remain local document anchors. A fragment may be attached to a valid Page
reference and is preserved after Page resolution; it is not part of Page identity.

## Markdown and HTML reference syntax

Internally persisted Markdown and HTML may encode typed references with the reserved Phi URI forms:

```text
phis:page/<opaque-page-reference>
phis:asset/<positive-asset-id>
phis:table/<embed-key>?<param>=<value>&...
```

Examples of authored Markdown are `[Account](phis:page/<reference>)` and
`![Logo](phis:asset/4711)`. The equivalent forms are valid in the approved internal HTML subset through
`href` and `src`. The exact Page-reference payload is produced by the central Page picker and is opaque
to Markdown/HTML Widgets. Asset references reuse the canonical id of an Asset owned by the current
Site's Site Media Space; another Asset alias, User-/Group-Space id, Storage key, or copied public URL is
not created.

The server parses references into structured nodes, validates same-Site ownership and Area resolution,
and resolves only the referenced targets in bulk before serializing the render model. A Client never
receives an unresolved `phis:` URI. Page resolution produces the current locale-/Area-correct href. Asset
resolution applies the Asset's current lifecycle, delivery policy, and delivery revision and produces
its authorized public or signed delivery URL; possession of an Asset id never bypasses access checks.
User- and Group-Space Assets require explicit authorized promotion into the Site Space before they are
valid CMS targets.

Link destinations and Asset identities are structural metadata and are never translated. Visible link
text and image alternative text remain normal translation units. Translation round-trips must preserve
the structured reference unchanged.

Internally persisted content must use `phis:page` for a same-Site Page and `phis:asset` for a Site Asset.
Plain root-relative Page links and local Asset paths are invalid internal authoring output. Normal
absolute external URLs remain allowed under the HTML/Markdown sanitizer policy.

`phis:table/` names a Table a Module offers to Markdown, by the key it declared, as the address of a
picture standing alone in its paragraph: `![Caption](phis:table/@acme/prices/table-embeds/price-list?currency=CHF)`
([TABLES.md](./TABLES.md#tables-in-markdown)). It is a Markdown form only -- the HTML subset has none, and
the server's sanitizer drops it there with every other unknown `phis:` address. It names no stored
identity: the key is a Module's declaration, the parameters are text the render reads against it, and
there is nothing a delete could leave dangling, so the reference index does not collect it. Like the two
above it is read only in internally persisted text; an external document never embeds a Table, and the
render resolves it on the server, so no `phis:table` address reaches the browser.

## External document trust boundary

External Markdown/HTML (`sourceMode: "url"`) and provider-produced documents are untrusted and must never
address Site-local Phi references. The source classification comes from trusted Widget/provider config,
not from document markup. Server sanitization rejects every `phis:` scheme occurrence before translation
and rendering, including case, whitespace, character-reference, percent-encoding, redirect, and nested
URL forms that normalize to the reserved scheme.

For an external document:

- a forbidden Phi Page link is unwrapped so its visible text remains but no link is emitted;
- a forbidden Phi Asset/image node is removed from live output;
- Authoring may render a non-interactive diagnostic for either removal;
- relative and root-relative HTTP references resolve against the external document's source URL and
  never against the current Phi Site;
- an unresolved or forbidden `phis:` URI must never reach a browser DOM attribute or translation provider.

The same rule applies when an external document happens to originate from a hostname also used by the
Site. Only internally persisted trusted content may contain resolvable Phi references.

## E-mail addresses in delivered pages

An address a page shows is kept out of its source, for crawlers that harvest them
(`helpers/protected-mail.ts`). The server writes it as `phi-mail:` and a scrambled hex string; the client
writes the address back once the page is hydrated (`components/navigation/use-phi-protected-mail.tsx`).
It is obfuscation, not secrecy: whoever runs the page sees the address.

- **Where:** a `mailto:` target and an address in the text of Markdown (inline, fetched, or from a
  Content record), a Simple Text's link target, and every Navigation entry. `PhiLink` and `PhiNavLink`
  draw a protected target as a plain anchor without `href` until hydration, whatever `external` says.
- **When:** on delivery only. A stored config keeps `mailto:` as written, and the Builder shows and edits
  it as it is; Simple Text protects only in live render mode. The key is derived from the address, so a
  server and a client render of the same value agree.
- **Not:** the HTML Widget, which delivers its markup as written -- an author who wants an address hidden
  there hides it. Values a Provider sends as data (a table's `email` renderer) are in the page's payload
  anyway. Without JavaScript a protected address shows nothing.
- **Source stays on the server:** the Markdown Widget hands the client its blocks, not `markdown` or
  `resolvedContent`; a Widget that protects what it draws must not also send the text it drew it from.

## Validation, indexing, and failure behavior

The server maintains one indexed reference projection for structured Page and Asset references across
current CMS content, navigation, and the Site-wide Theme. Save/import paths validate and update this
index transactionally. Page and Asset deletion flows query it for affected-reference diagnostics instead
of relying on browser state or broad JSON scans; a deleted Page may intentionally leave a stable
unresolved reference for the Authoring diagnostic and Live omission behavior defined above.

A Control that persists an Asset writes its id into a field named `assetId`, or into one whose name ends
in `AssetId`, and nothing else identifies an Asset in persisted config. `phis:asset/<id>` stays the form
for Markdown and HTML bodies. This is what the server's reference collector reads: a Widget that keeps
an Asset under another shape, a copied delivery URL, or a Storage key authors a reference the delete
guard cannot see, and the Asset it needs can be deleted while the Widget still renders it. A Module
picture the Site takes over -- a ground somebody edited -- is uploaded into the Site Media Space on the
way to the server and is referenced by id from then on, like any other Asset. A picture a Module's package
declares (`phis.media`) is an Asset of the Site as well; a preset names it by the id its `media` resolver
answers, never by a literal id ([THIRD_PARTY_MODULES.md](./THIRD_PARTY_MODULES.md#pictures-a-module-ships)).

A Control that persists a link target writes it into a field named `linkTarget`, or into one whose name
ends in `LinkTarget`, and nothing else identifies a link target in persisted config. The rule is the
Asset rule and exists for the same reason: the collector reads persisted config and cannot ask the
Widget catalogue which of a plugin's fields carry targets. A target kept under another name, or kept as
a bare path, authors a link the index cannot see -- the Page delete guard reports no affected references
for it, and a Page path change leaves it pointing at an address nobody answers on.

A Shell Region's Page scope (SHELL.md "Region visibility per Page") follows the same rule: each Page it
names is an entry `{ pageLinkTarget: { kind: "page", reference } }` in `config.pageScope.entries`, so the
Area's reference rows count it and a Page path change follows it. A folder entry (`{ folder: "/blog" }`) is
not a reference -- a folder is no Page and has no identity, only the start its Pages' paths share -- and
contributes nothing to the index. The renderer resolves the Region's references in the same per-render
batch as every link on the page (`server-helpers/cms-link-targets.ts` collects `tree.regions` too).

Only the internal kind reaches the index. An external target names nothing the Site owns, so there is no
identity to guard and no path that can move under it; it contributes no index row, and the index gains no
target variant for it. The field name is what the collector goes by either way, so a target that flips
from a Page to an external address removes its row by being read again, not by a separate mutation.

An unresolved internal Page reference renders non-interactive text; an unresolved Asset reference
renders no media. Authoring receives a typed diagnostic containing the owner scope and source location.
Resolvers must batch references per render/request and must not fetch the complete Page or Asset catalog
for Public/App rendering.
