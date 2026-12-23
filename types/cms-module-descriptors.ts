import type { PhiCmsAreaKey } from "../constants/cms-areas";
import type { PhiCmsRegionTypeValue } from "../constants/phi-cms";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "./cms";
import type { PhiBlockRuntime } from "./widget-runtime";
import type { PhiRenderableBlockRenderMode } from "./renderable-block";
import type { PhiThemePresetPlugin } from "../theme/phi-theme-presets";
import type {
  PhiThemeFontsBlock,
  PhiThemeGroundBlock,
  PhiThemeSetBlock,
  PhiThemeStyleBlock,
} from "../theme/phi-theme-blocks";
import type { PhiViewerAccessPolicy } from "./access";
import type { PhiSignalRoute } from "./signals";
import type { PhiCmsInstanceId } from "./cms-instance-id";
import type { PhiRuntimeModuleFormDefinition } from "../components/forms/form-registry";
import type { PhiModuleMediaResolver } from "./module-media";
import type { PhiAreaShellSettings } from "../helpers/cms-area-config";

export type PhiRuntimeModuleId = `${string}/${string}`;

export type PhiCmsPresetIdentity = {
  ownerModuleId: PhiRuntimeModuleId;
  presetKey: string;
};

export type PhiCmsPresetSource = PhiCmsPresetIdentity & {
  sourcePresetVersion: number;
};

export type PhiCmsAreaDefinition = {
  area: PhiCmsAreaKey;
  baseModuleId: PhiRuntimeModuleId;
  shellPresetKey: string;
  /**
   * Who may bring the Area's shell. `"base"`: only the base Module's `shellPresetKey`. `"module"`: an
   * active Module eligible for the Area may bring its own `areaShells` descriptor, and while one does it
   * replaces the base shell; one provider per Area (MODULES.md, "A Module's own Area shell").
   */
  shellProviders: "base" | "module";
  /*
   * No access policy: who enters an Area is the registry's to say (`PHI_CMS_AREAS` in
   * `@phis/contracts/cms`, read through `phiCmsAreaAccessPolicy`), where phi-server's start Area reads the
   * same row. A definition that stated its own repeated the rule a second time.
   */
  navigationSurfaces?: readonly PhiCmsNavigationSurfaceDescriptor[];
};

export type PhiCmsAreaShellCompositionSource = PhiCmsPresetIdentity & {
  omitRegionTypes?: readonly PhiCmsRegionTypeValue[];
  omitNodeKeys?: readonly string[];
};

export type PhiCmsDescriptorBuildContext = {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
  catalog: PhiCmsCompiledDescriptorCatalog;
  /**
   * The mode the tree is built for: `live` a visitor's request, `editor` the Builder opening a Page, whose
   * first save stores this tree. A loader whose initial state depends on the viewer builds the
   * viewer-neutral variant for `editor`.
   */
  renderMode: PhiRenderableBlockRenderMode;
  /**
   * The ids the Site's Media library holds for the names the owning Module's own package declares
   * (`phis.media`). Area shell, Area Overlay and route presets get it; a Theme preset or block loader has
   * no context and does not.
   */
  media: PhiModuleMediaResolver;
};

export type PhiCmsAreaShellPresetDescriptor = PhiCmsPresetIdentity & {
  shellPresetVersion: number;
  area: PhiCmsAreaKey;
  exportedNodeKeys?: readonly string[];
  composition?: readonly PhiCmsAreaShellCompositionSource[];
  loadTree: (
    context: PhiCmsDescriptorBuildContext,
  ) => PhiResolvedCmsPageTree | Promise<PhiResolvedCmsPageTree>;
  /**
   * What this shell proposes for the Area's settings -- how it is found (`meta`) and what its `/` does
   * (`rootRoute`) -- in place of phis-ui's defaults.
   *
   * A proposal, like the shell itself: it stands while the Area stores no structure on this shell, and
   * the Builder's settings dialog shows it as the current answer. The first save writes what the dialog
   * showed, this proposal included, into the stored `config.shell`; from then on the Site's answer
   * stands and a newer proposal no longer reaches it. A key left out keeps phis-ui's default.
   */
  settings?: PhiAreaShellSettings;
};

