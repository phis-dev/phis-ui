import { PHI_SHARED_FORM_IDS } from "../../../../components/forms/shared-form-ids";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS, PHI_AUTH_RUNTIME_MODULE_ID } from "../ids";
import type { PhiBlockRuntime } from "../../../../types";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import { buildPhiSettingsPageShellTree } from "../../../../components/regions/presets/phi-settings-page-shell-tree";
import { getPhiSecurityPageLabels } from "./security-label-set";
import { getPhiProfileEmailWidgetLabels, getPhiProfilePasswordWidgetLabels } from "../../../../components/widgets/label-sets/profile";
import { readPhiServerApiCredentials } from "../../../../helpers/phis-server-credentials";
import { getPhiAuthWorkflowBodyLabels } from "../../../../components/widgets/label-sets/auth-workflow";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import { PHI_SIGNAL_VALUE_SCHEMAS, createPhiSignalAddress, type PhiSignalRoute } from "../../../../types/signals";
import { PHI_AUTH_TOTP_CONFIRM_FORM_DESCRIPTOR, PHI_AUTH_TOTP_CONFIRM_FORM_ID } from "../totp-confirm-form";
import { buildPhiSecurityDialog } from "./security-dialogs";

const REGION_CONTENT_ID = -484;
const PRESET_KEY = "app-auth-security-page";

/*
 * The ids the dialogs and the routes into them are made of. The panels' own are the shell's, derived from
 * the same preset identity and their node keys, so `widgetSecurity` here is the Widget the shell places.
 */
const IDENTITY = { domain: "page" as const, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, presetKey: PRESET_KEY };
const WIDGET_IDS = createPhiPresetCmsInstanceIdMap(IDENTITY, [
  "widgetSecurity",
  "totpSetup",
  "totpForm",
  "totpCommands",
  "recoveryCodes",
  "recoveryCommands",
]);
const LAYOUT_IDS = createPhiPresetCmsInstanceIdMap(IDENTITY, ["totpBody", "totpFooter", "recoveryBody", "recoveryFooter"]);
const OVERLAY_IDS = createPhiPresetCmsInstanceIdMap(IDENTITY, ["dialogTotp", "dialogRecovery"]);

/**
 * How somebody proves who they are, as Settings panels beside the profile they belong to.
 *
 * Password and email are registered Forms of this Module now, submitted through their handler Providers
 * by the Site Form gateway. They used to be Widgets that each built a descriptor in place, drew a Save
 * button and reached the server with a hand-written `fetch` -- CSRF token request and all -- which is
 * what SETTINGS.md section 6 rules out for anything inside the Settings container.
 *
 * The authenticators panel is the Auth Module's own security Widget. Adding one is two dialogs of this
 * Page (`buildPhiSecurityDialog`): the enrolment -- its QR code and key, and the confirm Form with the code
 * -- and, once Core confirmed it, the recovery codes it answered with. The linked login providers and the
 * sessions are Tables over the Module's own Providers, like any other list in Settings.
 */
export async function buildPhiDefaultAppSecurityPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const credentials = readPhiServerApiCredentials();
  const labelOptions = {
    apiBaseUrl: credentials.apiBaseUrl,
    internalToken: credentials.internalToken,
    locale: runtime.locale.current,
  };
  /*
   * The panels' own prose comes from the same label sets the Forms read, because it is the same
   * sentence: what this panel is for was written once, when it was a Widget's subtitle.
   */
  const [labels, passwordLabels, emailLabels, workflowLabels] = await Promise.all([
    getPhiSecurityPageLabels(labelOptions),
    getPhiProfilePasswordWidgetLabels(labelOptions),
    getPhiProfileEmailWidgetLabels(labelOptions),
    getPhiAuthWorkflowBodyLabels(labelOptions),
  ]);
  const nodes = createPhiCmsPresetNodes(page);
  const securityAddress = createPhiSignalAddress("cms", WIDGET_IDS.widgetSecurity);
  const totpAddress = createPhiSignalAddress("cms", OVERLAY_IDS.dialogTotp);
  const recoveryAddress = createPhiSignalAddress("cms", OVERLAY_IDS.dialogRecovery);
  const setupAddress = createPhiSignalAddress("cms", WIDGET_IDS.totpSetup);
  const codesAddress = createPhiSignalAddress("cms", WIDGET_IDS.recoveryCodes);
  const totpFormAddress = createPhiSignalAddress("cms", WIDGET_IDS.totpForm);
  // The confirm Form's answer, to a Widget that reads it: Core's `{ recoveryCodes }` in the Form's result.
  const confirmedRoute = (routeKey: string, receiver: typeof setupAddress) => ({
    routeKey,
    channel: "submit",
    action: "activate",
    valueType: "json",
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult,
    receiver,
  } satisfies Omit<PhiSignalRoute, "capabilityId" | "scope">);

  const totpDialog = buildPhiSecurityDialog({
    nodes,
    workflow: "security-totp",
    ids: {
      overlay: OVERLAY_IDS.dialogTotp,
      body: LAYOUT_IDS.totpBody,
      footer: LAYOUT_IDS.totpFooter,
      commands: WIDGET_IDS.totpCommands,
      form: WIDGET_IDS.totpForm,
    },
    sortOrder: 0,
    title: workflowLabels.enroll.title,
    bodyWidgets: [{
      id: WIDGET_IDS.totpSetup,
      typeKey: "auth-totp-enrolment",
      label: workflowLabels.enroll.title,
      config: {
        view: "setup",
        signalRoutes: {
          // The pending factor's id, into the confirm Form below.
          emits: [{
            routeKey: "security-totp-enrolment-values",
            capabilityId: "enrolment",
            scope: "page",
            channel: "values",
            action: "change",
            valueType: "json",
            valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
            receiver: totpFormAddress,
          }],
          listens: [{ ...confirmedRoute("security-totp-setup-confirmed", setupAddress), capabilityId: "confirmed", scope: "page" }],
        },
      },
    }],
    form: {
      formId: PHI_AUTH_TOTP_CONFIRM_FORM_ID,
      descriptor: PHI_AUTH_TOTP_CONFIRM_FORM_DESCRIPTOR,
      label: workflowLabels.enroll.codeAriaLabel,
      submitLabel: workflowLabels.verify,
      listens: [{
        routeKey: "security-totp-values",
        capabilityId: "valuesSet",
        scope: "page",
        channel: "values",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
        receiver: totpFormAddress,
      }],
      successRoutes: [
        // The enrolment is no longer pending, so closing this dialog must not delete it: told first.
        confirmedRoute("security-totp-success-confirmed", setupAddress),
        confirmedRoute("security-totp-success-codes", codesAddress),
        { routeKey: "security-totp-success-recovery", channel: "dialog", action: "activate", valueType: "none", receiver: recoveryAddress },
        { routeKey: "security-totp-success-reload", channel: "reload", action: "activate", valueType: "none", receiver: securityAddress },
      ],
    },
  });
  const recoveryDialog = buildPhiSecurityDialog({
    nodes,
    workflow: "security-recovery",
    ids: {
      overlay: OVERLAY_IDS.dialogRecovery,
      body: LAYOUT_IDS.recoveryBody,
      footer: LAYOUT_IDS.recoveryFooter,
      commands: WIDGET_IDS.recoveryCommands,
    },
    sortOrder: 1,
    title: workflowLabels.recovery.title,
    bodyWidgets: [{
      id: WIDGET_IDS.recoveryCodes,
      typeKey: "auth-totp-enrolment",
      label: workflowLabels.recovery.title,
      config: {
        view: "recovery-codes",
        signalRoutes: {
          listens: [{ ...confirmedRoute("security-recovery-codes", codesAddress), capabilityId: "confirmed", scope: "page" }],
        },
      },
    }],
    closeLabel: workflowLabels.recovery.acknowledge,
  });
  const currentEmail = runtime.viewer.userEmail?.trim();

  const tree = buildPhiSettingsPageShellTree({
    page,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    presetKey: PRESET_KEY,
    regionId: REGION_CONTENT_ID,
    label: labels.page,
    panels: [
      {
        nodeKey: "panelPassword",
        title: labels.password,
        description: passwordLabels.description,
        sections: [{
          kind: "form",
          nodeKey: "widgetPassword",
          formId: PHI_SHARED_FORM_IDS.profilePassword,
          label: labels.password,
          configOverrides: { card: { presentation: "wash" } },
        }],
      },
      {
        nodeKey: "panelEmail",
        title: labels.email,
        /*
         * Which address the account is reached at today, said here rather than asked for: the Form's
         * one field is the new address, and a second box holding the old one would invite typing in it.
         */
        description: currentEmail
          ? `${emailLabels.description} ${emailLabels.currentLabel}: ${currentEmail}`
          : emailLabels.description,
        sections: [{
          kind: "form",
          nodeKey: "widgetEmail",
          formId: PHI_SHARED_FORM_IDS.profileEmail,
          label: labels.email,
          configOverrides: { card: { presentation: "wash" } },
        }],
      },
      {
        nodeKey: "panelAuthenticators",
        title: labels.authenticators,
        description: labels.authenticatorsDescription,
        sections: [{
          nodeKey: "widgetSecurity",
          typeKey: "auth-security",
          label: labels.authenticators,
          config: {
            signalRoutes: {
              emits: [{
                routeKey: "security-add-authenticator",
                capabilityId: "addAuthenticator",
                scope: "page",
                channel: "dialog",
                action: "activate",
                valueType: "none",
                receiver: totpAddress,
              }],
              listens: [{
                routeKey: "security-reload",
                capabilityId: "reload",
                scope: "page",
                channel: "reload",
                action: "activate",
                valueType: "none",
                receiver: securityAddress,
              }],
            },
          },
        }],
      },
      {
        nodeKey: "panelProviders",
        title: labels.providers,
        description: labels.providersDescription,
        sections: [{
          nodeKey: "widgetProviders",
          typeKey: "table",
          label: labels.providers,
          config: {
            source: {
              providerKey: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.identities,
              resourceKey: "identities",
            },
            presentation: {
              controlSize: "small",
              borders: true,
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                { key: "providerKey", fieldKey: "providerKey", title: labels.providersTable.columns.provider, sizing: { mode: "content" } },
                { key: "issuer", fieldKey: "issuer", title: labels.providersTable.columns.issuer, sizing: { mode: "fill", minWidth: 200 } },
                { key: "createdAt", fieldKey: "createdAt", title: labels.providersTable.columns.linked, renderer: "datetime", sizing: { mode: "content" } },
                { key: "lastUsedAt", fieldKey: "lastUsedAt", title: labels.providersTable.columns.lastUsed, renderer: "datetime", sizing: { mode: "content" } },
              ],
              emptyState: { title: labels.providersTable.empty },
              footer: {
                template: labels.providersTable.footer,
                values: [{ key: "identities", value: { source: "core", fieldKey: "totalRows" } }],
                align: "start",
              },
            },
            features: {
              pagination: { enabled: false },
              sorting: { mode: "none" },
              tools: { mode: "self-contained", reset: false, reload: true },
              actions: { toolbar: [], row: [] },
            },
          },
        }],
      },
      {
        nodeKey: "panelSessions",
        title: labels.sessions,
        description: labels.sessionsDescription,
        sections: [{
          nodeKey: "widgetSessions",
          typeKey: "table",
          label: labels.sessionsTable.label,
          config: {
            source: {
              providerKey: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.sessions,
              resourceKey: "sessions",
            },
            presentation: {
              controlSize: "small",
              borders: true,
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                { key: "userAgent", fieldKey: "userAgent", title: labels.sessionsTable.columns.device, sizing: { mode: "fill", minWidth: 200 } },
                { key: "ipAddress", fieldKey: "ipAddress", title: labels.sessionsTable.columns.ip, sizing: { mode: "content" } },
                { key: "createdAt", fieldKey: "createdAt", title: labels.sessionsTable.columns.signedIn, renderer: "datetime", sizing: { mode: "content" } },
                { key: "lastSeenAt", fieldKey: "lastSeenAt", title: labels.sessionsTable.columns.lastActive, renderer: "datetime", sizing: { mode: "content" } },
                {
                  key: "current",
                  fieldKey: "current",
                  title: labels.sessionsTable.columns.current,
                  renderer: "badge",
                  valueMap: { current: labels.sessionsTable.thisDevice },
                  tagColorMap: { current: "success" },
                  sizing: { mode: "content" },
                },
              ],
              emptyState: { title: labels.sessionsTable.empty },
              footer: {
                template: labels.sessionsTable.footer,
                values: [{ key: "sessions", value: { source: "core", fieldKey: "totalRows" } }],
                align: "start",
              },
            },
            features: {
              pagination: { enabled: false },
              sorting: { mode: "none" },
              tools: { mode: "self-contained", reset: false, reload: true },
              actions: {
                toolbar: [],
                row: [{
                  key: "revoke",
                  label: labels.sessionsTable.end,
                  icon: "antd:logout",
                  display: "icon",
                  mode: "danger",
                  execution: "provider",
                  // Core ends the session a request is made from through logout only.
                  disabledWhen: { source: "row", valuePath: "revocable", operator: "falsy" },
                  confirm: {
                    title: labels.sessionsTable.endTitle,
                    description: labels.sessionsTable.endDescription,
                    okText: labels.sessionsTable.end,
                    cancelText: labels.sessionsTable.cancel,
                  },
                }],
              },
            },
          },
        }],
      },
    ],
  });

  return {
    ...tree,
    overlays: [...tree.overlays, totpDialog.overlay, recoveryDialog.overlay],
    layoutNodes: [...tree.layoutNodes, ...totpDialog.layouts, ...recoveryDialog.layouts],
    contentWidgets: [...tree.contentWidgets, ...totpDialog.widgets, ...recoveryDialog.widgets],
    pageMeta: {
      title: { msgId: 0, source: "Security", value: labels.page },
      description: null,
    },
  };
}
