# Shell Contract

This file defines the shared shell topology contract for `@phis/ui`.

## Scope

The shell is the outer page architecture. It owns the arrangement of the main regions around the page content, but it does not own page-internal layout structures.

The shell may define:

- `header_top`
- `header_main`
- `sider_left`
- `footer_main`
- `footer_bottom`

The shell also owns one structural page-content viewport between those shell regions.
That viewport is the mount point for page-owned regions, but it is not itself a CMS region record.

The shell must not define page-internal regions such as:

- `hero`
- `sider_right`
- `footer_top`
- nested layout slot placement
- anchor behavior inside layouts

Those belong to the page/layout renderer inside the shell content viewport.

## Shell Variants

The shared shell currently supports two topology variants:

1. `shell-sider-embedded`
   - header regions above the body
   - `sider_left` and the page-content viewport share the main body row
   - footer regions below the body
   - when `sider_left` is absent, the page-content viewport spans the full width

2. `shell-sider-full`
   - `sider_left` spans the full viewport height
   - the page-content column sits next to it
   - header and footer regions live in the content column

These variants describe topology only. They must not encode region chrome.

Both clip their horizontal overflow (`overflow-x: clip`): a block a viewport effect moves or turns past the window's edge is cut there instead of widening the page into a horizontal scroll. `clip` starts no scroll container, so the sticky Header, Sider and Footer bands keep sticking to the window.

The shell implementation must stay plain HTML/CSS at the container level.

- `sider_left` is not an Ant Design `Layout.Sider` contract.
- `sider_left` is a normal shell block / `aside` whose width, collapsed width, sticky behavior, and background are driven by `--phi-shell-*` variables and shell state.
- A `FullHeight` Sider is a Shell column from the viewport's top -- beside the Header, not below it -- and stands at its configured `offsetTop`, as tall as the viewport below that offset. A `Sticky` Sider without `FullHeight` stands in the page below the Header: it sticks under the Header's measured bottom, `--phi-shell-sticky-top` (`usePhiShellStickyTop`, run by the Region renderer for such a Sider), with its `offsetTop` added, and is at most as tall as the viewport below that line, scrolling inside -- and ends above a stuck Footer, `--phi-shell-sticky-bottom`.
- Only `footer_bottom` sticks among the Footer bands, the counterpart of `header_top`: with `Sticky` it stands at the viewport's bottom edge, its `offsetBottom` above that edge, while `footer_top` and `footer_main` scroll with the page and arrive above it at the end (`phiCmsRegionFooterSticks`). The band measures how much of the viewport's bottom it holds and publishes it on the Shell as `--phi-shell-sticky-bottom` (`usePhiShellStickyBottom`), which is what keeps a stuck Sider's last entries above it. The flag on any other Footer band, the Hero or `content` is not read, so the Region Inspector offers Sticky only where it is.
- Ant Design may still be used inside inner widgets such as navigation or controls, but it must not own the shell container geometry contract.
- Collapse state belongs to the shell contract, not to a UI-library wrapper.

## CSS Ownership

### `root.css`

`root.css` must stay minimal.

It should contain:

- global reset
- `html` / `body` base rules
- high-level CSS variables
- very small utilities only

It must not encode shell topology.

### `shell.css`

`shell.css` owns the shell topology only.

It may contain:

- shell variant classes
- grid and flex templates for the outer shell
- shell wrapper rules
- the global background layer contract
- plain structural rules for `sider_left`, the page-content viewport, `header_*`, and `footer_*`

It must not contain:

- page-specific regions
- layout slot logic
- widget placement rules
- region chrome implementation details

## Token Sources

`site.theme.palette` (colour, per mode) and `site.theme.style.token` (structure) are the Site's source of truth for Ant Design design tokens, resolved over the Theme blocks the Site follows.

If the root provider enables Ant Design `cssVar`, the runtime CSS variables are derived from that same token source.

The shell must not introduce a second token source for the same values.

The px2rem pass over the generated Ant Design structure (`@phis/ui/antd-static.css`, generated in the Site by `@phis/ui/next/config`, at a fixed `16px`) remains a separate bridge for rem conversion and is not a token source.

## Variable Split

### AntD-derived runtime variables

These are expected to be available through Ant Design runtime CSS variables when `cssVar` is enabled:

- spacing
- radius
- text color
- container background
- elevated background
- border color
- shadows
- font metrics

The canonical source for Ant Design semantics remains the theme token input resolved from `site.theme.palette` and `site.theme.style.token`. Ant Design emits the matching `--phi-*` variables during SSR. Phi must not mirror those values into a second color, spacing, radius, shadow, or typography variable set.

The shared typography seed is `fontSize = 12`. Shell Regions inherit that base unless their persisted Region typography explicitly overrides it; content Widgets may use Ant Design aliases such as `fontSizeLG` as their own default.

The server-rooted Phi projection supplies only shell values Ant Design does not model. Interactive Client shell components consume Ant Design semantics through `usePhiConfig().token`. Custom theme colors come from `usePhiConfig().customColors`; `--phi-color-*` is not a client or SSR theme API.

### Shell bridge variables

These values are not standard Ant Design design tokens and should be set deliberately by the root layout:

- `--phi-shell-bg-image`
- `--phi-shell-bg-size`
- `--phi-shell-bg-position`
- `--phi-shell-bg-repeat`
- `--phi-shell-bg-opacity`
- `--phi-shell-bg-blur`
- `--phi-shell-sider-width`
- `--phi-shell-sider-collapsed-width`
- `--phi-shell-header-height`
- `--phi-shell-footer-height`
- `--phi-shell-content-min-height`
- `--phi-shell-gap`

These values describe shell behavior, not general design tokens.

Phi shell variables should be rem-based whenever the Phi-owned structural value is a visual size. Shell code uses `--phi-shell-*` only for those structural values and uses Ant Design tokens or `--phi-*` variables for generic visual semantics.

Default sizing follows Ant Design Sider conventions:

- `--phi-shell-sider-width = 200px`
- `--phi-shell-sider-collapsed-width = 40px`

The active values are resolved from `site.theme.shell` first, then region config overrides, then the defaults above.

