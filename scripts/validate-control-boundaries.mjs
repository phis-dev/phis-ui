import { PHI_HAND_SET_CSS_VARIABLE_FAMILIES } from "./lib/css-variable-families.mjs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

import { repositoryRoot } from "./lib/repo-root.mjs";
import { listSourceFiles } from "./lib/source-files.mjs";
import { readSource } from "./lib/text.mjs";

const scriptExtensions = [".js", ".jsx", ".ts", ".tsx", ".cjs", ".cjsx", ".cts", ".ctsx", ".mjs", ".mjsx", ".mts", ".mtsx"];
const repositoryListing = {
  includeDeclarations: true,
  relativeTo: repositoryRoot,
  skipDirectories: ["node_modules", ".next", "dist", ".git", "scripts"],
};
const listTypeScriptSources = (relativeDirectory) =>
  listSourceFiles(relativeDirectory, { ...repositoryListing, extensions: scriptExtensions, skipDirectories: [] });
const listRepositorySources = () =>
  listSourceFiles(".", { ...repositoryListing, extensions: scriptExtensions, excludePattern: /\.test\.[cm]?[jt]sx?$/u });
const listStyledSources = () =>
  listSourceFiles(".", { ...repositoryListing, extensions: [...scriptExtensions, ".css"] });

const inputPrimitives = new Set([
  "AutoComplete",
  "Button",
  "Cascader",
  "Checkbox",
  "Input",
  "InputNumber",
  "Segmented",
  "Select",
  "Slider",
  "Switch",
]);

const widgetControlRequirements = new Map([
  ["plugins/runtime-modules/core/widgets/input/client.tsx", "PhiTextControl"],
  ["plugins/runtime-modules/core/widgets/number-input/client.tsx", "PhiNumberControl"],
  ["plugins/runtime-modules/core/widgets/otp/client.tsx", "PhiOtpControl"],
  ["plugins/runtime-modules/core/widgets/slider/client.tsx", "PhiSliderControl"],
  ["plugins/runtime-modules/core/widgets/select-box/client.tsx", "PhiSelectControl"],
  ["plugins/runtime-modules/core/widgets/multi-select/client.tsx", "PhiMultiSelectControl"],
  ["plugins/runtime-modules/core/widgets/segmented/client.tsx", "PhiSegmentedControl"],
  ["plugins/runtime-modules/core/widgets/switch/client.tsx", "PhiSwitchControl"],
  ["plugins/runtime-modules/core/widgets/checkbox/client.tsx", "PhiCheckboxControl"],
  ["plugins/runtime-modules/core/widgets/checkbox-group/client.tsx", "PhiCheckboxGroupControl"],
  ["plugins/runtime-modules/core/widgets/cascader/client.tsx", "PhiCascaderControl"],
  ["plugins/runtime-modules/core/widgets/button/client.tsx", "PhiButtonControl"],
  ["plugins/runtime-modules/core/widgets/command-toolbar/client.tsx", "PhiToolbarControl"],
  ["plugins/runtime-modules/core/widgets/float-button/client.tsx", "PhiFloatButtonControl"],
  ["plugins/runtime-modules/core/widgets/steps/client.tsx", "PhiStepsControl"],
  ["plugins/runtime-modules/core/widgets/timeline/client.tsx", "PhiTimelineControl"],
  ["plugins/runtime-modules/core/widgets/dimension/client.tsx", "PhiDimensionControl"],
  ["plugins/runtime-modules/core/widgets/length/client.tsx", "PhiLengthControl"],
]);

const directControlConsumers = [
  "components/forms/shared-form-provider-registry.tsx",
  "components/controls/phi-form-control.tsx",
  "components/forms/form-descriptor-runtime-client.tsx",
  "plugins/runtime-modules/builder/clients/inspector-config-field.tsx",
  "plugins/runtime-modules/builder/clients/inspector-signal-section.tsx",
  "plugins/runtime-modules/builder/clients/layout-inspector.tsx",
  "components/widgets/client/html-editor-image-node.tsx",
];

const feedbackPrimitiveOwners = new Map([
  ["Alert", "components/controls/phi-alert-control.tsx"],
  ["Popconfirm", "components/controls/phi-confirm-control.tsx"],
]);

const overlayPrimitiveOwners = new Map([
  ["Modal", "components/controls/phi-modal-control-adapter.tsx"],
  ["Drawer", "components/controls/phi-drawer-control-adapter.tsx"],
]);

/*
 * Who may mount an Overlay shell, and why the list is this short.
 *
 * Both shells zero their container, header, body and footer by contract, because the Overlay container
 * path fills those zones with Layout nodes that bring their own padding (OVERLAYS.md, "Padding
 * ownership"). A Dialog assembled in code has no Layout nodes -- so reaching for a shell directly means
 * reinventing its inside, and the three callers that did disagreed about every number in it.
 *
 * `PhiDialogControl` is that inside, and it is the only other door. This is not an antd rule, which is
 * why it does not live in `antdImportAllowance`: the primitive is already owned one layer down. It is the
 * house's own layering, and a list of names is the only thing that can hold it -- the mistake looks
 * exactly like correct code at the import line.
 */
const overlayShellConsumers = new Map([
  ["PhiModalControl", new Set([
    "components/controls/phi-dialog-control.tsx",
    "components/overlays/phi-overlay-container-client.tsx",
  ])],
  ["PhiDrawerControl", new Set([
    "components/controls/phi-dialog-control.tsx",
    "components/overlays/phi-overlay-container-client.tsx",
  ])],
]);

/*
 * The Input stack lives in one adapter that PhiTextControl and PhiOtpControl load lazily: a file that imported
 * Input itself put a copy of the stack in its own chunk group, beside the one every text field loads.
 */
