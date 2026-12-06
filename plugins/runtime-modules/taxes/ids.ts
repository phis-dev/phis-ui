import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import type { PhiRuntimeModuleDefinition } from "../../../types/cms-plugins";
import type { PhiRuntimeModuleId } from "../contracts";
import { createPhiSharedRuntimeDataProviderKey } from "../../../constants/runtime-data-provider-key";
import { createPhiFormId } from "../../../types/form-id";

export const PHI_TAXES_RUNTIME_MODULE_ID =
  `${PHI_SHARED_PACKAGE_NAME}/modules/taxes` as const satisfies PhiRuntimeModuleId;

/**
 * The Module's identity as its Label Sets inherit it (`definePhiRuntimeModuleLabelSet`), stated beside
 * the id so a Label Set a tree reads does not import the definition that imports the tree.
 */
export const PHI_TAXES_RUNTIME_MODULE_IDENTITY = {
  moduleId: PHI_TAXES_RUNTIME_MODULE_ID,
} as const satisfies Pick<PhiRuntimeModuleDefinition, "moduleId" | "sourceLocale">;

export const PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS = {
  /** A rates profile's rows and its registrations. */
  rates: createPhiSharedRuntimeDataProviderKey("tables", "taxes-rates"),
  /** A rates profile's change log. */
  changes: createPhiSharedRuntimeDataProviderKey("tables", "taxes-changes"),
  /** The rate sources, their presets, their order and the schedule they are asked on. */
  sources: createPhiSharedRuntimeDataProviderKey("tables", "taxes-sources"),
  /** The tax ledger. */
  transactions: createPhiSharedRuntimeDataProviderKey("tables", "taxes-transactions"),
  /** The tax report of a period. */
  report: createPhiSharedRuntimeDataProviderKey("tables", "taxes-report"),
  /** The tax Core records for payments under `stated`, and the failed ones' Retry. */
  recordings: createPhiSharedRuntimeDataProviderKey("tables", "taxes-recordings"),
  /** The Site's tax profiles, every one or only the rates profiles (`params.scope`). */
  profiles: createPhiSharedRuntimeDataProviderKey("options", "taxes-profiles"),
} as const;

export const PHI_TAXES_RESOURCE_KEYS = {
  rates: "rates",
  /** A rate row as the change proposal opens on it: its values to change, no day of its own. */
  rateChange: "rate-change",
  registrations: "registrations",
  changes: "changes",
  sources: "sources",
  presets: "presets",
  order: "order",
  schedule: "schedule",
  transactions: "transactions",
  report: "report",
  recordings: "recordings",
} as const;

/** What the profiles Options Provider is asked for (`params.scope`): every profile, or the rates profiles. */
export const PHI_TAXES_PROFILE_SCOPES = { all: "all", rates: "rates" } as const;

/**
 * The binding params a Table hands its Provider: words the Provider writes into a row or a result,
 * already in the reader's language (the Page resolves them from its Label Set).
 */
export const PHI_TAXES_PARAM_KEYS = {
  /** "%1 rows confirmed, %2 changes proposed, ..." -- what Check now answers. */
  syncResultText: "syncResultText",
  /** What Check now answers while the sources were asked less than 10 minutes ago (`429`). */
  rateLimitedText: "rateLimitedText",
  /** What a confirmed change answers where sales were recorded at the old row since its date. */
  recordedSinceText: "recordedSinceText",
  /** What a confirmed change answers otherwise. */
  confirmedText: "confirmedText",
  /** What a Retry answers. */
  retriedText: "retriedText",
  /** "Asked every %1 days" and "Last asked %1", the sources' footer. */
  everyDaysText: "everyDaysText",
  neverAskedText: "neverAskedText",
} as const;

/** The Pages the Module brings, by the keys their nodes' preset ids are derived from. */
export const PHI_TAXES_PAGE_PRESET_KEYS = {
  rates: "accounting-taxes-rates-page",
  changes: "accounting-taxes-changes-page",
  sources: "accounting-taxes-sources-page",
  journal: "accounting-taxes-journal-page",
  report: "accounting-taxes-report-page",
  recordings: "accounting-taxes-recordings-page",
  settings: "accounting-taxes-settings-page",
} as const;

export const PHI_TAXES_FORM_IDS = {
  changeOpen: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "taxes/change-open"),
  changeReplace: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "taxes/change-replace"),
  changeClose: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "taxes/change-close"),
  changeConfirm: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "taxes/change-confirm"),
  changeReject: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "taxes/change-reject"),
  registrationAdd: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "taxes/registration-add"),
  registrationEnd: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "taxes/registration-end"),
  presetImport: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "taxes/preset-import"),
  schedule: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "taxes/schedule"),
} as const;

/** The sidebar entries: one container in the body, its six Pages, and the Settings page. */
export const PHI_TAXES_NAV_ITEM_KEYS = {
  container: "@phis/ui/modules/taxes/nav/accounting/taxes",
  rates: "@phis/ui/modules/taxes/nav/accounting/taxes/rates",
  changes: "@phis/ui/modules/taxes/nav/accounting/taxes/changes",
  sources: "@phis/ui/modules/taxes/nav/accounting/taxes/sources",
  journal: "@phis/ui/modules/taxes/nav/accounting/taxes/journal",
  report: "@phis/ui/modules/taxes/nav/accounting/taxes/report",
  recordings: "@phis/ui/modules/taxes/nav/accounting/taxes/failed-recordings",
  settings: "@phis/ui/modules/taxes/nav/accounting/settings/taxes",
} as const;
