import { PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER } from "../../../constants/core-data-provider-keys";
import { buildPhiSettingsPageShellTree } from "../../regions/presets/phi-settings-page-shell-tree";
import { buildPhiWidgetLabelTranslatorOptions } from "../../widgets/label-sets/runtime-options";
import type { PhiBlockRuntime } from "../../../types";
import type { PhiGlobalTranslatorOptions } from "../../../gateway/tr";
import type { PhiRuntimeDataProviderKey } from "../../../types/runtime-data-provider";
import type { PhiRuntimeModuleId } from "../../../plugins/runtime-modules/contracts";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../types/cms";
import { createPhiPresetCmsInstanceIdMap } from "../../../types/cms-instance-id";
import { PHI_SIGNAL_VALUE_SCHEMAS, createPhiSignalAddress } from "../../../types/signals";
import { PHI_CREDENTIALS_TABLE_PARAM_KEYS, PHI_CREDENTIALS_TABLE_RESOURCE_KEY } from "./constants";
import type { PhiCredentialsPageLabels } from "./labels";

const SYNTHETIC_ADMIN_CREDENTIALS_REGION_IDS = { regionContent: -444 } as const;

const NODE_KEYS = ["widgetCredentialsTable", "widgetCredentialsActions"] as const;

/**
 * A Settings page `Credentials` (`/settings/credentials`): one panel with the Site's secret
 * instances as a Table, and the Widget that holds the dialogs the Table's actions open (create, replace,
 * withdraw, share). Delete is the Provider's, confirmed by the Table; Core refuses it while a credential is
 * bound, and the row disables it before that.
 */
