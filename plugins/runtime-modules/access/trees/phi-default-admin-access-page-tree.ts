import { PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER } from "../../../../constants/core-data-provider-keys";
import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime, PhiFormDescriptor } from "../../../../types";
import {
  buildPhiSettingsPageShellTree,
  type PhiSettingsPageShellOverlay,
} from "../../../../components/regions/presets/phi-settings-page-shell-tree";
import { createPhiSignalAddress, PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import {
  PHI_ACCESS_ADMIN_PAGE_PRESET_KEY,
  PHI_ACCESS_GRANT_ACTION_KEY,
  PHI_ACCESS_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_ACCESS_RUNTIME_MODULE_ID,
  PHI_ACCESS_TABLE_RESOURCE_KEYS as RESOURCES,
} from "../ids";
import { PHI_ACCESS_FORM_IDS, PHI_ACCESS_RUNTIME_MODULE_FORMS } from "../forms";
import { getPhiAdminAccessLabels } from "./admin-access-label-set";

const REGION_CONTENT_ID = -489;

/*
 * The shell derives Overlay, Layout and Widget instance ids from the node keys; the same derivation here
 * yields the addresses the Tables and the dialog speak to. A dialog's Form is `<nodeKey>Form`.
 */
const IDS = createPhiPresetCmsInstanceIdMap(
  { domain: "page", ownerModuleId: PHI_ACCESS_RUNTIME_MODULE_ID, presetKey: PHI_ACCESS_ADMIN_PAGE_PRESET_KEY },
  ["widgetStatus", "widgetGrants", "overlayGrant", "overlayGrantForm"],
);

function grantDescriptor(): PhiFormDescriptor {
  const form = PHI_ACCESS_RUNTIME_MODULE_FORMS.find((entry) => entry.formId === PHI_ACCESS_FORM_IDS.grant);
  if (!form) throw new Error(`The visitor log Form "${PHI_ACCESS_FORM_IDS.grant}" is not registered.`);
  return form.descriptor;
}

function tableAction(routeKey: string, receiver: string) {
  return {
    routeKey,
    capabilityId: "actionActivate",
    scope: "page" as const,
    channel: "action",
    action: "activate" as const,
    valueType: "json" as const,
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
    receiver: createPhiSignalAddress("cms", receiver),
  };
}

/** The Table's reload listener takes no value, and a listener matches on the value type too. */
function reloadRoute(routeKey: string, receiver: string) {
  return {
    routeKey,
    capabilityId: "submitSuccess",
    scope: "page" as const,
    channel: "reload",
    action: "activate" as const,
    valueType: "none" as const,
    receiver: createPhiSignalAddress("cms", receiver),
  };
}

function reloadListener(routeKey: string, receiver: string) {
  return {
    routeKey,
    capabilityId: "reload",
    scope: "page" as const,
    channel: "reload",
    action: "activate" as const,
    valueType: "none" as const,
    receiver: createPhiSignalAddress("cms", receiver),
  };
}

/**
 * Admin -> Settings -> Visitor log: whether the Site records its page requests, and what it does with them
 * (phis-server `/api/site/admin/access-records` and `/api/site/admin/access-log-grants`, Site Admin only).
 * A Settings page like the others, four panels in the one shell, all of them Core Widgets:
 *
 * - **Recording**, three checks as a Table: the Module is published in an Area, an Add-on holds a grant, so the
 *   Site records. Nothing here switches it; the Module and the grants do.
 * - **Settings**, an ordinary Form of four numbers and its Save (`PHI_ACCESS_FORM_IDS.settings`), which reads
 *   the numbers Core holds as its record from the Provider's `settings` resource when it mounts.
 * - **Sources**, what posted records and how far each got: last batch, lag, and what was refused or lost.
 * - **Add-ons**, one row per installed Add-on that reads records. Grant opens a dialog with the Form of the
 *   fields it may read; Withdraw is the Provider's action behind a confirmation.
 *
 * This builder reads nothing: it also runs with no request at all, when the Presets' texts are collected.
 */
export async function buildPhiDefaultAdminAccessPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const labels = await getPhiAdminAccessLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  const providerKey = PHI_ACCESS_RUNTIME_DATA_PROVIDER_KEYS.table;
  const fieldTags = { renderer: "tags" as const, valueMap: labels.grants.fields, sizing: { mode: "content" as const } };
  const numberColumn = { align: "right" as const, sizing: { mode: "content" as const } };

  const grantDialog: PhiSettingsPageShellOverlay = {
    nodeKey: "overlayGrant",
    title: labels.dialog.grantTitle,
    openActionKey: PHI_ACCESS_GRANT_ACTION_KEY,
    formId: PHI_ACCESS_FORM_IDS.grant,
    // The dialog takes the width its Form needs.
    form: { descriptor: grantDescriptor() },
    label: labels.dialog.grantTitle,
    submitLabel: labels.dialog.save,
    cancelLabel: labels.dialog.cancel,
    savedMessage: labels.dialog.done,
    configOverrides: {
      // Opens on the Add-on the row names, read through the same Provider.
      source: { providerKey, resourceKey: RESOURCES.grant },
      openActionKey: PHI_ACCESS_GRANT_ACTION_KEY,
      signalRoutes: {
        // A grant changes the Add-on's row and whether the Site records.
        emits: [reloadRoute("overlayGrant-reload-grants", IDS.widgetGrants), reloadRoute("overlayGrant-reload-status", IDS.widgetStatus)],
        listens: [{ ...tableAction("overlayGrant-record-open", IDS.overlayGrantForm), capabilityId: "recordOpen" }],
      },
    },
  };

  const tree = buildPhiSettingsPageShellTree({
    page,
    ownerModuleId: PHI_ACCESS_RUNTIME_MODULE_ID,
    presetKey: PHI_ACCESS_ADMIN_PAGE_PRESET_KEY,
    regionId: REGION_CONTENT_ID,
    label: labels.pageTitle,
    panels: [
      {
        nodeKey: "panelStatus",
        title: labels.panels.status.title,
        description: labels.panels.status.description,
        sections: [{
          nodeKey: "widgetStatus",
          typeKey: "table",
          label: labels.widgets.status,
          config: {
            source: { providerKey, resourceKey: RESOURCES.status },
            presentation: {
              controlSize: "small",
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                { key: "check", fieldKey: "id", title: labels.status.columns.check, valueMap: labels.status.checks, sizing: { mode: "fill", minWidth: 200 } },
                {
                  key: "state",
                  fieldKey: "state",
                  title: labels.status.columns.state,
                  renderer: "badge",
                  valueMap: labels.status.states,
                  tagColorMap: { yes: "success", no: "default" },
                  sizing: { mode: "content" },
                },
              ],
              footerOmitted: labels.status.footerOmitted,
            },
            features: {
              pagination: { enabled: false },
              sorting: { mode: "none" },
              tools: { mode: "self-contained", reset: false, reload: true },
            },
            signalRoutes: { listens: [reloadListener("widgetStatus-reload", IDS.widgetStatus)] },
          },
        }],
      },
      {
        nodeKey: "panelSettings",
        title: labels.panels.settings.title,
        description: labels.panels.settings.description,
        sections: [{
          kind: "form",
          nodeKey: "widgetSettingsForm",
          formId: PHI_ACCESS_FORM_IDS.settings,
          label: labels.widgets.settings,
          savedMessage: labels.settingsDone,
          configOverrides: {
            card: { presentation: "wash" },
            source: { providerKey, resourceKey: RESOURCES.settings },
          },
        }],
      },
      {
        nodeKey: "panelSources",
        title: labels.panels.sources.title,
        description: labels.panels.sources.description,
        sections: [{
          nodeKey: "widgetSources",
          typeKey: "table",
          label: labels.widgets.sources,
          config: {
            source: { providerKey, resourceKey: RESOURCES.sources },
            presentation: {
              controlSize: "small",
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                { key: "origin", fieldKey: "origin", title: labels.sources.columns.origin, renderer: "code", sizing: { mode: "content" }, sticky: "left" },
                { key: "lastAt", fieldKey: "lastAt", title: labels.sources.columns.lastAt, renderer: "datetime", sizing: { mode: "content" } },
                { key: "oldestTs", fieldKey: "oldestTs", title: labels.sources.columns.oldest, renderer: "datetime", sizing: { mode: "content" } },
                {
                  key: "lagging",
                  fieldKey: "lagging",
                  title: labels.sources.columns.lagging,
                  description: labels.sources.descriptions.lagging,
                  renderer: "checkbox",
                  sizing: { mode: "content" },
                },
                { key: "accepted", fieldKey: "accepted", title: labels.sources.columns.accepted, ...numberColumn },
                { key: "rejected", fieldKey: "rejected", title: labels.sources.columns.rejected, description: labels.sources.descriptions.rejected, ...numberColumn },
                { key: "foreign", fieldKey: "foreign", title: labels.sources.columns.foreign, description: labels.sources.descriptions.foreign, ...numberColumn },
                { key: "dropped", fieldKey: "dropped", title: labels.sources.columns.dropped, description: labels.sources.descriptions.dropped, ...numberColumn },
              ],
              emptyState: { title: labels.sources.empty },
              footer: {
                template: labels.sources.footer,
                values: [{ key: "sources", value: { source: "core", fieldKey: "totalRows" } }],
                align: "start",
              },
            },
            features: {
              pagination: { enabled: false },
              sorting: { mode: "none" },
              tools: { mode: "self-contained", reset: false, reload: true },
            },
          },
        }],
      },
      {
        nodeKey: "panelGrants",
        title: labels.panels.grants.title,
        description: labels.panels.grants.description,
        sections: [{
          nodeKey: "widgetGrants",
          typeKey: "table",
          label: labels.widgets.grants,
          config: {
            source: { providerKey, resourceKey: RESOURCES.grants },
            presentation: {
              controlSize: "small",
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                { key: "addonId", fieldKey: "addonId", title: labels.grants.columns.addon, valueLabelsProvider: PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER, sizing: { mode: "content" }, sticky: "left" },
                { key: "fields", fieldKey: "fields", title: labels.grants.columns.asks, description: labels.grants.descriptions.asks, ...fieldTags },
                { key: "granted", fieldKey: "granted", title: labels.grants.columns.granted, ...fieldTags, tagColorMap: { ipPrefix: "success", visitorKey: "success", userAgent: "success" } },
                { key: "effective", fieldKey: "effective", title: labels.grants.columns.inEffect, description: labels.grants.descriptions.inEffect, ...fieldTags },
                { key: "awaiting", fieldKey: "awaiting", title: labels.grants.columns.awaiting, description: labels.grants.descriptions.awaiting, ...fieldTags, tagColorMap: { ipPrefix: "warning", visitorKey: "warning", userAgent: "warning" } },
                { key: "grantedAt", fieldKey: "grantedAt", title: labels.grants.columns.grantedAt, renderer: "datetime", sizing: { mode: "content" } },
              ],
              emptyState: { title: labels.grants.empty },
              footer: {
                template: labels.grants.footer,
                values: [{ key: "addons", value: { source: "core", fieldKey: "totalRows" } }],
                align: "start",
              },
            },
            features: {
              pagination: { enabled: false },
              sorting: { mode: "none" },
              tools: { mode: "self-contained", reset: false, reload: true },
              actions: {
                rowLayout: "compact",
                row: [
                  {
                    key: PHI_ACCESS_GRANT_ACTION_KEY,
                    label: labels.grants.actions.grant,
                    icon: "antd:safety-certificate",
                    display: "icon",
                    mode: "primary",
                    execution: "signal",
                  },
                  {
                    key: "revoke",
                    label: labels.grants.actions.revoke,
                    icon: "antd:stop",
                    display: "icon",
                    mode: "danger",
                    execution: "provider",
                    confirm: { title: labels.grants.revoke.title, description: labels.grants.revoke.text, okText: labels.grants.revoke.ok, cancelText: labels.dialog.cancel },
                  },
                ],
              },
            },
            signalRoutes: {
              // One announcement, the dialog and its Form listening; each decides by the action's key.
              emits: [
                tableAction("widgetGrants-open-grant", IDS.overlayGrant),
                tableAction("widgetGrants-record-grant", IDS.overlayGrantForm),
              ],
              listens: [reloadListener("widgetGrants-reload", IDS.widgetGrants)],
            },
          },
        }],
      },
    ],
    overlays: [grantDialog],
  });

  return {
    ...tree,
    pageMeta: {
      title: { msgId: 0, source: "Visitor log", value: labels.pageTitle },
      description: {
        msgId: 0,
        source: "Page requests the Site records for the Add-ons you allow to read them.",
        value: labels.pageDescription,
      },
    },
  };
}