const exclusiveInputPrimitiveOwners = new Map([
  ["Slider", "components/controls/phi-slider-control.tsx"],
  ["Input", "components/controls/phi-text-control-adapter.tsx"],
]);

/*
 * Menu and Dropdown live in one adapter that both their Controls load lazily: the Dropdown's menu is the
 * Menu, and one `import()` keeps the shared stack in one chunk group instead of a copy per Widget.
 */
const navigationPrimitiveOwners = new Map([
  ["Menu", "components/controls/phi-menu-control-adapter.tsx"],
  ["Tabs", "components/controls/phi-tabs-control.tsx"],
  ["Dropdown", "components/controls/phi-menu-control-adapter.tsx"],
  ["Steps", "components/controls/phi-steps-control.tsx"],
]);

/** The Menu item interface is part of the Menu primitive: only its Control may describe items in it. */
const menuInterfaceOwner = "components/controls/phi-menu-control.tsx";

/*
 * The one file that may draw a toast. It used to be the Core application adapter itself; the adapter
 * now only queues what was asked for, and this host -- fetched the first time a Site announces
 * anything -- is what mounts Ant Design's `App` and plays the queue.
 */
const applicationFeedbackHostPath = "components/runtime/application-feedback-host.tsx";

/*
 * Every Ant Design primitive a Phi Control encapsulates, and the Control a consumer uses instead.
 *
 * AGENTS.md states the rule: when a Phi Control exists for a function, nobody imports the matching
 * primitive directly, and a capability the Control lacks is a Core extension, not an escape hatch. The
 * checks above predate it and name files -- fourteen Widgets, seven consumers, a walk over `components/`
 * for a handful of primitives -- so everything outside those names passed, every Module under `plugins/`
 * included. This is the rule itself, over the whole tree.
 *
 * **This map no longer decides anything; `antdImportAllowance` below does.** What is left here is the
 * advice: when a file imports a primitive it may not, this says which Control to use instead, so the
 * failure names the way out rather than only the way in. Reaching the whole tree took every route -- a
 * Control where there was something to decide, a plain pass-through where there was not, an owner entry
 * where the Widget around the primitive already was the contract, an adapter file for a Layout that owns
 * its own, and a deletion for the footer Widget, which took `Row`, `Col` and `Layout` with it.
 *
 * Those three are why the denylist had to go. They are imported nowhere, and this map could never have
 * protected them: it demands a Control that exports the named symbol, and a three-column grid is a
 * Layout. A list of what may not be imported is silent about everything nobody has thought of yet.
 */
const controlledPrimitives = new Map([
  ["Alert", "PhiAlertControl"],
  ["Anchor", "PhiAnchorNavControl"],
  ["AutoComplete", "PhiSelectControl"],
  ["Avatar", "PhiAvatarControl"],
  ["Breadcrumb", "PhiBreadcrumbControl"],
  ["Button", "PhiButtonControl"],
  ["Calendar", "PhiCalendarControl"],
  ["Card", "PhiCardControl"],
  ["Cascader", "PhiCascaderControl"],
  ["Checkbox", "PhiCheckboxControl"],
  // The general one; `PhiAccordionControl` is the narrow case drawn through it, one section open at a time.
  ["Collapse", "PhiCollapseControl"],
  ["ColorPicker", "PhiColorControl"],
  ["DatePicker", "PhiDatePickerControl"],
  ["Descriptions", "PhiDescriptionListControl"],
  ["Divider", "PhiDividerControl"],
  ["Drawer", "PhiDrawerControl"],
  ["Dropdown", "PhiDropdownControl"],
  ["Empty", "PhiEmptyControl"],
  ["FloatButton", "PhiFloatButtonControl"],
  ["Flex", "PhiFlexControl"],
  ["Form", "PhiFormControl"],
  ["Image", "PhiLightboxImageControl"],
  ["Input", "PhiTextControl"],
  ["InputNumber", "PhiNumberControl"],
  /*
   * `List` is deprecated in Ant Design and `Listy` is deliberately not adopted in its place. `Listy` is
   * virtualisation and grouping, which is what a list of ten thousand rows needs -- and nothing here has
   * one, because Provider-backed data pages by contract and every client-held list is bounded by the
   * thing it describes. Both names point at `PhiEntryListControl` so that reaching for either is a
   * conversation rather than an import.
   */
  ["List", "PhiEntryListControl"],
  ["Listy", "PhiEntryListControl"],
  ["Menu", "PhiMenuControl"],
  ["Modal", "PhiModalControl"],
  ["Pagination", "PhiPaginationControl"],
  ["Popconfirm", "PhiConfirmControl"],
  ["Progress", "PhiProgressControl"],
  ["Popover", "PhiPopoverControl"],
  ["QRCode", "PhiQrCodeControl"],
  ["Radio", "PhiRadioGroupControl"],
  ["Rate", "PhiRateControl"],
  ["Result", "PhiResultControl"],
  ["Segmented", "PhiSegmentedControl"],
  ["Select", "PhiSelectControl"],
  ["Slider", "PhiSliderControl"],
  /*
   * `Space` is the whole component, `Space.Compact` included: the member is reached through the import,
   * so naming the import is what closes both. Plain `Space` is gone from the tree -- a gap does the same
   * spacing without an element around every child -- and `Space.Compact` is `PhiCompactGroupControl`.
   */
  ["Space", "PhiCompactGroupControl"],
  ["Skeleton", "PhiSkeletonControl"],
  ["Spin", "PhiSpinControl"],
  ["Statistic", "PhiStatisticControl"],
  ["Steps", "PhiStepsControl"],
  ["Switch", "PhiSwitchControl"],
  ["Table", "PhiTableControl"],
  ["Tabs", "PhiTabsControl"],
  ["Tag", "PhiTagControl"],
  ["Timeline", "PhiTimelineControl"],
  ["Tooltip", "PhiNameControl"],
  ["Tree", "PhiTreeControl"],
  ["Typography", "PhiTypographyControl"],
  ["Upload", "PhiFileDropControl"],
]);