export type PhiCmsAreaOverlayPresetDescriptor = PhiCmsPresetIdentity & {
  presetVersion: number;
  area: PhiCmsAreaKey;
  loadTree: (
    context: PhiCmsDescriptorBuildContext,
  ) => PhiResolvedCmsPageTree | Promise<PhiResolvedCmsPageTree>;
};

export type PhiCmsRoutePresetDescriptor = PhiCmsPresetIdentity & {
  presetVersion: number;
  area: PhiCmsAreaKey;
  /**
   * The Area-local path, before the package namespace outside Public is put in front of it. `/` is an
   * application for the Area root slot and keeps the address it asks for.
   */
  path: string;
  /**
   * That a Page at `/` means to be the Area's landing, and is not the root's forwarding machinery.
   *
   * The two are indistinguishable from outside -- both are a preset at `/` -- and they are opposites:
   * one is content a visitor lingers on, the other exists to send them somewhere else. A Module says
   * this to apply for the slot; the Site picks one applicant per Area, and the ones it does not pick
   * are simply not routed. Nothing else about the Module changes, because a landing is an offer and
   * not an address it needs to do its work.
   */
  landingPage?: true;
  /**
   * That the tree this route builds may hold Overlays. A stored Page answering for the preset has them
   * laid over it, and only a route that says so is built for that (OVERLAYS.md, "Page preset Overlays").
   * A tree with an Overlay on a route that does not say it is refused.
   */
  overlays?: true;
  title: string;
  /**
   * The Page's description where the tree's `pageMeta` names none: what the document head and a link
   * preview say of it, translated through the Site-scoped path as `title` is.
   */
  description?: string;
  /**
   * The picture a link to the Page shows, by the key of one of the package's own pictures (`phis.media`,
   * THIRD_PARTY_MODULES.md "Pictures a Module ships"). Written into the Page's config as its `shareImage`
   * where the tree states none; a key the Site has not imported states nothing. The Asset's alt text is
   * what the picture says.
   */
  shareImage?: { asset: string };
  /**
   * The `PhiCmsFlags` a Page of this route starts out with.
   *
   * A default, not a decision. It is written onto the Page when the route is instantiated and copied
   * into the draft when the Builder installs it; from then on the record answers and this is not
   * consulted again. A sign-in Page ships `NoIndex` because that is what almost every Site wants, and
   * the one that wants its `/register` found can say so without the Module having to agree.
   */
  defaultPageFlags?: number;
  loadTree: (
    context: PhiCmsDescriptorBuildContext & {
      activeModuleIds: ReadonlySet<PhiRuntimeModuleId>;
      params: Readonly<Record<string, string>>;
    },
  ) => PhiResolvedCmsPageTree | Promise<PhiResolvedCmsPageTree>;
  /**
   * The record this route's Page is about (MODULES.md, "The fields of a record, and the record a Page is
   * about"). Only on a route with a parameter. Core reads it before anything is drawn -- no record is a
   * 404 -- and the Page's Widgets bind to its fields, in the Module's tree and in a stored override alike.
   */
  pageRecord?: import("./record-provider").PhiCmsPageRecordDescriptor;
  navigation?: readonly PhiCmsNavigationInjectionDescriptor[];
  /**
   * The Page's guided Tour, in the owning Module's language (design/TOURS.md). Read with the route, not
   * from the tree, so a Page the Site has edited keeps it; offered only where a Controller in the Area
   * takes Page Tours. Its steps point at this preset's own nodes.
   */
  tour?: import("./tours").PhiTourDefinition;
};

export type PhiCmsThemePresetDescriptor = PhiCmsPresetIdentity & {
  presetVersion: number;
  themeKey: string;
  title: string;
  description?: string;
  loadPreset: () => PhiThemePresetPlugin | Promise<PhiThemePresetPlugin>;
};