Collapse behavior should be implemented as shell state plus CSS width rules, not by delegating the outer container to `antd/Layout.Sider`.

Prefer `rem` for shell spacing and chrome-derived sizing where possible; keep fixed `px` only for explicit structural defaults or technical hairline values.

TODO:
- The collapsed AntD menu styling should later move from structural `.ant-menu-*` selectors to an explicit `data-phi-menu-collapsed` marker on the menu node.

## Root Background and Shell Backdrop Layers

The site Root Background and the Area Shell backdrops are different ownership and rendering layers.
They must not be collapsed into per-Region backgrounds or per-Region glass effects.

The site-owned Theme Root Background:

- is configured in `/builder/theme`, independently for light and dark mode, with one button that
  copies the mode on screen onto the other one. The two modes usually differ in a colour rather
  than in what is painted, and the copy is a draft change like any other, so Undo takes it back
- uses the canonical structured Phi Background contract, including color, gradient, image, Pattern,
  and noise; a new shell-only background representation is forbidden
- falls back to the resolved Ant Design layout background (`colorBgLayout` / `PHI_COLOR.bgLayout`)
  when no Root Background is configured
- is painted once at the document/root level and does not scroll with Page content
- supports the canonical Background motion contract in its `static` and `parallax` modes only. The layer
  is viewport-fixed, so `fixed` would be indistinguishable from `static` and is not offered for the Root
  Background; a record that still carries it renders as `static`. Under `parallax` the moving layer owns
  the image and the fixed layer keeps only the fallback ground beneath it
- takes its picture from the Site's Media library alone (`PHI_ROOT_BACKGROUND_IMAGE_SOURCE_KINDS`): the
  Theme workspace offers no field for an external image URL, because the ground every Page stands on
  must not depend on a server outside the Site. A Theme block's inline picture still shows and is what a
  saved Theme takes over into the library. A Background carries no alt text anywhere: it is painted as
  CSS, which has none, so the Control shows no such field
- has no Area-specific override in the v1 target contract
- reaches the Page unobstructed: the shared page-content scaffold every built-in page preset roots
  on paints no ground of its own, so an unauthored page shows the Root Background behind its
  content instead of a plate over it. A page that wants its own ground paints it on a Layout node
  inside a slot

The site-owned Shell Chrome Overlay is its counterpart in front of the scrolling Page:

- is configured in `/builder/theme` beside the Root Background, independently for light and dark
  mode, and offers the same copy between the two modes
- uses the same canonical structured Phi Background contract in full: a color, a gradient, a picture, a
  wash of color, a Pattern, or noise. A picture takes its source from the Site's Media library and never
  an external URL, the same rule the Root Background follows. Anchored to the viewport, the Chrome
  Regions show their own windows onto one viewport-sized painting, so a picture reads as a passepartout
  around the Page rather than as four pictures meeting at the corners — and what the frame shows of it
  are its edges, which is what makes flat pictures (textures, fields of color, the outer reaches of a
  landscape) the ones that work. A picture and `glass` are mutually exclusive: see the Filter rule below
- offers the three glass panes, `glass`, `haze` and `clear`, as its only Background Filters, and offers no motion at
  all. The overlay is handed to the Regions that paint it as custom properties, with no layer of its own,
  so there is no separate paint for `blur` to soften without softening those Regions' own content. A pane
  acts on what is behind a Region instead, which is what a shared frame over a scrolling Page wants —
  `clear` frosts the Page underneath lightly, `glass` at medium strength, `haze` strongly;
  motion has nothing to travel against on a viewport-anchored ground. Tinting the frame is the business
  of the color Overlay, which the overlay offers unnarrowed
- cannot frost a picture, at either strength. A pane works by thinning the Base so the filtered backdrop reads through it,
  which is why it holds on a color and on no Base at all, and why it resolves away on a picture and on a
  gradient alike — both are opaque material with nothing to thin, and the frost would land behind paint
  that hides it. Legibility over a picture is the color Overlay's job instead: a wash, or a gradient
  wash that darkens only the edge the text sits on
- is painted by `header_top`, `header_main`, `header_bottom`, `sider_left`, `sider_right`, `footer_top`,
  `footer_main`, and `footer_bottom`, and never by `content`, `hero`, or a Drawer. The Shell grid tiles
  completely, so the Chrome Regions already are the frame around Content and Hero, and letting them paint
  it keeps every sticky, collapsed, and viewport-hidden case correct without measuring anything. Content
  and Hero stay out because the overlay would paint over their content
- is anchored to the viewport, so the participating Regions show one painting rather than each starting it
  again: a gradient runs from the Header into the Sider and a Pattern keeps its grid across the seam
- is not painted by a Region that authored any chrome of its own. Every carrier counts: the Background of
  the Region's Surface, the ground the Shell record sets, a glass pane the Region's Surface asks for, and a
  Surface `tone` other than `inherit`, whose ground the Region then paints (LAYOUTING.md "Surface tone").
  A Region whose top Layout paints a ground counts as well, and its family's pane then steps aside
  ("A band with a ground of its own" below).
  Such a Region paints over the Theme, which is how a Site gives one Region its own chrome. A Background
  whose Base is `theme` states the overlay instead: an untoned Chrome Region then takes it over any Shell
  record ground, and a toned one paints the overlay of its tone's mode itself (LAYOUTING.md "The Theme's
  ground"); an `inverse` one paints it over the Theme's opaque Inverse Ground in place of the Overlay's
  colour (THEME.md "Ground"). The tone classes republish the `--phi-shell-chrome-*` properties for their mode inside the
  Root Layout for that; the Root Layout's own values, which the Regions and panes read, are untouched
