function buildNamespacedTypeKey(pluginKey: string, typeKey: string) {
  return `${pluginKey}/${typeKey}`;
}

function defineWidgetType(pluginKey: string, typeKey: string) {
  return buildNamespacedTypeKey(pluginKey, typeKey);
}

const PHI_CMS_WIDGET_PLUGIN_KEY_BASE = "@phis/ui/modules";

/**
 * A Widget type is namespaced by the module that owns it, so loading a module loads its Widgets and
 * nothing else names them. The owner comes from the runtime module catalog, which refuses two modules
 * claiming one type.
 */
const PHI_CMS_WIDGET_PLUGIN_KEYS = {
  "admin": `${PHI_CMS_WIDGET_PLUGIN_KEY_BASE}/admin/widgets`,
  "asset": `${PHI_CMS_WIDGET_PLUGIN_KEY_BASE}/asset/widgets`,
  "auth": `${PHI_CMS_WIDGET_PLUGIN_KEY_BASE}/auth/widgets`,
  "avatar": `${PHI_CMS_WIDGET_PLUGIN_KEY_BASE}/avatar/widgets`,
  "builder": `${PHI_CMS_WIDGET_PLUGIN_KEY_BASE}/builder/widgets`,
  "cdn": `${PHI_CMS_WIDGET_PLUGIN_KEY_BASE}/cdn/widgets`,
  "core": `${PHI_CMS_WIDGET_PLUGIN_KEY_BASE}/core/widgets`,
  "news": `${PHI_CMS_WIDGET_PLUGIN_KEY_BASE}/news/widgets`,
  "observability": `${PHI_CMS_WIDGET_PLUGIN_KEY_BASE}/observability/widgets`,
  "search": `${PHI_CMS_WIDGET_PLUGIN_KEY_BASE}/search/widgets`,
  "theme": `${PHI_CMS_WIDGET_PLUGIN_KEY_BASE}/theme/widgets`,
  "threads": `${PHI_CMS_WIDGET_PLUGIN_KEY_BASE}/threads/widgets`,
  "video": `${PHI_CMS_WIDGET_PLUGIN_KEY_BASE}/video/widgets`,
} as const;

const PHI_CMS_WIDGET_MODULE_BY_TYPE_KEY: Readonly<Record<string, keyof typeof PHI_CMS_WIDGET_PLUGIN_KEYS>> = {
  "account": "core",
  "account-avatar": "avatar",
  "account-avatar-picker": "avatar",
  "area-upload": "asset",
  "slot-upload": "core",
  "asset-focal-rect": "asset",
  "auth-logout": "auth",
  "auth-methods": "auth",
  "auth-passkey-enrolment": "auth",
  "auth-security": "auth",
  "auth-totp-enrolment": "auth",
  "auth-workflow": "auth",
  "brand": "core",
  "breadcrumb": "core",
  "builder-brand-background-controls": "theme",
  "builder-brand-identity-controls": "theme",
  "builder-brand-style-controls": "theme",
  "builder-brand-theme-controls": "theme",
  "builder-brand-theme-preview": "theme",
  "builder-inspector-header": "builder",
  "builder-layout-anchor-inspector": "builder",
  "builder-layout-padding-inspector": "builder",
  "builder-layout-settings-inspector": "builder",
  "builder-layout-signals-inspector": "builder",
  "builder-layout-surface-inspector": "builder",
  "builder-layout-viewport-inspector": "builder",
  "builder-mode-switch": "builder",
  "builder-pages-workspace": "builder",
  "builder-region-geometry-inspector": "builder",
  "builder-region-padding-inspector": "builder",
  "builder-region-surface-inspector": "builder",
  "builder-region-viewport-inspector": "builder",
  "builder-region-visibility-inspector": "builder",
  "builder-shells-workspace": "builder",
  "builder-widget-geometry-inspector": "builder",
  "builder-widget-settings-inspector": "builder",
  "builder-widget-signals-inspector": "builder",
  "builder-widget-surface-inspector": "builder",
  "builder-widget-viewport-inspector": "builder",
  "button": "core",
  "card": "core",
  "cdn-upload": "cdn",
  "secret-instance-actions": "admin",
  "cascader": "core",
  "checkbox": "core",
  "checkbox-group": "core",
  "collection-view": "core",
  "color": "core",
  "command-toolbar": "core",
  "date-input": "core",
  "description": "core",
  "draft-status": "core",
  "developer-builder-pages-header": "builder",
  "dimension": "core",
  "entry-detail": "core",
  "entry-header": "core",
  "entry-list": "core",
  "float-button": "core",
  "form": "core",
  "gallery": "core",
  "header-navigation": "core",
  "hello-world": "builder",
  "html": "core",
  "icon": "core",
  "image": "core",
  "image-inspector": "asset",
  "video-embed": "video",
  "input": "core",
  "length": "core",
  "locale": "core",
  "markdown": "core",
  "markdown-toc": "core",
  "media-picker": "asset",
  "multi-select": "core",
  "number-input": "core",
  "otp": "core",
  "page-title": "core",
  "pagination": "core",
  "quick-links": "core",
  "record": "core",
  "rate": "core",
  "result": "core",
  "search-box": "search",
  "search-results": "search",
  "segmented": "core",
  "select-box": "core",
  "sidebar-navigation": "core",
  "form-preview": "core",
  "simple-text": "core",
  "slider": "core",
  "spacer": "core",
  "steps": "core",
  "structure-region": "builder",
  "switch": "core",
  "theme-mode-switch": "core",
  "tour-button": "core",
  "tab-bar": "core",
  "table": "core",
  "test-block": "builder",
  "thread-conversation": "core",
  "timeline": "core",
  "tree": "core",
};

