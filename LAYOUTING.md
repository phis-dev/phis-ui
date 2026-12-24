# Layout contract

This document defines the contract for CMS Regions, Layouts, and slots. Shell topology and shell CSS are
owned by [SHELL.md](./SHELL.md); the signal channels a Layout receives are owned by
[SIGNALS.md](./SIGNALS.md).

## Core model

The render tree has three structural levels:

1. A Region is an Area- or Page-owned placement container.
2. A Layout is a persisted CMS node that owns child topology and optional visual treatment.
3. A slot is a typed child position owned by its Layout.

The tree rules are strict:

- A Region never contains a Widget directly. A Region node points to exactly one root Layout
  (`rootLayoutNodeId`); a Region whose root Layout does not resolve is not rendered and leaves no wrapper.
- A Layout may contain Layouts and Widgets. Widgets are leaves.
- A slot holds at most one direct child, which is either one Layout or one Widget. A Layout's flexibility
  comes from how many slots it exposes, never from several children in one slot.

There is exactly one Layout node kind, one Layout plugin registration, and one renderer path per
topology. Visual treatment is ordinary Layout config; it never creates another node kind, registry
entry, type-key suffix, renderer, parser, serializer, Builder category, or signal receiver family.

## Identity and type keys

- A Layout type key is `<plugin-key>/<layout-type>`.
- A Layout instance has one canonical `PhiCmsInstanceId`.
- Layout receivers use `cms:<instanceId>` and the mounted Area/Page scope.
- Persisted v1 data using a third presentation segment is invalid. There is no compatibility reader.
- Nested Layouts use the same identity, signaling, sizing, and Inspector contract as root Layouts.

## Layout config

Every Layout combines two independent concerns in one config object:

- topology and geometry, such as direction, gap, columns, widths, wrapping, alignment, and slot policy;
- visual treatment: padding, and the Surface.

The shared fields are:

- `padding`, `paddingTop`, `paddingRight`, `paddingBottom`, `paddingLeft`
- `surface` -- what the Layout's box looks like (see [Surface](#surface))
- the shared renderable-block geometry, visibility, access, and transition fields

Layout-family plugins add only topology-specific or explicitly family-specific fields. A family must
not duplicate shared parsing or serialization, and it never declares chrome of its own.

The Split Card is two cards side by side, on the golden ratio unless its `ratio` says otherwise
(`components/layouts/split-card-geometry.ts`), and its Surface is the cards': each card draws the edge,
corner, depth, pane and mode (`PhiSplitCardHalf`). The Background runs once across both cards and shows
only inside them -- each card's ground layer is as wide as the Split Card's content box (`100cqw`, the
Split Card being the query container) and moved by the card's own offset, so a picture or a gradient goes
on behind the right card instead of starting again. Around and between the cards the Split Card is
transparent. A moving Background does not move there: each card would move a copy of its own. Its fields
are `ratio`, `swapRatio`, which puts the larger card on the left, the Paddings panel and the Surface. Its
`padding` is each card's inset -- the distance from the card's edge to what stands in it, as every
Layout's padding is the distance from its own edge to its slots -- and its `gap` stands between the
cards; by default the padding is none. The space around the cards is not the Split Card's: on the
sign-in, registration, password reset, confirmation and contact Pages the content Region states it, and
the Split Card states the inset of its cards.