/**
 * A style, a ground, a fonts block or a Set a Module contributes (theme/phi-theme-blocks.ts).
 *
 * The palette has its own descriptor above, kept as it is because Modules already ship palettes
 * through it. The others arrive here, one descriptor shape for all of them: they differ in what they
 * carry, not in how they are announced, and a single shape keeps the catalog and its duplicate check
 * from growing near-identical copies.
 *
 * `loadBlock` is called only for an active Module, which is what lets a ground carry an image the
 * bundler resolves: nothing is loaded on a Site that does not use it.
 */
export type PhiCmsThemeBlockKind = "style" | "ground" | "fonts" | "set";

export type PhiCmsThemeBlockDescriptor = PhiCmsPresetIdentity & {
  presetVersion: number;
  blockKind: PhiCmsThemeBlockKind;
  blockKey: string;
  title: string;
  description?: string;
  loadBlock: () =>
    | PhiThemeStyleBlock
    | PhiThemeGroundBlock
    | PhiThemeFontsBlock
    | PhiThemeSetBlock
    | Promise<PhiThemeStyleBlock | PhiThemeGroundBlock | PhiThemeFontsBlock | PhiThemeSetBlock>;
};

export type PhiCmsNavigationLabel = {
  defaultMessage: string;
  messageId?: string;
  /**
   * The language `defaultMessage` is written in, when it is the text a Module shipped.
   *
   * Set where a Module's entry is resolved, and gone wherever the Site's operator replaces the text: a
   * label without it is the operator's and written in the Site's source language. Without the
   * difference a Site whose source language is not the Module's took the Module's English for its own
   * German and never translated it.
   */
  sourceLocale?: string;
};

/**
 * Where an Area's own entry stands among the ones Modules contribute.
 *
 * An Area states its entries and every Module adds to them, so the Area's come first -- which is right
 * for what a person works with and wrong for the one entry they visit to change something. "last" puts
 * it after everything contributed, wherever the Area happens to declare it.
 *
 * Only an Area's own entry may say it. A contribution is placed by one of the surface's anchors, or
 * with `before` and `after` against an exported item; the `end` anchor is the one place behind an
 * entry standing last.
 */
export type PhiCmsNavigationItemStanding = "last";

export type PhiCmsNavigationBaseItemDescriptor = {
  itemKey: string;
  label: PhiCmsNavigationLabel;
  icon?: string;
  standing?: PhiCmsNavigationItemStanding;
  routePresetKey?: string;
  /**
   * An Area-owned Overlay of the same Module, named by its preset and the node key inside it.
   * Mutually exclusive with `routePresetKey`; both keys are required together.
   */
  overlayPresetKey?: string;
  overlayNodeKey?: string;
  /**
   * Another Area, entered at its root. Mutually exclusive with `routePresetKey` and the Overlay keys; see
   * `PhiCmsNavigationAreaTarget`.
   */
  target?: PhiCmsNavigationAreaTarget;
  accessPolicy?: PhiViewerAccessPolicy;
  /**
   * What this entry sends when it is chosen, instead of going somewhere.
   *
   * A navigation entry is already addressable -- every resolved item has an instance id, and a signal
   * address is `cms:<instanceId>` -- so an entry that emits is not a new kind of thing, it is a sender
   * like a Button Widget. Signing out is the first: there is no Page to go to, the act belongs to the
   * runtime, and what it means lives in the route rather than in a word on the entry. That is the
   * difference from an `action` field, which would make navigation a list of commands.
   *
   * Mutually exclusive with a target in practice: an entry that emits has nowhere to go.
   */
  signalRoutes?: { emits?: readonly PhiSignalRoute[] };
  /**
   * On an entry with children: where its folder address leads -- the itemKey of one direct child that
   * goes to a route of the same Module, usually an overview. The folder address is the folder the
   * children's paths share (`/faq` for `/faq/overview` and `/faq/hosting`); a request for it is
   * forwarded to that child's Page. A Page is never a folder, so the overview is a child like the
   * others and the container has no Page of its own. A Site's own choice in the Builder replaces it
   * (phis-server REFERENCES.md, "Folder addresses"); THIRD_PARTY_MODULES.md, "Addresses and folders".
   */
  folderTarget?: string;
  children?: readonly PhiCmsNavigationBaseItemDescriptor[];
};

