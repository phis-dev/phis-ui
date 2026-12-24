import {
  PHI_ADMIN_ADDON_REQUESTS_RESOURCE_KEY,
  PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_ADMIN_RUNTIME_MODULE_ID,
} from "../ids";
import { PHI_ADMIN_ADDON_REQUEST_FORM_DESCRIPTOR, PHI_ADMIN_SETTINGS_FORM_IDS } from "../forms";
import { getPhiAdminAddonRequestsLabels } from "./admin-addon-requests-label-set";
import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import { createPhiSignalAddress, PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import { getResolvedSiteAdminSettings } from "../../../../gateway/site-settings";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { getPhiAdminSettingsWidgetLabels } from "../../../../components/widgets/label-sets/admin-settings";
import { getPhiAdminSettingsPageLabels } from "./admin-settings-label-set";
import { buildPhiSettingsPageShellTree } from "../../../../components/regions/presets/phi-settings-page-shell-tree";
import { readPhiServerApiCredentials } from "../../../../helpers/phis-server-credentials";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";

const SYNTHETIC_ADMIN_SETTINGS_REGION_IDS = {
  regionContent: -471,
} as const;

export async function buildPhiDefaultAdminSettingsPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const labelOptions = buildPhiWidgetLabelTranslatorOptions(runtime);
  const [pageLabels, labels, addons, settings] = await Promise.all([
    getPhiAdminSettingsPageLabels(labelOptions),
    getPhiAdminSettingsWidgetLabels(labelOptions),
    getPhiAdminAddonRequestsLabels(labelOptions),
    getResolvedSiteAdminSettings({
      apiBaseUrl: readPhiServerApiCredentials().apiBaseUrl,
      internalToken: readPhiServerApiCredentials().internalToken,
      siteKey: runtime.site.key,
    }),
  ]);

  // The ids the Settings shell derives for the same node keys: the Table and its dialog address each other.
  const identity = { domain: "page" as const, ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID, presetKey: "admin-settings-general-page" };
  const addonTableAddress = createPhiSignalAddress("cms", createPhiPresetCmsInstanceIdMap(identity, ["widgetAddonRequests"]).widgetAddonRequests);
  const addonDialogAddress = createPhiSignalAddress("cms", createPhiPresetCmsInstanceIdMap(identity, ["overlayAddonRequest"]).overlayAddonRequest);

  const tree = buildPhiSettingsPageShellTree({
    page,
    ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
    presetKey: "admin-settings-general-page",
    regionId: SYNTHETIC_ADMIN_SETTINGS_REGION_IDS.regionContent,
    label: pageLabels.pageTitle,
    overlays: [{
      nodeKey: "overlayAddonRequest",
      title: addons.add_label,
      openActionKey: "add",
      formId: PHI_ADMIN_SETTINGS_FORM_IDS.addonRequest,
      label: addons.add_label,
      form: { descriptor: PHI_ADMIN_ADDON_REQUEST_FORM_DESCRIPTOR },
      submitLabel: addons.add_submit,
      savedMessage: addons.add_saved,
      configOverrides: {
        signalRoutes: {
          emits: [{
            routeKey: "admin-addon-request-reload",
            capabilityId: "submitSuccess",
            scope: "page",
            channel: "reload",
            action: "activate",
            valueType: "none",
            receiver: addonTableAddress,
          }],
        },
      },
    }],
    panels: [
      {
        nodeKey: "panelGeneral",
        title: labels.title,
        description: labels.description,
        sections: [{
          kind: "form",
          nodeKey: "widgetGeneralForm",
          formId: PHI_ADMIN_SETTINGS_FORM_IDS.general,
          label: labels.title,
          configOverrides: { card: { presentation: "wash" } },
          initialValues: {
            name: settings.name,
            hostname: settings.hostname,
            publicBaseUrl: settings.publicBaseUrl,
            supportEmail: settings.supportEmail,
          },
        }],
      },
      {
        nodeKey: "panelTechnical",
        title: labels.sections.technical.title,
        description: labels.sections.technical.description,
        sections: [{
          nodeKey: "widgetTechnical",
          typeKey: "description",
          label: labels.sections.technical.title,
          config: {
            // The words and the Site's values apart: the words come from the label set, the values never pass a translator.
            asideItems: [
              { text: `${labels.fields.siteKey}: %1`, values: [settings.key] },
              { text: `${labels.fields.mailFrom}: %1`, values: [settings.mailFrom || "—"] },
              { text: `${labels.fields.mailFromName}: %1`, values: [settings.mailFromName || "—"] },
              { text: `${labels.fields.contactRecipient}: %1`, values: [settings.contactRecipient || "—"] },
            ],
            // Facts in a panel, not cards on a page: bare entries on the panel's own ground.
            asideList: { itemSurface: null },
          },
        }],
      },
      {
        nodeKey: "panelAddons",
        title: addons.panel_title,
        description: addons.panel_description,
        sections: [{
          nodeKey: "widgetAddonRequests",
          typeKey: "table",
          label: addons.panel_title,
          config: {
            source: {
              providerKey: PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS.addonRequests,
              resourceKey: PHI_ADMIN_ADDON_REQUESTS_RESOURCE_KEY,
              params: { words: { closed: addons.error_closed, not_found: addons.error_not_found } },
            },
            presentation: {
              controlSize: "small",
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                { key: "addonId", fieldKey: "addonId", title: addons.column_addon, renderer: "code", sizing: { mode: "content" } },
                { key: "name", fieldKey: "name", title: addons.column_name, sizing: { mode: "content" } },
                {
                  key: "status",
                  fieldKey: "status",
                  title: addons.column_status,
                  renderer: "badge",
                  valueMap: {
                    open: addons.status_open,
                    fulfilled: addons.status_fulfilled,
                    declined: addons.status_declined,
                    withdrawn: addons.status_withdrawn,
                  },
                  tagColorMap: { open: "processing", fulfilled: "success", declined: "error", withdrawn: "default" },
                  sizing: { mode: "content" },
                },
                { key: "note", fieldKey: "note", title: addons.column_note, sizing: { mode: "fill", minWidth: 160 } },
                { key: "answer", fieldKey: "answer", title: addons.column_answer, sizing: { mode: "content" } },
                { key: "requestedBy", fieldKey: "requestedBy", title: addons.column_requested_by, sizing: { mode: "content" } },
                { key: "createdAt", fieldKey: "createdAt", title: addons.column_created, renderer: "datetime", sizing: { mode: "content" } },
                { key: "closedAt", fieldKey: "closedAt", title: addons.column_closed, renderer: "datetime", sizing: { mode: "content" } },
              ],
              emptyState: { title: addons.empty, description: "" },
              footer: { template: addons.footer, values: [{ key: "total", value: { source: "core", fieldKey: "totalRows" } }] },
            },
            features: {
              pagination: { enabled: false },
              sorting: { mode: "none" },
              tools: { mode: "self-contained", reload: true },
              actions: {
                toolbar: [{ key: "add", label: addons.add_label, icon: "plus", display: "icon", mode: "primary", execution: "signal" }],
                row: [{
                  key: "withdraw",
                  label: addons.withdraw_label,
                  icon: "antd:stop",
                  display: "icon",
                  mode: "danger",
                  execution: "provider",
                  disabledWhen: { source: "row", valuePath: "open", operator: "falsy" },
                  confirm: {
                    title: addons.withdraw_title,
                    description: addons.withdraw_text,
                    okText: addons.withdraw_ok,
                    cancelText: addons.cancel,
                  },
                }],
              },
            },
            signalRoutes: {
              emits: [{
                routeKey: "admin-addon-request-open",
                capabilityId: "actionActivate",
                scope: "page",
                channel: "action",
                action: "activate",
                valueType: "json",
                valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
                receiver: addonDialogAddress,
              }],
              listens: [{
                routeKey: "admin-addon-requests-reload",
                capabilityId: "reload",
                scope: "page",
                channel: "reload",
                action: "activate",
                valueType: "none",
                receiver: addonTableAddress,
              }],
            },
          },
        }],
      },
    ],
  });

  return {
    ...tree,
    pageMeta: {
      title: { msgId: 0, source: "General", value: pageLabels.pageTitle },
      description: {
        msgId: 0,
        source: "Manage site identity and contact details for this site.",
        value: pageLabels.pageDescription,
      },
    },
  };
}
