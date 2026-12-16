export type PhiInspectorWidgetLabels = {
  region: string;
  layout: string;
  surface: string;
  widget: string;
  sections: {
    settings: string;
    geometry: string;
    anchor: string;
    viewport: string;
    padding: string;
    background: string;
    border: string;
    shadow: string;
    surface: string;
    signals: string;
    visibility: string;
  };
  /** Which Pages a Shell Region stands on, and how `header_top` comes into view. */
  regionVisibility: PhiInspectorRegionVisibilityLabels;
  /** The style switch of a Surface: no look, a named look, or values of the author's own. */
  surfaceStyle: {
    title: string;
    none: string;
    card: string;
    wash: string;
    custom: string;
  };
  /** The mode a Surface draws its content in (`tone`). */
  tone: {
    title: string;
    inherit: string;
    light: string;
    dark: string;
    inverse: string;
    /** The switch that gives a Surface a ground of its own in dark mode (`PhiSurface.backgroundDark`). */
    backgroundPerMode: string;
  };
  /**
   * A Grid's columns -- how many slots a row holds at each width, and where one slot stands -- and a
   * Masonry's, which has columns but no rows.
   */
  grid: {
    columns: string;
    masonryColumns: string;
    distribution: string;
    slot: string;
    profiles: { compact: string; medium: string; wide: string };
  };
  /**
   * What the Inspector's field controls say of their own, beside the words a plugin gives its fields:
   * an empty list, an add button, a placeholder nobody declared. A plugin's own texts are translated
   * with its catalog (`plugin-meta-labels.server.ts`); these belong to the Inspector and sit here.
   */
  fields: PhiInspectorFieldLabels;
};

export type PhiInspectorRegionVisibilityLabels = {
  pages: string;
  all: string;
  root: string;
  include: string;
  exclude: string;
  entries: string;
  entriesPlaceholder: string;
  landing: string;
  reveal: string;
  always: string;
  hover: string;
  scrollUp: string;
  pageOwned: string;
  /** How far the Page's `content` reaches up into its Hero (`PhiCmsRegionConfig.heroOverlap`). */
  heroOverlap: string;
  /** `sider_left` opens as a drawer on a phone: on unless `PhiCmsFlags.MobileColumn` is set. */
  siderMobileDrawer: string;
  /** A Sider folds to a collapse bar (`PhiCmsFlags.Collapsible`). */
  siderCollapsible: string;
  /** A Sider's collapse bar shows the Site's Brand at its start (`PhiCmsRegionConfig.collapseBarBrand`). */
  siderBrand: string;
  siderBrandDescription: string;
  /** The distance from a Sider's starting edge to its collapse bar Brand (`PhiCmsRegionConfig.collapseBarBrandInset`). */
  siderBrandInset: string;
  siderBrandInsetDescription: string;
  siderBrandNone: string;
  siderBrandLogo: string;
  siderBrandWordmark: string;
  siderBrandLockup: string;
};

export type PhiInspectorLinkTargetLabels = {
  none: string;
  page: string;
  external: string;
  pagePlaceholder: string;
  landingPage: string;
  externalPlaceholder: string;
  newTab: string;
};

export type PhiInspectorFieldLabels = {
  typeOrSelect: string;
  noMatchingOptions: string;
  noItems: string;
  addItem: string;
  remove: string;
  edit: string;
  conditions: string;
  conditionMatch: string;
  conditionMatchAll: string;
  conditionMatchAny: string;
  conditionGroupIncomplete: string;
  width: string;
  height: string;
  staticOptions: string;
  staticEntries: string;
  selectDataProvider: string;
  selectTreeResource: string;
  selectCollectionResource: string;
  selectTableResource: string;
  selectCalendar: string;
  selectVideoProvider: string;
  selectRecordField: string;
  /** The first entry of a record-field select: the Widget shows its own content. */
  recordFieldNone: string;
  /** The switch that leaves a Widget's own words as written (`NoTranslate`). */
  translateText: string;
  linkTarget: PhiInspectorLinkTargetLabels;
};

export const PHI_INSPECTOR_WIDGET_DEFAULT_LABELS: PhiInspectorWidgetLabels = {
  region: "Region",
  layout: "Layout",
  surface: "Surface",
  widget: "Widget",
  sections: {
    settings: "Settings",
    geometry: "Geometry",
    anchor: "Anchor",
    viewport: "Viewport",
    padding: "Paddings",
    background: "Background",
    border: "Border",
    shadow: "Shadow",
    surface: "Surface",
    signals: "Signals",
    visibility: "Visibility",
  },
  regionVisibility: {
    pages: "Stands on",
    all: "Every page",
    root: "The Area's start page",
    include: "Only these pages",
    exclude: "Every page but these",
    entries: "Pages",
    entriesPlaceholder: "Choose Pages or folders",
    landing: "(Landing page)",
    reveal: "Comes into view",
    always: "Always",
    hover: "At the top edge",
    scrollUp: "When scrolling up",
    pageOwned: "This Region belongs to its Page and stands on that Page alone.",
    heroOverlap: "Reaches into the Hero",
    siderMobileDrawer: "On a phone, opens from the menu button",
    siderCollapsible: "Collapsible",
    siderBrand: "Brand",
    siderBrandDescription: "Site brand beside the collapse button; hidden while collapsed",
    siderBrandInset: "Brand inset",
    siderBrandInsetDescription: "Distance from the sidebar's edge to the brand",
    siderBrandNone: "Nothing",
    siderBrandLogo: "Logo only",
    siderBrandWordmark: "Wordmark only",
    siderBrandLockup: "Logo and wordmark",
  },
  surfaceStyle: {
    title: "Style",
    none: "None",
    card: "Card",
    wash: "Wash",
    custom: "Custom",
  },
  tone: {
    title: "Mode",
    inherit: "Page",
    light: "Light",
    dark: "Dark",
    inverse: "Inverse",
    backgroundPerMode: "Own background in dark mode",
  },
  grid: {
    columns: "Slots per row",
    masonryColumns: "Columns",
    distribution: "Distribution",
    slot: "Slot",
    profiles: { compact: "Narrow", medium: "Medium", wide: "Wide" },
  },
  fields: {
    typeOrSelect: "Type or select value",
    noMatchingOptions: "No matching options",
    noItems: "No items",
    addItem: "Add item",
    remove: "Remove",
    edit: "Edit",
    conditions: "Conditions",
    conditionMatch: "Match",
    conditionMatchAll: "All conditions",
    conditionMatchAny: "Any condition",
    conditionGroupIncomplete: "Not saved until every condition is complete: a Controller condition needs its Controller Address.",
    width: "Width",
    height: "Height",
    staticOptions: "Static options",
    staticEntries: "Static entries",
    selectDataProvider: "Select a data provider",
    selectTreeResource: "Select a Tree resource",
    selectCollectionResource: "Select a Collection resource",
    selectTableResource: "Select a Table resource",
    selectCalendar: "Select a calendar",
    selectVideoProvider: "Select a video provider",
    selectRecordField: "Select a field of the page's record",
    recordFieldNone: "None",
    translateText: "Translate text",
    linkTarget: {
      none: "None",
      page: "Page",
      external: "Address",
      pagePlaceholder: "Select Page",
      landingPage: "(Landing page)",
      /* Not a word: the start of an address, the same in every language. */
      externalPlaceholder: "https://",
      newTab: "Open in a new tab",
    },
  },
};