/**
 * A role a Module places its entry by, instead of naming somebody else's item.
 *
 * - `start`: the top of the surface, ahead of the Area's own entries.
 * - `main`: the body, after the Area's own leading entries and ahead of those that stand last.
 * - `settings`: inside the Area's Settings container, after the Area's own Settings pages.
 * - `end`: the very bottom, behind everything, the entries standing last included.
 *
 * The role is the Module's word and the place is the Area's: each surface states what its roles mean
 * (`PhiCmsNavigationSurfaceDescriptor.anchors`), so a Dashboard says "start" in every Area and every
 * Area decides where that is. A Module cannot say "after Groups" this way, and that is the point -- two
 * Modules that do not know each other have no order to agree on, and one naming the other's item would
 * be a promise nobody made.
 */
export type PhiCmsNavigationAnchor = "start" | "main" | "settings" | "end";

/**
 * What an Area means by one of its anchors: a container, and where among its entries.
 *
 * `leading` goes ahead of the container's own entries, `body` behind them and ahead of any that stand
 * last, `trailing` behind every entry the container ends up with. Entries sharing a place are ordered as
 * every unanchored contribution is, by `ownerModuleId`, `presetKey` and `itemKey`.
 */
export type PhiCmsNavigationAnchorPlacement = {
  /** The Area's own container the entries go into, or null for the surface itself. */
  parentItemKey: string | null;
  position: "leading" | "body" | "trailing";
};

export type PhiCmsNavigationSurfaceDescriptor = {
  navKey: `${PhiCmsAreaKey}:${string}`;
  label: PhiCmsNavigationLabel;
  items: readonly PhiCmsNavigationBaseItemDescriptor[];
  exportedItemKeys?: readonly string[];
  /**
   * The anchors this surface offers. Every Area sidebar declares the ones it has a place for; a
   * surface that declares none can still be reached by exported item keys.
   */
  anchors?: Partial<Record<PhiCmsNavigationAnchor, PhiCmsNavigationAnchorPlacement>>;
};

/**
 * An address outside the Site a Module's navigation entry leads to.
 *
 * The same shape the Builder stores for a Site's own external link (`PhiCmsNavigationCustomItem`), with
 * `newTab` beside `href` because a descriptor has no item around it to carry it. Only `https:` is
 * accepted; the catalog refuses anything else when it is compiled.
 */
export type PhiCmsNavigationExternalTarget = {
  kind: "external";
  href: string;
  newTab?: boolean;
};

/**
 * Another Area, entered at its root: the Admin's way into the Builder and back.
 *
 * The root and not a Page in it, because the root is the one address every Area answers whatever
 * Modules it has switched on -- its base Module owns it -- and it forwards to wherever this viewer lands
 * there. A Module Page in another Area is a different question: whether its Module answers there is that
 * Area's fact, which this request never read, so such a reference does not resolve (`REFERENCES.md`).
 *
 * An entry without an `accessPolicy` of its own is shown to whoever the target Area lets in, so it never
 * leads somebody to a door that turns them away. The target must be another Area than the surface's own.
 */
export type PhiCmsNavigationAreaTarget = {
  kind: "area";
  area: PhiCmsAreaKey;
};

