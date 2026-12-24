import { buildPhiSettingsPageShellTree } from "../../../../components/regions/presets/phi-settings-page-shell-tree";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import type { PhiBlockRuntime } from "../../../../types";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import { createPhiSignalAddress, PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import {
  PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_ADMIN_RUNTIME_MODULE_ID,
  PHI_ADMIN_WELL_KNOWN_PAGE_PRESET_KEY,
  PHI_ADMIN_WELL_KNOWN_RESOURCE_KEY,
} from "../ids";
import { getPhiAdminWellKnownLabels } from "./admin-well-known-label-set";

const SYNTHETIC_ADMIN_WELL_KNOWN_REGION_IDS = { regionContent: -445 } as const;

/**
 * The Settings page `Well-known files` (`/settings/well-known`): the Site's `.well-known` files as a Table,
 * and the Widget that holds the upload dialog its toolbar and row actions open. Remove is the Provider's,
 * confirmed by the Table. The page reads nothing on the server but its words.
 */
export async function buildPhiDefaultAdminWellKnownPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const labels = await getPhiAdminWellKnownLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  const ids = createPhiPresetCmsInstanceIdMap(
    { domain: "page", ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID, presetKey: PHI_ADMIN_WELL_KNOWN_PAGE_PRESET_KEY },
    ["widgetWellKnownTable", "widgetWellKnownActions"],
  );
  const tableAddress = createPhiSignalAddress("cms", ids.widgetWellKnownTable);
  const actionsAddress = createPhiSignalAddress("cms", ids.widgetWellKnownActions);
  const refusals = {
    failed: labels.error_failed,
    invalid_name: labels.error_invalid_name,
    not_found: labels.error_not_found,
  };
  const actionRoute = {
    routeKey: "admin-well-known-table-actions",
    capabilityId: "actionActivate",
    scope: "page" as const,
    channel: "action",
    action: "activate" as const,
    valueType: "json" as const,
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
    receiver: actionsAddress,
  };

  return buildPhiSettingsPageShellTree({
    page,
    ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
    presetKey: PHI_ADMIN_WELL_KNOWN_PAGE_PRESET_KEY,
    regionId: SYNTHETIC_ADMIN_WELL_KNOWN_REGION_IDS.regionContent,
    label: labels.page_title,
    panels: [{
      nodeKey: "panelWellKnown",
      title: labels.panel_title,
      description: labels.panel_description,
      sections: [
        {
          nodeKey: "widgetWellKnownTable",
          typeKey: "table",
          label: labels.panel_title,
          config: {
            source: {
              providerKey: PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS.wellKnown,
              resourceKey: PHI_ADMIN_WELL_KNOWN_RESOURCE_KEY,
              params: { words: refusals },
            },
            presentation: {
              controlSize: "small",
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                { key: "name", fieldKey: "name", title: labels.column_name, renderer: "code", sizing: { mode: "fill", minWidth: 200 } },
                { key: "contentType", fieldKey: "contentType", title: labels.column_type, sizing: { mode: "content" } },
                { key: "bytes", fieldKey: "bytes", title: labels.column_bytes, align: "right", sizing: { mode: "content" } },
                { key: "updatedAt", fieldKey: "updatedAt", title: labels.column_updated, renderer: "datetime", sizing: { mode: "content" } },
              ],
              emptyState: { title: labels.empty, description: "" },
              footer: { template: labels.footer, values: [{ key: "total", value: { source: "core", fieldKey: "totalRows" } }] },
            },
            features: {
              pagination: { enabled: false },
              sorting: { mode: "none" },
              tools: { mode: "self-contained", reload: true },
              actions: {
                toolbar: [{ key: "upload", label: labels.upload_label, icon: "antd:upload", display: "icon", mode: "primary", execution: "signal" }],
                row: [
                  { key: "replace", label: labels.replace_label, icon: "edit", display: "icon", execution: "signal" },
                  {
                    key: "remove",
                    label: labels.remove_label,
                    icon: "antd:delete",
                    display: "icon",
                    mode: "danger",
                    execution: "provider",
                    confirm: {
                      title: labels.remove_title,
                      description: labels.remove_text,
                      okText: labels.remove_ok,
                      cancelText: labels.cancel,
                    },
                  },
                ],
              },
            },
            signalRoutes: {
              emits: [actionRoute],
              listens: [{
                routeKey: "admin-well-known-table-reload",
                capabilityId: "reload",
                scope: "page",
                channel: "reload",
                action: "activate",
                valueType: "none",
                receiver: tableAddress,
              }],
            },
          },
        },
        {
          nodeKey: "widgetWellKnownActions",
          typeKey: "well-known-actions",
          label: "well-known file dialog",
          config: {
            signalRoutes: {
              listens: [{
                routeKey: "admin-well-known-actions-listen",
                capabilityId: "tableAction",
                scope: "page",
                channel: "action",
                action: "activate",
                valueType: "json",
                valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
                receiver: actionsAddress,
              }],
              emits: [{
                routeKey: "admin-well-known-changed",
                capabilityId: "changed",
                scope: "page",
                channel: "reload",
                action: "activate",
                valueType: "none",
                receiver: tableAddress,
              }],
            },
          },
        },
      ],
    }],
  });
}