export async function buildPhiCredentialsPageTree({
  page,
  runtime,
  binding,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
  binding: {
    /**
     * `intra` is the Internal Area's Page for an Add-on's Managers: the same Table and dialogs, but without
     * Delete and Share and without the "Shared with" column (those stay Site administrators' in the Admin).
     */
    scope: "admin" | "intra";
    /** The Module that owns the Page, its preset, its Table Provider and its dialog Widget type. */
    ownerModuleId: PhiRuntimeModuleId;
    presetKey: string;
    providerKey: PhiRuntimeDataProviderKey;
    widgetTypeKey: string;
    readLabels: (options: PhiGlobalTranslatorOptions) => Promise<PhiCredentialsPageLabels>;
  };
}): Promise<PhiResolvedCmsPageTree> {
  const { ownerModuleId, presetKey, providerKey, widgetTypeKey } = binding;
  const intra = binding.scope === "intra";
  const routePrefix = intra ? "intra-credentials" : "admin-credentials";
  const labels = await binding.readLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  const ids = createPhiPresetCmsInstanceIdMap({
    domain: "page",
    ownerModuleId,
    presetKey,
  }, [...NODE_KEYS]);
  const tableAddress = createPhiSignalAddress("cms", ids.widgetCredentialsTable);
  const actionsAddress = createPhiSignalAddress("cms", ids.widgetCredentialsActions);
  const statusColors = { active: "success", unused: "default", withdrawn: "warning" } as const;
  const actionRoute = (routeKey: string) => ({
    routeKey,
    capabilityId: "actionActivate",
    scope: "page" as const,
    channel: "action",
    action: "activate" as const,
    valueType: "json" as const,
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
    receiver: actionsAddress,
  });
  const rowDisabled = (valuePath: string) => ({ source: "row", valuePath, operator: "truthy" }) as const;

  return buildPhiSettingsPageShellTree({
    page,
    ownerModuleId,
    presetKey,
    regionId: SYNTHETIC_ADMIN_CREDENTIALS_REGION_IDS.regionContent,
    label: labels.pageTitle,
    panels: [{
      nodeKey: "panelCredentials",
      title: labels.panelTitle,
      description: intra ? labels.intraPanelDescription : labels.panelDescription,
      sections: [
        {
          nodeKey: "widgetCredentialsTable",
          typeKey: "table",
          label: labels.tableLabel,
          config: {
            source: {
              providerKey,
              resourceKey: PHI_CREDENTIALS_TABLE_RESOURCE_KEY,
              params: {
                [PHI_CREDENTIALS_TABLE_PARAM_KEYS.publicFieldText]: labels.publicFieldLine,
                [PHI_CREDENTIALS_TABLE_PARAM_KEYS.deleteBoundText]: labels.secret.errorConflictBound,
              },
            },
            presentation: {
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                { key: "label", fieldKey: "label", title: labels.columns.label, sizing: { mode: "content" }, sticky: "left" },
                { key: "kind", fieldKey: "kindLabel", title: labels.columns.kind, sizing: { mode: "content" } },
                { key: "addon", fieldKey: "addonName", title: labels.columns.addon, sizing: { mode: "content" } },
                {
                  key: "status",
                  fieldKey: "status",
                  title: labels.columns.status,
                  renderer: "badge",
                  valueMap: labels.statuses,
                  tagColorMap: statusColors,
                  sizing: { mode: "content" },
                },
                { key: "version", fieldKey: "version", title: labels.columns.version, align: "right", sizing: { mode: "content" } },
                { key: "rotatedAt", fieldKey: "rotatedAt", title: labels.columns.rotated, renderer: "datetime", sizing: { mode: "content" } },
                { key: "lastReadAt", fieldKey: "lastReadAt", title: labels.columns.used, renderer: "datetime", sizing: { mode: "content" } },
                { key: "boundLabel", fieldKey: "boundLabel", title: labels.columns.bound, sizing: { mode: "fill", minWidth: 160 } },
                ...(intra ? [] : [{
                  key: "sharedWith",
                  fieldKey: "sharedWith",
                  title: labels.columns.shared,
                  renderer: "tags" as const,
                  valueLabelsProvider: PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER,
                  sizing: { mode: "fill" as const, minWidth: 128 },
                }]),
                { key: "publicFields", fieldKey: "publicFields", title: labels.columns.publicFields, sizing: { mode: "fill", minWidth: 160 } },
              ],
              emptyState: { title: labels.emptyTitle, description: intra ? labels.intraEmptyText : labels.emptyText },
              footer: { template: labels.footer, values: [{ key: "total", value: { source: "core", fieldKey: "totalRows" } }] },
              controlSize: "small",
            },
            features: {
              search: { enabled: true, placeholder: labels.searchPlaceholder, debounceMs: 250 },
              filters: [{
                key: "status",
                type: "select",
                label: labels.filterStatus,
                defaultValue: "all",
                options: [
                  { value: "all", label: labels.filterStatusAll },
                  { value: "active", label: labels.statuses.active },
                  { value: "unused", label: labels.statuses.unused },
                  { value: "withdrawn", label: labels.statuses.withdrawn },
                ],
              }],
              pagination: { enabled: false },
              tools: { mode: "self-contained", reload: true },
              actions: {
                toolbar: [{ key: "create", label: labels.actions.create, icon: "plus", display: "icon", mode: "primary", execution: "signal" }],
                row: [
                  { key: "replace", label: labels.actions.replace, icon: "edit", display: "icon", execution: "signal", disabledWhen: rowDisabled("replaceDisabled") },
                  ...(intra ? [] : [{ key: "share", label: labels.actions.share, icon: "share-alt", display: "icon" as const, execution: "signal" as const, disabledWhen: rowDisabled("shareDisabled") }]),
                  { key: "withdraw", label: labels.actions.withdraw, icon: "stop", display: "icon", mode: "danger", execution: "signal", disabledWhen: rowDisabled("withdrawDisabled") },
                  ...(intra ? [] : [
                    {
                      key: "delete",
                      label: labels.actions.delete,
                      icon: "delete",
                      display: "icon",
                      mode: "danger",
                      execution: "provider",
                      disabledWhen: rowDisabled("deleteDisabled"),
                      confirm: {
                        title: labels.delete.title,
                        description: labels.delete.text,
                        okText: labels.delete.ok,
                        cancelText: labels.confirmCancel,
                      },
                    },
                  ]),
                ],
              },
            },
            signalRoutes: {
              // One announcement per action, to the one Widget that decides by the action's key.
              emits: [actionRoute(`${routePrefix}-table-actions`)],
              listens: [{
                routeKey: `${routePrefix}-table-reload`,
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
          nodeKey: "widgetCredentialsActions",
          typeKey: widgetTypeKey,
          label: "credential dialogs",
          config: {
            signalRoutes: {
              listens: [{
                routeKey: `${routePrefix}-actions-listen`,
                capabilityId: "tableAction",
                scope: "page",
                channel: "action",
                action: "activate",
                valueType: "json",
                valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
                receiver: actionsAddress,
              }],
              emits: [{
                routeKey: `${routePrefix}-changed`,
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