The named looks a Surface can start from are plain values in `helpers/surface-presets.ts`:
`PHI_SURFACE_CARD` (container ground, quiet line, soft shadow) and `PHI_SURFACE_WASH` (the Theme's
quietest filling, no line, no depth -- the Form Widget's `wash` step in Surface values). A Preset writes
them, and the Inspector's style switch writes the same values -- None (transparent), Card, Wash, and
Custom, which opens the parts on the values the Surface has; nothing stores their names.

A Layout's defaults follow what it is for (`helpers/cms-layout-defaults.ts`). Every gap is the Theme's
Layout gap (`PHI_LAYOUT_GAP`, the Theme's `layoutGap`, `sm` unless the Theme says otherwise --
[THEME.md](./THEME.md#layout-gap)), across and down, for a Flex, a vertical Flex, a Grid, a Masonry, a
Three-column row and a Split Card. A creation preset and a preset tree state no gap, so they follow the
Theme; a node that states one keeps it, and the Inspector shows a gap that is not stated as "Theme",
which clears the node's own again. The one exception is the Overlay action bar (`overlay-actions`, `xs`),
which is a row of buttons and not a composition. The padding is none for a
Layout that only arranges its children -- Content, Flex, the vertical Flex, Stack, Carousel, Split Card
and Collapsible (whose panel keeps its own `innerPadding`) -- so nesting one in another adds nothing; the
base step around a field of tiles (Grid, Masonry); and the base step at the sides of a Three-column row,
which runs edge to edge. "None" in the Paddings panel writes 0, so a default
is switched off for good; a side stated on its own wins over the uniform padding, so a Three-column row
loses its sides by setting each to none. No Layout brings a Surface by default.

Which step a Page preset takes for which distance -- the Page edge, between sections, inside a surface,
inside a section -- is fixed once in [THIRD_PARTY_MODULES.md](./THIRD_PARTY_MODULES.md), "6b. Laying out a
Page", and holds for every Page, Core's and a package's alike.

A Region has no padding by default. A gap between a Region's edge and its root Layout is something an
author -- or a Page preset -- states on the Region; it is never implied by a Layout.

A Split Card is created wearing `PHI_SURFACE_CARD` (`PHI_SPLIT_CARD_LAYOUT_CREATION_CONFIG`, its
definition's `creationConfig`). The Surface is a creation value, not a default: a default is put back
under a node that states nothing, so an author who took the cards away would get them back. A Layout definition's
`creationConfig` is what the Builder writes into a new node; its `defaultConfig` is what every reader
puts back under a node that leaves a key out. A first-party creation preset may provide an initial visible-container configuration,
but creation presets are input to the node factory only. Their values are materialized as normal
Layout config and the preset name is never persisted or interpreted at render time.

In a Page preset that makes four things about the Split Card explicit:

- The cards come only from a `surface` the node states. A preset that wants them gives
  `creationPreset: { layoutKind: "split", preset: "panel" }` (that is `PHI_SPLIT_CARD_LAYOUT_CREATION_CONFIG`:
  `PHI_SURFACE_CARD` and the centred anchor; the gap is the Theme's) or writes `surface` itself, for instance
  `PHI_SURFACE_WASH`; with neither, the halves are not drawn as cards. Its `padding` is no creation value but
  a default of none, so the inset of each card is stated on the node.
- `ratio` is the ratio the cards stand in: `golden` (φ, the larger card φ times as wide as the smaller),
  `50-50` or `20-80`. φ is the default and is stored as absent -- the Inspector's "φ" writes nothing --
  because it is the ratio the Split Card always had; any other value is a config error, said in the
  Builder. The columns are `fr` (`resolvePhiSplitCardColumns`), so the gap comes out of the row first and
  the rest is shared in the ratio, and the shared Background's piece behind the right card follows the
  same ratio (`resolvePhiSplitCardGroundFrame`). The Inspector shows Ratio above Swap ratio: at `50-50`
  there is no larger card, the switch is hidden and a stored `swapRatio` changes nothing; the slots never
  move with either field.
- `swapRatio: true` puts the larger card on the left, at φ and at 20/80. The slots do not move with it:
  slot `0` (`PHI_CMS_SPLIT_LAYOUT_SLOT_INDEX.Left`) is always the left card and slot `1` the right one, so with
  `swapRatio` slot `0` is the larger. The slots are `PHI_CMS_SPLIT_LAYOUT_SLOTS` (`slot_0`, `slot_1`,
  `constants/cms-layout-types.ts`); each holds one child. Narrower than 36rem -- the Split Card's own width,
  not the screen's -- the cards stand one above the other, slot `0` on top.
- Each card centres what stands in it on both axes (the default `anchor` is `{ horizontal: "center",
  vertical: "middle" }`). Content that is to read from the card's top says `anchor: { horizontal: ...,
  vertical: "top" }` on the Split Card ("Sizing and nesting").
- A card is at least as tall as its content, and both cards are as tall as the row: the shorter column stands
  in the middle of its card unless the anchor says otherwise.

### Surface

A Surface (`types/surface.ts`, `PhiSurface`) is one object for every box that has a look -- a Layout, and
in the same shape a Region, an Overlay and a Widget:

- `background` -- the structured Background config, including its `filter` (see
  [Background filter](#background-filter)) and its motion;
- `borderSource` and `border` -- where the line comes from, and the line with its four corners;
- `shadow` -- a semantic id (`none`, `soft`, `strong`) or `{ kind: "custom", value: "<box-shadow>" }`;
  presets store the id, not CSS. `soft` and `strong` draw `--phi-surface-shadow-soft` and
  `--phi-surface-shadow-strong`, the house's own depths per mode (`theme/phi-surface-shadow.ts`), never
  Ant Design's menu and popover shadows; a Theme sets how deep each is (THEME.md, `shadows`);
- `tone` -- the mode the box and its content are drawn in (`inherit`, `light`, `dark`, `inverse`; see
  [Surface tone](#surface-tone)).

Padding is not part of it, because how far content stands from the edge is geometry; nor are a block's
`effects`, which say how it arrives. A Surface that states nothing reads as absent (`readPhiSurface`).

It is drawn by one resolver, `resolvePhiSurfaceStyle` (`helpers/surface-style.ts`), and every Layout goes
through it in `resolvePhiBaseLayoutChrome`. The resolver answers the box style and, when the paint needs a
layer of its own -- a softened or moving picture -- the ground the Layout renders as its first child with
`PhiSurfaceGroundLayer`. No second path decorates a Layout from outside: the Builder hands the Surface to
the Layout like any other prop, so the Canvas draws what the page will.

A Widget's Surface is the node's `config.surface` as well, and who draws it is the Widget plugin's
`surface` metadatum (`PhiSurfacePolicy`):

- `frame` -- the slot frame draws it on the box the Widget sits
  in, with the same resolver, the same corner fallback as a Layout and the same ground layer;
- `own` -- the Widget reads `config.surface` and draws it itself, for a Widget whose ground has to live
  inside its own box (a card whose picture zooms under the pointer);
- `none` (the answer when a plugin says nothing) -- the Widget has no Surface, and the Inspector offers
  none. A Widget gets a Surface only by asking for one.

Something a Widget draws inside itself can have a Surface too -- each entry of a list
(`PhiBulletListControl`). The Widget stores it in its config, the Inspector edits it with a `surface` field
(the same `PhiSurfaceControl`, here without the mode), and the Widget draws it with the same resolver, with
no ground layer. `null` is stored for "None", so a look the Widget is created with is not drawn again.

A Layout's slot frame never draws a Surface: the Layout draws its own, and a second ground under it would
double every pane and every shadow. The renderer reads the policy from the runtime registry
(`widgetSurfacePoliciesByType`), the Builder from the Widget's client definition; neither branches on a
Widget type.

A Layout answers the Surface Signals ([SIGNALS.md](./SIGNALS.md)) although it draws its Surface itself.
The Signals reach its slot frame, which keeps what they set in the block runtime and hands the result to
the Layout through `PhiLayoutSignalSurfaceProvider` -- only once a Signal has changed something, so the
Layout's config (in the Builder, the draft) stays the answer until then. A Layout that renders on the
server takes it through its root box, `PhiLayoutSurfaceBox`, which draws the server's style unchanged and
swaps only the Surface's part once a Signal arrives; a Client Layout asks `usePhiLayoutSignalSurface`
directly. Every Layout root is one of the two -- a Layout that draws its root as a plain element does not
answer.

### Surface tone

`tone` draws a Surface's box and content in a mode of its own: `light`, `dark`, or `inverse` -- the other
mode than the page's, read against the page and not against the nearest Surface, so every inverse Surface
on a page is the same mode. `inherit`, the default, is never stored.

- The box carries a fixed class per tone (`phi-tone-light`, `phi-tone-dark`, `phi-tone-inverse`, from
  `resolvePhiSurfaceStyle(...).className` or `resolvePhiSurfaceToneClassName`), so the server writes it
  without knowing the mode. `styles/layout.css` gives that class its text colour again, because text
  inherits the colour the page computed, not the variable.
- `PhiSurfaceTone` stands around the box's content (it draws no element). Where a tone is set, it loads the
  tone scope (`components/surface/phi-surface-tone-scope.tsx`) -- Ant
  Design's Theme for that mode with its variables written under the box's class, and the house config
  (`usePhiConfig`) with that mode's tokens. The scope is code-split and rendered on the server like the
  rest of the page. It stays mounted when the content already is in that mode (the page is, or a Surface
  around it), so a mode switch never remounts the content.
- Both modes come from the root (`PhiThemeToneSourceProvider` in the live Theme provider), which resolves
  them anyway for the mode switch; no Surface resolves a Theme of its own.
- The slot frame does this for a Widget whose Surface it draws, `PhiLayoutSurfaceBox` and the Client
  Layouts for a Layout, the Region renderers for a Region, the Builder's structure Region for the draft.
  An Overlay's Surface does not take a tone yet: its box is the Drawer's or Modal's own.
- A tone turns the ground as well. A Surface whose Background paints nothing takes its tone's ground
  (`resolvePhiSurfaceToneGround`, from `resolvePhiSurfaceStyle`), which resolves under the box's tone
  class: `light` and `dark` the mode's own container ground (`PHI_SURFACE_TONE_GROUND`,
  `var(--phi-color-bg-container)`), `inverse` the Theme's Inverse Ground (`PHI_INVERSE_GROUND`,
  `var(--phi-inverse-ground)`, THEME.md "Ground"), which is that container ground unless the Theme states
  another. A stated ground wins, so a photo under a dark tone stays a photo. An Overlay draws no tone and
  so paints no tone ground.
- Regions follow the same rule: the Region shell asks `phiSurfaceTakesToneGround`, the predicate
  `resolvePhiSurfaceStyle` uses, and paints `resolvePhiSurfaceToneGround` on the Region's root element,
  which carries the tone class. That ground is the Region's own, so the Shell's ground beneath it -- the Shell
  record's, the Chrome Overlay, a pane frosting either -- does not show. A Region's Shell ground and a
  Layout's own chrome that is painted from JavaScript tokens otherwise read the page's mode.

#### The Theme's ground

A Background's Base may be `theme` (`PhiBackgroundBaseTheme`, labelled "Theme" in the Background
control, whose Base kind is a Select -- with Theme there are more kinds than a segment row holds -- and
which asks nothing further for it): the box shows the Theme's Chrome Overlay -- its colour or picture and its glass pane, configured
per mode in the Theme workspace (`root.chrome[mode]`, SHELL.md "Root Background and Shell Backdrop
Layers") -- instead of a ground of its own. It is a value of the Base's kind, offered wherever a Surface
Background is chosen: a Region, a Layout, a Widget's Surface. It carries nothing else; an Overlay, Filter
or motion stored beside it resolves away, because the Theme's Overlay brings its own.

- It is a stated ground (`phiBackgroundWidgetConfigPaintsGround`), so a tone does not paint
  `PHI_SURFACE_TONE_GROUND` beneath it.
- It paints the Shell Chrome Overlay's custom properties (`PHI_BACKGROUND_THEME_STYLE`), fixed to the
  viewport like the Chrome Regions, never on a ground layer. Without a tone that is the Overlay of the
  page's mode. With one, the tone's class publishes the Overlay of the tone's mode again
  (`styles/shell.css`), from the per-mode `--phi-shell-chrome-*-light` / `-dark` variables the Root
  Layout carries: `light` and `dark` take their mode. `inverse` stands on the Theme's Inverse Ground
  (THEME.md "Ground") instead of the other mode's Chrome colour, because the Chrome may be glass and a
  glass pane let the page's own ground through under the inverted words: `--phi-shell-chrome-color` is
  `var(--phi-inverse-ground)` there and the pane's filter is `none`. The other mode's Chrome picture --
  read off the Root Layout's `data-phi-theme-mode` the way the tone scope reads it -- still lies over the
  ground. So an `inverse` Footer is opaque in the dark mode's Inverse Ground on a light page and in the
  light one's on a dark page, and turns with the mode switch without a re-render. An untoned box inside a
  toned one reads its tone's Overlay too.
- A mode without an Overlay publishes the Overlay's neutral values: the box paints nothing, which is what
  that mode's Chrome shows.
- Outside the Root Layout -- inside a Modal or Drawer, which are portalled to `<body>` -- no Overlay is
  published, and the box falls back to the container ground of its mode (`PHI_SURFACE_TONE_GROUND`): the
  tone's ground under a tone, the page's container ground without one. An `inverse` box there stands on the
  Inverse Ground as well, which is a token and not a Root Layout value. An Overlay's own container takes
  no tone, so a `theme` Background there is the container ground.
- A Chrome Region (Header, Sider, Footer bands) without a tone takes it exactly as a Region without a
  Background takes the Overlay -- the `data-phi-shell-chrome` marker, so where the Shell draws its panes
  the pane behind it shows through rather than a second frosting -- but over any ground the Shell record
  sets for it. A toned Chrome Region, and every other Region, paints it itself. The family's pane, which
  carries the page's mode, then paints nothing, so the tone's glass is not laid over the page's (SHELL.md
  "Root Background and Shell Backdrop Layers").
- The Theme Root Background and the Chrome Overlay itself do not offer it
  (`PHI_ROOT_BACKGROUND_BASE_KINDS`, `PHI_SHELL_CHROME_OVERLAY_BASE_KINDS`); a stored one resolves to `none`.

#### A ground per mode

`backgroundDark` gives a Surface a ground of its own in dark mode -- a Hero's dark picture on a dark page,
its light one on a light page. Absent, `background` stands in both modes. In the Background part of the
Surface Control, "Own background in dark mode" switches it on (starting as a copy of the light ground) and
a Light / Dark choice picks which of the two is edited.

- The page's mode picks, in CSS, so the server needs no mode and the mode switch, which only turns
  `data-phi-theme-mode` on the Root Layout, needs no render (`helpers/mode-paint.ts`). Each paint
  property that differs is written once, inline, as two gated values:
  `var(--phi-mode-light-gate, DARK) var(--phi-mode-dark-gate, LIGHT)`. `styles/root.css` sets the open
  mode's gate empty and the closed one's to the guaranteed-invalid value, so only the closed fallback is
  left. A property one mode does not state takes its neutral value there (`none`, `transparent`), so the
  light picture does not stay behind a dark colour.
- It reads the page's mode, not a tone's: a Surface with a ground per mode is meant to follow the page,
  and normally states no tone.
- A softened ground (`blur`) goes on the ground layer when either mode blurs; the filter is gated the
  same way. Both pictures are resolved with the page (`background-asset-projection.ts` walks by shape).
- Not with a moving picture: the motion layer draws one Background, and keeps the light one in both modes.
- A Region honours it where it paints a ground of its own in light mode, and not for the Theme's ground,
  which is per mode already.

#### A Card's picture overlay

A Card may lay an Overlay over its picture (`imageOverlay`, the Background Overlay's shape), under its
badge, icon and words: a gradient that fades the picture into the card, a colour cast. A colour or a
gradient is drawn as CSS there, each colour mixed down to the Overlay's opacity, so a Theme variable
resolves -- `{ kind: "color", opacity: 0.85, ink: { kind: "gradient", direction: "180deg", stops:
[{ color: "transparent", percent: 35 }, { color: PHI_COLOR.bgContainer, percent: 100 }] } }`
fades into the card's own ground in either mode. A Background draws its colour Overlay into an SVG
picture instead, where no variable reaches. Stated by a Preset or an agent; the Inspector does not offer
it yet.

#### A Card's picture proportion

How tall a Card's picture stands is the Card's, not the picture's (`mediaAspectRatio`, Inspector
"Proportion"). `auto`, the default, is the proportion of the file the Card shows, and for a Media picture
that names no variant that file is the Media library's Card variant: 960 x 640, cropped around the focal
rectangle. So cards side by side stand at one height without anybody choosing one, and the browser loads
a file made for a card instead of the original. A variant the Card names is kept, with its proportion; a
picture given by address keeps its own. `original` shows the Media original uncropped. A step -- `phi`, the golden rectangle φ : 1, and `3:2`,
`4:3`, `16:9`, `2:1`, `1:1` -- crops into that box around the focal rectangle, from the Card variant at
3:2 and from the original otherwise, and wins over the `compact` variant's 2:1 strip.

The picture goes to the image optimiser with `sizes` (`PHI_CARD_IMAGE_SIZES`: the window's width on a
phone, half of it beside another card), so a card loads a width near the one it is drawn at rather than
the file's own.

#### Pictures in a Markdown text

A Media picture that stands on its own in a Markdown text -- a paragraph that is the picture and nothing
else -- is a figure, drawn by `PhiImageControl` like an Image Widget's or a Card's: optimised with `sizes`,
its box reserved before the bytes arrive, cropped around the focal rectangle, and on the Theme's surface
corner. A picture inside a sentence, and one on somebody else's server, stays the plain picture it was.

Two places say what a figure does, and the nearer wins. The Widget states it for every picture in its text
(`imageFloat`: `start`, `end`, or none; `imageAspectRatio`: `auto` -- the picture's own -- or `phi`, the
golden rectangle, `3:2`, `4:3`, `16:9`, `2:1`, `1:1`). A floated picture shares the line with the text in
the golden ratio: after the gap between them, the text is φ times as wide as the picture
(`PHI_GOLDEN_RATIO`, `theme/phi-tokens.ts`), with the Phi scale's `md` between them -- 415 px of picture
beside 671 px of text in a 1120 px column. That is the step `large` of `imageFloatWidth`; the others are
fixed steps as well, never a measure: the column after the gap divided by a power of φ -- `small` (φ⁴, about
0.15 of the column, an app icon's step), `medium` (φ³, 0.24) and `xlarge` (φ, 0.62). Below 560 px a floated
picture stands on its own line at full width, whatever its step. A picture that needs something else says
so in its own address: `![Server](phis:asset/12?ratio=16:9&float=none)`, or
`![Icon](phis:asset/27?float=end&width=small)`. The address stays a `phis:asset/<id>` reference for
everything that reads one -- the server's reference index finds the id at its start -- and it is plain
Markdown, so a translation carries it through. The vocabulary is `markdown-image-vocabulary.ts`.
### Where a Surface's outline comes from

`borderSource` is `none`, `theme`, or `custom` (`types/cms-border-source.ts`).

- `theme` draws the Site's own line: its border colour at its line width, so it follows the Theme rather
  than copying it.
- `custom` draws the configured `border`, and is the only source that reads a configured corner. Under the
  other two the corner comes from the Control shape's surface step
  ([THEME.md](./THEME.md#control-shape)), so switching to `theme` or `none` shows the shape at once.
- `none` draws no line and states so, rather than saying nothing: the style is laid over one that may
  already carry a line.

A Surface that states no source is read by `resolvePhiCmsBorderSource`: a configured LINE means `custom`,
everything else means `none`. A radius alone is not a line. The rule is stated once and read by the
drawing and the Inspector, which is what keeps them from disagreeing.

A corner nobody stated is the Site's surface step for a Layout (`PHI_LAYOUT_SURFACE_RADIUS`), applied as
four longhands; a Layout without a Surface states no corner. The root Layout of an Overlay's body is the
exception: it is the zone itself, edge to edge between header and footer as a Region spans its part of the
frame, so it takes no corner at all and the Modal or Drawer around it has the one there is
(`styles/layout.css`, OVERLAYS.md "Shared container chrome"). Only the root -- a card or a Layout further in
keeps its own. This is the only thing that decides a
Layout's outer edge. A Layout family never draws a frame of its own -- the Collapsible's `ghost` governs
the INSIDE, whether its panels are separate objects or a flat list, and says nothing about the edge around
them. Its grounds state no corner at all: the Layout box has one and clips them to it, because a clip only
takes away and a ground rounded more tightly than its box would never be reached.

### Background motion

The canonical structured Background config may attach motion to its own image base:

```ts
motion?: {
  mode: "static" | "fixed" | "parallax";
  strength?: number;
  direction?: "natural" | "reverse";
}
```

`static` is the default. `fixed` and `parallax` are valid only when the same Background config owns an
image base; neither mode may implicitly read, inherit, or reuse the Theme Root image or another ancestor's
Background. `strength` is normalized to `0..1` and defaults to the shared Phi Parallax strength. Motion follows
the logical block/scroll axis. The runtime derives required image overscan and clipping; those mechanics
are not persisted presentation fields.

Background motion is visual treatment, not Layout topology and not a semantic Effect. It therefore does not
create a `ParallaxLayout`, another Layout plugin/type, extra slot depth, or a separate parser/renderer family.
Every normal Layout topology may opt into it through its shared Background config, and Region Backgrounds use
the identical value contract. Layout children and Region root Layouts remain in normal flow above the moving
Background layer.

The motion implementation is one shared, UI-library-independent Background renderer. It resolves movement from
the owning Region/Layout box relative to the active scroll viewport, clips inside that owner, uses a central
scroll/frame coordinator rather than React state or one scroll listener per instance, and stops work for
off-screen instances. `prefers-reduced-motion` renders the same image statically. SSR, no-motion Backgrounds,
and the Layout/Region child tree remain server-renderable; only an actively configured moving Background
mounts the lazy Client layer (`components/cms/clients/phi-background-motion-layer-client.tsx`), which Layouts,
Regions, and the Theme Root Background share.

The Theme Root Background (`components/root/phi-root-background.tsx`) uses the same config but offers only
`static` and `parallax`: it is viewport-fixed, so `fixed` would be indistinguishable from `static`, and a
stored `fixed` resolves to no motion. Its host geometry belongs to [SHELL.md](./SHELL.md).

### Background filter

A Background carries one optional `filter` (`types/layout-style.ts`, `PHI_BACKGROUND_FILTERS`): `glass`,
`haze`, `clear`, or `blur`. It acts on the Background, never on the content of the box that carries it.

- `glass`, `haze` and `clear` are panes: a `backdrop-filter` on the box frosts what lies behind it, through a
  ground thinned from the Base colour (`PHI_GLASS_LAYOUT_EFFECT_DEFINITIONS`). Three strengths: `clear`
  (light) keeps 22 % of the colour under a 14 px frost and lifts and saturates what shows through, for
  glass over a photograph or a dark gradient; `glass` (medium) 34 % under 28 px; `haze` (strong) 48 %
  under 48 px, which leaves only colour and light of what lies behind. They need a Base there is something to thin, so they are neither offered nor
  rendered over an image or a gradient.
- `blur` softens the paint itself -- a picture, a gradient, a pattern or noise; a flat colour softened is the
  same colour, so it is neither offered nor rendered there. A filter on the box would soften the content with
  it, so the paint moves onto a layer of its own: `PhiSurfaceGroundLayer`
  (`components/surface/phi-surface-ground.tsx`) for a still paint, rendered on the server, and the motion
  layer for a moving one, which carries the same softening. `resolvePhiBackgroundWidgetStyle` never puts
  `blur` on the element; a surface that has no ground layer draws the paint unsoftened.
- There is no darkening filter. A `color` Overlay at an opacity darkens or tints, and its colour and strength
  are the author's.

A stored value the Background cannot render resolves to no filter without being rewritten
(`resolvePhiBackgroundFilter`), and the Control offers only what the current Background can render
(`phiBackgroundSupportsFilter`). A surface narrows the offer with `filters` the way it narrows
`motionModes`: the Shell Chrome Overlay offers the three panes, the Theme Root Background none.

### Gradient glows

A gradient Base may carry `glows`: soft radial fields of light laid over its linear gradient, first on
top -- an ember in one corner, a wash of colour on one side, as a Theme's ground often wants.

```ts
{ kind: "gradient", direction: "160deg", stops: [...],
  glows: [{ color: "#E59544", opacity: 0.35, x: "82%", y: "8%", width: "60%", height: "50%", fade: 70 }] }
```

`color` at `opacity` (0--1, default 1) in the centre at `x`, `y`, fading to nothing at `fade` percent
(default 70) of the radii `width` and `height` (default `width`). Lengths are CSS lengths -- `%`, `px`,
`rem`, `em`, `vw`, `vh`; a number is a percentage. A field that cannot be read is left out. They work
wherever a gradient Base does: the Theme's ground, the Chrome Overlay, Regions, Layouts and Widgets, per
mode with `backgroundDark`. A Preset or an agent states them; the Background Control does not offer them
yet, and keeps them through its edits, because it changes a Base by spreading it.

## Form grid

A form is a Form Widget and stands in whichever Layout suits the page, commonly a vertical flex in slot 0.
No Layout kind is dedicated to forms. What the Layout contributes is `labelEnd` (below).

A form is a grid of 24 tracks, and every element in it says which tracks it lies on as a range of grid
lines: `start` is the line it begins at and `end` is the line it stops before, counted from 1, so the
last line is 25. This is CSS Grid's own counting and no other counting is used.

- A label at 1-7 with a control at 7-25 is a two-column row. A control at 7-19 leaves 19-25 empty, and
  a further element may then say 21-25 and stand in that gap on the same row.
- A label and a control that claim any of the same tracks cannot share a row, so they take two. That is
  how a stacked field is written; there is no placement mode beside it.
- Each field is placed as one unit spanning its label and its control together, and lays its parts out
  inside that unit on the same tracks. Elements are placed in declaration order and the grid never goes
  back to fill a gap it has passed, so a field meant to stand beside the one before it is declared after
  it.
- The Layout a form stands in decides its label column, as `labelEnd` -- a shared Layout field carrying a
  line on this same grid, never a width. It is read two ways: as the grid line a descriptor form places its
  labels on, and as the share of the width derived for labelled Controls, which know nothing of the grid.
  Nothing authors that share, so the two cannot drift. Shared like padding, because any Layout can be the one a form or
  a panel of labelled Controls stands in. The descriptor decides it where no Layout says anything. A field that departs from those columns says so itself, because that is a
  statement about the field and not about the form.
- The same ranges are declared per measured width. A set that is two columns at `wide` and one column
  at `compact` is the whole of what used to be a column count plus a label placement.
- A field never lays out its own label. A field whose value has labelled parts (the address) takes the
  whole row and draws each part as a row of these same tracks (`PhiFormFieldPart`, FORMS.md "A field draws
  no label layout of its own"), so its parts' labels stand in the label column with everyone else's.

## Regions

Regions own shell and page placement rather than child topology. They may configure:

- visibility, enabled state, viewport behavior, size bounds, opacity, and z-index;
- sticky/full-height/collapse behavior where the Region family supports it, as `PhiCmsFlags` bits in the
  config's `flags` (`Sticky`, `FullHeight`, `Collapsible`): a stored config states a yes-or-no answer as a
  bit, never as a boolean field;
- a `surface` (see [Surface](#surface));
- `padding`, `paddingTop`, `paddingRight`, `paddingBottom`, and `paddingLeft`;
- `offsetTop`, the distance a `Sticky` or `FullHeight` Sider keeps from the top it sticks to (a sticky
  `header_bottom` counts it from the top of the window, or from the bottom of `header_main` with its
  `offsetFrom: "header"`, `0` then being directly under it, SHELL.md "`header_bottom` and `header_main`"),
  `offsetFrom`, `window` (default) or `header`, read on `header_bottom` alone, and
  `offsetBottom`, the air below a `Sticky` `footer_bottom` above the viewport's bottom edge -- no other
  Region reads it;
- `heroOverlap`, read on `content` alone and only where the Page has a Hero: how far the content reaches
  up into the Hero, its picture running on under it;
- `pageScope`, for the five Shell Regions: which Pages of the Area the Region stands on (`all`, `root`,
  `include` / `exclude` with Page references or folders);
- `reveal`, for `header_top` alone: `always`, `hover`, or `scroll-up`;
- `pageBandFrame`, for `header_main` and `footer_main` alone: the frame the Page band beside it --
  `header_bottom`, `footer_top` -- stands in where the Page states none (a Surface, an inset per side
  as a spacing step, an optional minimum height in pixels);
- `bandFrame`, for `header_bottom` and `footer_top` alone: absent takes the Shell's frame, `"none"` takes
  none, a frame of the Page's own replaces the Shell's look and inherits the inset sides and the minimum
  height it does not state.

The types are `PhiCmsRegionConfig` in `types/cms-presets.ts`. What each of the last seven does to the frame
is the Shell's to say: [SHELL.md](./SHELL.md) (Shell Variants for the offsets, "Region visibility per Page"
for `pageScope` and `reveal`, "Content reaching into the Hero" for `heroOverlap`, "The Shell's frame for a
Page band" for `pageBandFrame` and `bandFrame`).

Region padding is applied to the Region's content wrapper (`.phi-cms-region-shell__content`,
`contentStyle` of the Region-shell resolver) and is independent of root-Layout padding; the Region root
itself carries no padding, except a band frame's inset (SHELL.md "The Shell's frame for a Page band"),
which stands the framed content wrapper off the band's edge. Region padding is stored flat in the Region
config, parsed through the shared padding value rules, and edited as a Region property. The Builder must
not synthesize a Layout solely to represent Region padding.

A Region reads its Surface with two differences that belong to Regions. A `theme` edge is the separator --
the Site's line on the side that faces the Page: below a Header, above a Footer, on the inner side of a
Sider, all round any other Region; `custom` draws the configured border as it says. A Region states no corner
of its own otherwise, because it spans its part of the frame. And a glass pane on a Region without a ground of
its own frosts the Region's Shell ground (SHELL.md); a toned Region has one, its tone's ground
([Surface tone](#surface-tone)), and its pane stays on the box under it as on a toned Layout. A Region without a Surface renders no border: separators
are never implicit, and Canvas outlines belong to Builder scaffold chrome only. Static and client-enhanced
Region renderers resolve chrome through the same Region-shell resolver, and both mount the ground layer a
softened paint needs.

`PhiStructureRegionLayout` and `PhiPageRegionLayout` are Builder/preview adapters for Region-owned
composition, not alternate Layout kinds. `PhiStructureRegionLayout` takes, beside its five Shell Region
slots, `pageBandFrames?: { headerBottom?, footerTop? }` (`PhiStructureRegionLayoutPageBandFrames`, each a
`PhiCmsPageBandFrame` or null): the frames the Shell states for the Page bands, which it draws as empty
cards at the top and the bottom of its page placeholder (SHELL.md "The Shell's frame for a Page band").
The Layout plugin passes none; `/builder/shells` passes what `header_main` and `footer_main` state.

## Slots

- A Layout plugin declares its slots and their stable semantic keys.
- The ordered runtime representation uses `slotIndex`; authoring maps it to the declared slot key.
  Semantic slot names of a fixed-slot family resolve from stable indexes such as `0`, `1`, `2`.
- Sequential flow Layouts (every slot `sequential`) compact their `slotIndex` order after a delete;
  sparse slot Layouts keep their positions.
- A slot declares accepted child kinds, multiplicity, size policy, and optional default anchor.
- Layouts receive ordered `slots` as the primary child API; free-form `children` is not the public
  placement API.
- Empty, occupied, preview, and edit rendering use the same slot topology.
- A Flex Layout (a row, or `flex-vertical`) keeps every slot whose child is not `null`, `undefined` or
  `false`, and its `gap` is the CSS `gap` between those slots. What leaves no slot, and so no gap:
  - a node whose `visibleWhen` the server settles as not holding (`record`, `page`, `feature`): it is
    left out of the slots before the Layout is drawn (`buildRenderedChildEntries`,
    `components/cms/phi-cms-layout-renderer.tsx`). A record-bound Widget that should leave no gap states
    it on the record, `visibleWhen: { source: "record", valuePath: "<field>", operator: "truthy" }`
    ([MODULES.md](./MODULES.md#the-fields-of-a-record-and-the-record-a-page-is-about)); a Module can
    publish a `feature` fact for the same purpose;
  - a Widget whose `render` itself answers `null` (not a component that answers `null` when drawn);
  - a slot the Layout's slot state says is `hidden` (`initialSlotStates`, or a Signal).
- On the live page a Flex slot whose child draws nothing **at the moment** is out of the row or column
  too, gap included -- in CSS, so it is back the moment that changes (`styles/layout.css`; the slot
  carries `data-phi-flex-slot` on the live page alone). Two cases:
  - its frame (`phi-slot-child`) is empty: a Widget whose server half answers `null` -- an async
    component cannot take back the frame drawn around it -- or a client half that draws nothing yet.
    Content that arrives later, after a Signal for instance, brings the slot back;
  - a `visibleWhen` the server could not settle (`controller`, `widget`) does not hold in the browser:
    the gate (`PhiCmsNodeVisibilityGate`) says `data-phi-visibility-gate="hidden"` on every render, and
    the Signal that makes the condition hold turns it to `shown` and brings the slot back. The gate keeps
    its node rendered either way.

  A frame that paints a Surface (`data-phi-slot-child-surface`) stays, and so does one holding an Effect
  observer's marker. A frame hidden by its block `visibility` (`hidden`, also by a Signal) is out too,
  gap included (`display: none` on the frame, and on its Flex slot via `[hidden]`), and back when the
  block is shown again; `collapsed` keeps its slot and gap. A Layout whose Widgets all draw nothing
  stays: it is drawn with its own frame, padding and Surface. The Builder canvas keeps a hidden block
  drawn so it can be found and selected; the Builder, a Preview, and the Grid, Masonry, Carousel, Stack and Collapsible keep every slot.
- A Layout in the editor draws exactly one insert affordance, at the next free `slotIndex`, and draws it
  itself. There is no insert between the items: the base layout offered one after every slot, which made
  the count grow with the children and turned an empty trailing entry of the slots array into a position
  of its own. A fixed-slot Layout marks its empty slots instead, which is the same one-per-place rule.
- Slot state belongs to the owning Layout receiver. `slot:` is not a public v1 receiver family.
- A title-bearing Layout family stores slot titles as Layout presentation config keyed by its declared
  slot order. A child Widget/Layout label is not a fallback source for that title.
- Titles live on the owning Layout (for example `slotTitles` on `PhiCollapsibleLayout`) and do not move
  with child drag and drop. The same holds for a slot's description (`slotDescriptions`, the hint behind a
  Collapsible panel's title): a `slot-texts` field, stored in slot order and edited in the Inspector with
  one line per occupied slot. The Layout hands it to `PhiCollapseControl` as the section's `description`,
  which draws the (i) -- the same one a Widget's `PhiAccordionControl` section carries.
- Moving, replacing, or deleting a child does not move, rewrite, or delete either the source or target
  slot title. Authoring exposes title editing as an explicit Layout operation.
- A title-bearing live renderer may omit an empty slot panel without deleting its configured title;
  inserting a later child reuses that title until the operator changes it.
- A sequential Layout -- Flex, Flex Vertical, Grid, Masonry, Stack, Carousel, Collapsible -- declares
  at most 24 slots (`PHI_CMS_MAX_LAYOUT_SLOTS`), and authoring offers no insert past the last one.
- The Collapsible Layout is capped at 24 slots (`PHI_CMS_COLLAPSIBLE_LAYOUT_MAX_SLOTS`), one child per
  slot. Compositions that need more panels — including Module Settings pages, whose sections become
  Collapsible panels — must split across Layouts or pages instead of exceeding the cap.

The standard size policies are `fill`, `rest`, `hug`, `fill-inline`, `fill-block`, `fixed`, and `intrinsic`.
The parent slot policy is authoritative; child defaults cannot override it.

## Rendering and authoring

- Runtime, preview, and authoring resolve the same Layout plugin, parser, and slot definitions.
- `PhiBaseLayout` owns shared renderable-block behavior and the common visual config. Family renderers
  own topology and explicit slots and do not add a second generic wrapper to apply padding, background,
  border, radius, shadow, or effect.
- Optional creation presets are resolved by the node factory and materialized into ordinary config; no
  preset identity reaches persistence or rendering.
- A Layout's configured visual treatment is rendered on the same root that owns its topology.
- Editor scaffolding is an authoring overlay and must not change persisted topology or runtime depth.
- Insert, select, drag, delete, and title controls operate on the Layout instance and its declared slots.
- The Inspector exposes topology fields and shared visual fields for every Layout.
- Regions, Layouts and Widgets edit their Surface with one `PhiSurfaceControl` (background including image
  motion and filter, border source and border, shadow). The motion fields appear only when the selected
  Background owns an image.

## Sizing and nesting

- Every Widget and Layout definition states its own `slotSizePolicy`; it is a required field, not a
  default to fall back into. Widgets state `intrinsic` where they are their content. Every Layout of the
  palette -- Content, Flex, Flex Vertical, Grid, Masonry, Stack, Carousel, Split Card, Collapsible and
  Three Column -- states `fill-inline`: it takes the width its slot gives and is as tall as its content,
  so in a slot of definite height it is placed by that slot's anchor rather than stretched by it --
  unless the Flex Vertical says fill: its `height` field (`content`, the default, or `fill`) is a
  by-config policy that gives `fill` on both axes for `fill`, and it is then the height its slot gives
  (a Split Card half, a Flex row or a Grid cell stretched to its row), shared among its children by its
  `distribution` (`anchor`, the default, `between`, `around` or `evenly`, as in the Flex row). A column
  that is only as tall as its content has nothing to distribute. The Flex row offers the same `height`
  field: filled, the row is as tall as its slot, so its children's vertical anchor (the cross axis) has
  room, say children set at the bottom of a tall cell; its `distribution` stays on the inline axis.
  The Grid and the Stack offer the same `height` field. A filling Stack's layers stand in the whole slot
  height, so a layer anchored at the bottom sits at the slot's bottom. A filling Grid takes its slot's
  height and shares it among its rows (`align-content: stretch`), so a child anchored to a row's end has
  room there; a Grid as tall as its content stacks its rows at the top (`align-content: start`). Without
  the field, only Page Region and Structure Region state `fill`, because they are the two that fill a
  definite height.
  A child is treated by its policy alone: nothing below the definition asks again whether it is a Widget
  or a Layout.
- A definition's `slotSizePolicy` may depend on one field of the block's own config:
  `{ configField, byValue, otherwise }` (`PhiSlotSizePolicyByConfig`) holds `byValue[config[configField]]`,
  else `otherwise`. Only a top-level config field with a string value is read (a boolean as `"true"`/`"false"`); a missing field, a
  value of another type, an unknown value, or a site that has no config (a palette preview) gives `otherwise`.
  The form is data, not a function, so it travels to the Builder unchanged; it has no nesting and names
  one field. It holds for Widgets and Layouts alike. The Tab bar is the example: `left` and `right`
  placement state `fill-block`, every other placement `fill-inline`; Steps and the Checkbox group fill the
  inline axis unless vertical. `resolvePhiSlotSizePolicy(policy, kind, config)`
  resolves it, and every caller passes the config of the block whose policy it resolves. An axis that
  states a size is `fixed` whatever the policy says.
- `rest` is a policy of its own: it normalizes to `fill` on both axes with `takesRest` set
  (`PhiNormalizedSlotSizePolicy`), and no other policy sets the flag. In a Flex row or column, the
  children that state `rest` alone grow into the room left on the main axis and share it; their filling
  siblings then keep their content size on that axis. Where no child in the Layout takes the rest, filling
  children share the room as they always do. A child takes the rest only while it still fills the main
  axis, so a `rest` child with a size of its own on that axis does not. The cross axis is unchanged.
  Everywhere else -- Grid, Stack, Carousel, Split Card, Three Column, Masonry, Content, Collapsible,
  Regions and Overlay zones -- `rest` is the `fill` it normalizes to. There is only room to take where
  the main axis has a definite size. The Spacer states `rest`.
- In a Flex row that does not wrap, a child that is its content on the inline axis (no `fill`, no width
  of its own) gives way when the row is too narrow, but no further than its content can go: its slot is
  `flex-shrink: 1` with `min-width: auto`, or the minimum the child states. A text wraps inside the room
  the row leaves it, while a picture of a set width or a label kept on one line has nothing to give. So a
  row of a small Image and a `page-title` keeps the picture and lets the title wrap beside it, where the
  title used to run past a phone's edge. A child with a width of its own, a filling child and a collapsed
  slot are as before, and in a row that wraps a child moves to the next line instead
  (`components/layouts/clients/phi-flex-layout-client.tsx`). Nothing here touches a Grid's items.
- The top Layout of a Region and of an Overlay zone stands in a frame that names no policy, so it takes
  the Layout default, `fill` on both axes: it is the Region's or the zone's whole box, edge to edge, and
  a Region with a height of its own (a Hero, a full-height Sider) hands that height to it. Nested
  Layouts are where the palette's `fill-inline` applies.
- A Layout that has to be as tall as a definite room says so with a height of its own. Its own anchor
  places its children only inside the room it has; where it is only as tall as its content, the slot
  around it decides where it stands. A Split Card's halves are the case that shows it: the card centres
  what stands in it on both axes (its declared anchor), so a column shorter than the card stands in the
  card's middle, and a card that should read from its top says so with its anchor (`vertical: "top"`).
- Layout depth counts actual Layout nodes only; visual config never adds depth.
- The Canvas, preview, and published runtime must derive sizing from the same declared policies.
- Responsive behavior belongs to the Layout that knows the actual slot geometry, not to a global
  viewport heuristic. A `compact | medium | wide` profile is measured against the block's own width on
  the container-breakpoint scale (theme/phi-container-breakpoints.ts), never against the viewport --
  one meaning of the three words across Grid, Form and block geometry. A block that really hangs on the
  window says so in `vw` units, not with a second set of profiles.
- The anchor is read once. `resolvePhiPlacement` (components/layouts/phi-layout-contract.ts) answers
  `{ inline, block }` in `start | center | end | null`, takes the anchor as either the nine placements
  or the `{ horizontal, vertical }` pair, and takes a slot role as a modifier on one axis -- the outer
  columns of a three-column Layout do not listen to the anchor, an overlay in the right-hand role reads
  it mirrored. `phiFlexPlacementWord` and `phiGridPlacementWord` spell the answer; `null` means the
  anchor said nothing and the Layout's own value stands, which is not the same as the middle.
- A Layout kind declares its default anchor where kinds are declared, never in the component that draws
  it. A kind that declares none keeps "no anchor", which stretches and starts.
- Every slot states all four placement margins from its own placement, `0` included
  (`resolvePhiSlotPlacementMargins`): `--phi-slot-inline-margin-start`/`-end` and
  `--phi-slot-block-margin-start`/`-end`. A child stretched to its slot and capped by a maximum is
  placed by the auto margins it reads off them, and custom properties inherit: a slot that states none
  hands its child the placement of whatever Layout stands above. An auto margin places a box only where
  its parent is a flex or grid container -- in block flow `margin-block: auto` computes to `0`, while
  `margin-inline: auto` still centres a box of a definite width. So every box a child frame stands in
  directly is a flex container: the Grid's placement box is a flex column, a Flex slot is a flex column,
  a Three Column's inner box and an anchored slot's content box are flex rows. A Masonry slot is a
  block box, and a Masonry places on the inline axis alone.
- Each Layout states the block margins where its slot stretches the child on the block axis -- a Grid
  for every cell (the cell is as tall as its row), a Flex row where the slot is stretched to the row's
  height, a Flex Vertical where the slot grows into the column, a Three Column and an anchored slot from
  their anchor -- and `0` where the slot is as tall as its child, which has nothing left over to be
  placed in and would otherwise hand the placement further down. A non-filling child in a slot of
  definite height is placed by the slot's own alignment; a filling child capped by a maximum height is
  placed by these margins.
- A box that caps itself inside a Widget reads the same four properties, through
  `PHI_SLOT_INLINE_PLACEMENT_MARGIN_STYLE` and `PHI_SLOT_BLOCK_PLACEMENT_MARGIN_STYLE`. The slot child
  frame is not always where the width is decided -- the Form Widget caps its fields so that the cap is
  the measure the fields read, which leaves the frame filling the slot -- and a frame with no room left
  over places nothing. Both boxes may read the properties: at most one of them has room, and the other
  one's auto margins come to nothing. Read them through the two constants rather than by name, so the
  `, 0` fallback cannot be forgotten.

### Block geometry is read once

`size`, `minSize` and `maxSize` (CMS.md, renderable blocks) reach CSS through one reader,
`resolvePhiRenderableBlockGeometry` (types/renderable-block-geometry.ts). It reads a block's config once
and answers per axis -- `inline` and `block`, each with `size`, `min` and `max` -- as CSS lengths decoded
by unit, and it states whether the block decides an axis for itself (`explicitInline`, `explicitBlock`),
which is what flips a slot policy from `fill` to `fixed`.

Each of the six lengths may name a value per profile (`PhiResponsiveLength`, on the house
`PhiResponsiveValue` with the smaller-to-larger cascade). The answer above is then the `compact` one --
the base, what stands without a container query -- and the other two are in `profiles`, present only
where a field names more than one. An axis counts as explicit where *any* profile names a size: a slot
policy and the attribute that carries it are resolved once on the server, and CSS can vary a width but
not an attribute, so the profiles vary the value rather than the policy. `collapsedSizeHint` stays
plain. The profile answers reach CSS as [Block geometry per profile](#block-geometry-per-profile)
describes. A collapsed block measures by its
`collapsedSizeHint` where it has one; that substitution is the reader's too.

A minimum width never widens the page: where the slot is narrower, the block's frame scrolls sideways and
the minimum holds for its content (design/RESPONSIVE_BLOCK_GEOMETRY.md, "A minimum width scrolls").

- A bare number is a pixel length, because that is how the vocabulary stores one (`PhiCssLength`); a
  string on the vocabulary is decoded and written back canonically; a keyword or an expression
  (`fit-content`, `calc()`) passes through as written, undecoded. A reader that has to know whether a
  maximum is absolute asks the decoded unit, never `typeof`.
- A maximum is capped at the slot only where the slot is a room the child does not decide. The frame
  writes `max-width: min(100%, ...)` for a maximum in a length that measures something other than the
  slot (`px`, `em`, `rem`, `vw`, `vh`), and only for a child that fills or is fixed on the inline axis
  (`resolvePhiSlotChildInlineMaximum`). An `intrinsic` child's maximum is written plain: it is
  `width: fit-content` and often stands in a box that shrinks to fit it, so the `100%` is a percentage
  of a width being computed from the child itself -- and a math function cannot behave as `none` the way
  a plain percentage does, so the browser drops the declaration and the maximum with it. A `%` maximum
  and an undecoded expression are plain everywhere, and the block axis takes no cap at all: a percentage
  height is measured against a containing block that is `auto` in the ordinary case. Every other box
  that writes a maximum -- a Layout's inner box, the Region shell, a Flex slot wrapper -- gives the room
  rather than standing in it, and writes the maximum as it stands.
- An absent value is not answered with a size. Neither the slot child frame nor a Layout's inner box
  writes one: the frame carries the child's policy, and `styles/layout.css` fills the box from it
  (`.phi-slot-child--inline-fill > *`, `.phi-slot-child--block-fill > .phi-layout`). Where a Layout is
  rendered outside a frame, the element standing in for the frame states the same fill in CSS -- the
  Builder's edit scaffold drawer is the one such place. What remains a caller's own fallback is a value
  no policy can supply: a sider takes the Theme's width. The reader does not decide any of it a second
  time.
- A scaffold does not restate what its frame already writes. The Builder root scaffold's slot is a slot
  child frame, so its width, height, minima and maxima are inline on the element, and the custom
  properties the scaffold once wrote for the same six declarations could never win against them. What
  it writes now is what the frame does not: `--phi-root-scaffold-flex`, because a root that states a
  size must stop flexing, and the stated width and height for the server preview, which builds its
  frame without the root's config.
- A Widget may state a block base of its own, and it states it in `defaultConfig` -- never in its
  parser. The three readers of that declaration are the Builder, which writes it into a node it
  creates, the Inspector, which shows it under the node it edits, and the render path, which merges it
  under a node that states nothing (`widgetBlockDefaultsByType`, built with `stripRenderableBlockDefaults`
  so only what a Widget says beyond the house answer is inherited). The merge is shallow, per key: a
  node that states `maxSize` owns `maxSize` whole. A parser that fills the same field in instead reaches
  only the Widget's own render, and the slot frame -- which is what draws the block -- never sees it:
  that is how every Form a Preset placed rendered uncapped while the same Form dropped in the Builder
  carried its cap, back when the Form's cap was a block base at all. It is not any more: a Widget that
  draws a box inside its block has to cap the fields rather than the block, because a block cap hands
  the inset the width the content was promised ([FORMS.md](./FORMS.md)). Only the block base is inherited; a Widget's own fields stay with its parser, because
  a Segmented's field key or a Table's source would change what a Preset means rather than how wide it is.
- Nothing else reads the three fields by name. `scripts/validate-block-geometry-readers.mjs` names every
  file that draws geometry and checks that it imports the resolver, names every file that touches the
  fields without drawing them with the reason, and fails an entry nothing uses any more. Since a Widget
  states its block base rather than inventing it, no Widget parser is on either list.

### Block geometry per profile

A profile is measured against the room a block is offered, and CSS decides it -- nothing measures
([design/RESPONSIVE_BLOCK_GEOMETRY.md](./design/RESPONSIVE_BLOCK_GEOMETRY.md) is the design and its
reasoning). The pieces:

- **One pair of thresholds for every block**: 377 and 610 (`PHI_BLOCK_GEOMETRY_RESPONSIVE_MIN_WIDTH`,
  `helpers/block-geometry-profiles.ts`), the Grid's pair, so `compact | medium | wide` means one thing
  across the tree. A container query cannot read a custom property in its condition, so the numbers
  stand as literals in `styles/layout.css`, and `validate-container-breakpoint-contracts.ts` holds the
  literals to the constant and the constant to the Grid's.
- **An axis is written inline or in CSS, never both.** The slot child frame and a Layout's inner box
  (`resolvePhiLayoutBox`) leave every declaration whose three answers differ out of their inline style
  -- the frame's base `min-width: 0` and `max-width: 100%` included -- name it in
  `data-phi-block-profiled` (`"width max-width"`), and write `--phi-block-<declaration>`, `-medium` and
  `-wide`. All three are written, the silent ones with the box's own answer (the frame: `auto`, `0`,
  `100%`; the inner box: `auto`, `0`, `none`), because custom properties inherit and a missing one would
  read an enclosing block's. The frame's cap rule (`min(100%, ...)` for an absolute maximum of a child
  that is not `intrinsic`) applies per profile by the same test. A declaration that answers the same at
  every profile stays inline; a block that names no profile hands nothing over.
- **The container is the box that offers the room, never the block itself**, because inline-size
  containment and `width: fit-content` exclude each other. It carries `data-phi-slot-container`, and one
  rule makes it `container: phi-slot / inline-size` -- only where the block standing in it names a
  profile (`queriesRoom` on the slot child sizing, `phiBlockGeometryQueriesRoom`), so a page that names
  none is byte for byte what it was. Which box that is follows from the rule that a size container's
  width must not come from its content:
  - Grid: the cell (`.phi-grid-layout__slot`), as wide as its tracks.
  - Flex, Flex Vertical and Three Column: the Layout's own box. A slot that does not grow, and a
    Three Column side on a phone, are as wide as their content and cannot be containers, so the room is
    the row or the column.
  - Stack, Carousel, Content, Split Card, Collapsible: the anchored slot (`PhiLayoutAnchoredOverlay`),
    which is as wide as the Layout gives it.
  - Masonry: the column item.
  - A Region's top Layout: the Region's content wrapper (`rootQueriesRoom`); on the Builder's Canvas the
    Region slot, and in its server preview the preview's content wrapper.
- **The rules** are plain attribute selectors (`[data-phi-block-profiled~="width"]`), not `:where()`,
  so they beat the zero-specificity fill rules; the medium and wide answers stand under
  `@container phi-slot (min-width: 377px)` and `(min-width: 610px)` -- the `min-width` form the Grid's
  and the Form's queries use. A named query resolves to the nearest ancestor holding that name, so a
  `phi-slot` container nests inside `phi-render-viewport`, `phi-grid` and `phi-form` without disturbing
  them; a box never carries the attribute where it already states a container of its own inline.
- **The Inspector** (`PhiGeometryControl`) edits size, minimum and maximum one room at a time -- its
  "Room" switch reads `< 377`, `≥ 377`, `≥ 610`, the width of the room in pixels -- narrow first, and
  shows what the cascade puts in an empty field as its placeholder. It keeps the smallest stored form
  that means the same: a length that names only `compact` is stored plain. A Region's own geometry is
  not a slot child's and is edited at one value (`showProfiles={false}`). An Overlay's is one value too:
  the room it is offered is the viewport, and a viewport limit is a `maxSize` in `vw`
  ([OVERLAYS.md](./OVERLAYS.md#geometry)).
- What it costs: a `phi-slot` container is layout-contained -- a stacking context and the containing
  block of absolute and fixed descendants. Popups belong in a portal for that reason; the design lists
  what the inventory found.

### Findings worth not rediscovering

- *A number is a unit, not a type.* `PhiCssLength` is `number | "<n><unit>"`, and `serializePhiCssLength`
  stores a pixel length as a bare number and everything else as a string (`types/length.ts`). So
  `typeof value === "number"` in a reader means "is an absolute pixel length", and the frame's capping is
  the correct rule -- an absolute maximum can be wider than its slot, a `%` or `ch` maximum is already
  relative to something. The geometry guard refuses the `typeof` spelling outright.
- *`size` is two statements in one field.* It is a measurement, and it is the claim "I decide this
  axis", which flips the slot policy from `fill` to `fixed` (`resolvePhiEffectiveSlotSizePolicy`). The
  resolver makes that claim once (`explicitInline`, `explicitBlock`).
- *The medium is not symmetric.* A page is definite in width and indefinite in height, so `height: 100%`
  against an auto-height parent resolves to `auto` and a percentage `max-height` is treated as `none`.
  That is why the frame caps the inline axis and not the block axis, and why the palette fills the
  inline axis only: filling a height was only ever real where a definite height was in play, and there
  it took over the placement the slot's anchor is for.

### Grid slot placement

A Grid states how many slots a row holds at each of the shared `compact`, `medium` and `wide`
profiles: `columns`, one of 1, 2, 3, 4 or 6 per profile, which all divide the 24 tracks underneath. A
Grid that states none holds `PHI_GRID_LAYOUT_DEFAULT_COLUMNS` -- 1 at `compact`, 2 at `medium`, 4 at
`wide`: the whole row where there is no room to share, two abreast in the middle, four where the Grid is
at least as wide as the content column. That is all most Grids need; no slot has to say anything.

A slot that is not one column wide, or does not start where the previous one ended, says so in
`slotPlacements`: a responsive `span` (columns wide) and `offset` (columns indented), both counted in the
Grid's columns at that profile -- "two columns", not a span of 12 tracks. Slots stand in source order,
each after the one before it, and a slot that no longer fits starts the next row
(`resolvePhiGridSlotColumns`). A profile the placement says nothing about is the plain slot there, one
column and no indent; placements do not cascade from narrower profiles, because a column means something
else at every profile. A span wider than the row is the row and an indent with no room left is dropped
(`resolvePhiGridSlotPlacement`), so a Grid whose columns were reduced keeps its placements. The spans
used to be stated in 24ths, per slot and per profile, and three abreast was a span of 8 an author had to
work out.

`gap` is the distance between slots, across and down, and it is the Paddings panel's gap like every
other Layout's. The Grid had two more fields for it -- a Settings `gap` writing the same key and a
`columnGap` overriding it across -- so one distance was said three times.

The gap across falls between slots, not between tracks. The 24 tracks are flush (`column-gap: 0`) and
each slot insets its content by its share of the gap (`resolvePhiGridSlotGapShares`): a slot on line `s`
spanning `n` tracks takes `(s - 1) / 24` of a gap before it and `(25 - s - n) / 24` after, so two slots
side by side hold exactly one gap between them and every edge stands where a `column-gap` put it. A
`column-gap` fell on all 23 track boundaries whether a slot ended there or not, which made `23 x gap`
(368px at 16px) the narrowest a Grid could be; below it the Grid ran over its box. Now a Grid without
that room narrows its slots instead. The Builder's guides -- one per column of the profile the Grid is
at -- take the same shares.

The effective profile is resolved from the Grid Layout's own inline size -- its content box, inside its
padding, the width the tracks have -- on the same shared Phi thresholds as responsive Forms
(`PHI_GRID_RESPONSIVE_MIN_WIDTH`, 377 and 610), never from the browser viewport. It is resolved in CSS,
not measured: every slot carries its columns and gap shares for all three profiles as custom properties
(`resolvePhiGridSlotColumnProperties`), the Grid's Layout box is the `phi-grid` query container, and
`@container phi-grid` rules in `styles/layout.css` pick one set -- the Form grid's arrangement. So the
server's markup already stands where it stays; a `ResizeObserver` answered after hydration before, and
every Grid was delivered at `compact` and rebuilt. Runtime, preview, and Builder therefore resolve the
same placement when the Grid is mounted in a Page, Modal, Drawer, Inspector, or nested Layout slot; a
nested Grid answers to its own box, the nearest `phi-grid` container.

The Grid's outer element is its Layout box (`.phi-layout`); the Builder's track guides are drawn inside
it rather than beside it in a wrapper, which kept the fill rules (`.phi-slot-child--block-fill >
.phi-layout`) from ever reaching a Grid. Being a size container, the Grid's width cannot come from its
content: it takes the width its slot gives, as its `fill-inline` policy says. Slot source order remains the logical, focus, accessibility, and authoring order;
an indent changes presentation only and must not reorder or synthesize slots.

Placement belongs to the owning Grid Layout config. A Grid must not inspect a child Widget type, Form
descriptor, Provider, Controller, field placement, or submitted values to infer it. Conversely, a child
Form must not inject Buttons into the Grid or expose its internal field grid as parent Layout slots.
External Form actions are ordinary Button Widgets in explicit Grid slots and use the normal Controller,
Form-signal, validation, and result lifecycle. A preset that aligns such a Button with a Form's control
column declares matching responsive values on both independent contracts; no Form-specific Layout family,
implicit action row, margin compensation, or ancestry detection is permitted.

A Form Widget's declared `submit` is not such an action. It belongs to the Widget, not to the form inside
it, opens its own row of the same twenty-four tracks, and lines up under the inputs because it takes the
form layout's own control range at each width, including the label column a Form Layout moved -- not
because the Grid arranged it. A form whose labels stand above their controls has no label column, and its
submit starts where its inputs start. The Grid still sees one Widget.

### Masonry columns

A Masonry has columns and no rows: each child keeps its own height and stands directly under the one
before it, so a short child beside a tall one leaves no gap. That is the whole difference from a Grid,
and why a Masonry has no slot placement -- every slot is one column wide and has nowhere else to stand.

It states how many columns it has at each profile (`columns`, 1, 2, 3, 4 or 6, default
`PHI_MASONRY_LAYOUT_DEFAULT_COLUMNS` = 1 / 2 / 3), on the Grid's thresholds and the same way: the Layout
box is the `phi-masonry` container and carries the count for every width, and a column box inside it
picks one by `@container phi-masonry` rules (`styles/layout.css`) into `--phi-masonry-columns`. It had
one `columns` number for every width, or a `minColumnWidth` that silently replaced it -- two fields of
which only one ever worked.

The children are packed by height: each goes under the column that ends highest, in slot order, the
leftmost on a tie (`packPhiMasonryItems`). The server cannot measure, so it sends the browser's
multi-column flow, and once the page can, `PhiMasonryColumns` measures the items, marks the column box
`data-phi-masonry-packed` and places each item absolutely in its column at its top. Nothing moves in the
DOM -- a Widget moved to another parent would mount anew -- and a `ResizeObserver` on the box and on every
item packs again when the width, the count or a child's height changes. The count is read from the box,
where the container queries chose it, so the thresholds live only in the stylesheet. One column is not
packed; the flow is the same thing then.

The flow alone was the whole Masonry first, and it is not one: `column-fill: balance` evens out where
the columns end and leaves a column empty whenever fewer would end lower, so four children of one height
in three columns stood two and two. Ant Design's `Masonry` packs the same way but renders nothing on the
server (it takes its items in an effect), picks its columns by the viewport and takes the gap in pixels;
the packing is a few lines and is ours.

`gap` is the Paddings panel's, across and down. Down, it is each item's bottom padding, and the column
box takes the last one back, so nothing stands under the longest column; the authoring slot is the
element inside the item, so a selected slot outlines the child and not the gap.

`anchor` places a child narrower than its column, on the inline axis only: an item is as tall as its
child, so there is nothing to place on the block axis. The slot is a block box as wide as the column and
hands the anchor down as the placement margins; an `intrinsic` child is `width: fit-content` there, which
leaves the room an auto margin takes. A Masonry declares no default anchor, so a child starts at the
column's start edge unless the author says otherwise.

### Stack slot display

`slotDisplay: "single" | "stacked"` decides whether the Stack is a sequence or a pile, and defaults to
`single` -- one slot stands in the box and the rest wait, which is everything the section below
describes. `stacked` draws every populated slot in that same box, in slot order, so the last one lies on
top; the first one stays in normal flow and owns the Stack's natural size, the rest are taken out of flow
over it. Every layer stays reachable, and the topmost takes the pointer where they overlap.

A pile does not pick a slot, so `defaultActiveSlotKey`, `mountPolicy` and the three transition settings
describe nothing and are neither read nor offered in the Inspector. Everything is mounted. Slot signals
still emit, and the persisted child topology is the same one `single` reads -- switching between the two
is a presentation change and never touches content. Builder edit rendering stays on the slot editor in
both modes: a pile has no way to say which layer a dropped Widget belongs to.

### Stack slot mounting

`PhiStackLayout` declares `mountPolicy` from the shared mount vocabulary in `types/cms-mount-policy.ts`
(also used by Overlays): `remount` (default) mounts the active slot and takes a slot down when it stops
being active, `lazy-keep` mounts a slot when it first becomes active and keeps it, and `eager` mounts every
populated slot with the Stack. A kept inactive slot is `inert` and `aria-hidden`, so it is out of focus,
pointer interaction, and the accessibility tree. `lazy-keep` or `eager` is required for tabbed workflows
whose Controls must retain draft state while another slot is active. The policy changes
only mounting; `activeSlotKey`, runtime slot signals, and persisted child topology remain unchanged.

The presentation option `slotTransition: "none" | "fade-over"` controls visual changes between active
slots and defaults to `none`. `fade-over` places the inert outgoing slot temporarily above the new
active slot and fades only that outgoing surface, for `slotTransitionDurationMs` or by default the Ant
Design `motionDurationSlow` token. The
new slot always remains in normal flow and therefore owns the Stack's natural size. Rapid changes
replace the current outgoing surface instead of queueing transitions; reduced-motion preferences and
Builder edit rendering use an immediate switch.

Stack signaling always uses the concrete runtime scope of the Layout instance. An Area-owned Overlay
Stack therefore emits and listens in Area scope, while a Page-owned Stack uses Page scope.

### Carousel movement

A Carousel moves a window at a time and stops at `0, span, 2 span, ...` and at the last window
(`components/layouts/phi-carousel-pages.ts`); the arrows, the dots and the timer read that one list of
stops, and the Gallery Widget reads it too. What moves it besides the arrows and dots, and what holds it,
is shared with the Gallery in `components/motion`:

- `usePhiSequenceGestures`: a sideways swipe steps (a finger going left pulls the next window in), the
  arrow keys step while the focus is inside the box, and `touch-action: pan-y` leaves vertical scrolling
  to the page.
- `usePhiSequenceAutoplay`: `autoplayMs` moves it on its own, but never under reduced motion, never in
  the Builder, never in a hidden tab, and not while it is pointed at or tabbed into. A step somebody
  took restarts the interval. Because a finger neither hovers nor tabs, an autoplaying sequence draws a
  Pause button (`aria-pressed`), the one stop that outlives the pointer leaving.
- On the track a step is one place's width plus the gap, whatever the number of visible items; with one
  visible item the window shows exactly that item and no edge of a neighbour.
- The box is a `region` with `aria-roledescription="carousel"`; its items are announced only while it
  stands still (`aria-live` off while the timer runs). Arrows are drawn only when there is more than one
  window.

The Gallery Widget's pictures wait for the run to come within a viewport height of the viewport (the Asset's
blur holds the frame), the first window's included, so a Gallery below the fold loads nothing until it is near.
Its `preload` option (boolean, absent is off, the Inspector's "Preload" next to the Image Widget's, same
meaning) is for a Gallery above the fold: nothing is gated then, and the pictures of the first window
(`visibleCount`) are drawn by the server with the optimiser's preload, as the Image Widget's picture is.

The Gallery Widget has a second option the Carousel Layout does not: `thumbnails` (boolean, absent is off, so
an existing Gallery draws as before). It takes effect only while exactly one picture is visible
(`visibleCount` 1) and there is more than one picture; with more pictures in the window it does nothing.
The Inspector always shows the field and its description says so: a Gallery that states no `visibleCount`
shows one picture, and a field condition cannot say "one or not stated". It draws a row of small pictures of all the
pictures under the main one, for both of the Gallery's sources (the Media Folder and a `pictures` record
field). Each thumbnail is a real button labelled with the picture's alt text, and the one of the active
picture is marked (`aria-current`, `aria-pressed`) in Theme colours; pressing one makes that picture the
active one, the same step the dots take. The row wraps inside its own box and never widens the page. With
thumbnails the dots are not drawn; the arrows stay as `controls` says, and autoplay, `loop` and
`transition` work as before, the mark following the active picture. A thumbnail is the same picture
as the main one, through the same image sources and `variantKey`, requested at thumbnail size; no
request of its own is added.

### Three Column sides

A Three Column Layout has a left, a middle and a right slot in one row (`phi-three-column-layout-client.tsx`).
With `balancedSides` (default on) the two sides are as wide as each other, whatever stands in them, so the
middle stays centred; without it each side is as wide as its content and the middle takes the rest.

`sideShare` says what each balanced side takes of the row, in percent: `10`, `15`, `20`, `25`, `30` or `33`, the
middle taking the rest (10 leaves it 80, 15 leaves it 70, 30 leaves it 40, 33 is three equal columns at 33 : 34 : 33). It is
offered and read only while `balancedSides` is on. `25` is the default and is stored as absent -- the
Inspector's "25 %" line writes nothing -- because it is the 1 : 2 : 1 the Layout always had, so a row that
states nothing reads as before. Any other value is a config error, said in the Builder.

The header Three Columns of the Area Presets (the top band of Admin, Editor, Accounting and Builder, the
Builder's main band, and the App's main band from the Site Area Preset) state balanced sides at `33`: what
stands in their middle never needs more than a third. So does the row above the canvas on the Builder's
Pages and Shells pages. Public's main band stays unbalanced, its navigation taking what the brand and the
actions leave. The Site Area Preset's footer bottom row is a Three Column at `20`, its copyright line in the
middle. The Layout's default stays `25`, so every other Three Column reads as before.

The share is a growth ratio, not a width: a side grows by its share and the middle by `100 - 2 * share`
(`resolvePhiThreeColumnFlex`). The gaps come out of the row first and the rest is shared in that ratio,
where three percent widths and two gaps would be wider than the row.

A `leftWidth`, `middleWidth` or `rightWidth` that is set wins: that column keeps its length on every
screen and the others share what is left in their own ratio. Below 768px of render viewport
(`styles/layout.css`) balanced sides give way, share or not, to sides as wide as their content -- an empty
one nothing -- and the middle takes the rest.

## Styling

- Generic component values use Ant Design tokens or their server-safe resolved equivalents.
- Persisted config contains semantic choices and explicit operator overrides, not copied theme values.
- `--phi-*` variables are reserved for Phi-specific structural or technical contracts.
- Presets select config values only; they must not redefine effects, shadows, or theme algorithms.

## Extension rules

A Layout plugin provides one topology under one type key and must use the common Layout contract.
Third-party code may add Layout families, fields, slots, and render policies, but may not reintroduce a
parallel presentation kind or compatibility suffix. Phi-owned modules must use the same registry,
factory, parser, renderer, Inspector, persistence, and signaling paths as third-party modules.
