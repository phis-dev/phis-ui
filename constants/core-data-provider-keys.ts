import { createPhiSharedRuntimeDataProviderKey } from "./runtime-data-provider-key";

/**
 * The data providers every Site has, by the shared names they are registered under.
 *
 * Foundation vocabulary rather than the Core Module's: the keys live in the shared namespace, the
 * providers behind them sit with the shared Widget clients, and Foundation code -- the Layouts' spacing
 * fields -- names them. A Module's own fields may name them too.
 */
export const PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS = {
  spacingScale: createPhiSharedRuntimeDataProviderKey("options", "spacing-scale"),
  siteLocales: createPhiSharedRuntimeDataProviderKey("options", "core-site-locales"),
  contentTable: createPhiSharedRuntimeDataProviderKey("tables", "content"),
  /** Every content kind's entries, one resource per kind (`CONTENT_ENTRIES.md`). */
  contentEntries: createPhiSharedRuntimeDataProviderKey("tables", "content-entries"),
  /** The tags one kind's entries already carry; the field names the kind in `config.kind`. */
  contentEntryTags: createPhiSharedRuntimeDataProviderKey("options", "content-entry-tags"),
  /** Who an entry of a kind may be attributed to; the field names the kind in `config.kind`. */
  contentEntryAuthors: createPhiSharedRuntimeDataProviderKey("options", "content-entry-authors"),
  /** The categories an entry of a kind may be filed under; the field names the kind in `config.kind`. */
  contentEntryCategoryOptions: createPhiSharedRuntimeDataProviderKey("options", "content-entry-categories"),
  /** Every content kind's categories, one resource per kind, as the Publisher keeps them. */
  contentEntryCategories: createPhiSharedRuntimeDataProviderKey("tables", "content-entry-categories"),
  /** One published entry and its relatives, read on the server; the binding names the kind and slug. */
  contentEntry: createPhiSharedRuntimeDataProviderKey("records", "content-entry"),
  /**
   * The Site's members, for a select that names a person by user id -- a licence granted on somebody's
   * behalf: searched by name or address on the server, a page at a time, each option the user id as
   * text and the name the person is shown under. For staff holding the Site access `accounting` or
   * `support`; anybody else is refused by Core and gets no options (FORMS.md, "Options providers").
   */
  siteMembers: createPhiSharedRuntimeDataProviderKey("options", "core-site-members"),
  /**
   * The Site's installed Add-ons: each option the Add-on id and its manifest `name` (the id where it
   * names none). One list for every Staff account (Core `GET /api/site/addons`); a Table column
   * names an Add-on id through it (`valueLabelsProvider`) and a select filter offers it.
   */
  installedAddons: createPhiSharedRuntimeDataProviderKey("options", "core-installed-addons"),
} as const;

/**
 * How many characters Core's Site member picker (`siteMembers`) waits for before it asks: three. A
 * Site of many thousand members answers two characters with a page of people nobody was looking for,
 * and the route reads every one of them to find it (owner, 2026-11-26). Every field on the picker states
 * it -- `search: { enabled: true, minChars: PHI_SITE_MEMBER_SEARCH_MIN_CHARS }` -- in a Module too.
 */
export const PHI_SITE_MEMBER_SEARCH_MIN_CHARS = 3;

/**
 * The Options Provider binding that names an Add-on id: for a Table column or Record field
 * (`valueLabelsProvider`) and for a select filter (`optionsProvider`).
 */
export const PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER = {
  providerKey: PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS.installedAddons,
} as const;