/** Where the Controls live, and therefore where their primitives may be imported. */
const controlDirectory = "components/controls/";

/*
 * Implementations a Control plugs in rather than consumers of one. `PhiCalendarControl` and
 * `PhiDatePickerControl` render through the active calendar adapter, so the adapter is where the
 * primitive belongs -- one layer below the Control, not beside it. Named, so an addition is a decision.
 */
const primitiveAdapterOwners = new Map([
  ["components/calendar/gregory-calendar-adapter-client.tsx", new Set(["Calendar", "DatePicker"])],
]);

/*
 * Primitives that belong to exactly one file, with no Control standing in for them.
 *
 * The third answer to "how is a primitive closed", beside a Control and a deletion: naming where it
 * lives. Swapping Ant Design out means visiting these files, and they are named here instead of being
 * found by grep. Checked both ways: nobody else may import one, and an owner that stops importing it
 * fails too, so a stale entry cannot sit here looking like a decision.
 *
 * It used to hold Anchor, Breadcrumb, Image and Result as well, on the argument that a Control with one
 * caller adds nothing. The rule won over the argument (03.10.2026): every primitive a Widget draws now
 * goes through a Control, so a Widget never speaks Ant Design and the swap is a change in this folder
 * alone. What is left is the one primitive that belongs to an adapter rather than to a Widget.
 */
const soleOwnerPrimitives = new Map([
  /*
   * `Badge` is the odd one: its other site is `phi-button-control.tsx`, where the badge is part of the
   * button's own contract. That file is under `components/controls/` and exempt by directory, so the
   * one entry here is the calendar adapter -- which is also in `primitiveAdapterOwners`, because the
   * badge it draws belongs to the Calendar primitive it owns.
   */
  ["Badge", "components/calendar/gregory-calendar-adapter-client.tsx"],
]);

/*
 * Every Ant Design import this repository makes outside `components/controls/`, and why.
 *
 * **This is the allowlist, and it is the whole rule.** Everything above it says what may not be
 * imported; this says what may, so a primitive nobody thought about is refused rather than permitted.
 * That reversal is the point: `Row`, `Col` and `Layout` left the tree with the footer Widget and the
 * denylist still could not protect them, because it demands a Control exporting the named symbol and a
 * three-column grid is a Layout. Under an allowlist they are simply absent, which is the same as closed.
 *
 * It covers **type imports and deep paths too**, which the denylist never did. A type costs a library
 * swap exactly what a value costs -- `CollapseProps["items"]` is the `Collapse` contract whatever the
 * keyword in front of it -- and a rule that reads only `import {` moves the workaround to
 * `import type {`. The deep-path reader used to match one path segment, so `antd/es/select` was seen and
 * `antd/es/theme/util/alias` was not: four value imports into Ant Design's internal theme machinery,
 * the deepest coupling in the tree, invisible to every check for as long as they have been there.
 *
 * Checked both ways. A file importing what no entry permits fails, and an entry naming an import its
 * file no longer makes fails too, so this cannot drift into a list of old permissions nobody reads.
 * `soleOwnerPrimitives` and `primitiveAdapterOwners` grant what they name on top of this, so ownership
 * is written down once rather than twice.
 */
const antdImportAllowance = new Map([
  ["components/calendar/gregory-calendar-adapter-client.tsx", {
    types: ["CalendarProps"],
    reason: "The calendar adapter owns Calendar and DatePicker; the prop type comes with them.",
  }],
  ["components/root/phi-config-provider.tsx", {
    values: ["ConfigProvider", "theme"],
    types: ["ConfigProviderProps", "ThemeConfig"],
    reason: "The root adapter. Everything Ant Design is configured with enters here and nowhere else.",
  }],
  ["components/root/phi-root-live-theme-provider.tsx", {
    types: ["ConfigProviderProps"],
    reason: "Hands the root adapter a theme at runtime, in the shape the root adapter takes.",
  }],
  ["components/runtime/application-feedback-host.tsx", {
    values: ["App"],
    reason: "The one file that reaches App at all, and it is fetched only once a Site announces"
      + " something. Everything else emits Core feedback, and a confirmation with nothing to anchor to"
      + " is a PhiDialogControl rather than an imperative modal.",
  }],
  ["theme/phi-theme-tokens.ts", {
    paths: ["antd/es/theme/interface"],
    reason: "The stated token vocabulary. The one line that derives its value types is the bridge, "
      + "and the drift check with it.",
  }],
  ["theme/phi-antd-token-resolver.ts", {
    paths: [
      "antd/es/theme/interface",
      "antd/es/theme/themes/dark",
      "antd/es/theme/themes/dark/colors",
      "antd/es/theme/themes/default",
      "antd/es/theme/themes/seed",
      "antd/es/theme/util/alias",
    ],
    reason:
      "Resolves the full token set without a React render, which needs the algorithms and the alias "
      + "formatter. `themes/seed` and `util/alias` are not public exports -- the deepest coupling in the "
      + "tree, and the reason the deep-path reader now matches more than one segment. `themes/dark/colors` "
      + "is the dark algorithm's own palette, read to give a link's and an info colour's hover the dark "
      + "palette's lighter step as the primary hover has it, rather than a second palette rule of ours.",
  }],
  ["helpers/antd-locale.ts", {
    paths: ["antd/es/locale"],
    reason: "Maps a Phi locale onto the primitive locale bundle the root adapter takes.",
  }],
]);