- is never locked out by a shipped Area shell. Area shell presets -- Public, App, Accounting, Internal, Admin,
  Editor, and the Builder alike -- author no Surface or colour mode on their
  Regions, and no fixed Region height: those come from the Site's Theme and `site.theme.shell`. A preset
  states structure only -- which Regions exist, what they hold, whether they stick, and which slots a Page
  may inject into. Every Area, the Builder's working surface included, therefore starts on the Site's
  Theme; out of the box that is the core Set `phis`, glass frame over the `phis` ground. A look of its own
  is something a Site authors, never something a preset decides for every Site that follows it. A Site
  package's own Public or App shell ([MODULES.md](./MODULES.md#a-modules-own-area-shell)) is that Site
  authoring, shipped as code: it is the frame of one Site, applies only where that Site switched the
  package on, and may state what a Builder save of the same Regions would -- a Surface, a tone, a Region
  height -- as `@phis/dev`'s Footer does. The rule above binds the shells phis-ui ships
- reads "authored" as painting something, not as the field being present. Builder persistence writes a
  Background config onto every Region draft it stores, so a config whose Base is `none` and that carries
  no Overlay counts as no ground at all. Otherwise switching a Region's own pane off would lock it out
  of the overlay and out of its Shell-record colour, because the same edit stores an empty config
- travels as custom properties on the Root Layout element, published for both modes and switched by
  `data-phi-theme-mode`, because the Regions that paint it are rendered far below the Theme provider
- has no Area-specific record in the v1 target contract

The overlay is painted by one continuous pane per Chrome family, above the scrolling Page and below the
Region/Layout/Widget content, rather than by each Region for itself. `backdrop-filter` belongs to its
element: three stacked bands frost three slices of one picture and clamp at their own edges, which put a
measurable step on every seam. One element spanning the family leaves the seam nowhere to appear, and it
is what a single outer Shadow needs as well. The panes are:

- one Header pane covering `header_top`, `header_main`, and the Page-owned `header_bottom`
- one pane per Sider, covering `sider_left` and `sider_right`
- one Footer pane covering `footer_top`, `footer_main`, and `footer_bottom`

The Header's panes stand above every Sider's (`z-index` 51 against 50, both below every Chrome Region): a
Sider's pane comes later in the DOM, and at an equal level it painted over the Header's ground and cut its
Shadow where the two meet.

The visible geometry is the grid's, not a measurement. Named areas publish start and end lines, so a pane
spans from a family's first area to its last without anyone resolving a height, and a Region that is
absent, unmounted, viewport-hidden or collapsed takes its track with it. Two cases do not fall out of the
grid:

- sticking. Where the bands above the first sticky one scroll away, the pane sticks at a negative offset
  rather than splitting: over a 55px band that does not stick, above bands that stick at 0, it sticks at
  -55px and stands still once exactly that band has left the viewport. The offset is derived from the
  Region configs the Area already resolves, and an unknown height there resolves to no sticking rather
  than to a guess
- the embedded topology, where the Header is an L: `header_bottom` sits beside the Sider, and a grid item
  covers a rectangle, so it takes two panes with the seam on the row the Sider starts in

### A band with a ground of its own

A family with a band that paints a ground of its own is the one case a pane gives way. A band paints one
when

- its Region states a Surface `tone` other than `inherit`,
- its Region's Surface carries a Background that paints something (`phiBackgroundWidgetConfigPaintsGround`),
  other than the Theme's Overlay taken as the Shell's (`base.kind: "theme"` on an untoned Region), or
- the Layout at the top of the Region paints one: a tone, or a Background that paints something in either
  mode. Only the top Layout counts -- a Card or a Button somewhere inside the band is content, not the
  band's chrome. This is the floating Header bar: a transparent Region holding a narrower box with its
  own glass.
- it is a Page band (`header_bottom`, `footer_top`) drawn in a frame (see "The Shell's frame for a Page
  band" below). The frame is a box inside the band as the floating bar is, so it counts as `box`.

Nothing is switched for this; the ground is the statement. The Region carries
`data-phi-shell-own-ground` -- `band` where the Region paints the ground, `box` where its top Layout does
-- and paints no Chrome Overlay itself. The pane would otherwise paint the frame under a ground that is
already there: the page-mode glass under a tone's, a second frosting under a glass band, a full-width
strip behind a floating bar. A pane cannot be cut around one band without knowing its height, so the
family's pane stops painting (`styles/shell.css` sets its `--phi-shell-chrome-*` to the neutral values on
the pane itself) and the family's other bands that carry the `data-phi-shell-chrome` marker paint the
overlay themselves, band by band, as they do without panes. The pane's geometry and stacking stay. Its
Shadow stays for a `band`, whose edge is the frame's; a `box` takes it away, because the frame's edge
would run the full width behind a bar that is narrower and wears its own. In the embedded topology the
Header's two panes decide separately. A family without such a band is drawn exactly as above.

A framed Page band follows the same rule, and that has a consequence for an Area whose Header is a frame --
a glass pane with a Shadow: a card under it turns off the pane's paint and Shadow for the whole family,
and the other bands paint the Overlay band by band. The pane cannot be cut around one band. In the
embedded topology with a Sider only the `header-bottom` pane steps back. Whoever puts a card under a
framed Header sees it in the preview on `/builder/shells`.

Because the rule reads the Region config as rendered, a Page that overrides a Header band with a ground of
its own sets the frame aside on that Page only, and an Area whose Header is a floating bar -- typically
Public -- keeps the Theme's frame in every other Area.

The Page is isolated so that nothing inside it can stack over the frame, whatever a Page or a Builder
canvas puts there.

Each Shell backdrop uses the canonical structured Phi Background contract and may therefore add a plain or
semi-transparent color, gradient, image, Pattern, or noise. It may additionally use the Background `filter`,
the glass panes, and the canonical Shadow contract. The declarative properties are
`chrome.shadow.header`, `chrome.shadow.sider` and `chrome.shadow.footer`; they reuse `none`, the shared Shadow
presets, and the existing explicit custom Shadow value instead of introducing a Shell-specific Shadow shape.
A preset resolves to offsets pointed at the edge the family owns, because the shared presets are Ant's own
multi-part variables: they point down, they only exist in the browser, and a value that only exists there
cannot be turned around for a Footer or a Sider. Both Siders take the one Sider entry, being the same edge
seen from two sides. A custom value passes through untouched. Border remains the Region Surface's.