export type PhiCmsNavigationInjectionItemDescriptor = {
  itemKey: string;
  label: PhiCmsNavigationLabel;
  icon?: string;
  routePresetKey?: string;
  /**
   * An Area-owned Overlay of the same Module, named by its preset and the node key inside it.
   * Mutually exclusive with `routePresetKey`; both keys are required together.
   */
  overlayPresetKey?: string;
  overlayNodeKey?: string;
  /**
   * An address outside the Site, or another Area's root. Mutually exclusive with `routePresetKey` and the
   * Overlay keys. An external address resolves like a Site's stored external link, so every navigation
   * surface renders it the same way; an Area target is `PhiCmsNavigationAreaTarget`.
   */
  target?: PhiCmsNavigationExternalTarget | PhiCmsNavigationAreaTarget;
  accessPolicy?: PhiViewerAccessPolicy;
  /** What this entry sends when it is chosen; see the base item descriptor. */
  signalRoutes?: { emits?: readonly PhiSignalRoute[] };
  /** As on an Area's own entry: the direct child the folder address leads to. */
  folderTarget?: string;
  children?: readonly PhiCmsNavigationInjectionItemDescriptor[];
};

/**
 * An entry a Module places by role: the surface's `anchors` say where the role is.
 *
 * This is how a first-party Module places anything in an Area sidebar. It names no item of anybody
 * else's, so an Area can rearrange its own entries without breaking a Module that never knew them.
 */
export type PhiCmsNavigationAnchoredInjectionDescriptor = {
  navKey: `${PhiCmsAreaKey}:${string}`;
  anchor: PhiCmsNavigationAnchor;
  parentItemKey?: never;
  before?: never;
  after?: never;
  item: PhiCmsNavigationInjectionItemDescriptor;
};

/**
 * An entry a Module places by item key: under `parentItemKey`, `before` or `after` an item the surface
 * exports or one the Module injects itself.
 *
 * Kept because Modules outside this package are written against it, and because a surface that
 * declares no anchors -- the account menu, the Public header -- has nothing else to offer.
 */
export type PhiCmsNavigationKeyedInjectionDescriptor = {
  navKey: `${PhiCmsAreaKey}:${string}`;
  anchor?: never;
  parentItemKey: string | null;
  before?: string;
  after?: string;
  item: PhiCmsNavigationInjectionItemDescriptor;
};

export type PhiCmsNavigationInjectionDescriptor =
  | PhiCmsNavigationAnchoredInjectionDescriptor
  | PhiCmsNavigationKeyedInjectionDescriptor;

export type PhiCmsResolvedNavigationTarget =
  | (PhiCmsPresetIdentity & {
      kind: "module";
      path: string;
    })
  /**
   * An Overlay the item opens rather than a place it goes.
   *
   * Carries preset identity and no path, because there is nothing to navigate to: the item is a button
   * and the renderer sends the generic `dialog` open command to the resolved instance. Identity rather
   * than a `PhiCmsInstanceId` for the same reason a route is named by `presetKey` -- an instance id is
   * revision-bound, and an item naming one would break at the next Area revision.
   *
   * Only an Area-owned Overlay is addressable this way. A Page-owned one exists only while its Page is
   * the current tree, so opening it from a navigation surface would mean navigating first.
   */
  | (PhiCmsPresetIdentity & {
      kind: "overlay";
      nodeKey: string;
    })
  | {
      kind: "custom";
      path: string;
      external?: boolean;
      newTab?: boolean;
    }
  /**
   * Another Area's root. `path` is the Area segment (`/builder`, `/public` for Public), which every
   * renderer already reads as "that Area" rather than as a path in its own (`resolvePhiNavHref`).
   */
  | {
      kind: "area";
      area: PhiCmsAreaKey;
      path: string;
    };

export type PhiCmsResolvedNavigationItem = {
  id: PhiCmsInstanceId;
  ownerModuleId: PhiRuntimeModuleId | null;
  kind: "link" | "container" | "separator";
  label: PhiCmsNavigationLabel;
  icon?: string;
  target: PhiCmsResolvedNavigationTarget | null;
  accessPolicy?: PhiViewerAccessPolicy;
  /** The routes this entry sends on when it is chosen, carried through from its descriptor. */
  emits?: readonly PhiSignalRoute[];
  /**
   * A Module container's folder, from its descriptor's `folderTarget`: the address its children share
   * and the Page of the child it names. Absent where the children share no folder. A Site's override
   * for the container replaces it.
   */
  folder?: PhiCmsNavigationFolder;
  children: readonly PhiCmsResolvedNavigationItem[];
};

