# Widgets

The Widget layer: rules every CMS Widget follows, the editor scaffold a Widget renders inside, and the
Controls a Widget composes. How a Module package adds a Widget is
[THIRD_PARTY_MODULES.md](../../THIRD_PARTY_MODULES.md#4-add-a-widget); Widget ownership, render policies,
and loading are [MODULES.md](../../MODULES.md); signal capabilities, routes, and addresses are
[SIGNALS.md](../../SIGNALS.md).

## Where Widgets live

- Every Widget belongs to one Runtime Module and lives in
  `plugins/runtime-modules/<owner>/widgets/<name>/`, with `config.ts` (server-safe definition and
  parser), `plugin.tsx` (Runtime and Preview), `authoring.tsx` (the Builder editor, where the Widget draws
  itself on the canvas -- see "Drawing itself, or the house placeholder" below), and `client.tsx` or
  `server.tsx` where the Widget needs them. The owner's `widgets.ts` and `authoring-widgets.ts` register
  them.
- This folder holds what several Widgets share: `config/` (shared config models such as background,
  geometry, and parser primitives), `client/` and `server/` (shared bodies), `builder/` (shared authoring
  editors), `signals/` (reusable capability sets), `label-sets/` and `label-types/` (see
  [TRANSLATIONS.md](../../TRANSLATIONS.md)), and `built-in/` (runtime paths that are not placeable
  Widgets). Nothing here is registered as a Widget by itself.

## General rules

- **A Public Widget's server half renders once for every anonymous visitor**
  ([STATIC_RENDERING.md](../../STATIC_RENDERING.md)). It must not read `cookies()`, `headers()`, or the
  viewer, nor render a per-visitor value such as a token, nonce, timestamp, or random value; those load
  in the browser.
- A `Phi*Widget` is a complete CMS Widget with identity, config, signals, and registered Runtime,
  Preview, and Authoring projections. Presentation-only editors are `Phi*Control` components.
- **A Widget that collects input places the Form Widget** ([FORMS.md](../../FORMS.md)). Fields,
  validation, the submit, the failure text, and the waiting state are the Form's declared job, and a
  Widget that writes them again by hand has none of those contracts and none of their translations. What
  a Widget legitimately owns is the rest: which record it looks at, the signals it sends and listens to,
  and the surface around the Form. If the field kind it needs does not exist, a field Provider is added in
  `components/forms/` -- or in the owning Module's Provider set -- after the operator has agreed to it,
  and never as a bespoke input inside the Widget ([AGENTS.md](../../AGENTS.md), "Design rules").
- A Widget must not contain another Widget. Composition of several Widgets belongs to Layouts and their
  slots ([LAYOUTING.md](../../LAYOUTING.md)). Inside one Widget, Ant Design primitives the validator does
  not yet name may still be imported directly, and interactive primitives come from the canonical Phi
  Controls. "Free" is what this said before and it was already too generous: the set of uncontrolled
  primitives is a leftover rather than a grant, and it is being closed --
  [TODOS.md](../../TODOS.md), "Wrap the uncontrolled Ant Design primitives in Phi Controls". Reach for a
  Control where one fits, and for a Layout slot rather than a layout primitive.
- Widgets are leaves. They share the renderable-block contract with Layouts (`visibility`, `enabled`,
  `size`, `minSize`, `maxSize`, `zIndex`, `opacity`, `effects`) and never implement their own
  hide/show/collapse receivers; the shared slot child frame (`plugins/runtime/phi-slot-child-frame.tsx`)
  handles those channels. A renderer passes the Widget's full `config` to the frame, which reads only the
  block slice.
- Persisted `size` is renderable geometry (`{ width, height }`). Visual density is the separate
  `controlSize` (`small | medium | large`); Widgets reuse `PHI_CONTROL_PRESENTATION_FIELDS` and
  `parsePhiControlConfig(...)`.
- A Widget declares a `slotSizePolicy` when it needs more than the default `intrinsic`. Renderers read the
  policy; they never branch on a Widget type to decide fill behavior.
- A Widget's look -- ground, edge, depth -- is the block's `surface` ([LAYOUTING.md](../../LAYOUTING.md#surface)),
  drawn by the slot frame. A Widget that has to draw it inside its own box declares `surface: "own"` and
  reads `config.surface` through `resolvePhiSurfaceStyle`; one that has no look of its own declares
  `surface: "none"`. A Widget never adds background, border or shadow fields of its own for the box it
  sits in.
- Interactive Controls consume the resolved `theme.shape.controls` shape ([THEME.md](../../THEME.md#control-shape));
  Widgets never persist raw radii or map shape names themselves.
- Config is persisted sparsely: absent, empty, or default values are omitted, and `parseConfig` restores
  the full shape.
- A Widget loads only the data its purpose needs. It never fetches Site, Theme, or runtime config on its
  own; the server half passes the client only the config and runtime slice it uses, never raw Site or
  Theme JSON.
- In client components, token-derived colors, backgrounds, borders, and shadows go through classes or
  component-scoped CSS variables rather than inline end values, which browsers normalize and which then
  mismatch on hydration. Inline styles are for geometry.

## Definition metadata

- `fields` is the only source of Inspector-editable config. The Builder never branches on a Widget type,
  key, or plugin to render settings; specialized settings use generic field types (`choice` with static
  `options` or an `optionsProvider`, `collection` with `itemKeyField` and `itemFields`, `number` with
  `min`/`max`/`step`/`precision`).
- `editorPlacement` places a field: omitted or `inspector` in Settings, `geometry` in the shared
  Geometry section, `toolbar` in the scaffold toolbar. A toolbar field is not rendered again in the
  Inspector.
- A `collection` the Inspector shows states its `presentation`: `overlay` -- the label and an Edit button,
  the entries edited in a dialog -- or `select` for a list whose length is decided elsewhere. A list is
  never edited in the Inspector column; a collection inside an Overlay entry is edited in place there and
  states none ([BUILDER.md](../../BUILDER.md), "Field rows"; `scripts/validate-inspector-collections.ts`).
- A group of conditions stored under one key (`{ match, conditions }`) is a `condition-group` field with
  `conditionFields` and a `defaultCondition`, never a `match` choice beside a `conditions` collection;
  the Inspector writes it only in a shape `readPhiRuntimeConditionExpression` accepts. `ownAddress: "widget"`
  makes the Inspector write the edited Widget's own address into every `widget` condition (a Table's
  conditions on its own state); the condition fields then carry no address field.
- `category` is one of `PHI_CMS_PLUGIN_CATEGORIES` and only groups Widgets in the Picker. Availability
  comes from ownership: the Widget appears where its owner Module is active.
- `runtimeSignals` declares signal capabilities and `signalSubcontrols` declares dynamic subcontrol
  collections ([SIGNALS.md](../../SIGNALS.md#capabilities-and-routes)). Renderable-block `capabilities`
  declare binary interaction participation only. None of the three is inferred from another.
- `contentBinding` declares the config field that is the Widget's content: `storage` is `text`, `html`,
  `markdown`, or `asset`, with `sourceField` and optional `skipWhenConfigField` or
  `skipWhenConfigFieldValue` (whose `andConfigField` skips only while that field holds something too, as an
  Image's `sourceKind: "url"` does with `sourceUrl`). `phis` keeps that field apart from the tree, bound by the Widget's instance
  id, and drafts and publishes it apart from structure (phis-server `CONTENT.md`). The Builder forwards
  the binding in the write payload with the version it read (`contentVersionId`); `phis` persists
  against it and never branches on a Widget type. On the live Site a bound Widget whose content was
  never published renders nothing, and neither does an `asset` one whose published content says no image
  (`value: null`; the config's Asset is not fallen back to) -- except where it names a field of the page record in the content's
  place (`recordField`, the key of its `record-field` field) on a Page about a record: it shows that
  field there and keeps no content of its own.
- `requiredRuntimeControllers` and `requiredDataProviders` declare dependencies; they never change
  ownership or enable a Module.

## Render paths

- `render()` is live output. `renderPreview()` is a safe live-like preview without side effects
  (no logout, mutation, navigation, or signal emission); it may be server-rendered and use `tr()`.
  `renderEditor()` is the client-safe authoring body in the Builder Canvas. Which path an occurrence uses
  follows the Widget's render policies ([MODULES.md](../../MODULES.md#render-modes-and-diagnostics)).
- `renderPreview()` and `renderEditor()` render from the config and labels they receive. They do not
  import registries or re-resolve plugin metadata or label sets.
- The authoring path never falls back to the server-owned `renderPreview()`. A passive Widget supplies its
  editor body through `createPhiCmsBuilderWidgetPlugin(...)`.
- `renderEditor()` serves the structure-authoring workspaces (`/builder/phis/ui/pages`,
  `/builder/phis/ui/shells`). Builder pages that render live (navigation, theme, revisions, media) use
  the normal Runtime path.

### Drawing itself, or the house placeholder

**A Widget draws itself in the editor only when it can show meaningful content**: sample values (a buy
area with a sample price, a product list with three sample cards, a conversation reader with a made-up
exchange tagged "Sample", in the Module's source-language words, nothing clickable doing anything), or
the shape of its settings (which entries a list will read, which video id was entered and whether it
resolves). Sample words live in the Widget's Label Set like its other words, and the canvas reads them
from the source-language defaults the set is built from (`core/messaging/label-defaults.ts`). Where it
can show neither -- its data is the signed-in viewer's own (orders, subscriptions, the account's
security), or it exists only once a visitor arrives with something (a token, a second-factor step) -- it
leaves `renderEditor` out and declares the Preview policy `visualPlaceholder`.

- Without `renderEditor`, the canvas draws the house placeholder (`PhiWidgetEditorPlaceholder`): the
  Widget's name, its type and its `description`, still. The authoring loader then hands the definition
  itself (`definePhiAuthoringWidgetModuleLoader(DEFINITION, () => Promise.resolve(DEFINITION))`) and the
  Widget has no `authoring.tsx`.
- With `renderPolicies.preview: "visualPlaceholder"`, the Preview draws the house placeholder
  (`renderPhiWidgetPreviewPlaceholder`), and the plugin has no `renderPreview`. A `custom` policy without
  `renderPreview` stays a missing renderer and renders the diagnostic: the placeholder is declared, never
  inferred.
- **No Widget draws its own skeleton, empty card or "nothing to show here" text as a stand-in**, and no
  Widget calls the house placeholder from a `renderEditor` or `renderPreview` of its own. A Skeleton in a
  Widget is a loading state of the live Widget, while its data is on its way, and nothing else.

## Editor scaffold contract

The Builder renders every Widget leaf through one shared editor scaffold. The scaffold owns generic
editor interaction and chrome; a Widget owns its visual and domain content.

- The scaffold has five ordered layers: the renderable-block slot child frame, the live-like Widget
  content, the selection and interaction surface, optional Widget-owned authoring chrome, and shared
  editor tools (Inspector, delete, wiring, effects).
- Widget content is inert in the editor: it receives no pointer, keyboard, focus, form, link, or drag
  interaction, yet stays visually enabled. Inertness is never expressed through `enabled`, `readOnly`, or
  local `disabled` props. Signal emission from the mounted Widget is suppressed centrally.
- The interaction surface owns selection, hover, and the drag handle. It covers the leaf without changing
  its geometry and offers a keyboard selection target. Selection, hover, dragging, and authoring state
  are transient and never persisted.
- Hover, selection, and debug chrome use theme tokens and overlays, outlines, or inset shadows that do not
  change layout. Widget renderers hardcode no scaffold colors. The debug palette is the
  `--phi-debug-layer-*` variables in `styles/layout-authoring-scaffold.css`, enabled by
  `data-phi-debug-scaffold="on"`.
- A builder plugin defaults to `editorInteraction: "inert"`. A plugin with real Canvas authoring declares
  `"authoring"`: a click on an editable target activates that editor, a click elsewhere opens the
  Inspector, and blur, outside click, leaving the scaffold, or Escape commits and exits without also
  reopening the Inspector.
- `renderEditorTools()` adds Widget-owned controls above the interaction surface (for example the Command
  Toolbar's add and remove controls). Its event boundary does not select nodes, open the Inspector, or
  start a drag. Popups opened from scaffold tools register with the scaffold popup lifecycle; the first
  outside click closes them and is consumed.
- `renderEditor()` and `renderEditorTools()` receive `authoring: null` for non-mutating output and a
  Builder-owned authoring context in the editable Canvas. `authoring.updateConfig()` is the only way to
  request a Draft config patch; authoring code never imports the Builder store, builds Controller
  addresses, or persists through runtime signals.
- A Widget hands `authoring.updateConfig()` only the patch of the fields it changed, never the whole parsed
  config. A parsed config has been normalised: a field the reader could not read is already replaced by its
  default there (a stored access policy it could not read would come back as `anyone`), and writing the whole
  value back would persist that replacement over what the Site stored.
- Lazy authoring bodies and their loading skeletons inherit the definition's `slotSizePolicy` and register
  no signal receiver while loading.
- The full interaction cover applies to Widget leaves only. Layout scaffolds keep nested slots and child
  scaffolds reachable.
- A Widget leaf that cannot be drawn -- unknown type, inactive owner Module, no authoring registration, a
  render that threw -- keeps the scaffold with the "not renderable" diagnostic as its content. Its
  interaction surface takes the click without opening the Inspector, and its only tool is delete; see
  "Render modes and diagnostics" in [MODULES.md](../../MODULES.md).

## Controls

Controls live in `components/controls/` and are exported from `@phis/ui/controls`; `@phis/ui/widgets`
exports complete Widgets only.

- A Control owns the direct Ant Design primitive, controlled value props, and presentation. It never owns
  CMS parsing, persisted config, runtime signals, Module discovery, or provider registration.
- A Widget composes a Control with config parsing, state, signal routing, and registration. Where a
  reusable Binding exists (`PhiTableBinding`, `PhiTreeBinding`, the Collection View Binding), the Widget
  delegates provider resolution and request state to it.
- Form field providers and Inspector editors use Controls directly and never mount a Widget with
  signaling disabled.
- What stands in a card's heading (`PhiCardControl`'s `toolbar`) is compact: its buttons are
  `size="small"`, as the conversation's Reply is (owner, 2026-11-26). The heading names the card, and an
  action at the medium size made the bar taller than its title.
- Canonical input Controls include `PhiTextControl`, `PhiNumberControl`, `PhiSliderControl`,
  `PhiRateControl`, `PhiSelectControl`, `PhiMultiSelectControl`, `PhiSegmentedControl`,
  `PhiSwitchControl`, `PhiCheckboxControl`, `PhiCheckboxGroupControl`, `PhiCascaderControl`,
  `PhiButtonControl`, `PhiToolbarControl`, `PhiLengthControl`, and `PhiDimensionControl`. Overlay and
  picker composition uses `PhiPopoverControl`, `PhiPaginationControl`, `PhiTabsControl`,
  `PhiIconPickerControl`, and `PhiMediaPickerControl`.
- Configuration editors are `PhiBackgroundControl`, `PhiBorderControl`, `PhiShadowControl`,
  `PhiPaddingControl`, `PhiGeometryControl`, `PhiViewportVisibilityControl`, and
  `PhiPlacementMatrixControl`. They take controlled values, resolved labels, disabled state, and
  callbacks. Their Builder Inspector counterparts are Builder Module Widgets.
- `PhiFileDropControl` is the file dialog and drop area, and uploads nothing. The Media folder, the form
  field `upload`, the avatar picker and the Slot upload Widget all use it; the first and the last draw the
  same area through `components/media/phi-upload-drop-area.tsx` and send through `usePhiMediaUpload`.
- `PhiAlertControl` is inline feedback and `PhiConfirmControl` local anchored confirmation. Application
  messages and notifications are not Controls: feature code sends them with `usePhiApplicationFeedback`
  ([SIGNALS.md](../../SIGNALS.md#site-core-runtime-controller)).
- A Widget whose own data failed -- a Provider not offered, a renderer that is gone, a read of its
  source that failed -- never raises a `PhiAlertControl` of its own. It returns `PhiWidgetFailure`
  (Client, `shared/widget-failure-client.tsx`) or `PhiWidgetFailureServer` (Server,
  `shared/widget-failure.server.tsx`) with the node's `renderMode`: the cause as an error card in the
  Builder, and on a live page (a revision preview is one) the same card for Staff
  (`shared/widget-failure-audience.tsx`, decided once by the Area's boundary) and nothing for a visitor,
  with a logged warning either way. A binding that does not hold its resource is not checked here: it is
  refused where the config is made ([TABLES.md](../../TABLES.md#checked-where-it-is-made)). Keep a source's read failure apart from an action's refusal -- the bindings expose
  `queryError` beside `error` for this -- so an edit someone made can never make the Widget disappear.
  What a visitor is meant to read (a form's answer, an empty state, a refusal addressed to them) stays
  ordinary content.
- Label and description use `PhiLabeledControl`: label plus description renders the label with an info
  tooltip using `PHI_DESCRIPTION_TOOLTIP_ICON`. Label and description text never becomes a native `title`
  attribute. A Control that renders a label takes its id from `usePhiControlLabel` and points its
  focusable element at it with `aria-labelledby`, so the visible label is also the accessible name; an
  explicit `ariaLabel` takes precedence, on every Control that takes one. A field with no visible label
  beside it -- a filter in a picker's header -- is named by `ariaLabel` alone. The input Controls that
  take it are `PhiTextControl`, `PhiNumberControl`, `PhiSliderControl`, `PhiRateControl`,
  `PhiSelectControl`, `PhiMultiSelectControl`, `PhiTreeSelectControl`, `PhiCountrySelectControl`,
  `PhiCascaderControl`, `PhiTreeCascaderControl`, `PhiDatePickerControl`, `PhiSwitchControl`,
  `PhiColorControl`, `PhiColorFieldControl` (whose `label` names the swatch otherwise) and
  `PhiLengthControl` (whose unit list is named after it). A group is named on the group, not on a field
  inside it:
  `PhiSegmentedControl` on its radio group, `PhiCheckboxGroupControl` and `PhiDimensionControl` on a
  `role="group"` element. A calendar adapter receives the name as `ariaLabel` beside `ariaLabelledBy`.
- The Controls a Form field draws that open a floating layer -- a list, a panel, a tooltip -- take
  `getPopupContainer` (`(triggerNode) => HTMLElement`) and mount the layer there: `PhiSelectControl`,
  `PhiMultiSelectControl`, `PhiTreeSelectControl`, `PhiCascaderControl`, `PhiCountrySelectControl`,
  `PhiAddressControl`, `PhiSliderControl` (its tooltip), `PhiLengthControl`, `PhiDimensionControl`,
  `PhiColorControl`, `PhiColorFieldControl`, `PhiMediaPickerControl`, and the calendar adapter's date
  picker (`PhiCalendarAdapterDatePickerProps`). A Form hands its own to every field
  ([FORMS.md](../../FORMS.md), "Popup container").
- Option-bearing consumers normalize static options to `PhiControlOption` and resolve dynamic options
  with `PhiControlOptionsProviderConfig` and `usePhiControlOptionsProvider`; the Control receives only
  resolved options.
- An option may name the option it stands under with `parentValue` (same type as `value`); one without
  it is top level, and a list in which no option carries it is the flat list it always was. A
  `parentValue` that names no option in the list, or a chain of them that leads back to the option, leaves
  the option at the top level. An Inspector `choice` field with `presentation: "cascader"` shows the
  options as that hierarchy in `PhiCascaderControl`: every level can be chosen, and the field stores the
  chosen option's own `value`, never a path (`builder/clients/inspector-choice-cascader.ts`). The Media
  folder choices Provider (`PHI_MEDIA_LIBRARY_DATA_PROVIDER_KEYS.folderChoices`) answers in this shape --
  each Folder by id, under its own name, with its parent Folder's id as `parentValue` -- and the Gallery's
  Folder setting is such a cascader.
- An option may carry `flags`, bits whose meaning whoever answers for the options names. No Control draws
  them; a Form condition reads them of the option chosen in another field (`optionFlag`,
  [FORMS.md](../../FORMS.md), "Conditions"), so a static list and an Options Provider's answer both keep
  them on the way to the Control.
- `PhiCollectionLayoutControl` and `PhiMediaAssetTileControl` are the one grid/masonry/stack
  presentation and the one media tile; asset surfaces compose them instead of new tile renderers.
- `PhiMenuControl` is the one navigation menu, stacked in a Sider and horizontal in a header bar. A
  horizontal menu marks the reader's entry by `selectionStyle` (`phi-menu-control-vocabulary.ts`):
  `underline` is a bar under it, `pill` a ground in the Theme's Control shape at the control height, and
  `auto` -- the Header Navigation Widget's default, its Inspector field "Current entry" -- the bar in light
  mode and the pill in dark mode. Ant Design's own dark menu fills the whole bar with the primary colour,
  square. The choice is a class and the Menu's variables in `styles/controls.css`, decided by the Menu's
  theme class, so a page rendered for both modes needs no script to mark the entry right.
- A single-line field Control (Input, Input Number, single Select, Date/Time Picker) is exactly as high as a
  Button of its size, the Theme's control height; a TextArea, Mentions or multiple Select grows and keeps it
  as a minimum. The rule is in `styles/controls.css` and [THEME.md](../../THEME.md#single-line-fields-have-the-buttons-height).
- `PhiStepsControl` (where a sequence stands) and `PhiTimelineControl` (what happened, in order) take
  items as data -- strings, Phi icon names, a tone instead of a colour -- never Ant Design's item nodes.
  `PhiFloatButtonControl` takes the Toolbar's items: one is a Float Button, more are its group.

### What the primitive sweep taught

- Every Ant Design primitive sits behind a Phi Control; `scripts/validate-control-boundaries.mjs` names
  them all and allows nothing it does not name. A primitive that joins its children through a React
  context (`Space.Compact`) has to stay a wrapper -- `PhiCompactGroupControl` -- because the
  border-collapsing classes come from that context, not from CSS.
- `Space` and `Flex` differ in two ways no typechecker sees: a horizontal `Space` centres its children
  where `Flex` stretches, and `Space` is `inline-flex` where `Flex` is `flex`, which inside a table cell
  follows the cell's `text-align`. Sites that moved from one to the other state `align` and `display`
  themselves.
- A list is `PhiEntryListControl` -- a name, a line, a state and one action -- never antd `List` or a
  virtualised list: a list of ten thousand rows publishes a Data Provider and gets search, sorting,
  paging and authorization with it. Virtualisation earns its place only where thousands of rows stay
  mounted, and no surface here has made that case yet.

## Control Widgets and signals

Generic control Widgets reuse the capability sets in `signals/control-signal-capabilities.ts`.

- A value change emits `change` with the native value; activation emits `activate` with `none` or a
  command string; `toggle` carries `none`. A switch always emits booleans; labels such as light and dark
  are presentation.
- Focus is `focused/change` (boolean). Submit-like commands are channels with `activate`.
- A select emits one value and a multi-select an array; both listen to `change` on their value channel.
  `valueMode: "stack-slot-index"` adapts a control to drive a Stack Layout.
- `select-box` supports `select` and `autocomplete` presentation; `allowCustom` uses the same controlled
  choice contract. `segmented` is another presentation of the same option model.
- A `select-box` on an Options Provider that searches on the server (`loadMode: "server"`, `search`)
  hands what is typed to the provider, as a Form field and a Table filter do, so a provider answering one
  page of a longer list -- Core's Site members -- is searched by its route. `allowClear` lets the select be
  emptied again: cleared it holds and announces the empty value and shows its placeholder, and without a
  `value` of its own it starts that way rather than on its first option. The select is as wide as its
  slot frame: unsized that is its own width (at least four control heights), and a placement that gives
  it a `size` gets a select that fills it, label included.
- Badge chrome is an optional control capability: config `badgeEnabled`, `badgeText`, `badgeCount`,
  `badgeShowZero`, `badgeOverflowCount`, `badgeColor`; runtime updates arrive on `badge/change` as
  `string` or `number`. On a button that shows only its icon the count sits on the icon's top-right
  corner, slightly outside it; on a button with a label it sits on the button's corner.
- The Command Toolbar (`command-toolbar`) groups command buttons. Each button has a stable `key` that
  becomes its subcontrol address (`cms:<instanceId>:<key>`) and an `emits` list referencing route
  `capabilityId`s; scope, channel, action, and receiver live only in the routes. Buttons may set `label`,
  `tooltip`, `icon`, `display` (`icon | label | icon-label`), `danger`, `disabled`, `hidden`, and `variant` -- one
  of `PHI_BUTTON_VARIANTS` (`config/button-variant.ts`): `normal | primary | dashed | subtle | link |
  gradient | glass`. `gradient` is filled with one of the Theme's gradient slots and `glass` is a frosted
  pane for a button over a picture or a run; a Button Widget names its slot with the `gradient` key
  (`gradient1`-`gradient3`, absent means the first; `PhiButtonWidgetPlacement` in
  `types/core-widget-placements.ts`). A toolbar draws its buttons by primitive type alone, so there a
  `gradient` button stands as the primary one it is underneath and a `glass` one as the plain one
  (`client/shared/phi-command-buttons.ts`). `hidden` starts a button out of sight until its own
  `visibility/change` shows it, so a button a Controller shows only when it applies does not flash first.
  An `action` answers for a button's words and, where the
  button states no `variant`, its look; a stated `variant` wins, so a dialog footer's Save beside
  `variant: "primary"` leads it. `iconColor` colours the icon alone, as the colour field stores it (a
  Theme role such as `var(--phi-color-error)`, or a colour of the Site's); the button keeps its frame and
  words. The toolbar knows no workspace, page, or publish semantics; Controllers attach context. A button listens
  as its subcontrol for `enabled`, `loading`, `visibility`, `badge`, `icon`, `label`, and `tooltip`
  (`change`, `string` for the last two); a received tooltip replaces the one the button was placed with
  until another arrives -- the Builder's Undo names the step it would take back that way.
  Each button may state a badge with the badge fields above; a `badge/change` addressed to it wins.
- The Float Button (`float-button`) has the Command Toolbar's buttons -- the same fields, addresses and
  runtime, shared through `config/command-buttons.ts` and `client/shared/phi-command-buttons.ts` -- and
  stands them in a corner of the viewport instead of a row: `placement`, `offsetBlock`, `offsetInline`,
  `shape`, and for more than one button `groupTrigger`, `groupIcon`, `groupDirection`. It belongs to the
  Page it is placed on and takes no room in its slot; live it is drawn on `document.body`, out of the
  slot's stacking context, and the Builder and previews draw it in place.
- The Timeline (`timeline`) draws `PhiTimelineEntry` items (`@phis/contracts/timeline`): its own
  `entries`, edited in the scaffold's static entries dialog, or a `timeline` Data Provider's answer chosen
  in "Entries Source". An entry's `at` is formatted for the page locale in `timeFormat`
  (`date | datetime | relative`); `time` is shown as written. It listens for `reload` to ask its
  Provider again, and for `bindingParams/change` (`json<timeline-binding-params>`, `{ params }` merged
  over the stored params) to ask it about something else -- the ticket a Supporter opened.
  `placement` is `start` (default; an unknown value reads as `start`), `end` or `alternate`. `alternate`
  takes turns, entries left and right of the line, and the Widget then fills its row (`slotSizePolicy`
  `fill-inline`; the other two are intrinsic). Below 610px of room (its own container, not the viewport) it
  stands on one side with each title above its text, since two sides would halve the width of every entry.
  Static options and static entries share one editor,
  `components/widgets/builder/phi-static-rows-editor.tsx`, configured per kind of row.
- Steps (`steps`) are a choice drawn as a sequence: options are the steps, the value is the step in
  progress. With `valueMode: "stack-slot-index"` they follow a Stack's active slot, and with `navigable`
  a pressed step activates its slot -- a wizard is a Stack with Steps beside it. `navigableSteps: "past"`
  lets only the steps before the one in progress be pressed, for a wizard whose later steps need the
  earlier ones; the steps not reached yet are drawn disabled. A horizontal row puts the titles `beside` the
  markers or `below` them (`titlePlacement`), and cuts a title that does not fit short with an ellipsis
  rather than breaking it inside a word.

### Options Providers

- An Options Provider has one namespaced key, for example
  `@phis/ui/modules/core/options/spacing-scale` or `@phis/ui/modules/asset/options/media-folders`. Its
  descriptor lives in the owner Module definition; its executable Client is composed in the active
  Module's scoped provider context. There is no global registration.
- `optionsProvider` config is a strict object with `providerKey` and optional `scopeKey`, `area`,
  `params`, load mode, and search config.
- A provider returns `{ value, label }` items. An asynchronous provider declares `resolveLoadKey()`
  covering every input that changes its result; equal keys load once across mounted controls. A failed
  load yields an empty result and a warning, never borrowed static options.
- Its context (`PhiControlOptionsProviderContext`) carries `locale` and `timeZone`, the reader's
  language and the Site's time zone from the page's Intl context, for a provider whose labels are
  words, amounts or dates. The hook puts both into every load key, outside `resolveLoadKey` like the
  dependencies, so a live language switch loads again and no provider can forget to.
- `selected` in the same context is what the control holds: one value for a single choice, every value
  of a multiple choice, an empty list while nothing is chosen (`null`, `undefined` and `""` are no
  value). A provider that answers with one page of a longer list -- `loadMode: "server"` with
  `search.enabled` -- loads the names of these values with the page, so a held value that is not on it
  shows its label instead of its raw value. It is not part of the default load key, so a provider that
  answers with everything does not ask again on every choice; one that needs it takes it into
  `resolveLoadKey()` itself.
- The hook keeps the last option it saw for each held value, whatever the provider, and adds it to the
  end of an answer that leaves the value out -- the empty list while a new search loads, the next page
  -- for as long as the value stays held; a value no longer held is forgotten. Where the Select filters
  locally it hides the kept option like any other that does not match; where the provider answered
  the search the kept option stays in the list, marked as chosen, because the Select finds a held
  value's label among its options. Nothing is kept before the control has resolved an option, so the
  Server render and hydration agree.
- The emitted signal `value` is the option value; receivers never rely on labels.

## Content Widgets

Every other Widget's config text is translated by the renderer, by field name
([TRANSLATIONS.md, "Widget config text"](../../TRANSLATIONS.md#widget-config-text)). A content Widget that
translates its own text says `translatesOwnText: true` in its definition and is left out of that pass:
`simple-text`, `description`, `markdown` and `html`. A Widget whose words no field edits -- the Card --
names them in `configTexts`. How it
is translated is the node's flags and nothing else -- there is no `translate` config field:
`PhiCmsFlags.NoTranslate` leaves it as written, `PhiCmsFlags.StoredTranslationsOnly` takes only translations
that exist, the whole text or none of it. The Builder's Inspector offers the choice for exactly these Widgets. A Preset whose text arrives
translated from a label set sets `NoTranslate` on any node, and the pass leaves that node's words alone. For a Widget bound to a Content record `NoTranslate` also shows the
record's source text instead of its localized version.

- `simple-text` keeps `text` as its live property. A CMS instance persists source text in
  `site_content(type=text)`, bound to its instance; a preset node keeps its shipped `config.text` until
  somebody writes content for it.
  `flags & PhiCmsFlags.NoTranslate` renders source text without translation.
- `html` persists canonical markup in `site_content(type=html)` and uses Lexical for authoring. The
  `phis` CMS write endpoint sanitizes HTML before it is stored; client sanitizing is feedback only. Runtime
  and preview receive sanitized markup, and the live HTML Widget accepts no `html/change` signal.
  Translation uses the `html` format. Editor dependencies are MIT-licensed OSS only.
- `icon` renders `PhiIcon` with the `antd:*`, `iconify:*`, and `asset:*` icon strings; size `inherit`
  resolves to `1em`.
- The Image Widget distinguishes original Assets from generated variants. An original uses the
  configured `fit` and `objectPosition`, with the focal rectangle as the position fallback. A generated
  `cover` variant is already the server-owned focal crop and renders proportionally with centered cover;
  it is never stretched or cropped again.
  An Image bound to a record field (`recordField`) with no picture to show draws nothing on a live page; the
  Editor canvas shows a quiet placeholder ("From the record: <field>"), icon-only inside a stated `imageSize`.
- The Breadcrumb Widget (`breadcrumb`) draws, in this order: the Site's name (or `rootLabel`), the Area's key
  (switched off with `showArea: false`), then one item per segment of the request's path
  (`runtime.page.path`, `showPath: false` leaves them out). The segments are the concrete path, decoded,
  not the route's pattern: on a Page about a record at `/shop/p/chair` whose route names a `titleField`, the
  last item reads that record's title, and `chair`, the slug that stands in the address, where there is no
  title (no record, no `titleField`, a record that cannot be read). The Widget reads the field
  `runtime.page.record.titleField` names; the Builder's Preview with a sample record shows the sample's
  title, the Editor canvas the segment. `pathLabel` replaces all the segments by one fixed text
  of its own. A folder segment is a link only when its folder address resolves to a Page; the last one, the
  Page itself, is never a link (`plugins/runtime-modules/core/widgets/breadcrumb/`).
- **`showCurrent`** (default `true`). Off, the Breadcrumb leaves out its last step, the Page or record the Page is
  about -- for both sources: the last path item (`source: "page"`, the title or last segment, or a fixed
  `pathLabel`) or the last step of the Provider's trail. The root and the Area stay, and where nothing else
  follows they are all that is drawn. Only the drawing changes: the `BreadcrumbList` JSON-LD always keeps the
  full trail. A non-boolean value is an error (strict reader).
- **A trail a Module states.** With `source: "provider"` the Breadcrumb draws, after the root and the Area,
  the steps a `record` Provider answers instead of the path segments; the Provider is the binding in
  `trail` (`{ providerKey, params }`, any record Provider, chosen in the Inspector). Its answer is a
  `PhiBreadcrumbTrail` (`@phis/ui/module/records`): a list of `{ label, target }`, `label` finished words in
  the page's language, `target` a link target -- a Page by its reference, with the route's `params` where it
  has any, or an external address, never a path -- or `null` for a step that leads nowhere, as the Page
  itself usually does. The answer is read strictly (`readPhiBreadcrumbTrail`): anything else, a Provider that
  cannot be read, or no binding is the Foundation's failure card for Staff and nothing for a visitor; no
  record (`null`) is the root and the Area alone. The read is the memoised record read; the steps' Page
  targets are resolved in one round trip, and one that does not resolve is text. On a Public Page with an
  absolute base (`site.publicUrl`, else `config/site-runtime.json`) the server render also writes the steps
  as schema.org `BreadcrumbList` JSON-LD -- a `<script type="application/ld+json">` beside the Widget, the
  way the Markdown Widget writes its FAQ (phis-ui has no head channel for structured data) -- each step a
  `ListItem` with its absolute address as `item` where it leads somewhere. `showPath` and `pathLabel` do
  not apply. The Builder's canvas has no record and draws the root and the Area. The shop's category and
  product Pages are the first users (MODULES.md, "A trail a Module states").
- A Widget that shows a picture draws it with `PhiImageControl`, handing it the answer of
  `resolvePhiImagePresentation` -- never `next/image` or an `<img>` of its own. The Control decides how the
  picture arrives: `next/image` for an Asset (and for a URL a Preset marked `trusted`), the Asset's blur
  while an Asset loads, a plain placeholder for every foreign address. The blur is read from the resolved
  Asset, never stored in a node's config. `preview` opens it in `PhiLightboxImageControl`, the one place
  the lightbox lives.
- The Image and the Gallery Widget draw their own Surface (`surface: "own"`) through
  `resolvePhiPictureSurface` (`components/media/picture-surface.ts`): edge, corners, depth and a ground
  behind a transparent or contained picture, the corners the Site's surface step where none is stated. The
  Image puts it on its picture's box, which clips the picture to the corners; the Gallery on the window its
  pictures run in (`PhiSequenceRun`'s `windowStyle`, with the arrows on it), so its depth stands around what
  is seen instead of being cut off with the pictures outside the window, and the dots below stay outside.
  A tone is not drawn on a picture. The Image's former corner fields are the Surface's edge since
  2026-11-18.
- The Card Widget draws its own Surface (`surface: "own"`, default `PHI_SURFACE_CARD`) rather than
  a `PhiCardControl` box. It carries a picture at the top (`PhiImageControl`, any variant; the box takes
  the variant's proportion, and the canvas says when the variant is narrower than the card) and an `icon`
  by name (`iconPlacement` `inline` before the heading or `top`, over the picture on a ground of its own).
  `iconSize` is a fixed step -- `default` (absent), `large`, `xlarge`; the variant's table says what each is
  in pixels, before the heading and at the top. `iconFramed: false` draws the icon without its ground: its
  box is the icon itself, with no colour, shadow or corner, and the `icon` hover effect leaves it alone;
  absent is framed. `iconBackground` has nothing to colour then and the Inspector hides it.
  The heading's tag is `headingLevel` (`h2`, `h3` default, `h4`; never `h1`, the page frame's, CMS.md
  "The page's heading"), its size the `variant` (`default`,
  `compact`, `featured`, which is size and nothing else); a `stat` body draws the label as that heading and
  the figure beneath it. `textAlign` is `start`, `center` or `end`. `linkTarget` makes the whole card the
  link -- one anchor, the heading's, reaching over the box -- and `actionLinkTarget` with `actionLabel` adds
  a button that stands above it, never a link inside a link. The button stands at the card's foot, whatever
  the body, so cards side by side in a Grid row -- one height -- keep their buttons on one line however long
  their words are. `mediaAspectRatio` sets how tall the picture stands (LAYOUTING.md, "A Card's picture
  proportion"). `imageOverlay` is a Background Overlay drawn over the picture (a tint, a gradient fade for
  text, a pattern), edited by the `background-overlay` field type and stored as `PhiBackgroundOverlay`.
  `hoverEffect` (`none`, `lift`, `zoom`) answers
  only on a card that is a link, only under a hovering pointer or keyboard focus, and not for a reader who
  asked for less motion; a further effect is an entry in `PHI_CARD_HOVER_EFFECTS` and a rule in
  `styles/layout.css`. Asset sources persist `assetId` and `variantKey`; only `url` sources persist
  `sourceUrl`, shown plainly with a placeholder.
- A `plan` body is an offer: a price and its period (`price`, `pricePeriod`) and a yearly pair
  (`priceYearly`, `pricePeriodYearly`) over the plan's `features`, a list whose entries carry a state, set
  by `featureList`. An optional `priceReference`, the price `price` is reduced from, stands struck beside it;
  it is never translated and is not drawn beside a yearly price. An optional small line under the price (`priceDescription`, `priceDescriptionYearly`;
  `sm`, secondary colour) carries what belongs to the price: other currencies, `plus VAT`, `billed annually`.
  It is a sentence and is translated; without a value there is no line and no gap, and the yearly line
  falls back to the monthly one. `billingPeriod` (`monthly` default, `yearly`) picks the price shown; a card without a
  yearly price keeps the monthly one. Its button stands at the foot like every card's; the recommended plan is the `highlight`ed card. Prices are never
  translated, periods and features are. The card listens on `price`, `pricePeriod`, `priceYearly`,
  `pricePeriodYearly`, `priceReference` and `billingPeriod`, so a Controller can set a price by the reader's country and a
  Segmented Widget with the values `monthly` and `yearly` switches every plan on the page. The features
  are drawn on the server and handed in as `listContent`, so the list Control is not in the Card's client
  code. Any card may carry a `badge`, a band at its end edge (`PhiRibbonControl`) in `badgeColor` or the
  Theme's primary, set by signal on `badge` as well; it is independent of `highlight`.
- Cards drawn from a Collection's rows (`PhiCardCollectionViewBinding`, COLLECTIONS.md, "Card presentation")
  are this Card: the View's `presentation.card` maps row fields onto its words, link, button, band and
  highlight, and sets every card's `surface`, `hoverEffect`, `badgeStyle`/`badgeGradient` and
  `actionVariant`/`actionGradient` in the words above, so plan cards from a Provider look like placed ones.
  The rules hold there as here: the hover effect only on a card that is a link, the button above the card's
  link and never inside it. A row's `href` and `actionHref` may be addresses or `PhiLinkTarget`s, which the
  binding has the Site resolve for the page (COLLECTIONS.md, "Links in rows"); one that does not resolve is
  no link, and a button leading to the page it is drawn on is not drawn. A row's `subtitle` is a smaller
  line under the title -- data like `eyebrowEnd`, not a slot of the placed Card.
- A list is drawn by `PhiBulletListControl` (`components/controls/phi-bullet-list-control.tsx`) and set
  with one vocabulary (`components/widgets/shared/bullet-list-vocabulary.ts`): the Description's aside
  (`asideItems`, set by `asideList`) and a Markdown text's lists (set by `list`). The Control draws on the
  server, in a preview and in an editor alike -- no hooks, no Ant Design -- as a real `ul`/`ol`. A style
  states a marker per level (`level1` to `level3`: `dot`, `circle`, `dash`, `number`, `icon`, `none`;
  absent, a browser's dot, circle, dash), one `icon` for every level that draws one, a `gap` from the
  spacing scale, `flags` (`PhiBulletListFlag.Dividers`, a line between entries that have no box of their
  own) and `itemSurface`, each entry's box from the Surface vocabulary without a mode. A box around the
  whole list is the Widget's Surface, not the list's. A Widget offers the same fields with
  `buildPhiBulletListFields(key, heading)`; the Inspector edits `itemSurface` with a `surface` field.
  A Markdown `1.` list counts whatever its level says, because its numbers are the text's.
- A Markdown text's fenced code blocks carry a copy button (owner decision 2026-12-16), set by the
  Markdown Widget's `codeCopy` (boolean, default `true`; Inspector label "Copy button on code blocks"). It is
  a `PhiButtonControl` (`markdown-code-copy.tsx`) at the block's top right that writes the block's own text
  to the clipboard, with no newline added, and says "Copied" for two seconds. Its words, "Copy code" and
  "Copied", are the `widget:markdown` Label Set (`components/widgets/label-sets/markdown.ts`), loaded only
  where the text has a code block. The button mounts on the client; the server HTML holds the code alone.
  A text drawn outside the Markdown Widget -- an entry's -- passes no `codeCopy` and has no button. With the
  button, the block stands in one `div` (`position: relative`) that carries the text's spacing: the `pre`
  scrolls sideways and a button inside it would scroll away. Off, the output is the `pre` alone.
- The Description's entries are written flat, each `{ text, level?, values? }`; the Control hangs them as
  the tree they read as, and an entry that skips a level stays with the one it follows. An entry may carry
  a `state` (`PHI_BULLET_LIST_ENTRY_STATES`): `included` draws a tick in the success colour, `excluded` a
  dash with the words quieter, `neutral` (stored as absent) the level's marker. Every Widget edits its
  list with `PhiBulletListEntriesEditor`: Enter opens an entry after the current one, Backspace in an empty
  entry removes it, Tab and Shift+Tab move an entry a level down and up, and where the list has states a
  click on the marker steps them. `values` keep what differs from Site to Site out of
  the sentence: "Site key: %1" is translated once and filled after, its values never pass a translator
  ([TRANSLATIONS.md](../../TRANSLATIONS.md)). A new Description is created with its entries in cards
  (`creationConfig`), a creation value rather than a default, so "None" stays none.
- The Video Widget (`video-embed`, owned by the Video Module) stores `providerKey` and `videoId`, chosen
  from the video providers the Area carries -- the way the Image Widget stores an `assetId` rather than a
  URL. Never a pasted address: a share link carries a playlist, a timestamp, a `si=` and sometimes a
  comment id belonging to whoever copied it, and all of it would be published with the page. A whole link
  typed into the id field is still read; only the id is kept. `params` adds the provider's own playback
  parameters (`start=90`, `h=<hash>`) and cannot touch the ones the provider always sends, so `dnt=1` is
  not configurable away. Until a visitor presses the button, nothing leaves this origin -- not the player
  and not a thumbnail, which is why the poster is an Asset from this Site's Media library and never the
  provider's still. The placeholder names the company that will receive the request and links to their
  privacy notice. Two controls stand there, labelled apart: **Load video** presses once and stores nothing, so
  that answer lasts the view; **Load videos for this visit** stores a plain yes per provider in
  `sessionStorage` ([phi-video-consent-store.ts](../runtime/phi-video-consent-store.ts)) and every
  placeholder for that provider on the page opens with it. Nothing is preselected, neither does more than
  its label says, and the visit-long answer carries its own way back beside the player it opened -- the
  withdrawal it owes. Because the Server cannot read session storage, an already-unlocked player appears one
  render after the placeholder rather than instead of it. A provider whose
  Module is switched off stays in the configuration and renders nothing, and the Builder says which of
  those cases it is. The reasoning is in [design/CONSENT.md](../../design/CONSENT.md), and contributing a
  provider is [THIRD_PARTY_MODULES.md](../../THIRD_PARTY_MODULES.md) §12.
- The Button Widget is a command, a way somewhere, or both. `href` renders a real anchor, which works
  before hydration and on middle click. A wired `navigate` capability sends `{ path }` to the Core Runtime
  Controller instead, for a Button that cannot be an anchor. A Button with `href` and no wiring is a plain
  link.
- Backgrounds use the structured background config edited by `PhiBackgroundControl`. A pattern overlay
  persists a namespaced `patternKey` (`@phis/ui/modules/core/background-patterns/stripes`, `grid`,
  `dots`, `checker`, `crosshatch`) plus provider-owned `values`, and an `overlay.ink` color or gradient.
  In the Inspector the ink of a `color` or `pattern` Overlay is chosen like the Base: a colour/gradient
  switch (the Base's own labels), a single-colour picker or a gradient picker, and for a gradient the same
  direction editor. Switching remembers the last ink of each kind the Control held; with none, a colour
  becomes a fade to `transparent` ("to bottom") and a gradient becomes its first stop. An Overlay with no
  stored ink still means the default ink, and nothing is written until the author changes something. The
  gradient picker carries no direction, so an edit of the stops keeps the ink's `direction`.
  Noise is a separate grain preset (`fine`, `medium`, `coarse`). An unavailable pattern key stays
  persisted and renders nothing. `base={false}` is the counterpart of `overlay={false}`: the Control then
  edits the Overlay alone (no Base, position, motion or Filter, no divider, no preview), which is what the
  Inspector's `background-overlay` field type uses; both `false` render nothing. Image motion (`static`, `fixed`, `parallax`) is described in
  [LAYOUTING.md](../../LAYOUTING.md#background-motion), the Background `filter` (`glass`, `haze`, `blur`)
  in [LAYOUTING.md](../../LAYOUTING.md#background-filter). Darkening or tinting is a `color` Overlay at an
  opacity, never a filter.

## Data Widgets

- Tables: [TABLES.md](../../TABLES.md). Trees: [TREES.md](../../TREES.md). Collections:
  [COLLECTIONS.md](../../COLLECTIONS.md). Forms: [FORMS.md](../../FORMS.md). Each has one generic Widget;
  domain wrappers that only fix a Provider, Form id, labels, or routes are forbidden.
- `PhiMediaPickerControl` is the controlled media selection surface; `PhiMediaPickerWidget` adds CMS
  identity, config, Provider binding, and signals. Forms, Inspector sections, and toolbars use the
  Control. A surface that opens the picker without a Media Widget of its own -- the Builder's tool buttons
  and mask picker, the Inspector's image and background fields, the Theme's Logo and Background controls --
  reads the picker's words with `usePhiMediaPickerLabels()` (`components/media/phi-media-picker-labels.tsx`).
  The server half that renders the surface loads `getPhiMediaWidgetLabels` and wraps the client subtree in
  `PhiMediaPickerLabelsProvider`; outside one the words are the English defaults. The Media Label Sets are
  split by owner: `widget:media` (Foundation: picker, Spaces, grid, toolbar and its flag words), `widget:upload`
  (Core: every upload surface's texts) and the Asset Module's own set for the Inspector and the metadata
  editor (`plugins/runtime-modules/asset/labels.ts`). Which Widget, field or route picks, uploads or
  targets a Folder, what each gives back and what is still missing is the map in
  [THIRD_PARTY_MODULES.md](../../THIRD_PARTY_MODULES.md#media-what-the-asset-module-already-does).
- **Upload in the picker.** `PhiMediaPickerControl` draws an Upload button beside Reload where it is given
  `uploadPanel` (and `uploadNotice`); the button shows the panel above the tiles, and the panel is the
  Media library's own upload surface, `PhiAreaUploadBinding` with one file (`multiple: false`,
  `showFinished: false`, the host's `acceptance`, `siteSpaceOnly`) -- one upload interface in the house,
  not a button and a progress of the picker's own. `uploadPanel` is a render function handed `choose`,
  which picks the Asset that arrived as a tile would be picked and closes the picker; the panel is drawn
  only while the picker is open, so closing it stops what is on its way. The surface stays with the host:
  `usePhiMediaPickerBinding` takes an `upload` (`PhiMediaPickerUploadBinding`: `renderPanel(target)` and
  `notice`), hands `renderPanel` the Folder in view and whether to go into the start Folder's whole path
  (`PhiMediaPickerUploadTarget`: `folderId`, `intoStartFolder`, `onUploaded`), offers it on the Site Space
  only, reads the list again after an upload and follows it into its Folder; `openOnFolder` names the
  Folder it opens on (read only). The `media-asset` field is the host today (FORMS.md); the
  `media-picker` Widget, the authoring pickers and the Media renderer's "Choose from Media library" bring
  none -- the Media renderer's own upload panel is that Collection's upload.
- **Media sources in the picker.** `usePhiMediaPickerBinding` owns the state, so every host gets a source
  switch without being touched, and `PhiMediaPickerControl` only draws it: `sources`, `sourceValue` and
  `onSourceChange` in the style of `spaces`, `spaceValue` and `onSpaceChange`, and the source's items,
  "Load more" and the import's busy and refusal states as props. The Control fetches nothing. The sources
  come from `usePhiMediaSources` (`components/media/phi-media-sources.tsx`): Modules' (`mediaSources`) and
  Add-ons' (`GET /api/site/media/sources`, asked once per page and only when a picker first opens). The
  switch appears only on the Site Space, because an import always goes there. What is chosen is imported
  into the library and then chosen like any Asset of it; the thumbnails are plain `<img>` elements loaded
  by the reader's browser, never `next/image` (`PhiMediaSourceItemTileControl`). See
  [THIRD_PARTY_MODULES.md](../../THIRD_PARTY_MODULES.md#offering-a-media-source).
- Remote reads and caching follow [gateway/CACHES.md](../../gateway/CACHES.md).