The Header-backdrop Shadow is painted exactly once at the outside lower edge of the complete currently visible
Header stack. It therefore covers `header_top`, `header_main`, and `header_bottom` as one visual unit instead of
drawing seams between Regions. Its edge follows the same centrally resolved visible geometry when a Header
Region scrolls away, becomes sticky, mounts, or is absent. The Sider-backdrop Shadow is painted once at the
Sider's outside logical inline edge and must follow LTR/RTL plus expanded/collapsed geometry. Either Shadow may
be used independently of Background or Filter.

The Header backdrop is composed only by the final `PhiCmsShell`, after the Page-owned `header_bottom` React
subtree is available. This does not transfer ownership of `header_bottom` to the Area and does not persist it
in the Area Shell. The shared layer must derive its visible geometry centrally from the actually mounted Header
Regions and their sticky state. For example, when `header_top` scrolls away while `header_main` and
`header_bottom` remain sticky, the common backdrop contracts to the visible Header extent without introducing
per-Region seams.

Header and Sider backdrop boxes follow the active Shell topology. The existing Shell contract does not overlap
the Header and Sider, so their filters must not create an accidental double-filter intersection. Full-height,
embedded, and collapsed Sider variants must all resolve the same two-layer contract.

The resulting paint order is:

1. Theme Root Background
2. scrolling Page/content
3. Shell Chrome Overlay, and the shared Header and Sider backdrop layers once they exist
4. Region paint/effects and Region content

`shell.css` owns only these layering and geometry mechanics. Theme and Shell records own the declarative values.
No Page, Content Region, hidden Region slot, or Overlay may be introduced to host a backdrop.

## Region Chrome

Border, background, color, and a Region's own shadow belong to Region chrome, not to shell topology. A composite
Header/Sider Shadow belongs to the corresponding Shell backdrop under the contract above.

That means:

- shell CSS may provide placement and container behavior
- region containers may provide chrome and per-region visual treatment
- shell CSS should not hardcode chrome values into the topology rules

Regions have no Surface by default -- transparent, unfiltered and shadow-free -- so the shared Shell backdrop
remains continuous. A Region may add its own Surface -- Background with its Filter, edge, Shadow -- on top of the
Shell backdrop; this is additive, not a `shell | region` mode switch. If an author explicitly combines Shell and
Region glass or Shadows, the resulting double blur, edge, or Shadow is an intentional authored result. Authoring
may warn about it, but the runtime must not silently discard either layer.

### The Shell's frame for a Page band

`header_bottom` and `footer_top` belong to the Page, but they stand in the Area's frame, beside
`header_main` and `footer_main`. A Shell whose Header is a floating card -- a pill -- wants the Page's band
under it to look like a card of the same kind, whatever Module brought the Page. It states that once, on
its main band, and every Page band in the family takes it unless the Page says otherwise:

```ts
// On header_main (for header_bottom) and footer_main (for footer_top): the Shell's default.
pageBandFrame?: PhiCmsPageBandFrame;
// On header_bottom and footer_top: absent takes the Shell's, "none" takes none, an object its own.
bandFrame?: "none" | PhiCmsPageBandFrame;

type PhiCmsPageBandFrame = {
  surface: PhiSurface;
  inset?: { top?: PhiSpacingScaleKey; inline?: PhiSpacingScaleKey; bottom?: PhiSpacingScaleKey };
  minHeight?: number; // px
};
```

| Page's `bandFrame` | Shell states a frame | Drawn with |
| --- | --- | --- |
| absent | yes | the Shell's frame |
| absent | no | no frame |
| `"none"` | either | no frame, explicitly |
| a frame | either | the Page's Surface; per inset side and for `minHeight` what the Page states, else the Shell's |

- **Both are Region config.** `pageBandFrame` lives in the Region config of the Shell's main band, in the
  Area's structure tree, as the pill itself does; a package Shell states it in its own tree. `bandFrame`
  lives in the Page's band. Nothing is written anywhere else: the frame a band is drawn with is resolved
  on the server for each render (`resolvePhiCmsRegionBandFrame`, `helpers/region-band-frame.ts`), from
  the Area's Shell tree the slot already loads. An Area without `header_main` or `footer_main` cannot
  state a frame for that family.
- **Strict.** Both are read with the strict config reader: a value of the wrong shape, `pageBandFrame` on
  another Region than the two main bands, or `bandFrame` on another Region than the two Page bands is a
  `PhiConfigError` in that Region's place, not a setting that silently does nothing.
- **What is painted.** The frame's Surface paints the band's content wrapper
  (`.phi-cms-region-shell__content`), the box that carries the Region's padding and fills the band; a
  corner the Surface does not state is the Site's surface step, as on a Layout. Everything a Surface can
  do it does there -- colour, gradient, picture, overlay, Pattern, noise, Filter, motion, edge, Shadow,
  tone -- in both renderers. The Region's padding is the air inside the card. `minHeight` is the card's
  minimum height; content taller than it grows the card, and a height the Page states for its band
  (`size.height`) wins over it.
- **The inset** is the Region root's padding (the root is then `box-sizing: border-box`), so the card
  stands off the band's edge -- `inline` lines it up with a Header card that stands off the window by
  the Region's sides, `top` is the air under the Header card. Padding rather than margin, because a
  Hero sets the band's top margin, and the band's measured height then includes the inset.
- **Additive.** A Region Surface on the Page's band (it paints the full band) and a Surface on the band's
  top Layout stay what they are and paint as well; the runtime discards neither. The Builder warns about
  the double card. A Page that brings a head of its own states `"none"`.
- **Where the Shell is not drawn** -- the Area's root -- there is no Shell frame; a Page's own frame still
  stands there.
- **Limits of a Surface in a band.** Motion needs a picture, and a moving picture has no dark variant.
  Parallax in a sticky band runs over the whole document's scroll, not while the band is crossed;
  `fixed` in a sticky band looks like `static`, for the reason the Root Background does not offer it.
  Glass over an opaque picture frosts nothing. `footer_top` never sticks, so a picture there travels as
  in any Region.
- **Bands of different heights.** The card is as tall as the band the Page brings; Pages of different
  Modules give cards of different heights unless the frame states `minHeight`. A sticky band sticks at
  the same line whatever its height (see "`header_bottom` and `header_main`").