/** What a file may import: its own entry, plus whatever it is named the owner or adapter of. */
function readAllowance(relativePath) {
  const entry = antdImportAllowance.get(relativePath);
  const values = new Set(entry?.values ?? []);
  const types = new Set(entry?.types ?? []);
  const paths = new Set(entry?.paths ?? []);
  for (const [primitive, owner] of soleOwnerPrimitives) {
    if (owner === relativePath) values.add(primitive);
  }
  for (const primitive of primitiveAdapterOwners.get(relativePath) ?? []) {
    values.add(primitive);
  }
  return { values, types, paths };
}

/** `import * as antd from "antd"` and then `antd.Select` -- rare, and exactly as direct. */
function readAntdNamespaceUses(source) {
  const names = [];
  for (const match of source.matchAll(/import\s+\*\s+as\s+(\w+)\s+from\s*["']antd["']/gu)) {
    for (const use of source.matchAll(new RegExp(`\\b${match[1]}\\.(\\w+)`, "gu"))) {
      names.push(use[1]);
    }
  }
  return names;
}

/** Value imports only: a `type` import renders nothing, and prop-type leaks have their own check. */
function readAntdValueImports(source) {
  const names = [];
  for (const match of source.matchAll(/import\s+\{([^}]*)\}\s*from\s*["']antd["']/gu)) {
    for (const item of match[1].split(",")) {
      const trimmed = item.trim();
      if (!trimmed || trimmed.startsWith("type ")) continue;
      names.push(trimmed.split(/\s+as\s+/u)[0].trim());
    }
  }
  return [...names, ...readAntdNamespaceUses(source)];
}

/**
 * Every `antd/es/...` or `antd/lib/...` path a file imports from, value or type, kept whole.
 *
 * Whole, because folding a path into a component name is what hid the worst of them: the old reader
 * matched one segment, so `antd/es/select` was seen and `antd/es/theme/util/alias` was not.
 */
function readAntdDeepPaths(source) {
  const paths = [];
  for (const match of source.matchAll(
    /import\s+(?:type\s+)?(?:[\w*]+(?:\s+as\s+\w+)?|\{[^}]*\})\s*from\s*["']antd\/(?:es|lib)\/([\w/.-]+)["']/gu,
  )) {
    paths.push(`antd/es/${match[1]}`);
  }
  return paths;
}

/**
 * Named type imports from the package root.
 *
 * A type costs a library swap exactly what a value costs, and a rule that reads only `import {` moves
 * the workaround to `import type {`.
 */
function readAntdTypeImports(source) {
  const names = [];
  for (const match of source.matchAll(/import\s+(type\s+)?\{([^}]*)\}\s*from\s*["']antd["']/gu)) {
    const blockIsType = Boolean(match[1]);
    for (const item of match[2].split(",")) {
      const trimmed = item.trim();
      if (!trimmed) continue;
      if (!blockIsType && !trimmed.startsWith("type ")) continue;
      names.push(trimmed.replace(/^type\s+/u, "").split(/\s+as\s+/u)[0].trim());
    }
  }
  return names;
}

function readAntdNamedImports(source) {
  const names = [];
  // `[^}]*`, not a lazy `[\s\S]*?`: the lazy form starts at the first `import {` in the file and runs on
  // through the previous import's closing brace, so the first name of an antd import that follows any
  // other braced import was swallowed. That is how a `Button` stayed invisible to every check below.
  for (const match of source.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["']antd["']/gu)) {
    for (const item of match[1].split(",")) {
      const name = item.trim().split(/\s+as\s+/u)[0]?.trim();
      if (name) {
        names.push(name.replace(/^type\s+/u, ""));
      }
    }
  }
  return names;
}

const failures = [];
const widgetEntrySource = await readSource("widgets.ts");
const controlEntrySource = await readSource("controls.ts");

for (const requiredControl of [
  "PhiAlertControl",
  "PhiConfirmControl",
  "PhiModalControl",
  "PhiDrawerControl",
  "PhiFormControl",
  "PhiPopoverControl",
  "PhiPaginationControl",
  "PhiTabsControl",
  "PhiMenuControl",
  "PhiDropdownControl",
  "PhiMediaPickerControl",
  "PhiCollectionLayoutControl",
  "PhiMediaAssetTileControl",
  "PhiMaskPickerControl",
  "PhiColorControl",
  "PhiBackgroundControl",
  "PhiBorderControl",
  "PhiShadowControl",
  "PhiPaddingControl",
  "PhiGeometryControl",
]) {
  if (!controlEntrySource.includes(requiredControl)) {
    failures.push(`controls.ts must export ${requiredControl}.`);
  }
}

if (widgetEntrySource.includes("/components/controls/")) {
  failures.push("widgets.ts must not re-export Controls; use the dedicated controls.ts package entry.");
}

for (const [relativePath, requiredControl] of widgetControlRequirements) {
  const source = await readSource(relativePath);
  if (!controlEntrySource.includes(requiredControl)) {
    failures.push(`controls.ts must export ${requiredControl}.`);
  }
  if (!source.includes(requiredControl)) {
    failures.push(`${relativePath} must delegate presentation to ${requiredControl}.`);
  }
  if (source.includes('from "antd"') || source.includes("from 'antd'")) {
    failures.push(`${relativePath} must not import Ant Design directly.`);
  }
}

for (const relativePath of directControlConsumers) {
  const source = await readSource(relativePath);
  const invalidImports = readAntdNamedImports(source).filter((name) => inputPrimitives.has(name));
  if (invalidImports.length > 0) {
    failures.push(
      `${relativePath} imports input primitives directly from Ant Design: ${invalidImports.join(", ")}.`,
    );
  }
  if (/Phi(?:SelectBox|MultiSelect|Segmented|Switch|Button)Widget/u.test(source)) {
    failures.push(`${relativePath} mounts a complete Widget where a presentation Control is required.`);
  }
}

const controlFiles = [
  "components/controls/phi-control-options.ts",
  "components/controls/phi-options-provider.tsx",
  "components/controls/phi-color-control.tsx",
  "components/controls/phi-builder-insert-picker-control.tsx",
  "components/controls/phi-collection-layout-control.tsx",
  "components/controls/phi-media-asset-tile-control.tsx",
  ...new Set(widgetControlRequirements.values()),
];
for (const entry of controlFiles) {
  const relativePath = entry.includes("/")
    ? entry
    : `components/controls/${entry.replace(/^Phi/u, "phi-").replace(/([a-z])([A-Z])/gu, "$1-$2").toLowerCase()}.tsx`;
  const source = await readSource(relativePath);
  if (/from\s+["'][^"']*widgets\//u.test(source)) {
    failures.push(`${relativePath} reverses the Control-to-Widget dependency boundary.`);
  }
}

for (const relativePath of await listTypeScriptSources("components")) {
  const source = await readSource(relativePath);
  const antdImports = readAntdNamedImports(source);
  if (
    relativePath.startsWith("components/controls/") &&
    /from\s+["'][^"']*(?:widgets\/client\/|media\/[^"']*widget)/u.test(source)
  ) {
    failures.push(`${relativePath} mounts or imports a complete CMS Widget from a Control.`);
  }
  if (
    relativePath.startsWith("components/forms/") &&
    antdImports.some((name) => name === "Form" || name === "Table" || name === "Tree")
  ) {
    failures.push(`${relativePath} imports Form, Table, or Tree directly; use the canonical Phi Control.`);
  }
  for (const [primitive, ownerPath] of exclusiveInputPrimitiveOwners) {
    if (antdImports.includes(primitive) && relativePath !== ownerPath) {
      failures.push(`${relativePath} imports ${primitive} directly; use its Phi Control.`);
    }
  }
  for (const [primitive, ownerPath] of feedbackPrimitiveOwners) {
    if (antdImports.includes(primitive) && relativePath !== ownerPath) {
      failures.push(`${relativePath} imports ${primitive} directly; use its Phi Control.`);
    }
  }
  for (const [primitive, ownerPath] of overlayPrimitiveOwners) {
    if (antdImports.includes(primitive) && relativePath !== ownerPath) {
      failures.push(`${relativePath} imports ${primitive} directly; use its Phi Control.`);
    }
  }
  for (const [primitive, ownerPath] of navigationPrimitiveOwners) {
    if (relativePath === ownerPath) {
      continue;
    }
    if (antdImports.includes(primitive)) {
      failures.push(`${relativePath} imports ${primitive} directly; use its Phi Control.`);
    }
    // A prop type carries the primitive's item shape just as far as the component does, and a
    // published one puts Ant Design in the package API.
    const leakedPropTypes = antdImports.filter((name) => name.startsWith(`${primitive}Props`));
    if (leakedPropTypes.length > 0) {
      failures.push(
        `${relativePath} types against ${leakedPropTypes.join(", ")}; describe items as PhiMenuControlItem.`,
      );
    }
  }
  if (
    relativePath !== menuInterfaceOwner &&
    /from\s+["']antd\/[^"']*menu/u.test(source)
  ) {
    failures.push(
      `${relativePath} describes menu items in the Ant Design Menu interface; use PhiMenuControlItem.`,
    );
  }
  if (
    relativePath !== applicationFeedbackHostPath &&
    /const\s*\{[^}]*\b(?:message|notification)\b[^}]*\}\s*=\s*App\.useApp\(\)/su.test(source)
  ) {
    failures.push(`${relativePath} accesses Ant Design Message/Notification directly; emit Core application feedback.`);
  }
  if (
    relativePath !== applicationFeedbackHostPath &&
    antdImports.some((name) => name === "message" || name === "notification")
  ) {
    failures.push(`${relativePath} imports Ant Design Message/Notification directly; emit Core application feedback.`);
  }
}

/*
 * The rule points at Controls; a Control it names has to exist, or a consumer would be told to use
 * something that is not there and the only way through would be the primitive again.
 */
const controlSources = new Map();
for (const relativePath of await listTypeScriptSources("components/controls")) {
  controlSources.set(relativePath, await readSource(relativePath));
}
for (const [primitive, control] of controlledPrimitives) {
  const exported = [...controlSources.values()].some((source) =>
    new RegExp(`export\\s+(?:function|const)\\s+${control}\\b`, "u").test(source));
  if (!exported) {
    failures.push(`${primitive} is reserved for ${control}, but no Control under ${controlDirectory} exports it.`);
  }
}

/** Owners seen importing what they own, so an entry that has gone stale can be told from a live one. */
const soleOwnersSeen = new Set();
/** Allowances seen used, for the same reason: a permission nobody needs is one nobody rereads. */
const allowanceSeen = new Map();

function noteAllowanceUse(relativePath, field, name) {
  const seen = allowanceSeen.get(relativePath) ?? { values: new Set(), types: new Set(), paths: new Set() };
  seen[field].add(name);
  allowanceSeen.set(relativePath, seen);
}

for (const relativePath of await listRepositorySources()) {
  if (relativePath.startsWith(controlDirectory)) continue;
  const source = await readSource(relativePath);
  const allowed = readAllowance(relativePath);

  for (const name of new Set(readAntdValueImports(source))) {
    if (allowed.values.has(name)) {
      noteAllowanceUse(relativePath, "values", name);
      if (soleOwnerPrimitives.get(name) === relativePath) soleOwnersSeen.add(name);
      continue;
    }
    const owner = soleOwnerPrimitives.get(name);
    if (owner) {
      failures.push(
        `${relativePath} imports ${name} from Ant Design; it belongs to ${owner} and nowhere else. `
          + "Reuse that surface, or make the case for a second owner in soleOwnerPrimitives.",
      );
      continue;
    }
    const control = controlledPrimitives.get(name);
    failures.push(control
      ? `${relativePath} imports ${name} from Ant Design directly; use ${control}.`
      : `${relativePath} imports ${name} from Ant Design, which no entry in antdImportAllowance permits. `
        + "Add the entry with the reason, or reach the primitive through a Control.");
  }

  for (const name of new Set(readAntdTypeImports(source))) {
    if (allowed.types.has(name)) {
      noteAllowanceUse(relativePath, "types", name);
      continue;
    }
    failures.push(
      `${relativePath} imports the Ant Design type ${name}, which no entry in antdImportAllowance permits. `
        + "A type costs a library swap what a value costs.",
    );
  }

  for (const importPath of new Set(readAntdDeepPaths(source))) {
    if (allowed.paths.has(importPath)) {
      noteAllowanceUse(relativePath, "paths", importPath);
      continue;
    }
    failures.push(
      `${relativePath} imports from ${importPath}, which no entry in antdImportAllowance permits. `
        + "A deep path reaches the same library by another door, and sometimes past its public exports.",
    );
  }
}

const overlayShellConsumersSeen = new Map(
  [...overlayShellConsumers.keys()].map((control) => [control, new Set()]),
);
for (const relativePath of await listRepositorySources()) {
  const source = await readSource(relativePath);
  for (const [control, consumers] of overlayShellConsumers) {
    if (relativePath === `components/controls/${control.replace(/^Phi/u, "phi-").replace(/([a-z])([A-Z])/gu, "$1-$2").toLowerCase()}.tsx`) {
      continue;
    }
    if (!new RegExp(String.raw`import\s*(?:type\s*)?\{[^}]*\b${control}\b[^}]*\}`, "u").test(source)) {
      continue;
    }
    if (consumers.has(relativePath)) {
      overlayShellConsumersSeen.get(control).add(relativePath);
      continue;
    }
    failures.push(
      `${relativePath} imports ${control} directly; a Dialog built in code uses PhiDialogControl, and a `
        + "Dialog with a place in a tree is an Overlay node its preset declares.",
    );
  }
}
for (const [control, consumers] of overlayShellConsumers) {
  for (const consumer of consumers) {
    if (overlayShellConsumersSeen.get(control).has(consumer)) continue;
    failures.push(
      `overlayShellConsumers lets ${consumer} import ${control}, which it no longer does. `
        + "Remove the entry rather than leaving a permission nobody rereads.",
    );
  }
}

for (const [primitive, owner] of soleOwnerPrimitives) {
  if (!soleOwnersSeen.has(primitive)) {
    failures.push(
      `${owner} no longer imports ${primitive}; remove it from soleOwnerPrimitives rather than leaving `
        + "an owner named for a primitive nobody uses.",
    );
  }
}

for (const [relativePath, entry] of antdImportAllowance) {
  const seen = allowanceSeen.get(relativePath) ?? { values: new Set(), types: new Set(), paths: new Set() };
  for (const [field, listed] of [
    ["values", entry.values ?? []],
    ["types", entry.types ?? []],
    ["paths", entry.paths ?? []],
  ]) {
    for (const name of listed) {
      if (seen[field].has(name)) continue;
      failures.push(
        `antdImportAllowance lets ${relativePath} import ${name}, which it no longer does. `
          + "Remove the entry rather than leaving a permission nobody rereads.",
      );
    }
  }
}

/**
 * Which names cross the boundary, not only who may reach for them.
 *
 * Above, the allowance decides which files may import Ant Design at all. It says nothing about the
 * other way in, which needs no import: a style that writes `var(--phi-color-primary)` reaches the
 * same token from any file in the tree, and a typo in it resolves to nothing at all -- silently, at
 * runtime, in whatever the browser then draws. BUILDER.md permits those variables on purpose, so the
 * rule here is not who writes one but that what it names is a word this house has stated
 * (`theme/phi-theme-tokens.ts`).
 *
 * Component tokens are the exception, and each one is written down. `--phi-table-footer-bg` is
 * Table's own, not a name on the alias scale, and the stated vocabulary deliberately stops at the
 * alias level rather than taking Ant Design's whole component tree in as a contract.
 */
const antdComponentVariableAllowance = new Map([
  ["--phi-table-footer-bg", {
    reason: "Table's own token. The Table Control's stylesheet follows the component it is drawing.",
  }],
  ["--phi-table-header-bg", {
    reason: "Table's own token. A Table that states its Surface sets its header fill to that ground (TABLES.md \"Surface\").",
  }],
  ["--phi-cascader-dropdown-height", {
    reason: "Cascader's own token. The root stylesheet sizes the popup by what the component sizes itself by.",
  }],
  ...[
    "--phi-menu-item-margin-block",
    "--phi-menu-item-margin-inline",
    "--phi-menu-item-width",
    "--phi-menu-item-bg",
    "--phi-menu-sub-menu-item-bg",
    "--phi-menu-dark-item-bg",
    "--phi-menu-dark-sub-menu-item-bg",
    "--phi-menu-collapsed-width",
    "--phi-menu-icon-size",
    "--phi-menu-group-title-font-size",
    "--phi-menu-icon-margin-inline-end",
  ].map((variable) => [variable, {
    reason: "Menu's own token. PhiMenuControl sets what it changes as variables instead of a ConfigProvider "
      + "of its own, which would derive the whole Theme again per request (styles/controls.css, Menu).",
  }]),
  ...[
    "--phi-menu-active-bar-height",
    "--phi-menu-horizontal-item-border-radius",
    "--phi-menu-horizontal-item-selected-bg",
    "--phi-menu-dark-item-selected-bg",
    "--phi-menu-dark-item-selected-color",
  ].map((variable) => [variable, {
    reason: "Menu's own token. A horizontal menu's mark for the current entry -- bar or pill, per mode -- is "
      + "set as the Menu's variables (styles/controls.css, `PhiMenuControl` `selectionStyle`).",
  }]),
]);

const SPACING_SEGMENTS = new Set(["xxs", "xs", "sm", "md", "lg", "xl", "xxl"]);

/** `--phi-border-radius-lg` is `borderRadiusLG`: the size suffixes are shouted, the rest is camel. */
function readAntdVariableTokenName(variable) {
  return variable
    .slice("--phi-".length)
    .split("-")
    .map((segment, index) => {
      if (index === 0) return segment;
      return SPACING_SEGMENTS.has(segment) ? segment.toUpperCase() : segment[0].toUpperCase() + segment.slice(1);
    })
    .join("");
}

const themeVocabularySource = await readSource("theme/phi-theme-tokens.ts");

/**
 * The two lists that are the vocabulary, read by name.
 *
 * By name and not by "every quoted word in the file", because the file states other lists beside them
 * -- which seeds a palette may set, which seed flags a style token may carry -- and those are a
 * different permission. Scooping them up here would quietly let `--phi-wireframe` pass.
 */
function readStatedTokenList(source, constantName) {
  const match = source.match(new RegExp(`export const ${constantName} = \\[([^\\]]*)\\] as const;`, "u"));
  if (!match) {
    failures.push(`theme/phi-theme-tokens.ts no longer states ${constantName}, which this check reads the vocabulary from.`);
    return [];
  }
  return [...match[1].matchAll(/"([A-Za-z0-9]+)"/gu)].map((entry) => entry[1]);
}

const statedTokenNames = new Set([
  ...readStatedTokenList(themeVocabularySource, "PHI_THEME_TOKEN_KEYS"),
  ...readStatedTokenList(themeVocabularySource, "PHI_THEME_OWN_TOKEN_KEYS"),
]);
/*
 * Ant Design writes its tokens under the house's own prefix, so a `--phi-` name is either a token or a
 * variable this package sets by hand. The hand-set ones are stated by family
 * (`scripts/lib/css-variable-families.mjs`); a name in a family is ours and not checked against the
 * token vocabulary, and a family nothing uses any more is reported like an unused token.
 */
const handSetFamilies = PHI_HAND_SET_CSS_VARIABLE_FAMILIES;
const handSetFamiliesSeen = new Set();
function readHandSetFamily(variable) {
  const name = variable.slice("--phi-".length);
  return handSetFamilies.find((family) => name === family || name.startsWith(`${family}-`)) ?? null;
}

/*
 * The other family of Ant Design variables. A component that builds its variables with `genCssVar(antCls,
 * component)` writes them under the class prefix (`--ant-btn-bg-color`, `--ant-select-font-size`), and
 * `cssVar.prefix` does not move them: a `--phi-` name for one is a variable nothing reads, and the rule
 * that sets it does nothing. The names are read out of the installed Ant Design, so a component that
 * starts using `genCssVar` is covered without a list kept here.
 */
async function readAntdComponentVariableNames() {
  const names = new Map();
  const styleRoot = path.join(repositoryRoot, "node_modules", "antd", "es");
  let components = [];
  try {
    components = await readdir(styleRoot, { withFileTypes: true });
  } catch {
    return names;
  }
  for (const component of components) {
    if (!component.isDirectory()) continue;
    const styleDirectory = path.join(styleRoot, component.name, "style");
    let files = [];
    try {
      files = await readdir(styleDirectory);
    } catch {
      continue;
    }
    for (const file of files.filter((entry) => entry.endsWith(".js"))) {
      const source = await readFile(path.join(styleDirectory, file), "utf8");
      const prefixes = [...source.matchAll(/genCssVar\((?:token\.)?antCls, '([a-z0-9-]+)'\)/gu)].map((match) => match[1]);
      if (prefixes.length === 0) continue;
      for (const use of source.matchAll(/\b(?:varName|varRef)\('([a-z0-9-]+)'/gu)) {
        for (const prefix of prefixes) names.set(`--phi-${prefix}-${use[1]}`, `--ant-${prefix}-${use[1]}`);
      }
    }
  }
  return names;
}
const antdClassPrefixedVariables = await readAntdComponentVariableNames();

const styledSources = await listStyledSources();
const componentVariablesSeen = new Set();
const mentionedNames = new Set();

for (const relativePath of styledSources) {
  const source = await readSource(relativePath);
  const ownVocabulary = relativePath === "theme/phi-theme-tokens.ts";

  for (const match of source.matchAll(/--phi-[a-z0-9]+(?:-[a-z0-9]+)*/gu)) {
    const variable = match[0];
    // A placeholder in prose or a template (`--phi-menu-*`, `--phi-font-<module>-...`, `--phi-x-${slot}`)
    // names a family, not a variable.
    if (source[match.index + variable.length] === "-") continue;
    const classPrefixedName = antdClassPrefixedVariables.get(variable);
    if (classPrefixedName) {
      failures.push(
        `${relativePath} names ${variable}, a variable Ant Design builds with genCssVar: it is written as `
          + `${classPrefixedName}, because only tokens follow cssVar.prefix, so the --phi- name sets or reads nothing.`,
      );
      continue;
    }
    if (antdComponentVariableAllowance.has(variable)) {
      componentVariablesSeen.add(variable);
      continue;
    }
    const family = readHandSetFamily(variable);
    if (family) {
      handSetFamiliesSeen.add(family);
      continue;
    }
    const name = readAntdVariableTokenName(variable);
    mentionedNames.add(name);
    if (statedTokenNames.has(name)) continue;
    failures.push(
      `${relativePath} writes ${variable}, which is ${name} -- a name theme/phi-theme-tokens.ts does not state. `
        + "State it there; for a component's own token, name it in antdComponentVariableAllowance with its reason; "
        + "for a variable this package sets by hand, add its family to scripts/lib/css-variable-families.mjs.",
    );
  }

  if (ownVocabulary) continue;
  for (const match of source.matchAll(/[A-Za-z][A-Za-z0-9]*/gu)) {
    mentionedNames.add(match[0]);
  }
}

/*
 * Vocabulary a Theme may state that no source of ours names: Ant Design derives these and draws with them,
 * and a Module or Site can rely on them. Kept on purpose; an entry that gains a reader is reported.
 */
const unreadTokenAllowance = new Set(["sizeXS", "sizeSM", "sizeMD", "sizeLG"]);
for (const name of unreadTokenAllowance) {
  if (!mentionedNames.has(name)) continue;
  failures.push(`validate-control-boundaries.mjs allows ${name} as unread, but the tree names it now. Take it off the list.`);
}

for (const name of statedTokenNames) {
  if (mentionedNames.has(name) || unreadTokenAllowance.has(name)) continue;
  failures.push(
    `theme/phi-theme-tokens.ts states ${name}, which nothing in the tree reads or writes. `
      + "Remove it rather than keeping a word nobody says.",
  );
}

for (const family of handSetFamilies) {
  if (handSetFamiliesSeen.has(family)) continue;
  failures.push(
    `scripts/lib/css-variable-families.mjs states the family ${family}, which no variable uses any more. `
      + "Remove it rather than reserving a name nobody writes.",
  );
}

for (const variable of antdComponentVariableAllowance.keys()) {
  if (componentVariablesSeen.has(variable)) continue;
  failures.push(
    `antdComponentVariableAllowance permits ${variable}, which nothing writes any more. `
      + "Remove the entry rather than leaving a permission nobody rereads.",
  );
}

/*
 * Icons are drawn through `PhiIcon` by name, and one file knows that they are Ant Design's.
 *
 * `components/shell/phi-antd-icon.tsx` loads each icon where it is drawn and maps the house's names onto
 * them. An icon imported anywhere else is one the swap would have to find by grep, and one that is in
 * every chunk of the file that imports it. A missing icon is added to the registry, not imported beside it.
 */
const iconRegistryPath = "components/shell/phi-antd-icon.tsx";
// Draws no icon: it reads the icons' shared base rules out of the Site's package into the structure.
const antdStructurePath = "next/config.mjs";
let iconRegistrySeen = false;
for (const relativePath of await listRepositorySources()) {
  const source = await readSource(relativePath);
  if (!/["']@ant-design\/icons(?:-svg)?(?:\/[^"']*)?["']/u.test(source)) continue;
  if (relativePath === antdStructurePath) continue;
  if (relativePath === iconRegistryPath) {
    iconRegistrySeen = true;
    continue;
  }
  failures.push(
    `${relativePath} imports @ant-design/icons or its SVG definitions; draw the icon with PhiIcon, and add it to `
      + `${iconRegistryPath} if the name is missing.`,
  );
}
/*
 * An outlined or filled icon loads its SVG definition and is drawn by the registry's one renderer; the
 * package's ready component would bring that renderer into the icon's chunk again, ~2 kB for an icon of
 * ~0.3 kB. Only a two-tone icon loads the component, whose renderer carries the colour palette.
 */
{
  const registrySource = await readSource(iconRegistryPath);
  for (const [, key, specifier] of registrySource.matchAll(/^\s+(\w+): \(\) => import\("([^"]+)"\),$/gmu)) {
    const expected = key.endsWith("TwoTone")
      ? `@ant-design/icons/es/icons/${key}`
      : `@ant-design/icons-svg/es/asn/${key}`;
    if (specifier !== expected) {
      failures.push(`${iconRegistryPath}: ${key} loads ${specifier}; load ${expected}.`);
    }
  }
}
if (!iconRegistrySeen) {
  failures.push(`${iconRegistryPath} no longer loads @ant-design/icons; move the icon rule to wherever it went.`);
}

if (failures.length > 0) {
  console.error(`Control boundary validation failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}

console.log(
  `Control boundaries valid (${widgetControlRequirements.size} Widgets, ${directControlConsumers.length} direct consumers, `
    + `${controlledPrimitives.size} controlled primitives across the tree, `
    + `${soleOwnerPrimitives.size} owned by a single file, `
    + `${overlayShellConsumers.size} Overlay shells reachable from ${new Set([...overlayShellConsumers.values()].flatMap((consumers) => [...consumers])).size} files, `
    + `${antdImportAllowance.size} files allowed an Ant Design import outside ${controlDirectory}, `
    + `${statedTokenNames.size} stated Theme token names).`,
);
