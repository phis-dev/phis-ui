import { createPhiPresetCmsInstanceIdMap } from "../../../types/cms-instance-id";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID } from "../../../plugins/runtime-modules/user-management/ids";

const USER_MANAGEMENT_PAGE_PRESET = {
  domain: "page",
  ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
  presetKey: "admin-users-page",
} as const;

export const PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS = createPhiPresetCmsInstanceIdMap(
  USER_MANAGEMENT_PAGE_PRESET,
  ["layoutCreate", "layoutCreateFooter", "layoutEdit", "layoutEditFooter", "layoutHistory", "layoutAccess", "layoutTokens", "layoutIdentities"],
);

export const PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS = createPhiPresetCmsInstanceIdMap(
  USER_MANAGEMENT_PAGE_PRESET,
  ["overlayCreate", "overlayEdit", "overlayHistory", "overlayAccess", "overlayTokens", "overlayIdentities"],
);

export const PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS = createPhiPresetCmsInstanceIdMap(
  USER_MANAGEMENT_PAGE_PRESET,
  [
    "widgetTable",
    "widgetCreateForm",
    "widgetCreateCommands",
    "widgetEditForm",
    "widgetEditCommands",
    "widgetHistoryTable",
    "widgetAccessTable",
    "widgetTokensTable",
    "widgetIdentitiesTable",
  ],
);

const STAFF_ACCESS_PAGE_PRESET = {
  domain: "page",
  ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
  presetKey: "intra-access-page",
} as const;

/** The Staff access page: everybody on the chosen Add-on, the selected person's own grant, the grant dialog. */
export const PHI_USER_MANAGEMENT_STAFF_ACCESS_PAGE_IDS = {
  widgets: createPhiPresetCmsInstanceIdMap(STAFF_ACCESS_PAGE_PRESET, [
    "widgetHolders",
    "widgetAccess",
    "widgetGrantForm",
    "widgetGrantCommands",
  ]),
  overlays: createPhiPresetCmsInstanceIdMap(STAFF_ACCESS_PAGE_PRESET, ["overlayGrant"]),
  layouts: createPhiPresetCmsInstanceIdMap(STAFF_ACCESS_PAGE_PRESET, ["layoutGrant", "layoutGrantFooter"]),
};