export type PhiCmsResolvedNavigationSurface = {
  area: PhiCmsAreaKey;
  navKey: `${PhiCmsAreaKey}:${string}`;
  label: PhiCmsNavigationLabel;
  items: readonly PhiCmsResolvedNavigationItem[];
};

export type PhiCmsNavigationItemPlacement = {
  parentId: PhiCmsInstanceId | null;
  index: number;
};

/**
 * What a folder address leads to; mirrors phis-server `SiteNavigationFolderTarget`. A Page by reference, or
 * a sub-folder by address. It names the target, not a child of one Navigation, so the same folder in
 * another Navigation can take it over unchanged.
 */
export type PhiCmsNavigationFolderTarget =
  | { kind: "page"; reference: string }
  | { kind: "folder"; address: string };

/**
 * Where a container leads when its folder address is requested; mirrors phis-server
 * `SiteNavigationFolder`. `address` is the folder the container's direct children share, package
 * namespace included, or null; `target` is what one of those children stands for.
 */
export type PhiCmsNavigationFolder = {
  address: string | null;
  /** Null leads nowhere (404); the address stays, so a target chosen elsewhere can be carried to it. */
  target: PhiCmsNavigationFolderTarget | null;
};

export type PhiCmsNavigationItemOverride = {
  id: PhiCmsInstanceId;
  label?: string;
  icon?: string | null;
  placement?: PhiCmsNavigationItemPlacement;
  /** On a Module container. */
  folder?: PhiCmsNavigationFolder;
};

export type PhiCmsNavigationCustomItem = {
  id: PhiCmsInstanceId;
  kind: "link" | "container" | "separator";
  label: string;
  icon?: string | null;
  target?:
    | {
        kind: "page";
        reference: string;
        /**
         * Which Area to resolve the reference in, where it is not the one the Navigation belongs to.
         *
         * Same rule and same default as a Widget's link target: a reference names a Page, not where to
         * look for it, and absent means the asking Area. Without it a link into another Area resolved
         * to nothing -- which is how the source tree could offer a Page from one and the table then
         * showed the result as unresolvable.
         */
        area?: PhiCmsAreaKey;
        resolvedPath?: string | null;
        deleted?: boolean;
      }
    | { kind: "external"; href: string };
  newTab?: boolean;
  placement: PhiCmsNavigationItemPlacement;
  /** Containers only. */
  folder?: PhiCmsNavigationFolder;
};

export type PhiCmsNavigationOverlay = {
  navKey: `${PhiCmsAreaKey}:${string}`;
  label?: string;
  itemOverrides: readonly PhiCmsNavigationItemOverride[];
  customItems: readonly PhiCmsNavigationCustomItem[];
  tombstones: readonly PhiCmsInstanceId[];
};

export type PhiCmsNavigationOverlayDiagnostic = {
  code: "unresolved-item" | "unresolved-parent" | "unresolved-anchor" | "invalid-placement";
  id: PhiCmsInstanceId;
  referenceId?: PhiCmsInstanceId;
};

export type PhiCmsNavigationOverlayResolution = {
  surface: PhiCmsResolvedNavigationSurface;
  diagnostics: readonly PhiCmsNavigationOverlayDiagnostic[];
};
export type PhiCmsAreaShellPresetBinding = {
  descriptor: PhiCmsAreaShellPresetDescriptor;
};

/** A shell an optional Module brings for an Area whose definition takes one (`shellProviders: "module"`). */
export type PhiCmsAreaShellProviderBinding = PhiCmsAreaShellPresetBinding & {
  moduleId: PhiRuntimeModuleId;
};

export type PhiCmsRoutePresetBinding = {
  descriptor: PhiCmsRoutePresetDescriptor;
  params: Readonly<Record<string, string>>;
};

export type PhiCmsThemePresetBinding = {
  descriptor: PhiCmsThemePresetDescriptor;
};

export type PhiCmsThemeBlockBinding = {
  descriptor: PhiCmsThemeBlockDescriptor;
};

