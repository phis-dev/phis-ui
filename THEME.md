# Theme Contract

This document owns `site.theme`, the Theme blocks a Site follows, and the rules for Theme tokens and CSS.
Shell CSS topology, the Root Background and Chrome Overlay layers, and Region chrome are owned by
[SHELL.md](./SHELL.md). How font files reach the page is owned by
[NEXT_INTEGRATION.md](./NEXT_INTEGRATION.md#fonts). Shipping Theme blocks from a Module is walked through in
[THIRD_PARTY_MODULES.md](./THIRD_PARTY_MODULES.md#5-add-a-theme-preset). Locale availability is not a Theme
concern; it is resolved by `@phis/server` ([phis-server TRANSLATIONS.md, "Locale capability"](https://github.com/phis-dev/phis-server/blob/main/TRANSLATIONS.md#locale-capability)).

## Where the Theme comes from

- `site.theme` (`PhiSiteTheme`, `gateway/site-config.ts`) is part of the Site config `@phis/server` returns
  from `GET /api/v1/site`. It is the Site's stored Theme record, read per request.
- `site.themeRevision` carries `publishedRevisionId` and `workingDraftRevisionId`, the Theme scope pointers.
  They are kept apart from the visual payload.
- A stored record holds only which blocks the Site follows and the values its author changed. Everything
  else is resolved from the blocks on every read (`theme/phi-theme-composition.ts`). The author's values
  always win over the blocks.
- `resolvePhiThemeRuntimePayload(...)` (`theme/phi-theme-runtime.ts`) folds the blocks into one ordinary
  Theme record once, in `PhiRootLayout`. Every consumer below reads that record; nothing downstream knows
  which fields a block supplied, and a resolved value is never written back.

## Theme blocks

A Theme is composed of four parts, each of which a Module can ship (`theme/phi-theme-blocks.ts`):

| Part | Type | Carries |
| --- | --- | --- |
| Palette | `PhiThemePaletteBlock` (= `PhiThemePresetPlugin`) | `palette`: colour seeds and per-mode colours |
| Style | `PhiThemeStyleBlock` | `style.token` (structural Ant Design tokens) and `shape.controls` (always stated) |
| Ground | `PhiThemeGroundBlock` | `root`: Root Background, Chrome Overlay and Chrome Shadow |
| Fonts | `PhiThemeFontsBlock` | `fonts`: the family each font slot names; `body` is always stated |

A **Set** (`PhiThemeSetBlock`) names one block of each part by key and may carry a `logo`
(`PhiSiteThemeBrandLogos`). It composes, it does not contain.

Every block has `key`, positive integer `version`, `title`, and optional `description`. Core ships exactly one
block of each kind plus one Set, all keyed `phis`; they are the floor every selection falls back to. The core
Set's Logo is a placeholder -- a dashed frame reading "your logo" -- because that Set dresses every
installation that has stated nothing, and what stands there must be nobody's mark.

Modules contribute blocks through their Server catalog entry (`types/cms-module-descriptors.ts`):

- `themes: PhiCmsThemePresetDescriptor[]` for palettes -- `themeKey`, `title`, optional `description`,
  `presetVersion`, and `loadPreset()`.
- `themeBlocks: PhiCmsThemeBlockDescriptor[]` for the other four kinds -- `blockKind` is exactly `style`,
  `ground`, `fonts`, or `set`, plus `blockKey`, `title`, optional `description`, `presetVersion`, and
  `loadBlock()`.

Loaders run only for an active Module. Theme selection reads only active Module descriptor bindings; global
registries and registration side effects are invalid.

A page carries only the palette the Site follows, with both modes resolved (`usePhiConfig().presets`). The
whole catalogue is authoring data: the Builder Area offers it, and hands its palettes to the root for a live
Theme draft that follows another one (`components/root/phi-theme-block-catalog-provider.tsx`).

### Selection and resolution

- `theme.blocks` selects `{ set?, palette?, style?, ground?, fonts? }`, each `{ key, version? }`.
- Each part resolves on its own: an explicit part selection wins, then the Set's part, then (palette only)
  `theme.preset`. A part that names nothing or an unavailable block runs on the core block; the selection
  itself is never rewritten, so re-activating the Module restores the look.
- `theme.preset` and `theme.presetVersion` name the palette the runtime payload resolves colour against.
- A resolved composition reports which parts are unavailable, so the Theme workspace can say that a Module
  is gone instead of presenting the core block as a choice.

**A Module's Theme is offered, never taken.** Installing a Module that ships blocks changes nothing a
visitor sees; its blocks join the list the Theme workspace shows, and somebody chooses. This is the one
place where a Module contribution does *not* displace the shipped default, and the difference from a
Public address is worth stating, because the rule there runs the other way ("A landing is an offer", in
[THIRD_PARTY_MODULES.md](./THIRD_PARTY_MODULES.md#addresses-are-granted-not-owned)): an address can be held by
exactly one Module, so somebody has to win and activation decides. A look is one value among many
candidates -- `@phis/example` alone ships thirteen Sets -- so "the Module wins" answers nothing, and
installing a second Module with a Theme would silently repaint a Site that never asked.

Three consequences make the explicit choice the cheaper one:

- **A Theme is a stored record, not a declaration.** It carries the author's own values, it is drafted and
  published like a Page, and it survives its Module: a selection whose block is gone falls back to core and
  comes back when the Module returns. An automatic selection would overwrite a decision that was made.
- **Adoption is one-way.** The moment a Theme resolving to a Module's blocks is saved, those blocks become
  the Site's own and the pictures land in its Media library (see [Adoption on save](#adoption-on-save)).
  A look that was never chosen would become permanent the first time anybody saved anything.
- **Nothing chosen is visible.** The core Set's Logo is the "your logo" placeholder, so a Site that has
  made no choice says so in its own header. That is the prompt; an automatic Theme would remove it.

### Adoption on save

Saving a Theme that resolves to a Module's palette, style (with its Control shape), ground, or fonts copies
that block into the Site's own fields (`theme/phi-theme-adoption.ts`). Parts the author already set are kept;
the block key stays in `blocks` as provenance. A picture a Module ground carries inline is uploaded into the
Site's Media library by the same save, and so are a Module Set's Logo and Signet. Core blocks are followed,
never copied -- the Set included, so the placeholder Logo never becomes a Site's own Asset.

**An adopted colour is not an override.** A palette entry the Site states exactly as the block gives it --
every adopted seed, a picker put back on the Theme's value, `#1677FF` for `#1677ff` -- changes nothing, and
the Theme workspace reads ownership off what changes something (`omitPhiThemePaletteDefaults`,
`theme/phi-theme-palette-defaults.ts`; colours compared by value, `isSamePhiThemeColor`): such an entry offers
no "Reset to Theme" or "Reset override". The save drops these entries before the adoption, which copies a
Module's palette in whole again, so a Site on a core palette stores only what differs. A seed equal to the
block's that releases derived colours the block states outright does change the render and stays.

### Signet

The Signet is the square mark a browser tab, a home screen and a bookmark wear -- the favicon. A Set
carries it as `signet`, a data URL (`PhiThemeSetBlock.signet`); the Site's record may carry its own as
`brand.signet`. `resolvePhiThemeComposition(...).signet` answers which one a Site wears: the record's
(an Asset, or an inline `data:image/` picture) before the Set's, and nothing where neither has one. The core
Set has none, so a Site that follows only core blocks has no Signet and its head says nothing about one.

**A real address comes with saving the Theme.** Only the Site's own Signet is delivered at one. Saving
takes a Module Set's Signet into the Media library and writes `brand.signet` as an Asset, exactly as the
Logo is taken (`materializePhiThemeBrandSignet`, `plugins/runtime-modules/theme/materialize-images.ts`; the
upload is tagged `theme-brand-signet`): that is the moment the Site takes the Signet over. A Signet that is
already an Asset stays; an address on another server is neither fetched nor copied. Before a save, a Site
that merely follows a Set wears the Set's Signet and loses it with the Module, like every followed part.
Core stores the Theme record as it is given and indexes any `assetId` in it, so the delete guard protects
the Signet's Asset; Core resolves a delivery address only for the Logo, so the record carries the plain
`/api/site/media/{id}/content` address written by the save.

**Followed Set: the data URL, no icon in Safari.** The head of a Site that follows a Set and saved nothing
names the Set's data URL as `icons.icon`, as it always did. Chrome and Firefox show it; Safari loads no
favicon from a data URL, and `/favicon.ico` answers 404 because the Site has no Signet of its own yet. Saving
the Theme is the fix.

**The Site's own is delivered at a real address.** `GET /api/site/signet` (`gateway/signet-route.ts`,
answered in the Site like `forms`) reads `theme.brand.signet` of the published record and nothing else -- it
resolves no Set, so it needs no Theme blocks. An inline `data:image/` picture is decoded (only `image/png`,
`image/svg+xml`, `image/x-icon` and `image/webp`, base64, or text for SVG); an Asset is read through the media
door. The picture is answered with its own `Content-Type`. A Site without its own Signet, a data URL that is
not an allowed picture, and an address on another server answer 404 (not a redirect: that would send every
visitor's favicon request to a third party, and nothing writes such a record). SVG is served under a
sandboxing `Content-Security-Policy`.

- The head names `/api/site/signet?v=<identifier>` as `icons.icon` with `type` and, for a PNG, `sizes`;
  `icons.apple` is added for a PNG of at least 180 px (`describePhiSignetHead`, `helpers/phi-signet-head.ts`).
  - An inline picture: the identifier is a ten-character hash of the picture's bytes, read from the data
    URL, so a changed Signet is a new address; at the identified address the response is cached for a
    year (`immutable`).
  - A library Asset, from Core 0.4.1 on: the Core resolves `brand.signet` like the Logo --
    `{ sourceKind: "asset", assetId, url: "/api/site/media/<id>/content?r=<revision>", contentType, width?,
    height? }` -- and `readPhiThemeSiteSignet` takes the revision from that address (only the delivered
    address of this Asset counts), and the type and size beside it. The identifier is a hash of
    `asset:<id>:r<revision>` (`buildPhiSignetAssetIdentity`), so a replaced picture is a new address at
    once, and at the address whose identifier is the current one the response is cached for a year
    (`immutable`), like the data URL. The head states `type` and `sizes` (`<width>x<height>`) from the
    Core's fields, and `icons.apple` for `image/png` of at least 180 px on both sides. Each field is used
    only if present and valid (an `image/*` type without parameters, whole positive sizes).
  - A library Asset without those fields (a record an older Core resolved, or a draft): the identifier is the
    Asset's id, the head states no type or size and no Apple icon, and the response is cached for an hour -- a
    picture replaced in place under the same id reaches the tab within the hour, not at once. The route
    itself reads the Apple path from the bytes, as before.
- `/favicon.ico`, `/apple-touch-icon.png` and `/apple-touch-icon-precomposed.png` are rewritten by the Site
  proxy to the same route (`?as=favicon|apple`) and answer the same picture with an hour of cache (a missing
  Signet: five minutes). The Apple paths answer only for a PNG of at least 180 px and 404 otherwise, so an SVG
  Signet has no Apple icon.
- The head of a Theme under review names the Signet of the draft; the route always delivers the published
  Site's. An identifier that is not the published one is answered with the published picture and the short
  cache, never with a 404.

### Theme workspace selection

The Theme workspace lives at `/builder/phis/ui/theme` (owned by `@phis/ui/modules/theme`). Its Set select
offers the Module Sets plus two Site entries, `site:<siteKey>:published` and `site:<siteKey>:draft`
(`theme/phi-theme-selection.ts`). The initial entry is the draft when a Working Draft pointer exists, else the
published Theme when a Published pointer exists, else the core Set `phis`. Site ownership is read from the
revision pointers only, never inferred by comparing Theme payloads.

The workspace's Light/Dark switch selects the half of the Theme being previewed and authored; it does not
persist a mode.

## `site.theme` field reference

All fields are optional. Absent means "follow the block" or the documented default. Persisted config stays
sparse: readers normalize absent values.

### Mode

- `mode?: "light" | "dark"` -- the half of the Theme a record or draft was authored in. The mode a viewer is
  shown does not come from here: `resolvePhiThemeMode(...)` (`theme/phi-theme-mode.ts`) uses the viewer
  preference (`light | dark | system`, default `system`) and, for `system`, the browser's
  `prefers-color-scheme` carried in the `phis_color_scheme` cookie, falling back to `light`. A live
  `themeMode` or `theme` signal to the Core Runtime Controller overrides the projection for as long as the
  page stays open ([SIGNALS.md](./SIGNALS.md#site-core-runtime-controller)).
- Where that preference lives, and why in two places at once: on the account, as `user_accounts.theme_mode`
  (NULL means `system`, and the endpoint is `PATCH /api/v1/auth/profile/theme`), and mirrored into the
  `phis_theme_mode` cookie, which is what `resolvePhiThemeMode` actually reads. The mirror is not a
  convenience -- the static proxy picks a render, and the bootstrap script decides before the first paint,
  and neither of them can resolve a session. The server writes the cookie on login and on every change, so
  the account is what follows a person between browsers and the cookie is what this request can see.
  `system` is the absence of the cookie rather than a third value in it.
- The account's own answer also travels as `runtime.viewer.preferredThemeMode`, which is the choice and may
  say `system`. `runtime.viewer.themeMode` beside it is the resolution and always names a half. A Settings
  panel reads the first: shown the second, it would tell somebody they chose "Light" when they chose to be
  asked. The pair stands to each other as `preferredLocale` does to `locale.current`.
- The Header switch and the Settings panel are the same setting. The switch states two halves and writes
  the account where there is one (`storePhiThemeModePreferenceOnAccount`); the panel is where the third
  answer lives, because no switch can state "System".

### Blocks

- `blocks?: PhiThemeBlockSelection` -- see [Selection and resolution](#selection-and-resolution).
- `preset?: string`, `presetVersion?: number` -- the palette key and version.

### Colour

- `palette?: PhiThemePalette` (`theme/phi-theme-presets.ts`), the same shape a palette block ships:
  - `seed` -- seeds shared by both modes (`colorPrimary`, `colorInfo`, `colorSuccess`, `colorWarning`,
    `colorError`, `colorLink`).
  - `modes.light` / `modes.dark`, each with
    - `seed` -- the per-mode base seeds `colorTextBase` and `colorBgBase`;
    - `overrides` -- explicit colour tokens that are not seeds, such as `colorLinkHover` or `colorBgLayout`;
    - `customColors` -- the ten Phi custom colours `custom1` through `custom10`;
    - `gradients` -- the three gradient slots `gradient1` through `gradient3`, each a direction and two or
      more colour stops (`theme/phi-theme-gradients.ts`). They are per mode for the reason a mode seed is:
      the run that reads as the brand on a light page can be a hole in a dark one. A slot the palette leaves
      out is derived from the mode's own resolved colours (primary, warning, info), so every Theme offers
      all three without anybody drawing them. A palette block's slots and `theme.palette`'s are merged per
      slot (`phi-theme-presets.ts`). They reach the page as the tokens `gradient1`-`gradient3`
      (with a matching `…Text` colour), which Ant Design writes as `--phi-gradient-1` and so on; a
      Control or a Background reads the property and is in the right mode wherever it stands.

### Style

- `style?: { token?: Record<string, unknown> }` -- mode-free structural Ant Design tokens: radii, control
  heights, spacing, typography sizes.
- `shape?: { controls?: PhiControlShapeCorners }` -- see [Control shape](#control-shape).
- `buttons?: { shadow?: { default?, primary?, danger? } }` -- one step per Button kind, each
  `none | soft | strong` (`theme/phi-button-shadow.ts`). A step becomes the Button component token
  (`defaultShadow`, `primaryShadow`, `dangerShadow`) per mode, because a shadow that reads on a light ground
  disappears on a dark one. A kind left unset keeps Ant Design's tinted line.
- `buttons.primaryGradient?: "gradient1" | "gradient2" | "gradient3" | null` -- the Theme gradient every primary
  Button is filled with (`theme/phi-button-shadow.ts`, resolved in `phi-theme-gradients.ts`). Absent, primary
  Buttons keep their one colour. Hover and press lay a filter over the run instead of swapping it for a
  second picture, because Ant Design transitions every Button property and a swapped picture crossfades
  badly. A single Button can still choose a gradient of its own with the `gradient` variant.
- `shadows?: { soft?: "flat" | "normal" | "pronounced"; strong?: … }` -- how deep a Surface's `soft` and
  `strong` shadow are (`theme/phi-surface-shadow.ts`). Absent is `normal`; only another depth is stored. A
  depth becomes each mode's own CSS, darker in the dark, as the tokens `surfaceShadowSoft` and
  `surfaceShadowStrong` (`--phi-surface-shadow-soft`, `--phi-surface-shadow-strong`). They are not Ant
  Design's `boxShadow` tokens, which its dropdowns and popovers keep drawing with. Brand tab: Style,
  "Surface Shadow".
- `links?: { externalMark?: boolean }` -- whether a link in running text that leads to another site wears a
  small arrow after its words (`theme/phi-link-mark.ts`). Absent is on; only `false` is stored. It rides as
  the token `linkExternalMark` (`--phi-link-external-mark`, the mark's `display`), drawn by
  `a[data-phi-external-mark]::after` in `styles/controls.css`. `PhiLink` sets the attribute where its
  caller passes `markExternal` -- Markdown, Simple Text and a link cell do, a button, a logo or a picture
  link does not -- and the address goes over the web (`http`, `https`, `//`); mail and phone links are
  never marked. Brand tab: Style, "External Links".
- `typography?: { headings?: "body" | "serif" | "display" }` -- the font slot the first three steps of
  the heading scale take, whatever their element (`theme/phi-theme-typography.ts`, `styles/layout.css`). Absent means `body`. A non-body choice sets `--phi-font-heading` on the
  root; a slot without a family falls back to the body font.
- `components?: Record<string, Record<string, unknown>>` -- Ant Design component overrides, merged per
  component over the shared component defaults, never replacing the whole object.

### Ground

- `root?: PhiSiteThemeRoot` (`types/site-theme.ts`):
  - `root.background.light` / `root.background.dark` -- the Root Background per mode, on the canonical
    structured Background contract (`PhiCmsBackgroundWidgetConfig`). A mode without one uses the resolved
    Ant Design `colorBgLayout`.
  - `root.chrome.light` / `root.chrome.dark` -- the Chrome Overlay the Header, Sider, and Footer Regions share.
    Any Surface may show it as its ground with the Background Base `theme`, in the mode of its tone
    ([LAYOUTING.md](./LAYOUTING.md#the-themes-ground)).
  - `root.chrome.shadow.header | sider | footer` -- the Shadow each Chrome family casts at its outer edge
    (`PhiShadow`), independent of mode.
  - `root.inverse.light` / `root.inverse.dark` (`PhiSiteThemeInverseGround`) -- the Inverse Ground: one
    opaque CSS colour per mode, what a Surface toned `inverse` stands on when it is drawn in that mode
    (`dark` is the ground of an inverse box on a light page, `light` the one on a dark page). A mode that
    states none stands on its own container ground, `colorBgContainer` of that mode, derived when the Theme
    resolves (`theme/phi-theme-inverse-ground.ts`); nothing is stored for it, so a Theme that never states
    one paints what an inverse box always painted. The reader is strict
    (`readPhiThemeInverseGround`): a value that is not a record of the two modes, a mode it does not know,
    or a colour that is not a hex or colour-function value without transparency (alpha below one,
    `transparent`, a name, a `var()`) is an error, never a ground quietly dropped. It merges per mode over
    the ground block like the Chrome Overlay.
    It rides as the token `inverseGround` (`--phi-inverse-ground`), written per mode and under every tone
    class like every other token, so inside an inverse box it is the other mode's ground. An inverse box
    paints it where its Background paints nothing (`resolvePhiSurfaceToneGround`), and where its Background
    is the Theme's it replaces the other mode's Chrome colour: the tone rules in `styles/shell.css` set
    `--phi-shell-chrome-color` to it under `.phi-tone-inverse` and drop the pane's filter, while the other
    mode's Chrome picture still lies over it ([LAYOUTING.md](./LAYOUTING.md#the-themes-ground)). A ground of
    its own because the Chrome is the frame's and may be glass: phis.dev's 55 % ink pane gave an inverse
    Footer's light words the light page beneath. Brand tab: Ground, "Inverse Ground" -- a colour per mode
    with no alpha, the reset handing the mode back to the ground block, and no copy to the other mode,
    since the two are grounds of opposite modes.

  What each layer may contain, which Regions paint it, and how a Region overrides it are owned by
  [SHELL.md](./SHELL.md#root-background-and-shell-backdrop-layers). The ground is site-wide; there is no Area
  override.

### Fonts

- `fonts?: { body?, mono?, serif?, accent?, display? }` -- five slots (`PhiSiteFontSlots`). A slot holds a
  family name or a `phis:asset/<id>` reference to a Site-owned font Asset.
- There is no rem setting. One `rem` is `16px` everywhere (`PHI_REM_ROOT_PX` in `theme/phi-css-vars.ts`):
  the document's font size, every length this package converts, and Ant Design's generated structure. A
  Theme that wants everything larger moves `fontSize` and the size tokens.

See [Fonts and typography](#fonts-and-typography).

### Brand

`brand?: PhiSiteThemeBrand`, rendered by the Brand Widget. Site identity lives here and never in an Area
preset.

- `homeLinkTarget?: PhiLinkTarget` -- where the Brand leads: a Page by reference or an external address,
  the same target every link stores ([REFERENCES.md](./REFERENCES.md#stable-internal-targets)). The Page
  target names the public Area, since the Brand leads there wherever it is drawn. It is resolved on the
  Server in the render's one batch of link targets, and the Brand Widget is handed the address. Absent,
  or a Page that no longer resolves, is the Site root in the language being read. The server's reference
  index reads CMS trees and not the Theme record, so this target is not among the affected references a
  path change counts.
- `eyebrow?: string` -- the small line above the Wordmark.
- `logo?: { light?, dark? }` -- one Logo per mode, each one of
  - `{ sourceKind: "asset", assetId: number, url?: string }` (`url` is resolved on read and written by the
    picker alongside the id),
  - `{ sourceKind: "url", sourceUrl: string }` (a Set's inline Logo until a save uploads it),
  - `{ sourceKind: "none" }` (explicitly no Logo, so a Set's Logo does not show through).

  A mode the record leaves unset shows the followed Set's Logo; where that Set is a Module's, the first
  save takes it into the Media library. The core Set's is followed and never copied, like every other
  core block -- its Logo is the "your logo" placeholder, and a Site must not come to own a blank.
- `signet?: { sourceKind: "asset", assetId: number, url?: string, contentType?: string, width?: number, height?: number } | { sourceKind: "url", sourceUrl: string }`
  -- the Site's own [Signet](#signet), one picture for both modes. There is no `none`. Absent means the
  followed Set's. The Theme editor has no field for it: the only way it enters the record is the save
  described under Signet.
- `logoAlt?: string` -- falls back to the Asset's own alt text.
- `logoYOffset?: number` -- pixels the Logo is nudged against the Wordmark, to correct the artwork's own
  whitespace. Applied only where the Logo is drawn. Absent means none.
- `slogan?: { label?, icon? }`, `location?: { label?, icon? }` -- the two frame lines. A line with no
  `label` draws nothing at all, icon included; only the icon has a default (`antd:star`, `antd:location`,
  `PHI_BRAND_LINE_FALLBACK_ICONS`), and an icon in front of an empty line would report something missing
  rather than something not asked for.
- `wordmark?: { fontFamily?, fontWeight?, fontStyle?: "normal" | "italic", letterSpacing?, parts? }` with
  `parts[]` of `{ text, color?: { light?, dark? }, fontWeight? }`. What a part states wins over the
  Wordmark. The colour is per mode, as the Logo is: a colour picked for a dark ground vanishes on a light
  one. The Theme editor sets the colour of the mode it is showing; a mode with none draws the part in the
  colour around it.

- `shareImage?: { assetId: number, alt?: string }` -- the picture a link to the Site shows where neither
  the record a Page is about nor the Page itself names one ([NEXT_INTEGRATION.md](./NEXT_INTEGRATION.md#link-previews)).
  A publicly delivered image of the Site Space, drawn as its 1200 x 630 share variant; anything else shows
  no picture. `alt` falls back to the Asset's own alt text. The Theme editor sets it under Brand › Link
  preview, where the picker offers the Site Space and greys out every Asset that is not public.
- `xAccount?: string` -- the Site's account on X, `@` and up to 15 letters, digits or underscores
  (`@phisys`), stated as `twitter:site` beside every link preview. Empty, or not such a name, states
  nothing; the editor says so under the field.

A placement never restates any of this. The Brand Widget is asked one thing -- `mode`, which of
`lockup` | `logo` | `wordmark` | `slogan` | `location` it draws here -- and reads the rest from the
record. There is no per-instance title, eyebrow, logo toggle or offset; a Brand that differs between two
places in a Site would be two Brands.

The default Public preset places the Widget four times: `slogan` and `location` in the header top,
`lockup` in the header main, `wordmark` in the footer. It writes no text for any of them. A Preset is
followed by every Site that adopts it, so a slogan written there would be in everybody's header, and a
Site that has stated neither line shows neither -- the strip keeps its shape.

What a Site gets without stating anything is therefore one thing and not four: the followed Set's Logo.
A Set points at a palette, a style, a ground and a pair of fonts, and the only value it carries is that
Logo (`theme/phi-theme-blocks.ts`); a Wordmark belongs to the look it was drawn for and a slogan belongs
to the Site, so neither is a Set's to offer. Where nothing is set, the Wordmark falls back to the Site's
name and then to its key, and the lines fall back to nothing.

In the Builder canvas an unwritten line is drawn as itself -- its fallback icon, and a sentence naming
which part of the Theme is empty -- because there a Widget has to be visible to be worked with, and the
slot it occupies offers no `+` of its own.

### Widget defaults

- `widgets.locale?: { mode?: "label-list" | "compact-pill", showText?: boolean }` -- read by the Locale
  Widget; defaults `compact-pill` and `true`.
- `widgets.account?: { variant?: "full" | "compact" | "icon-only", showLabel?: boolean, showChevron?: boolean }`
  -- read by the Account Widget; its own instance config wins.

These are Site-wide presentation defaults only. Widget instance config belongs to CMS nodes, never under
`theme.widgets.*`.

### Shell

`shell?: PhiShellTheme` (`components/shell/shell-types.ts`) -- Shell-level defaults that are not Widget
instance config:

- `contentMax?: number`
- `light` / `dark`: `{ background?, color? }` -- global Shell surface per mode.
- `header`, `sider`, `footer`: each with family-level `light` / `dark` and metrics, and per-Region entries
  `header.top | main | bottom`, `sider.left | right`, `footer.top | main | bottom`. Each entry has
  `light` / `dark` `{ background?, color? }` plus `height`, `width`, `collapsedWidth`, `sticky`, `offsetTop`,
  and `zIndex`. A Page's sticky `header_bottom` with `offsetFrom: "header"` stands under `header_main` at whatever
  `height` and `offsetTop` this record gives it (SHELL.md "`header_bottom` and `header_main`"); no preset repeats it.

A surface value resolves Region-specific, then family-level, then global; the dark Header main and Sider
fall back to `#001529`. Metrics feed the default presets and the Shell bridge variables
(`--phi-shell-*`, `theme/phi-css-vars.ts`). These surfaces do not replace `root.background` or
`root.chrome`. The variable split is owned by [SHELL.md](./SHELL.md#variable-split).

The card a Page band (`header_bottom`, `footer_top`) stands in is not a Theme value: the Area's Shell states
it on `header_main` or `footer_main` (`pageBandFrame`, SHELL.md "The Shell's frame for a Page band"), so
an Area whose Header is a pill frames its Page bands to match, and the Theme's `shell` record keeps the
family-wide surfaces only.

## Resolution into Ant Design

Per mode, `resolvePhiRootTheme(...)` (`components/root/phi-root-theme-resolver.ts`) builds one token set:

1. structural defaults (`buildPhiThemeStructuralTokens`, derived from the Phi scale),
2. colour tokens from the palette block with `theme.palette` merged over it,
3. `theme.style.token`,
4. `fontFamily` / `fontFamilyCode` from the resolved `body` / `mono` slots.

Ant Design's algorithm derives the rest, except the type scale: every size is set from `PHI_FONT_SIZES`
(`theme/phi-tokens.ts`) -- `xs = 9`, `sm = 13`, `base = 16`, `lg = 21`, `xl = 26`, `xxl = 34`,
`display = 55` -- each with a line height of its size plus 8 px. The ladder is phi from the body size 16,
the browser's own: `sm`, `lg`, `xxl` and `display` are the Fibonacci sizes around it, `xl` is 16 x phi, and
`xs` keeps the 9 a counter or a superscript needs. Body text is `base`, 16. The heading scale's steps 1-5
are 34, 26, 21, 16, 13; steps 4 and 5 sit at the body and `sm` sizes and are set apart by weight. A step
is not an element: the page frame draws the page's only `h1` (CMS.md, "The page's heading"), a heading in
the content is `h2`-`h6`, and `PhiTypographyControl` draws its `level` at the step `size` names, by
default the same number (`h6` at 5); a Markdown `#` is an `h2` at step 1. `sm`-`xl` and the headings are Ant Design
tokens and may be overridden in `style.token`; `xs`, `xxl` and `display` have no token and are fixed until v1. Size tokens are numeric values such as `padding = 21`. Components are the shared
component defaults merged per component with `theme.components`, the Button shadow steps, and the Control
shape tokens.

The published Theme has one server projection and one client projection:

- Ant Design's structure is not rendered. The root theme sets `zeroRuntime` (and `hashed: false`), and the
  structure of every component comes from `@phis/ui/antd-static.css`. That specifier names no file of
  this package: `withPhiNextConfig` from `@phis/ui/next/config`, which wraps the Site's `next.config`,
  generates the structure from the Ant Design the Site installed -- once per version, into
  `node_modules/.cache/phis-ui/` -- and points the specifier at it. A Site updates Ant Design within the
  peer range without a release of this package. Generating fails, and with it the Site's build, when
  a style hook Ant Design declares is not reached; `pnpm antd-css:check` and the package build run the
  same generation against this package's own Ant Design. The structure reads every Theme value through
  `var(--phi-...)`, so one file serves every Theme, mode and nested scope. It is imported before this package's sheets, so a rule of ours that ties
  on specificity wins.
- **A build-time patch for Ant Design 6.7, to be removed.** `withPhiNextConfig` also sets a Turbopack rule
  for `antd/es/form/context.js` (`readPhiAntdFormContextPatchRule`, loader
  `@phis/ui/next/antd-form-context-loader`): since 6.7.0 every Button reads the Form's variant through that
  file, which takes `FormProvider` from `@rc-component/form`'s entry -- no `sideEffects`, statics assigned on
  import -- so each page with a Button loaded the whole Form engine and `async-validator` (about 42 kB
  raw). The loader points the import at `@rc-component/form/es/FormContext` instead, for 6.7.x only and only
  where the line reads exactly as 6.7.0 wrote it; anything else is left alone with a warning, and a newer
  Ant Design than 6.7 says at build time that the patch is to be checked and removed (TODOS.md).
- `AntdRegistry` in `PhiRootLayout` extracts what is still rendered during SSR: the `--phi-*` variables
  Server Component markup and plain CSS use, per theme scope.
- `resolvePhiPublishedRootTheme(...)` (`server-only`) emits only Phi-owned structural variables that have no
  Ant Design token.
- `PhiConfigProvider` is the single Client boundary for Ant Design locale and theme configuration. Its
  `usePhiConfig()` value carries `token`, `customColors`, `fonts`, `layout`, `mode`, and `presets`. The Server
  Root passes only serializable data across it; Client theme modules never import server resolvers or
  `server-only` modules, and `pnpm audit:graph` must report no Client-to-server-only reachability.
- The root resolves on the Server, for both modes: `resolvePhiRootThemeState(...)` in `PhiRootLayout` hands
  `PhiRootLiveThemeProvider` the antd theme per mode plus the Shell Chrome Overlay's custom properties, and
  the provider only picks the mode on screen, so the mode switch needs no round trip. The provider fetches
  the resolver with `import()` only when a Theme draft arrives live from the Builder's Theme editor (the
  `theme` signal); until it has resolved, the frame keeps the Theme it has. The resolver, the Shell region
  styles and the Overlay are not on any first load, and `scripts/validate-area-client-reach.mjs` holds the
  root to that (`ROOT_SERVER_RESOLVED_THEME_FILES`).
- The Server resolves a Theme once per process: `resolvePhiRootThemeState(...)` keeps the resolved state by
  the content it was resolved from and hands it out frozen ([gateway/CACHES.md](./gateway/CACHES.md#theme-resolution)).

## The stated vocabulary

The token names are Ant Design's spelling and they are this house's words too. `colorPrimary`,
`paddingSM` and `controlHeight` mean here what they mean there, a Site has them stored under those
names, and the Theme workspace writes them under those names. Nothing is renamed and nothing is
translated. What is owned here is the **list**.

`theme/phi-theme-tokens.ts` states it:

- `PHI_THEME_TOKEN_KEYS` -- every name a render may read or write. `PhiThemeTokens` is cut from Ant
  Design's `GlobalToken` by that list, and it is what `usePhiConfig().token` hands a Client Component.
- `PHI_THEME_OWN_TOKEN_KEYS` -- the names this house adds to Ant Design's set. `paddingXXL` is one:
  `buildPhiThemeStructuralTokens` hands it over with the rest of the scale and the cssVar pass emits a
  variable for every token it is given, so `--phi-padding-xxl` is on the page although `AliasToken` has
  no such field. Ant Design's type does not know the name; its output does. Such a name is read as a
  CSS variable, never through the hook, because it cannot be cut from a type that lacks it.
- `PHI_THEME_PALETTE_SEED_KEYS` and `PHI_THEME_STYLE_SEED_KEYS` -- what a palette may seed and what a
  style token may say beyond the vocabulary (`wireframe`, which is not a value on the page but the
  switch the derivation runs under).

A stored Theme is held to the list. `assertPhiThemeVocabulary` reads `palette.seed`,
`palette.modes.*.seed`, `palette.modes.*.overrides` and `style.token` at the folds where they resolve,
and the palette block and the Site record separately, while they can still be told apart -- after the
merge a wrong key belongs to nobody. It throws and names every offending key with where it stood. This
is the same strictness a stored Widget config is read with: a Theme derived past a name nobody has
hides the mistake, because the page comes up and the one thing an author set is simply not there.

**The bridge** is where Ant Design's own spelling and types appear, and nowhere else:
`theme/phi-theme-tokens.ts` (the one line that derives the value types, which is also the drift check --
a name Ant Design drops stops compiling in the list rather than in the files that read it),
`theme/phi-antd-token-resolver.ts` (the alias derivation out of `antd/es/theme/themes/*`), and
`components/root/phi-config-provider.tsx` (the root adapter). Above the bridge everything reads the
stated names; below it one implementation turns a stored Theme into their values.

So what swapping Ant Design would mean is stated and checkable: **the names are the contract, the
algorithm behind them is not.** A different implementation has to answer the same list -- including the
names Ant Design derives rather than seeds, which is the part that is genuinely Ant Design-shaped today
-- and nothing above the bridge changes.

Two things stay outside the boundary on purpose:

- `theme.components` is Ant Design's component tree (`Layout.*`, `Menu.*`, some hundreds of names) and
  stays an open record. Holding it to a list would take that whole tree in as a contract for the sake of
  the handful of overrides a Site writes.
- The Theme workspace (`plugins/runtime-modules/theme/widgets/brand-controls/client.tsx`) edits these
  tokens rather than reading them -- it walks them by name and writes them back -- so it lives below the
  bridge with Ant Design's own types. That is a decision, not a leak.

`scripts/validate-control-boundaries.mjs` holds both halves. It decides which files may import Ant
Design at all, and it checks which names cross: every `--phi-*` variable written anywhere in the tree is
read back as a token name and must be one the list states. That is the way in that needs no import --
BUILDER.md permits those variables on purpose -- and a typo in one resolves silently to nothing.
Component tokens are the exception and each is named with its reason. A stated name nothing reads or
writes fails the check, and so does a permission nobody uses.

## Page width

How wide a Page may get is the Theme's: the style token `pageMax`, in pixels, published as
`--phi-page-max` and read as `PHI_PAGE.max` (`theme/antd-css-var-contract.ts`). Where a Theme states
nothing it is `PHI_LAYOUT.pageMax`, 1220 (987 + 233). The Style tab edits it under "Page Width".

- **A Page states the reference, never the number.** A preset that frames a wide Page -- a catalogue, a
  Module's overview, the content Region of every built-in page (`buildPhiBasePageContentScaffold`),
  `buildPhiBasePageColumnFrame` with `maxWidth: PHI_PAGE.max` -- writes
  `var(--phi-page-max)` into its `maxSize`, so a Theme that widens its Pages widens every one of them,
  an edited copy included. A number written into a tree stays what it was the day the copy was made.
- **Not below 987.** 987 is where a Region counts as wide (`PHI_CONTAINER_BREAKPOINT_REGION`); a Page
  narrower than that could never be wide, so `assertPhiThemeVocabulary` refuses a smaller value and the
  Style tab offers none.
- **Columns keep their own measures.** Prose stops at `PHI_LAYOUT.readingMax`, a labelled form at
  `contentMax`; those are about what is in the column, not about the Page, and the Theme does not move
  them.

## Page padding

How far a Page's content stands in is the Theme's as well, once for Public and once for the signed-in
Areas (App and the staff Areas): twelve style tokens each, `pagePadding<Top|Right|Bottom|Left><Phone|Tablet|Desktop>`
and `signedInPagePadding<…>`, each a step of the spacing scale (`PHI_SPACE`, or `0`), published as
`--phi-page-padding-<side>-<band>` and `--phi-signed-in-page-padding-<side>-<band>`. Where a Theme states
nothing they are `PHI_LAYOUT.pagePadding` -- `base` on every screen -- and
`PHI_LAYOUT.signedInPagePadding` -- `sm` on a phone, `base` on a tablet and a desktop --, the same on
all four sides. A Site that wants its Public Pages to stand in further states it in its Theme (phisys:
`md` on a tablet and a desktop). The Style tab edits them under "Page Padding", Public or Signed in, one band at a time,
with the Inspector's padding Control.

- **By the screen, not by the room.** The bands are the Shell's device bands on `phi-render-viewport`
  (styles/shell.css): a phone below 768, a tablet below 1200, a desktop from there. The block profiles'
  377 and 610 measure the room a block is offered and would put two phones of one class on opposite
  sides. styles/shell.css ("Page inset") hands the band the screen is in to everything inside the Shell
  as `--phi-page-inset-<side>` and `--phi-signed-in-page-inset-<side>`; `PHI_PAGE.padding.<side>` and
  `PHI_PAGE.signedInPadding.<side>` read them, and outside a Shell the desktop answer.
- **On the content Region, and only there.** `buildPhiBasePageContentScaffold` writes `PHI_PAGE.padding`
  into the four paddings of a Page's content Region in Public and `PHI_PAGE.signedInPadding` in App and
  the staff Areas, so every built-in Page -- the sign-in and contact Pages, the Pages with a wash column,
  the Dashboards, the App's and the staff Areas' Pages -- and every package that builds on the scaffold
  stands in from the screen's edge by the Theme's step. A package Page with a content Region of its own
  states the same reference, on all four sides; `checkPhiPagePresetLayout` refuses anything else, a step
  of the scale included, because a number written into a preset stays what it was whatever the Theme says. The Hero and the Footer top are Regions of their own and keep the full width. The scaffold
  (the Region's root vertical Flex) has no padding; what stands in it with a ground of its own insets its
  content by `base` -- the wash column, a Split Card's cards. A Region config a preset states wins.
- **Refused when it is no step.** `assertPhiThemeVocabulary` refuses a value that is not a step of the
  spacing scale: the column reads it as a length, and a word it cannot resolve would leave the side at no
  padding with nothing to say why.

## Layout gap

The distance between a Layout's children, rows and columns alike, where the Layout states none, is the
Theme's: one style token, `layoutGap`, a step of the spacing scale (`PHI_SPACE`, or `0`), published as
`--phi-layout-gap` and read as `PHI_LAYOUT_GAP`. Where a Theme states nothing it is `PHI_LAYOUT.layoutGap`,
`sm`. The Style tab edits it under "Layout Gap".

- **The defaults read it, the presets leave it out.** The defaults of a Flex, a vertical Flex, a Grid, a
  Masonry, a Three-column row and a Split Card are `PHI_LAYOUT_GAP` (`helpers/cms-layout-defaults.ts`).
  The creation presets and the built-in preset trees state no gap, so a Site's Layouts follow its Theme; a
  number or a step written into a node is the author's and stays. The Overlay action bar keeps its `xs`.
- **"Theme" in the Inspector.** The gap select of a Layout whose default is the Theme's shows a gap the
  node does not state as "Theme"; choosing it clears the node's own.
- **Refused when it is no step**, by `assertPhiThemeVocabulary`, as a Page's inset is.

## Control shape

`theme.shape.controls` is `{ topLeft, topRight, bottomRight, bottomLeft }`, each
`square | subtle | rounded | pill` (`theme/phi-control-shape.ts`). Absent means the style block's shape (core:
`rounded`). Anything other than four known names throws. A record with differing corners is valid but not
drawable yet: resolving it throws.

- `square` removes rounding; `pill` is a full capsule on rectangular Controls and a circle on square
  icon-only Controls. Both apply at every Control size.
- `rounded` is the numeric radius scale unchanged; `subtle` is that scale shifted one step smaller.
- `pill` is derived centrally from the rendered Control height, never persisted as `border-radius: 50%`.
- A Control that grows with its content -- a Textarea, a multiple Select whose tags wrap, a Mentions box --
  keeps the capsule of ONE Control line at every height. Half of a box four rows tall is an arc across its
  side, not a capsule, so `pill` there is half the Control height rounded up rather than the full radius.
  The other three shapes state a number and are unaffected.

## Single-line fields have the Button's height

A single-line field is exactly as high as a Button of its size: the Theme's control height
(`--phi-control-height-sm`, `--phi-control-height`, `--phi-control-height-lg`), whatever the Theme sets it to (the house's own are 21, 34 and 55, `PHI_CONTROL_HEIGHTS`; the small 21 carries the
small text, 13).
Ant Design gives a Button that height outright but a field only the sum of line, padding and border, with
the padding reckoned as (control height - line) / 2 - border and clamped at zero, so a Theme whose small
control height is below its small line got fields taller than the Buttons beside them, and fractions over or
under at the other sizes. `styles/controls.css` ("Single-line fields") states the rule once: the field's
outer height is the control height, its line is the inside (control height minus the border above and
below), the padding is nothing, and the text stands in the middle of that line. It covers Input (also with
prefix, suffix, clear, Search, Password, addons and `Space.Compact`), Input Number, a single Select with
Cascader, TreeSelect and AutoComplete, and Date, Range and Time Picker, in every size and variant. A
field that grows -- TextArea, Mentions, a Select or Picker that takes several values -- keeps the control
height as its minimum. Select reads its box from `--ant-select-*` variables, which the rule sets; the
others have no variable for it, so the rule sets `height` and `line-height`. Do not add a per-Site or
per-Widget height to a field to fit it beside a Button.

The shape reaches the default Control size through Ant Design component tokens and the small and large sizes
through `styles/control-shape.css`, which reads `--phi-control-radius-*` variables built from the live tokens.
Grown Controls take all three sizes from that stylesheet, the default size included: that is the size where
the component token is wrong for them, and no Button -- whose `-circle` and `-round` shapes the other rules
stay clear of -- can grow.
It governs Control bodies and triggers, plus the Menu item: a Sider entry stands one Control line high in a
column of Controls, so its selected ground rounds with them, through `itemBorderRadius` and
`subMenuItemBorderRadius` and never through Menu's own `borderRadius`, which draws a submenu title's arrow
and nothing else. `borderRadiusSM`, `borderRadius`, and `borderRadiusLG` keep
governing surfaces: Layouts, Cards, Trees, Modals, Drawers, and popups, including the popup of a
Select, Picker, or Cascader.

The choice also reaches the surfaces, on the surface scale rather than the Control one
(`resolvePhiSurfaceShapeRadius`): `square` takes no radius, `subtle` `borderRadiusSM`, `rounded`
`borderRadius`, and `pill` `borderRadiusLG`. A capsule around a grid or around a column of content is not a
thing, so `pill` there is the widest step of the scale and not the full radius. The number rides on the root
as `--phi-surface-radius` and, where a component has a token for it, as that token:

- **Table** -- `headerBorderRadius`, which Ant Design's internal `tableRadius` and therefore the container's
  top corners and a footer's bottom come from. The bottom corners are not drawn by Ant Design at all;
  `styles/controls.css` clips them from the variable when a footer or a summary row closes the Table.
- **Collapse** -- its panels, through `collapsePanelBorderRadius`, the token Ant Design derives from
  `borderRadiusLG` and draws a panel's container, first header and last body from. It is what the
  Collapsible Layout renders with.
- **Tree** -- the node grounds through a component-level override of the global `borderRadius`, which is what
  Ant Design's Tree reads and what it declares no token of its own for; the frame of a bordered Tree from the
  variable.
- **The eight boxes drawn from the global `borderRadiusLG`**, each through a component-level override of
  that global: a **Card**'s container, header, cover and actions bar; a **Modal**'s content, which is what an
  Overlay renders as; and the panels a **Dropdown**, a **Select**, a **DatePicker**, a **Cascader**, a
  **Popover** and a collapsed Sider's **Menu** submenu open over the page. An overlay and a dropdown are
  surfaces like any other -- what stays off them is the Control shape, not the scale. A **Drawer** (flush to the viewport
  edge) is not a surface this answers for, and the icon tile a Card draws beside its title is an element
  inside one, so it keeps the numeric scale.
- **Tooltip** -- the same step through its own `borderRadius`, except under `pill`, where it takes half the
  Control height (`resolvePhiTooltipShapeRadius`). The full-radius abbreviation cannot be used here: Ant
  Design computes the Tooltip's minimum width from this number, so 9999 would ask for a tooltip twenty
  thousand pixels wide. Half the Control height is the same capsule, because a Tooltip's minimum height is
  the Control height, and a Tooltip that wraps holds that corner instead of growing an arc.
- **Layout** -- the box of a Layout with a Surface, wherever the author configured no corner. A corner in a
  `custom` border always wins: the step answers silence, it is not a ceiling. Outside the Provider the
  variable is absent and a Layout falls back to no radius. A Layout without a Surface states no corner,
  because there is no box there to round. The step is applied as longhands, so it never stands beside the
  corners a configured border writes. For Phi Controls the shape wins over conflicting component radius
  overrides. The **Split Card** is one card split in two, so its corner is simply its Surface's.
- **Pictures** -- an Image Widget's corners the author left unstated, and every picture in a Markdown text.
  A corner the Image Widget states keeps its value, as a Layout's does; a mask draws its own outline.
- **A Phi Control that draws its own surface** -- the frame of a bordered Tree, and a media tile together with
  the skeleton standing in for it. There is no component token to carry the step to a box PhiS draws itself, so
  it reads the variable, bare. The Config Provider declares it on its element in the server render and mirrors
  it onto the document for portals, and nothing of PhiS renders outside it (`usePhiConfig` throws there), so
  an `--phi-*` fallback beside it would only hide a missing Provider.
Intrinsic geometry stays authoritative: Switch stays a capsule, Checkbox and Radio keep their shapes, joined
groups round only their outer boundary.

`--phi-border-radius` means one thing on a surface and another on a Control, so a Widget that draws its own
box around a Control must not read it. Ant Design ships a component token in CSS variable mode as a local
redefinition of the same variable on the Control element (`.ant-input-css-var`, `.ant-select-css-var`), which
is how the shape reaches the default size at all: on a surface the variable carries the surface radius, on a
Control it carries the Control shape -- under `pill` the full radius. A field rendered `borderless` whose
wrapper supplies the border and the corner therefore takes `--phi-control-radius-grown-*`, with no fallback
beside it. The same holds for every `--phi-control-radius-*` in `styles/control-shape.css`.

Persist the semantic value only. Pixel radii, percentages, Ant Design token names, and per-component overrides
are not part of this field.

## Fonts and typography

- The five slots are `body`, `mono`, `serif`, `accent`, and `display`. The core fonts block names
  `Fira Sans`, `Fira Mono`, and `Lora` for the first three.
- A family name is mapped through the font catalogue (`theme/phi-font-catalogue.ts`) to its CSS variable:
  `--phi-font-source-body`, `--phi-font-source-mono`, `--phi-font-source-serif` for the core families, plus
  the variables Modules declare. A name not in the catalogue reaches the browser as written. A
  `phis:asset/<id>` slot is resolved to `@font-face` rules for the Site-owned Asset
  (`theme/phi-theme-fonts.server.ts`).
- `accent` and `display` have no core family. Widget font keys resolve them to `body` when unset.
- Widget typography keys (`types/site-theme.ts`, `components/widgets/helpers/`):
  - `fontFamily = inherit | system | body | mono | serif | accent | display`, resolved from
    `usePhiConfig().fonts` and the Ant Design token; `system` is the token `fontFamily`.
  - `fontSize = inherit | xs | sm | base | lg | xl | xxl`, resolved to `PHI_FONT_SIZES.xs`, `fontSizeSM`,
    `fontSize`, `fontSizeLG`, `fontSizeXL`, `PHI_FONT_SIZES.xxl`. `display` is not offered there.
- Sizes use Ant Design tokens and `--phi-font-size*` variables; there is no `--phi-font-size-*` or
  `--phi-font-family-*` contract.
- Declaration, preloading, Module font contributions, and Site-owned font files:
  [NEXT_INTEGRATION.md](./NEXT_INTEGRATION.md#fonts).

## Tokens and CSS rules

- `theme.palette` and `theme.style.token`, resolved over the followed blocks, are the only source of Ant Design
  design tokens. `cssVar` output and SSR `--phi-*` variables derive from that source. The px2rem pass over
  the generated structure is a rem bridge, not a token source.
- Client Components read Ant Design semantics from `usePhiConfig().token` (or `theme.useToken()` inside a
  nested Ant Design provider). Plain CSS and Server Components use `var(--phi-...)`. Server Components never
  depend on `ConfigProvider` or client theme hooks.
- **One prefix for both writers.** Ant Design writes its tokens as `--phi-*` (`cssVar.prefix: "phi"` in
  `components/root/phi-root-theme-resolver.ts`, `next/config.mjs` and the nested Theme scope), and so
  does this package for the values Ant Design does not model -- Shell geometry, Builder scaffold geometry,
  effects, font sources, Control shape radii, the Page inset. The house's own tokens therefore carry no
  `phi` of their own (`pageMax`, `gradient1`, `custom1`, ... become `--phi-page-max`, `--phi-gradient-1`,
  `--phi-custom-1`). The hand-set variables are stated by family in
  `scripts/lib/css-variable-families.mjs`: a `--phi-` name outside a family must be a stated token
  (scripts/validate-control-boundaries.mjs), and no variable Ant Design writes may fall inside one
  (scripts/check-antd-static-css.mjs). Class names keep Ant Design's `ant-` prefix; that is a different
  setting. So do the variables a component builds with `genCssVar` (Select's `--ant-select-font-size`,
  `--ant-select-font-height`, Button's `--ant-btn-bg-color`, `--ant-btn-border-color`, `--ant-btn-text-color`
  and their `-hover`/`-active` forms, the variables of Input Number, Date Picker, Pagination, Table, Tooltip, ...):
  only the global and component tokens follow `cssVar.prefix`, and a style that sets or reads such a variable
  names it with `--ant-`, or it names something nothing reads. One component can have both kinds (Button:
  the token `--phi-button-content-font-size-sm`, the variable `--ant-btn-bg-color`). The boundary check
  reads the `genCssVar` names out of the installed Ant Design and refuses their `--phi-` spelling. Do not mirror Ant Design colours, spacing, radii, typography, shadows, control sizes, or
  motion into hand-set variables.
- Custom colours are data in `usePhiConfig().customColors`, and the Theme also writes them per mode as tokens
  of its own (`custom1` ... `custom10`, so `--phi-custom-1` ...), laid over the resolved tokens like
  the gradient slots (`theme/phi-theme-palette.ts`). A config names one by its role, `PHI_COLOR.custom3`, and
  it follows the Theme and the mode; consumers do not reconstruct them from CSS otherwise or substitute
  semantic tokens. The Theme workspace is the only place that supplies an unpublished draft palette
  explicitly.
- The colour picker offers the Theme's custom colours, its primary ladder, its status colours (`colorSuccess`,
  `colorWarning`, `colorError`, `colorInfo`, a group of their own) and its text ladder. In a field that
  styles content -- the Inspector's colour fields, a Background, a Border, a text colour -- a Theme swatch
  stores its role (`var(--phi-color-primary-bg)`, `var(--phi-custom-3)`) rather than its colour, so what
  an author picks from the Theme follows it (`usePhiColorControlPresets`, `storeThemeRoles`). A colour from
  the free picker or a fixed palette stays a value. The Theme workspace stores values: it is where those
  colours are set.
- A component-scoped custom property may bridge a live token into a selector or pseudo-element; it is an
  implementation detail, not a second theme API.
- Use inline styles for geometry and per-instance layout values. Do not hydrate token-derived visual end
  values (`color`, `background`, `border*`, `boxShadow`) through inline styles in Client Components when a
  class or CSS variable expresses them; browsers normalize them and cause hydration mismatches.
- `PHI_*` constants (`theme/phi-tokens.ts`) are seed and default values, not an active runtime theme source.
  Stable Shell dimensions come from `theme.shell`, with `PHI_*` only as defaults.
- Server components may read `runtime.site.theme` only for Site-owned contracts Ant Design does not model,
  such as Shell, Brand, and Contact.
- Prefer Ant Design theme and component tokens and component variants over CSS overrides. Hardcoded colours,
  radii, typography values, or bespoke tuning are added only on explicit operator request.
- `ConfigProvider` carries Ant Design configuration only, never Phi Site or runtime config. Provider-level
  component styles are never hardcoded in the root layout; visual defaults flow through the shared token
  helpers and stay overridable by `site.theme`.
- Feature code persists semantic Phi values (for example `theme.shape.controls`); adapter token names and CSS
  values are resolved centrally and never appear in Module or Widget config.

### Phi scale

The base spacing scale is global across Phi Sites (`PHI_PADDING`, `theme/phi-tokens.ts`):
`xxs = 3`, `xs = 8`, `sm = 13`, `base = 21`, `md = 34`, `lg = 55`, `xl = 89`, `xxl = 144`.
It is one scale for every distance a Phi surface states, inside a frame (`padding`) and between two things
(`gap`) alike: server styles and presets write `PHI_SPACE` (`var(--phi-padding-*)`, exported from
`@phis/ui/theme` with `PHI_COLOR` and `PHI_RADIUS`; `scripts/validate-preset-theme-vocabulary.mjs` refuses
the spelled-out property in a preset), and the spacing
choices in the Inspector offer that one scale. Ant Design's `margin*` family is seeded from the same
sequence because its own components read it; Phi code does not write it.
Site Themes override from that base; they do not replace it with an unrelated spacing system. Theme resolution
has three layers: the root CSS baseline, the default Ant Design theme derived from the Phi scale, and the Site's
`site.theme` values.

### CSS files

- `PhiRootLayout` imports `antd/dist/reset.css` directly and hosts the providers; it does not own Shell
  topology.
- `styles/root.css` holds the base `html` / `body` rules, root-level effect rules, and small utilities.
- `styles/control-shape.css` applies the Control shape to small and large Control sizes.
- `styles/shell.css` and Region chrome: [SHELL.md](./SHELL.md#css-ownership).
- `styles/layout.css`, `layout-authoring-scaffold.css`, `layout-affordances.css`, and `builder-scaffold.css`:
  [LAYOUTING.md](./LAYOUTING.md#styling). Builder scaffold styles are imported only by Builder authoring,
  never by the Root or a Public runtime entry.

## Rules

- `site.theme` holds Site-wide presentation defaults. It is not the page-metadata owner; page title and
  description come from the Page record.
- Widget instance config lives on CMS nodes; Area presets own Region, Layout, and Widget structure.
- A Widget or Layout is a shell around Ant Design: inside one, Ant Design is free, and a Widget may arrange its
  own Controls with `Flex`, `Space`, `Row`, or `Col`. Composing several Widgets belongs to Layouts and their
  slots only, never to an Ant Design layout primitive or hand-written CSS. A Widget never contains another
  Widget.