Generic Module packages state no frame of their own -- what a Page band looks like is the operator's
Shell's to say. In the Builder, `/builder/shells` edits the Shell's frame in the Surface section of the
Header's and the Footer's Inspector and draws it as an empty card in the page placeholder; `/builder/pages`
offers the Page's switch (From the Shell, Off, Own) in the Surface section of `header_bottom` and
`footer_top`, with the Shell's statement behind its (i).

In Builder, `/builder/shells` owns selection and authoring of the Shell root plus Header/Sider backdrop
scaffolds. `/builder/theme` owns the Theme Root Background and the Shell Chrome Overlay. `/builder/pages` continues to own the content and
local Region chrome of `header_bottom`. A backdrop is not a normal CMS Region/Layout/Widget node merely because
Builder exposes an authoring scaffold for it.

## Region visibility per Page

A Shell Region belongs to the Area, so by default it stands on every Page of it. Two settings in its
config change that, both edited in the Region Inspector's Visibility section on `/builder/shells`:

- `pageScope` -- which Pages the Region stands on: `all` (stored as nothing), `root` for the Area's own
  `/`, or `include` / `exclude` with `entries`. An entry is a Page by its reference
  (`{ pageLinkTarget: { kind: "page", reference } }`, REFERENCES.md) or a folder by its path inside the
  Area (`{ folder: "/blog" }`), which takes every Page below it, including Pages added later. A folder is
  no Page and has no identity, so the path is all that names it; renaming a folder renames each Page under
  it, and the folder entry then matches nothing. A Module Page with Pages below it is chosen as a subtree
  (`PhiCmsRegionPageScopeEntryFlag.Subtree`). The Inspector picks entries in a Cascader over the Pages the
  Area answers; checking every child of a folder stores the folder. A reference that no longer resolves
  drops out, and a list with nothing left in it is no rule: the Region stands on every Page. Only the five
  Shell Regions have a scope; a Page-owned Region belongs to its Page already.
- `reveal`, for `header_top` alone -- `always` (stored as nothing), `hover`, or `scroll-up`. `hover` is out
  of sight until the pointer reaches an 8px strip along the top edge, or until something in the band has
  the focus; it takes no room and comes over the Header. `scroll-up` keeps its track, leaves while the
  page is read downwards and comes back as soon as it scrolls up, and the sticky bands below it close up
  and open again with it. A device without hover gets the `scroll-up` rule for a `hover` band too.

The server resolves the scope's references in the render's batch of link targets and hands the Region the
addresses they lead to now; the browser compares the visitor's path against them, in the client Region
renderer (`components/regions/clients/cms-region-container-client.tsx`), never in the Shell. The Shell is a Next
Layout, and the Layout of a dynamic Area is not rendered again when the visitor follows a link inside
it: a rule the server decided would keep the first Page's answer for every Page after it. A Region off
its Page leaves a hidden marker behind instead of nothing.