/** One Module's Theme descriptors, apart from the rest of its catalog entry. */
export type PhiCmsThemeDescriptorContribution = {
  moduleId: PhiRuntimeModuleId;
  themes?: readonly PhiCmsThemePresetDescriptor[];
  themeBlocks?: readonly PhiCmsThemeBlockDescriptor[];
};

export type PhiCmsCompiledThemeDescriptors = Pick<
  PhiCmsCompiledDescriptorCatalog,
  "themeByKey" | "themeBlockByKey"
>;

export type PhiCmsCompiledRoutePattern = {
  descriptor: PhiCmsRoutePresetDescriptor;
  segments: readonly string[];
  /** The names of the route's parameters in path order (`/categories/:l1/:l2` -> `l1`, `l2`); empty for an exact route. */
  parameterNames: readonly string[];
};

export type PhiCmsCompiledDescriptorCatalog = {
  areaDefinitions: ReadonlyMap<PhiCmsAreaKey, PhiCmsAreaDefinition>;
  /** The shell of the Area's base Module: what the Area takes while no active Module brings one. */
  areaBaseShellByArea: ReadonlyMap<PhiCmsAreaKey, PhiCmsAreaShellPresetBinding>;
  /** The shells optional Modules bring, by Area and Module; only for `shellProviders: "module"`. */
  areaShellProvidersByArea: ReadonlyMap<
    PhiCmsAreaKey,
    ReadonlyMap<PhiRuntimeModuleId, PhiCmsAreaShellProviderBinding>
  >;
  /** Every shell, base and provider alike, by identity: what `composition` and identity lookups read. */
  areaShellByIdentity: ReadonlyMap<string, PhiCmsAreaShellPresetBinding>;
  areaOverlaysByArea: ReadonlyMap<PhiCmsAreaKey, readonly PhiCmsAreaOverlayPresetDescriptor[]>;
  /** Navigation contributed by a Module that owns no Page in that Area. */
  moduleNavigationByArea: ReadonlyMap<PhiCmsAreaKey, readonly {
    ownerModuleId: PhiRuntimeModuleId;
    descriptor: PhiCmsNavigationInjectionDescriptor;
  }[]>;
  routeByIdentity: ReadonlyMap<string, PhiCmsRoutePresetDescriptor>;
  /**
   * The same routes, keyed by the Page id a reference names them with.
   *
   * Built here rather than derived per lookup, because the id is a hash: it goes one way, so a caller
   * holding one cannot ask the identity map for it and would otherwise hash every route on every link.
   */
  routeByPageId: ReadonlyMap<PhiCmsInstanceId, PhiCmsRoutePresetDescriptor>;
  routesByArea: ReadonlyMap<PhiCmsAreaKey, readonly PhiCmsCompiledRoutePattern[]>;
  themeByKey: ReadonlyMap<string, PhiCmsThemePresetBinding>;
  /** Keyed by `<kind>:<blockKey>`, so a style and a ground may share a name. */
  themeBlockByKey: ReadonlyMap<string, PhiCmsThemeBlockBinding>;
  /** Each Module's source language: the one the text its descriptors ship is written in. */
  sourceLocaleByModuleId: ReadonlyMap<PhiRuntimeModuleId, string>;
  /** The Forms the Modules ship, by id: what the tree contract reads a dialog's Form from. */
  formDefinitionsById: ReadonlyMap<string, PhiRuntimeModuleFormDefinition>;
};

export type PhiCmsActiveRouteTable = {
  area: PhiCmsAreaKey;
  /** By the Page identity the Builder carries: a hash of owner and preset key, so never contested. */
  byPageId: ReadonlyMap<PhiCmsInstanceId, PhiCmsRoutePresetDescriptor>;
  exactByPath: ReadonlyMap<string, PhiCmsRoutePresetDescriptor>;
  /**
   * The routes with parameters, in the order a path is matched against them: more literal segments
   * first, then fewer parameters. An exact route is matched before all of them.
   */
  dynamic: readonly PhiCmsCompiledRoutePattern[];
};
