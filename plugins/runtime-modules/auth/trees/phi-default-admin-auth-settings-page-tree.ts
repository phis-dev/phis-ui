import { PHI_AUTH_RUNTIME_MODULE_ID } from "../ids";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { readPhiAuthGraceDay } from "../../../../helpers/auth-grace-day";
import { PHI_AUTH_ADMIN_SETTINGS_FORM_IDS } from "../admin-settings-forms";
import { getPhiAuthAdminSettingsLabels } from "../../../../components/forms/auth-admin-settings-labels";
import { getResolvedSiteAuthAdminSettings } from "../../../../gateway/site-auth-settings";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import { PHI_SIGNAL_VALUE_SCHEMAS, createPhiSignalAddress } from "../../../../types/signals";
import { buildPhiSettingsPageShellTree } from "../../../../components/regions/presets/phi-settings-page-shell-tree";
import { readPhiServerApiCredentials } from "../../../../helpers/phis-server-credentials";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import { PHI_DIALOG_WIDTH_SINGLE_COLUMN } from "../../../../helpers/cms-dialog";

const SYNTHETIC_AUTH_SETTINGS_REGION_IDS = {
  regionContent: -482,
} as const;

export async function buildPhiDefaultAdminAuthSettingsPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const [labels, settings] = await Promise.all([
    getPhiAuthAdminSettingsLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    getResolvedSiteAuthAdminSettings({
      apiBaseUrl: readPhiServerApiCredentials().apiBaseUrl,
      internalToken: readPhiServerApiCredentials().internalToken,
      siteKey: runtime.site.key,
    }),
  ]);

  // The shell derives Overlay, Layout and Widget instance ids from these node keys; the same derivation
  // here yields the deterministic signal addresses for the table/dialog wiring. A dialog's Form is
  // `<nodeKey>Form`, which is the address the Table's edit action loads a row into.
  const widgetIds = createPhiPresetCmsInstanceIdMap({
    domain: "page",
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    presetKey: "admin-auth-settings-page",
  }, [
    "widgetInstallationsTable",
    "overlayInstallationCreate",
    "overlayInstallationEdit",
    "overlayInstallationEditForm",
  ]);
  const columns = labels.installations.columns;
  const tableAddress = createPhiSignalAddress("cms", widgetIds.widgetInstallationsTable);
  const editFormAddress = createPhiSignalAddress("cms", widgetIds.overlayInstallationEditForm);
  const createOverlayAddress = createPhiSignalAddress("cms", widgetIds.overlayInstallationCreate);
  const editOverlayAddress = createPhiSignalAddress("cms", widgetIds.overlayInstallationEdit);

  const tree = buildPhiSettingsPageShellTree({
    page,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    presetKey: "admin-auth-settings-page",
    regionId: SYNTHETIC_AUTH_SETTINGS_REGION_IDS.regionContent,
    label: labels.pageTitle,
    panels: [
      {
        nodeKey: "panelPolicy",
        title: labels.sections.policy.title,
        description: labels.sections.policy.description,
        sections: [{
          kind: "form",
          nodeKey: "widgetPolicyForm",
          formId: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.policy,
          label: labels.sections.policy.title,
          configOverrides: { card: { presentation: "wash" } },
          initialValues: {
            registrationMode: settings.policy.registrationMode,
            existingAccountLinking: settings.policy.existingAccountLinking,
            allowPrivilegedAutoLink: settings.policy.allowPrivilegedAutoLink,
          },
        }],
      },
      {
        nodeKey: "panelPassword",
        title: labels.sections.password.title,
        description: labels.sections.password.description,
        sections: [{
          kind: "form",
          nodeKey: "widgetPasswordForm",
          formId: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.passwordMethod,
          label: labels.sections.password.title,
          configOverrides: { card: { presentation: "wash" } },
          initialValues: {
            enabled: settings.passwordMethod.enabled,
            sortOrder: settings.passwordMethod.sortOrder,
          },
        }],
      },
      {
        nodeKey: "panelPasskeys",
        title: labels.sections.passkey.title,
        description: labels.sections.passkey.description,
        sections: [{
          kind: "form",
          nodeKey: "widgetPasskeyForm",
          formId: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.passkeyMethod,
          label: labels.sections.passkey.title,
          configOverrides: { card: { presentation: "wash" } },
          initialValues: {
            signIn: settings.passkeyMethod.signIn,
            secondFactor: settings.passkeyMethod.secondFactor,
          },
        }],
      },
      {
        // The node keys are the panel's from when it was TOTP only; they name its instance ids, so they stay.
        nodeKey: "panelTotp",
        title: labels.sections.factor.title,
        description: labels.sections.factor.description,
        sections: [{
          kind: "form",
          nodeKey: "widgetTotpForm",
          formId: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.factorPolicy,
          label: labels.sections.factor.title,
          configOverrides: { card: { presentation: "wash" } },
          initialValues: {
            required: settings.factorPolicy.required,
            enforcement: settings.factorPolicy.enforcement,
            graceUntil: readPhiAuthGraceDay(settings.factorPolicy.graceUntil, runtime.site.timeZone),
            roles: settings.factorPolicy.roles,
          },
        }],
      },
      {
        nodeKey: "panelProviders",
        title: labels.sections.providers.title,
        description: labels.sections.providers.description,
        sections: [{
          nodeKey: "widgetInstallationsTable",
          typeKey: "table",
          label: labels.installations.tableLabel,
          config: {
            source: {
              providerKey: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.installations,
              resourceKey: "installations",
            },
            presentation: {
              controlSize: "small",
              borders: true,
              layout: { mode: "auto", overflowX: "auto" },
              /*
               * Short heads, the explanation in each head's hint: nine columns under their full names were
               * wider than the panel and were cut at the top.
               */
              columns: [
                { key: "installationKey", fieldKey: "installationKey", title: columns.key.title, description: columns.key.hint, sizing: { mode: "content" }, sticky: "left" },
                {
                  key: "providerKey",
                  fieldKey: "providerKey",
                  title: labels.installations.provider,
                  renderer: "badge",
                  sizing: { mode: "content" },
                  tagColorMap: { google: "processing", apple: "default", github: "default", microsoft: "processing" },
                },
                { key: "enabled", fieldKey: "enabled", title: columns.enabled.title, description: columns.enabled.hint, renderer: "switch", editor: { control: "switch" }, sizing: { mode: "content" } },
                { key: "loginEnabled", fieldKey: "loginEnabled", title: columns.login.title, description: columns.login.hint, renderer: "switch", editor: { control: "switch" }, sizing: { mode: "content" } },
                { key: "sortOrder", fieldKey: "sortOrder", title: columns.order.title, description: columns.order.hint, sizing: { mode: "content" } },
                {
                  key: "secretStatus",
                  fieldKey: "secretStatus",
                  title: columns.secret.title,
                  description: columns.secret.hint,
                  renderer: "badge",
                  sizing: { mode: "content" },
                  tagColorMap: { configured: "success", missing: "error" },
                },
                {
                  key: "validationStatus",
                  fieldKey: "validationStatus",
                  title: columns.validation.title,
                  description: columns.validation.hint,
                  renderer: "badge",
                  sizing: { mode: "content" },
                  tagColorMap: { ok: "success", failed: "error", "not-testable": "default", untested: "warning" },
                },
                { key: "linkedIdentities", fieldKey: "linkedIdentities", title: columns.linked.title, description: columns.linked.hint, sizing: { mode: "content" } },
                { key: "callbackUri", fieldKey: "callbackUri", title: columns.callback.title, description: columns.callback.hint, sizing: { mode: "fill" } },
              ],
              emptyState: { title: labels.installations.empty },
              footer: {
                template: labels.installations.footer,
                values: [
                  { key: "installations", value: { source: "core", fieldKey: "totalRows" } },
                  { key: "loginEnabled", value: { source: "provider", fieldKey: "loginEnabledCount" } },
                ],
                align: "start",
              },
            },
            features: {
              pagination: { enabled: false },
              sorting: { mode: "none" },
              editing: { mode: "cell" },
              tools: { mode: "self-contained", reset: false, reload: true },
              actions: {
                toolbar: [
                  {
                    /*
                     * Adding a provider belongs where the providers are, not in a panel of its own below
                     * them. The action carries no row, so the dialog it opens starts empty.
                     */
                    key: "create",
                    label: labels.installations.createTitle,
                    icon: "plus",
                    display: "icon",
                    mode: "primary",
                    execution: "signal",
                  },
                ],
                row: [
                  {
                    key: "edit",
                    label: labels.installations.actionEdit,
                    icon: "edit",
                    display: "icon",
                    execution: "signal",
                  },
                  {
                    key: "test",
                    label: labels.installations.actionTest,
                    icon: "antd:experiment",
                    display: "icon",
                    execution: "provider",
                  },
                  {
                    key: "delete",
                    label: labels.installations.actionDelete,
                    icon: "antd:delete",
                    display: "icon",
                    mode: "danger",
                    execution: "provider",
                    confirm: {
                      title: labels.installations.deleteTitle,
                      description: labels.installations.deleteText,
                      alert: {
                        level: "error",
                        title: labels.installations.deleteIrreversible,
                      },
                      okText: labels.installations.confirmOk,
                      cancelText: labels.installations.confirmCancel,
                    },
                  },
                ],
              },
            },
            signalRoutes: {
              /*
               * One announcement, three listeners. The Table names the action in the message, so each
               * receiver decides for itself whether it was meant: the edit Form by `openActionKey`, and
               * each Overlay by the same field on its own config.
               */
              emits: [{
                routeKey: "auth-installations-table-action",
                capabilityId: "actionActivate",
                scope: "page",
                channel: "action",
                action: "activate",
                valueType: "json",
                valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
                receiver: editFormAddress,
              }, {
                routeKey: "auth-installations-table-action-create-dialog",
                capabilityId: "actionActivate",
                scope: "page",
                channel: "action",
                action: "activate",
                valueType: "json",
                valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
                receiver: createOverlayAddress,
              }, {
                routeKey: "auth-installations-table-action-edit-dialog",
                capabilityId: "actionActivate",
                scope: "page",
                channel: "action",
                action: "activate",
                valueType: "json",
                valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
                receiver: editOverlayAddress,
              }],
              listens: [{
                routeKey: "auth-installations-table-reload",
                capabilityId: "reload",
                scope: "page",
                channel: "reload",
                action: "activate",
                valueType: "none",
                receiver: tableAddress,
              }],
            },
          },
        }],
      },
    ],
    overlays: [
      {
        /*
         * Creating and editing a provider are two dialogs, not two panels. A panel describes a part of
         * the page; an installation is a row, and the way to a row is the Table it sits in.
         */
        nodeKey: "overlayInstallationCreate",
        title: labels.installations.createTitle,
        openActionKey: "create",
        formId: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.installationCreate,
        size: { width: PHI_DIALOG_WIDTH_SINGLE_COLUMN },
        label: labels.installations.createTitle,
        submitLabel: labels.submitLabel,
        cancelLabel: labels.installations.confirmCancel,
        configOverrides: {
          signalRoutes: {
            emits: [{
              routeKey: "auth-installation-create-success",
              capabilityId: "submitSuccess",
              scope: "page",
              channel: "reload",
              action: "activate",
              // The Table's reload listener takes no value, and a listener matches on the value type
              // too -- a `formResult` sent here matched nothing, so nothing ever reloaded.
              valueType: "none",
              receiver: tableAddress,
            }],
          },
        },
      },
      {
        nodeKey: "overlayInstallationEdit",
        title: labels.installations.editTitle,
        openActionKey: "edit",
        formId: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.installationEdit,
        size: { width: PHI_DIALOG_WIDTH_SINGLE_COLUMN },
        label: labels.installations.editTitle,
        submitLabel: labels.submitLabel,
        cancelLabel: labels.installations.confirmCancel,
        configOverrides: {
          source: {
            providerKey: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.installations,
            resourceKey: "installations",
          },
          // The Form loads the row the same action opened the dialog with; both filter on this key.
          openActionKey: "edit",
          signalRoutes: {
            emits: [{
              routeKey: "auth-installation-edit-success",
              capabilityId: "submitSuccess",
              scope: "page",
              channel: "reload",
              action: "activate",
              // The Table's reload listener takes no value, and a listener matches on the value type
              // too -- a `formResult` sent here matched nothing, so nothing ever reloaded.
              valueType: "none",
              receiver: tableAddress,
            }],
            listens: [{
              routeKey: "auth-installation-edit-open",
              capabilityId: "recordOpen",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: editFormAddress,
            }],
          },
        },
      },
    ],
  });

  return {
    ...tree,
    pageMeta: {
      title: { msgId: 0, source: "Authentication", value: labels.pageTitle },
      description: {
        msgId: 0,
        source: "Choose which login methods this site offers and how accounts are created and linked.",
        value: labels.pageDescription,
      },
    },
  };
}