`header_top` is the one band whose room other elements depend on: the Header pane (above) sticks at an
offset that includes it, and the bands below a `scroll-up` band stick under it. It publishes that room
on the Shell element as `--phi-shell-header-top-extent` (the height of its track) and
`--phi-shell-header-top-stack` (the part of the viewport's top it holds right now), and the server writes
both for the Page it renders, so the first paint is already right. The pane's offset and the sticky
`top` of `header_main` and `header_bottom` read them (`header_bottom` also `--phi-shell-header-main-stack` with `offsetFrom: "header"`, below); where no band publishes them they resolve to the
configured offsets unchanged. A preview ignores both settings and shows the Region where it stands.

### `header_bottom` and `header_main`

A sticky `header_bottom` counts its `offsetTop` from the point its Region config names, `offsetFrom`
(`PhiCmsRegionConfig.offsetFrom`, read by `header_bottom` alone, absent reads as `window`; a stored value
that is neither is a `PhiConfigError`):

| `offsetFrom` | `offsetTop` counts from | Sticky `top` |
| --- | --- | --- |
| `window` (default) | the top of the window, under `header_top` | `offsetTop + --phi-shell-header-top-stack` |
| `header` | the bottom of `header_main` | `offsetTop + --phi-shell-header-top-stack + --phi-shell-header-main-stack` |

With `window` the band may slide over `header_main` (and `header_top`) as the Page scrolls, which is what a
provider that wants the band over the main band states. With `header`, `offsetTop: 0` sticks directly under
the main band whatever height the Theme gives it; the Builder's own Pages and the Shop's bands use it. The
Builder Inspector offers the choice next to `offsetTop` on `header_bottom` only.

`header_main` publishes what it holds on the Shell element as `--phi-shell-header-main-stack`: its own
`offsetTop` plus its height, written by the server from the Region config for the Page it renders
(`resolvePhiShellHeaderMainStack`). It is published whatever `offsetFrom` says; only `header` adds it. Unlike
`header_top`'s room it is never changed by the browser. It is `0px` (and the property is simply not written)
when

- `header_main` is absent or hidden: there is nothing to stand under, the band sticks at its offset under
  `header_top`;
- `header_main` does not stick: it scrolls away, so the band sticks at the top (under `header_top`) rather
  than under a band that has gone;
- `header_main` sticks but states no pixel height: an unknown height is not guessed. The Region presets
  always state it (the Shell record's, `resolvePhiShellHeaderHeight`).

A preset that wants the band under the main band states `offsetFrom: "header"` and never puts the main band's
height into `header_bottom`'s `offsetTop`; it is the air between the two bands. A band in a frame gets its
air from the frame's `inset.top` instead and keeps `offsetTop: 0`: the offset only moves where the band
sticks, and in the single-pane case it would split the pane. The Header pane is not
affected by the reference in its own offset: it reads only `header_top` and `header_main`, covers the whole
Header family and sticks at the offset derived from those two, so it covers `header_main` and
`header_bottom` as one surface without a seam where the band stands under the main band. If `header_main`
does not stick, the pane does not stick either.

In the embedded topology with a left Sider the Header has a second pane over `header_bottom` (the family is
an L). It sticks with the band: at the band's own sticky top (the table above; `--phi-shell-header-main-stack` only with `offsetFrom: "header"`), read from the Page's `header_bottom` config
(`resolvePhiShellHeaderBottomPaneStickyTop`), and below the band in z-order. A `header_bottom` that does not
stick leaves its pane in the flow. The full-height-sider topology has one Header pane spanning
`header_bottom`, so nothing changes there.

Without a left Sider (`shell-sider-embedded--no-sider`) the family is a rectangle and ONE pane spans
`header_top-start / header_bottom-end` (`data-phi-shell-pane-span="family"`), so no seam appears between
`header_main` and `header_bottom`. It sticks at the offset derived from all bands
(`resolvePhiShellHeaderSinglePane`). One sticky pane keeps covering every band below the first sticky one,
so it serves only these cases and the Shell keeps its two panes otherwise:

| `header_main` | `header_bottom` | Panes |
| --- | --- | --- |
| any | absent or hidden | one |
| not sticky | not sticky (nothing above sticks) | one, in the flow |
| sticky | sticky, no gap under it (`header`: `offsetTop` 0; `window`: `offsetTop` equals what `header_main` holds) | one, at the main/top offset |
| not sticky, known height | sticky, no gap under it (`offsetTop` 0 in both modes) | one, at `-height` |
| sticky | not sticky | two (one pane would keep covering the band that scrolled away) |
| any | sticky, a gap under `header_main` (`header`: `offsetTop` > 0; `window`: `offsetTop` above what it holds) or not in pixels | two (a gap would be covered) |
| sticky | sticky, `window` with `offsetTop` below what `header_main` holds (the default 0) | two (the band slides over `header_main`) |
| not sticky, no pixel height | sticky | two (travel unknown) |
| not sticky below a sticky `header_top` | sticky | two |

A band with a ground of its own gives the single pane way as it does the full-height one.

The code presets for Public and App bring no `header_top`. Public's main band carries the Brand,
navigation and actions. App's main band places the Brand on the left, the current Page title as a caption
in the middle and the Search magnifier and Account menu on the right. The App navigation sits in the
sidebar. A Site that wants a strip above either main band adds the Region in the Builder, and can keep
it to the Area's own `/` with `pageScope: { mode: "root" }`, a rule the Region carries so it still holds
after the Area is saved.

## Hero at the top

A Page with a Hero shows it from the top of the window, behind the Header bands. A Page without one
keeps its content below them. Nothing switches this: the Hero is the stage behind the Header, the
content is the surface under it, and which one a Page has decides how it starts.

| Region | Where it starts | What stands over it |
| --- | --- | --- |
| `hero` | the top of the window | `header_top`, `header_main`, `header_bottom`, and the Header's Chrome pane |
| `content`, on a Page with a Hero | below the Hero | nothing |
| `content`, on a Page without one | below the Header bands | nothing |
| `header_bottom` | below `header_top` and `header_main` | -- (it is itself over the Hero) |
| `sider_right`, `footer_top` | where they always do | nothing |

What an author can rely on:

- The Hero's ground -- its own Surface, or the Surface of its root Layout, which is where a picture
  usually is -- runs up behind the bands to the top edge.
- The Hero's content starts below the bands. Its root Layout is given their combined height on top of
  its own top inset, so an inset set in the Inspector is still the distance from the Header, not from the
  window.
- The Header's glass stays: the Chrome pane covers all three bands and frosts the Hero under it. A Header
  Layout may still carry glass of its own.
- Every band keeps its behaviour. `header_main` sticks as before, `header_top` still reveals, and the
  Hero scrolls up under the stuck bands like any content.
- Nothing below the Hero moves for it: the Hero is exactly as tall as it draws, and the content follows
  directly.

How it works (`styles/shell.css`, "Hero at the top"):

- The Shell recognises a Hero with `:has(> [data-phi-region-key="hero"])`, so the first server paint is
  right and a client navigation to a Page with or without a Hero switches with the Page. No Page or Region
  setting is stored.
- The three Header rows are fixed at `0px` and the Hero spans them from `header_top-start`. Fixed rows
  cannot grow, so the grid depends on no measurement and the Hero cannot inflate the Header rows. The
  bands themselves are `height: max-content`: a band without a stated height whose content fills it by
  percentage (`height: 100%`, as a Layout in a Region does) would otherwise resolve against its zero row
  and fold to nothing, its content spilling over the band above. A stated height is inline and wins.
- Each band is set down by the bands above it, from `--phi-shell-band-top`, `--phi-shell-band-main` and
  `--phi-shell-band-bottom` on the Shell element. Their sum, `--phi-shell-header-height`, is the Chrome
  pane's height and the Hero's extra top inset (read together with `--phi-layout-padding-top`, which every
  Layout publishes for its stated top inset). The second Header pane, over `header_bottom`, is not drawn.
- The server writes all three from the configured band heights (`phi-cms-root-layout.tsx`), the Page's
  `header_bottom` included where it states one; a `header_bottom` sized by its content is known only to
  the browser, so the Hero's words move down by it once on load. A band frame's inset is padding on the
  band and counts in both: a stated height includes it, and the measured height does. The browser measures all three while a
  Hero is on the Page (`components/shell/use-phi-shell-header-bands.ts`,
  run by the Hero's Region renderer). A band's room is its height less what it gives back below itself,
  so a `header_top` that reveals on hover counts as none. A late value moves a band or the Hero's words for
  a frame, never the page below.

Limits:

- Not in the embedded topology with a `sider_left`: there the Sider shares the `header_bottom` row and
  would start behind the Header too. Such a Shell keeps the Hero below the bands.
- The Header keeps the page's mode. A Hero that should read in both modes gives its ground a dark variant
  (see "Hero grounds per mode" below); a Hero held in one tone keeps a Header written for the other mode
  over it, so such a Header needs a ground of its own to stay legible.
- The Builder's preview canvas does not show the Hero behind the bands yet.

### Hero grounds per mode

The Header keeps the page's mode over a Hero, and so does everything below it, so the Header reads the
same while the Hero is under it and after it has scrolled away. A Hero that should carry a picture in both
modes states a ground per mode (`backgroundDark`, LAYOUTING.md "A ground per mode") -- a light picture
for the light page, a dark one for the dark page -- on its root Layout's Surface or the Hero Region's, and
no tone. The Header's glass is per mode already (the Chrome Overlay), so it frosts each picture in the
matching mode.

A Hero with one picture and a fixed tone still works; its words follow the tone, the Header does not. A
Header that has to read over such a picture needs a ground of its own.

### Content reaching into the Hero

A Page's `content` may reach up into its Hero by `heroOverlap` (a length on the `content` Region's config,
"Reaches into the Hero" under Geometry in the Region Inspector): its first boxes -- cards, a form -- stand
on the lower part of the Hero's picture, which runs on under them.

- Only `content`, and only where the Page has a Hero; a Page without one ignores it, so the same value
  does nothing on a Page that drops its Hero.
- The Region publishes `--phi-region-hero-overlap`, and `styles/shell.css` sets it up by that much
  (important, as a Region's root states `margin: 0`). `content` follows the Hero in the DOM at the same
  z-index, so it paints over the picture; the Hero keeps its height, and what comes after the content
  moves up with it.
- The Hero does not make room for it: its own words should end above the overlap, which its bottom inset
  is for.

## The Sider on a phone

A `sider_left` leaves its column below 768px, the phone band of `viewportFlags`, and opens from the
side over the page -- by default, so no Area or Page has to ask for it. One that should stay beside the
content on a phone, a narrow icon rail say, carries `PhiCmsFlags.MobileColumn`; the Builder offers the
switch in the Region Inspector's Viewport section, for `sider_left` alone. `sider_right` belongs to the
Page and keeps its column.

- **Nothing moves or mounts twice.** The Region renders where it always does; the resolver marks it
  `data-phi-sider-mobile="drawer"` and `styles/shell.css` stands it off screen at the inline start. Its
  pane is not drawn on a phone; a Sider without a ground of its own takes the Theme's elevated ground
  there, an authored ground stays. Its fold bar is hidden: a drawer does not fold.
- **`PhiShellSiderDrawer`** (`components/shell/phi-shell-sider-drawer.tsx`) is mounted by the Shell only
  where the flag is set. It puts the menu button at the inline start of `header_main` -- the Header's
  content makes room for it -- or at the Shell's top where there is no `header_main`, and marks the Shell
  `data-phi-sider-drawer-open`. A mask covers the page; Escape, the mask, a link in the drawer, a
  change of Page and a width past the phone band close it.
- **The Shell is a container**, so `position: fixed` inside it is fixed to the Shell, not the viewport.
  While the drawer is open the page does not scroll, and the drawer and its mask stand at
  `--phi-shell-sider-drawer-top`, where the viewport's top is on the Shell at that moment.
- Opening needs JavaScript; without it the Sider stays off screen on a phone.

A Header Navigation does the same for its own entries, in the Widget rather than the Shell
(`phoneMenu`, default `button`): below 768px its row gives way to a menu button at the Widget's inline
end, which opens the entries in a Drawer from the right -- the other side from the Sider's button, so an
Area with both keeps them apart. `row` keeps the row, where what does not fit folds into "…".

Two more answers to the phone's width: a Three Column Layout with balanced sides gives them up below
768px, every side as wide as its content and an empty one nothing, the middle taking the rest
(`styles/layout.css`) -- and one that may wrap (`wrap: true`) breaks into lines there, the middle first on
a line of its own, then the left side at the start and the right at the end; and the account menu is its avatar, its name and chevron kept for a screen reader
as the button's name. The Header Navigation's button keeps its width wherever its Widget stands. A Brand
with a Logo and a name shows the Logo alone in a Header band below 768px (`styles/shell.css`, "The Brand in
a Header on a phone"); a Brand of the name alone keeps it, and outside the Header nothing changes.

## Landmarks and the skip link

- **Skip link.** Where a Page has chrome before its content (a Header band or the left Sider), the Area
  Shell draws "Skip to content" (`PhiShellSkipLink`, translated with `trGlobalForLocale`, register
  `Web UI label`) as the first thing Tab reaches, before the Shell. It is out of sight until it has focus
  (`.phi-skip-link`, `styles/shell.css`) and leads to the Shell's `<main id="phi-main-content">`, which
  takes the focus (`tabIndex={-1}`) so the next Tab starts in the content.
- **Siders.** A Sider's `<aside>` is named ("Sidebar", "Secondary sidebar"), translated once per Layout
  render where a Sider is drawn (`PhiCmsRegionShellInput.landmarkLabel`); two unnamed complementary
  landmarks cannot be told apart.
- **Brand in the Sider's collapse bar.** A Sider's own setting, `config.collapseBarBrand` on `sider_left`
  and `sider_right` (`none` by default, or `logo`, `wordmark`, `lockup`, the Brand Widget's modes), draws the
  Site's Brand at the start of the collapse bar, the collapse button at its end, linked like the Brand
  Widget. It is a text beside the flags and not a flag bit, being a choice; a value that is none of the
  names is an error (`readPhiCmsRegionCollapseBarBrand`), said in the Region's place. Only a `Collapsible`
  Sider has a bar, so the setting does nothing without it. The Layout renderer resolves it once per render
  where a Sider states one -- the Brand's link target is already in the render's batch of link targets, and
  the Logo's description is one translation (`resolvePhiCmsSiderCollapseBarBrands`) -- and the Region
  container draws it in the bar itself (`PhiSiderCollapseBarBrand`, no portal). A collapsed Sider does not
  mount it (nothing stays focusable); in the phone drawer the bar stays for it, without the button. On the
  Builder's canvas it is drawn and leads nowhere. The Region Inspector offers it under Geometry on a Sider.
  Beside it stands `config.collapseBarBrandInset`, a step of the spacing scale (`none` ... `xxl`, `base` where
  absent): the whole distance from the Sider's starting edge (the left browser edge on `sider_left`) to the
  Brand, `resolvePhiSpacingScaleValue(step)`, a Theme variable. The bar then has no start padding of its
  own while it shows the Brand; the collapse button's distance at the end is unchanged. A value that is not a
  step is an error like the Brand's (`readPhiCmsRegionCollapseBarBrandInset`). The Inspector offers it only
  while a Brand is chosen, and choosing `base` removes the key.
- **Site navigation.** The Sidebar Navigation Widget's menu stands in a `<nav>` named "Site navigation",
  translated by its server half; the Builder's preview of it stands in none.

## Page Layout Boundary

The shell ends where the page content begins.

Inside the shell page-content viewport, the page/layout renderer may define its own inner structure, including:

- `header_bottom`
- `hero`
- `content`
- `sider_right`
- `footer_top`
- layout slots
- nested layouts
- anchor positioning

That inner structure is intentionally not part of `shell.css`.

A content Region spans the full page width unless its config gives it a maximum width; the built-in page presets give it the Theme's Page width (`PHI_PAGE.max`, [THEME.md](./THEME.md#page-width)), as every Module's Page does. A Region that is given a maximum width (`maxSize.width` in its config) is a column in a full-width host and centres itself there, in the live shell and in the Builder canvas alike. Siders are exempt, they size from their own width. There is no separate `margin` or `centered` setting for this.

## Where the Shell is not drawn

The root of an Area draws no Area-owned Region at all. It is either a landing page, whose point is to
arrive without the Area's chrome and without the cost of resolving it, or a redirect, which draws
nothing. The Page-owned Regions still render there, in the same grid -- a landing page is a page like
any other, and one that wants a header builds it in `header_bottom`. The frame a Shell states for its Page
bands does not reach there either; a frame the Page states for its own band does.

This is a property of the route graph, not a runtime condition: the Area root and the pages below it
are separate branches with separate Layouts (see `NEXT_INTEGRATION.md`). The Area's guards, providers
and Overlays sit above the split, so crossing it rebuilds the Shell without rebuilding the Area.

What ships in each root follows from that. Public is the landing page -- the Welcome page, which draws
its own brand, header navigation and locale switch in `header_bottom` and its quick links and contact
in `footer_top`, because there is no Shell above it to draw them. Every other Area's root is a
redirect, and it names its destination by reading the first entry of the Area's own sidebar that the
current viewer may reach, rather than by naming a path. The Dashboard Module contributes that first
entry in App, Accounting, Internal, Admin, Editor and Builder; switching it off moves the front door to the next
entry instead of breaking it, and an Area with no reachable entry left renders an empty page rather
than forwarding to itself.

That is the default, not the rule. `preset.config.shell.rootRoute` is where a Builder overrides it,
through one Select in the Shells workspace header beside the Sider switch -- a plain `select-box` fed
by an options provider, because it is the same kind of statement the switch is: about the Area being
edited rather than about anything on the canvas. The list is the two answers that are not a Page,
`landing` and the default, followed by every registered Page of the Area. The target is stored as an internal Page
reference and never as a path, so it survives a Page being renamed or a Module moving its route. A forward
keeps it as a link target, `{ mode: "redirect", targetLinkTarget: { kind: "page", reference } }` and nothing
more, because it is somewhere the visitor is sent and the reference index reads link targets by that key
(REFERENCES.md). A landing's `target` is a different thing under a different key: which Module's applicant
stands in the slot, a choice among Modules compared by identity and never followed, so only a Module Page
reference is accepted there, and it is never indexed. A
reference that no longer resolves -- a deleted Page, a Module switched off, a route this viewer may not
reach -- falls back to the default above rather than to a 404. The structure draft states the whole
`shell` namespace on every save, because the publish merge takes that namespace from the draft alone.

A forwarding root answers `307` on the status line rather than a `200` carrying a client-side redirect.
That is decided in the Area boundary Layout, above the branch split and before the shell flushes, for
the same reason `notFound()` is: after the shell has flushed Next can only swap the body, and a
forward filed as a page is exactly what an Area root must not be.

## Ownership Boundary

Area-owned shell regions are:

- `header_top`
- `header_main`
- `sider_left`
- `footer_main`
- `footer_bottom`

Page-owned regions are mounted inside the shell page-content viewport and include:

- `header_bottom`
- `hero`
- `content`
- `sider_right`
- `footer_top`
- `drawer_right`

The important distinction is:

- the shell page-content viewport is a mount point owned by the area shell
- the page-owned `content` region is editorial page data owned by the page tree

Those two concepts must not share the same persistence or hydration key just because both happen to be called "content" in casual conversation.

The Shell's frame for a Page band (`pageBandFrame`, above) does not move this line. The Shell owns the
mount point and states a default look for the band that stands in it; the band's Region, its config, its
content and its `bandFrame` stay in the Page's tree, and the resolved frame is written to neither tree.
The Page decides, the Shell proposes -- as with the Header backdrop composed over `header_bottom`.

Who supplies the Area-owned Regions is the Area's shell, and in Public and App that may be a Module's
rather than the base Module's: an active Module that declares an `areaShells` descriptor for the Area
brings the whole shell -- Regions with or without Siders, their Layouts, Widgets, Overlays and controller
settings -- and the base shell answers again once it is off. One provider per Area. The working Areas
(Admin, Editor, Accounting, Internal, Builder) always draw their base shell. Such a shell may also propose the
Area's settings (`settings`: meta and root route) in place of phis-ui's defaults, until the Site saves
its own. Look and frame both come from the package then: the Regions it declares, their Surfaces and
heights, the Layouts and Widgets in them; the Theme still supplies everything a Region leaves unset. The topology and the ownership split
above hold for either: a provider's shell is an Area shell like the base one, and Pages keep their own
Regions ([MODULES.md](./MODULES.md#a-modules-own-area-shell)).

## Practical Rule

- `root.css` = global baseline
- `shell.css` = outer shell topology and global background layer
- page/layout renderer = inner page regions and nested layout logic
- AntD tokens = source of truth for standard runtime design values
- shell bridge variables = explicit shell-specific values only
- shell containers stay plain HTML/CSS; Ant Design is reserved for inner widgets and other explicitly client-bounded UI