export function resolvePhiCmsWidgetPluginKey(typeKey: string): string {
  const moduleKey = PHI_CMS_WIDGET_MODULE_BY_TYPE_KEY[typeKey];
  if (!moduleKey) {
    throw new Error(`Unknown CMS widget type key "${typeKey}".`);
  }
  return PHI_CMS_WIDGET_PLUGIN_KEYS[moduleKey];
}

export const PhiCmsWidgetType = {
  Account: defineWidgetType(resolvePhiCmsWidgetPluginKey("account"), "account"),
  Brand: defineWidgetType(resolvePhiCmsWidgetPluginKey("brand"), "brand"),
  Card: defineWidgetType(resolvePhiCmsWidgetPluginKey("card"), "card"),
  Breadcrumb: defineWidgetType(resolvePhiCmsWidgetPluginKey("breadcrumb"), "breadcrumb"),
  Button: defineWidgetType(resolvePhiCmsWidgetPluginKey("button"), "button"),
  Dimension: defineWidgetType(resolvePhiCmsWidgetPluginKey("dimension"), "dimension"),
  DateInput: defineWidgetType(resolvePhiCmsWidgetPluginKey("date-input"), "date-input"),
  Length: defineWidgetType(resolvePhiCmsWidgetPluginKey("length"), "length"),
  Input: defineWidgetType(resolvePhiCmsWidgetPluginKey("input"), "input"),
  NumberInput: defineWidgetType(resolvePhiCmsWidgetPluginKey("number-input"), "number-input"),
  Otp: defineWidgetType(resolvePhiCmsWidgetPluginKey("otp"), "otp"),
  Slider: defineWidgetType(resolvePhiCmsWidgetPluginKey("slider"), "slider"),
  Rate: defineWidgetType(resolvePhiCmsWidgetPluginKey("rate"), "rate"),
  Checkbox: defineWidgetType(resolvePhiCmsWidgetPluginKey("checkbox"), "checkbox"),
  CheckboxGroup: defineWidgetType(resolvePhiCmsWidgetPluginKey("checkbox-group"), "checkbox-group"),
  MultiSelect: defineWidgetType(resolvePhiCmsWidgetPluginKey("multi-select"), "multi-select"),
  Cascader: defineWidgetType(resolvePhiCmsWidgetPluginKey("cascader"), "cascader"),
  Color: defineWidgetType(resolvePhiCmsWidgetPluginKey("color"), "color"),
  CommandToolbar: defineWidgetType(resolvePhiCmsWidgetPluginKey("command-toolbar"), "command-toolbar"),
  Image: defineWidgetType(resolvePhiCmsWidgetPluginKey("image"), "image"),
  Description: defineWidgetType(resolvePhiCmsWidgetPluginKey("description"), "description"),
  DraftStatus: defineWidgetType(resolvePhiCmsWidgetPluginKey("draft-status"), "draft-status"),
  Form: defineWidgetType(resolvePhiCmsWidgetPluginKey("form"), "form"),
  FormPreview: defineWidgetType(resolvePhiCmsWidgetPluginKey("form-preview"), "form-preview"),
  Gallery: defineWidgetType(resolvePhiCmsWidgetPluginKey("gallery"), "gallery"),
  HeaderNavigation: defineWidgetType(resolvePhiCmsWidgetPluginKey("header-navigation"), "header-navigation"),
  Locale: defineWidgetType(resolvePhiCmsWidgetPluginKey("locale"), "locale"),
  Markdown: defineWidgetType(resolvePhiCmsWidgetPluginKey("markdown"), "markdown"),
  MarkdownToc: defineWidgetType(resolvePhiCmsWidgetPluginKey("markdown-toc"), "markdown-toc"),
  TabBar: defineWidgetType(resolvePhiCmsWidgetPluginKey("tab-bar"), "tab-bar"),
  CollectionView: defineWidgetType(resolvePhiCmsWidgetPluginKey("collection-view"), "collection-view"),
  Table: defineWidgetType(resolvePhiCmsWidgetPluginKey("table"), "table"),
  Tree: defineWidgetType(resolvePhiCmsWidgetPluginKey("tree"), "tree"),
  AreaUpload: defineWidgetType(resolvePhiCmsWidgetPluginKey("area-upload"), "area-upload"),
  SlotUpload: defineWidgetType(resolvePhiCmsWidgetPluginKey("slot-upload"), "slot-upload"),
  CdnUpload: defineWidgetType(resolvePhiCmsWidgetPluginKey("cdn-upload"), "cdn-upload"),
  SecretInstanceActions: defineWidgetType(resolvePhiCmsWidgetPluginKey("secret-instance-actions"), "secret-instance-actions"),
  ImageInspector: defineWidgetType(resolvePhiCmsWidgetPluginKey("image-inspector"), "image-inspector"),
  AssetFocalRect: defineWidgetType(resolvePhiCmsWidgetPluginKey("asset-focal-rect"), "asset-focal-rect"),
  MediaPicker: defineWidgetType(resolvePhiCmsWidgetPluginKey("media-picker"), "media-picker"),
  AccountAvatar: defineWidgetType(resolvePhiCmsWidgetPluginKey("account-avatar"), "account-avatar"),
  AccountAvatarPicker: defineWidgetType(resolvePhiCmsWidgetPluginKey("account-avatar-picker"), "account-avatar-picker"),
  ThreadConversation: defineWidgetType(resolvePhiCmsWidgetPluginKey("thread-conversation"), "thread-conversation"),
  EntryList: defineWidgetType(resolvePhiCmsWidgetPluginKey("entry-list"), "entry-list"),
  EntryDetail: defineWidgetType(resolvePhiCmsWidgetPluginKey("entry-detail"), "entry-detail"),
  EntryHeader: defineWidgetType(resolvePhiCmsWidgetPluginKey("entry-header"), "entry-header"),
  VideoEmbed: defineWidgetType(resolvePhiCmsWidgetPluginKey("video-embed"), "video-embed"),
  TourButton: defineWidgetType(resolvePhiCmsWidgetPluginKey("tour-button"), "tour-button"),
  Result: defineWidgetType(resolvePhiCmsWidgetPluginKey("result"), "result"),
  SearchBox: defineWidgetType(resolvePhiCmsWidgetPluginKey("search-box"), "search-box"),
  SearchResults: defineWidgetType(resolvePhiCmsWidgetPluginKey("search-results"), "search-results"),
  Pagination: defineWidgetType(resolvePhiCmsWidgetPluginKey("pagination"), "pagination"),
  Segmented: defineWidgetType(resolvePhiCmsWidgetPluginKey("segmented"), "segmented"),
  SelectBox: defineWidgetType(resolvePhiCmsWidgetPluginKey("select-box"), "select-box"),
  Spacer: defineWidgetType(resolvePhiCmsWidgetPluginKey("spacer"), "spacer"),
  Steps: defineWidgetType(resolvePhiCmsWidgetPluginKey("steps"), "steps"),
  Timeline: defineWidgetType(resolvePhiCmsWidgetPluginKey("timeline"), "timeline"),
  FloatButton: defineWidgetType(resolvePhiCmsWidgetPluginKey("float-button"), "float-button"),
  Switch: defineWidgetType(resolvePhiCmsWidgetPluginKey("switch"), "switch"),
  ThemeModeSwitch: defineWidgetType(
    resolvePhiCmsWidgetPluginKey("theme-mode-switch"),
    "theme-mode-switch",
  ),
  Html: defineWidgetType(resolvePhiCmsWidgetPluginKey("html"), "html"),
  SidebarNavigation: defineWidgetType(resolvePhiCmsWidgetPluginKey("sidebar-navigation"), "sidebar-navigation"),
  HelloWorld: defineWidgetType(resolvePhiCmsWidgetPluginKey("hello-world"), "hello-world"),
  TestBlock: defineWidgetType(resolvePhiCmsWidgetPluginKey("test-block"), "test-block"),
  Icon: defineWidgetType(resolvePhiCmsWidgetPluginKey("icon"), "icon"),
  SimpleText: defineWidgetType(resolvePhiCmsWidgetPluginKey("simple-text"), "simple-text"),
  PageTitle: defineWidgetType(resolvePhiCmsWidgetPluginKey("page-title"), "page-title"),
  QuickLinks: defineWidgetType(resolvePhiCmsWidgetPluginKey("quick-links"), "quick-links"),
  Record: defineWidgetType(resolvePhiCmsWidgetPluginKey("record"), "record"),
} as const;

export function buildPhiCmsWidgetNamespacedTypeKey(pluginKey: string, typeKey: string) {
  return buildNamespacedTypeKey(pluginKey, typeKey);
}

export function splitPhiCmsWidgetNamespacedTypeKey(namespacedTypeKey: string) {
  const index = namespacedTypeKey.lastIndexOf("/");
  if (index <= 0 || index === namespacedTypeKey.length - 1) {
    throw new Error(`Invalid CMS widget type key "${namespacedTypeKey}".`);
  }

  return {
    pluginKey: namespacedTypeKey.slice(0, index),
    typeKey: namespacedTypeKey.slice(index + 1),
  };
}
