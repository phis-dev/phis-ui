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
import {
  PHI_AUTH_PASSKEY_REGISTER_FORM_DESCRIPTOR,
  PHI_AUTH_PASSKEY_REGISTER_FORM_ID,
  PHI_AUTH_PASSKEY_RENAME_FORM_DESCRIPTOR,
  PHI_AUTH_PASSKEY_RENAME_FORM_ID,
} from "../passkey-forms";
import { PHI_AUTH_TABLE_PARAM_KEYS } from "../table-params";
import {
  PHI_AUTH_RECOVERY_CODES_REGENERATE_FORM_DESCRIPTOR,
  PHI_AUTH_RECOVERY_CODES_REGENERATE_FORM_ID,
} from "../recovery-codes-form";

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
  "widgetPasskeys",
  "passkeySetup",
  "passkeyForm",
  "passkeyCommands",
  "passkeyCodes",
  "passkeyRecoveryCommands",
  "passkeyRenameForm",
  "passkeyRenameCommands",
  "widgetRecoveryCodes",
  "regenerateText",
  "regenerateForm",
  "regenerateCommands",
  "regeneratedCodes",
  "regeneratedCommands",
]);
const LAYOUT_IDS = createPhiPresetCmsInstanceIdMap(IDENTITY, [
  "totpBody",
  "totpFooter",
  "recoveryBody",
  "recoveryFooter",
  "passkeyBody",
  "passkeyFooter",
  "passkeyRecoveryBody",
  "passkeyRecoveryFooter",
  "passkeyRenameBody",
  "passkeyRenameFooter",
  "regenerateBody",
  "regenerateFooter",
  "regeneratedBody",
  "regeneratedFooter",
]);
const OVERLAY_IDS = createPhiPresetCmsInstanceIdMap(IDENTITY, [
  "dialogTotp",
  "dialogRecovery",
  "dialogPasskey",
  "dialogPasskeyRecovery",
  "dialogPasskeyRename",
  "dialogRegenerate",
  "dialogRegenerated",
]);

/** The passkeys Table's two actions that open a dialog: adding one, and renaming a row. */
const PASSKEY_ACTIONS = { add: "add", rename: "rename" } as const;

/** The recovery codes Table's action that opens the dialog asking for a new set. */
const RECOVERY_CODE_ACTIONS = { regenerate: "regenerate" } as const;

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
 *
 * Passkeys are a Table as well (`tables/auth-passkeys`), whose actions open dialogs built the same way:
 * Add opens the enrolment -- the `auth-passkey-enrolment` Widget has the browser create the passkey and
 * hands it to the `auth/passkey-register` Form, whose Save registers it under its name -- and, with the
 * account's first passkey, the recovery codes Core answered; Rename opens the `auth/passkey-rename` Form
 * on the row. Removing one is the Table's own row action, its refusals in the reader's words.
 *
 * Recovery codes are a Table too (`tables/auth-recovery-codes`): the set by number, which are used and
 * when, how many are left, and a warning in its footer when three or fewer are. It lists them only while
 * the account has a second factor, and its "Generate new codes" stands only beside a set. That opens a
 * dialog which says the current codes stop working and whose button is the `auth/recovery-codes-regenerate`
 * Form; Core's answer goes to the recovery-codes view in a second dialog, numbered and shown once, closed
 * with the same "I saved the recovery codes" as after an authenticator app.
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
  const recoveryCodesAddress = createPhiSignalAddress("cms", WIDGET_IDS.widgetRecoveryCodes);
  // A factor added or removed changes whether the account has codes at all, so their Table reads again.
  const reloadRecoveryCodes = (routeKey: string) => ({
    routeKey,
    channel: "reload",
    action: "activate",
    valueType: "none",
    receiver: recoveryCodesAddress,
  } satisfies Omit<PhiSignalRoute, "capabilityId" | "scope">);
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
        reloadRecoveryCodes("security-totp-success-recovery-codes"),
      ],
    },
  });
  const passkeysAddress = createPhiSignalAddress("cms", WIDGET_IDS.widgetPasskeys);
  const passkeySetupAddress = createPhiSignalAddress("cms", WIDGET_IDS.passkeySetup);
  const passkeyFormAddress = createPhiSignalAddress("cms", WIDGET_IDS.passkeyForm);
  const passkeyCodesAddress = createPhiSignalAddress("cms", WIDGET_IDS.passkeyCodes);
  const passkeyRecoveryAddress = createPhiSignalAddress("cms", OVERLAY_IDS.dialogPasskeyRecovery);
  const passkeyTable = labels.passkeysTable;
  const reloadPasskeys = {
    routeKey: "security-passkey-success-reload",
    channel: "reload",
    action: "activate",
    valueType: "none",
    receiver: passkeysAddress,
  } satisfies Omit<PhiSignalRoute, "capabilityId" | "scope">;
  // A Table's announcement of an action, to a dialog or a Form that decides by the action's key.
  const tableActionRoute = (routeKey: string, receiver: typeof passkeysAddress) => ({
    routeKey,
    capabilityId: "actionActivate",
    scope: "page",
    channel: "action",
    action: "activate",
    valueType: "json",
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
    receiver,
  } satisfies PhiSignalRoute);

  const passkeyDialog = buildPhiSecurityDialog({
    nodes,
    workflow: "security-passkey",
    ids: {
      overlay: OVERLAY_IDS.dialogPasskey,
      body: LAYOUT_IDS.passkeyBody,
      footer: LAYOUT_IDS.passkeyFooter,
      commands: WIDGET_IDS.passkeyCommands,
      form: WIDGET_IDS.passkeyForm,
    },
    sortOrder: 2,
    title: passkeyTable.addTitle,
    openActionKey: PASSKEY_ACTIONS.add,
    bodyWidgets: [{
      id: WIDGET_IDS.passkeySetup,
      typeKey: "auth-passkey-enrolment",
      label: passkeyTable.addTitle,
      config: {
        signalRoutes: {
          emits: [
            // What the browser made, into the registration Form below.
            {
              routeKey: "security-passkey-credential",
              capabilityId: "credential",
              scope: "page",
              channel: "values",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
              receiver: passkeyFormAddress,
            },
            // With the account's first passkey: its recovery codes, and the dialog that shows them.
            { ...confirmedRoute("security-passkey-codes", passkeyCodesAddress), capabilityId: "recoveryCodes", scope: "page" },
            {
              routeKey: "security-passkey-recovery",
              capabilityId: "recovery",
              scope: "page",
              channel: "dialog",
              action: "activate",
              valueType: "none",
              receiver: passkeyRecoveryAddress,
            },
          ],
          listens: [{ ...confirmedRoute("security-passkey-registered", passkeySetupAddress), capabilityId: "registered", scope: "page" }],
        },
      },
    }],
    form: {
      formId: PHI_AUTH_PASSKEY_REGISTER_FORM_ID,
      descriptor: PHI_AUTH_PASSKEY_REGISTER_FORM_DESCRIPTOR,
      label: passkeyTable.addTitle,
      submitLabel: labels.passkeyForm.save,
      listens: [{
        routeKey: "security-passkey-values",
        capabilityId: "valuesSet",
        scope: "page",
        channel: "values",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
        receiver: passkeyFormAddress,
      }],
      successRoutes: [
        // The enrolment hears the answer first: it opens the recovery codes where Core answered some.
        confirmedRoute("security-passkey-success-registered", passkeySetupAddress),
        reloadPasskeys,
        reloadRecoveryCodes("security-passkey-success-recovery-codes"),
      ],
    },
  });
  const passkeyRecoveryDialog = buildPhiSecurityDialog({
    nodes,
    workflow: "security-passkey-recovery",
    ids: {
      overlay: OVERLAY_IDS.dialogPasskeyRecovery,
      body: LAYOUT_IDS.passkeyRecoveryBody,
      footer: LAYOUT_IDS.passkeyRecoveryFooter,
      commands: WIDGET_IDS.passkeyRecoveryCommands,
    },
    sortOrder: 3,
    title: workflowLabels.passkey.added,
    bodyWidgets: [{
      id: WIDGET_IDS.passkeyCodes,
      typeKey: "auth-totp-enrolment",
      label: workflowLabels.passkey.added,
      config: {
        view: "recovery-codes",
        signalRoutes: {
          listens: [{ ...confirmedRoute("security-passkey-recovery-codes", passkeyCodesAddress), capabilityId: "confirmed", scope: "page" }],
        },
      },
    }],
    closeLabel: workflowLabels.recovery.acknowledge,
  });
  const passkeyRenameDialog = buildPhiSecurityDialog({
    nodes,
    workflow: "security-passkey-rename",
    ids: {
      overlay: OVERLAY_IDS.dialogPasskeyRename,
      body: LAYOUT_IDS.passkeyRenameBody,
      footer: LAYOUT_IDS.passkeyRenameFooter,
      commands: WIDGET_IDS.passkeyRenameCommands,
      form: WIDGET_IDS.passkeyRenameForm,
    },
    sortOrder: 4,
    title: passkeyTable.renameTitle,
    openActionKey: PASSKEY_ACTIONS.rename,
    bodyWidgets: [],
    form: {
      formId: PHI_AUTH_PASSKEY_RENAME_FORM_ID,
      descriptor: PHI_AUTH_PASSKEY_RENAME_FORM_DESCRIPTOR,
      label: passkeyTable.renameTitle,
      submitLabel: labels.passkeyForm.save,
      record: { source: { providerKey: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.passkeys, resourceKey: "passkeys" } },
      successRoutes: [{ ...reloadPasskeys, routeKey: "security-passkey-rename-reload" }],
    },
  });
  const sessionMethods = labels.sessionsTable.methods;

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
  const recoveryTable = labels.recoveryCodesTable;
  const regeneratedCodesAddress = createPhiSignalAddress("cms", WIDGET_IDS.regeneratedCodes);
  const regenerateDialog = buildPhiSecurityDialog({
    nodes,
    workflow: "security-recovery-regenerate",
    ids: {
      overlay: OVERLAY_IDS.dialogRegenerate,
      body: LAYOUT_IDS.regenerateBody,
      footer: LAYOUT_IDS.regenerateFooter,
      commands: WIDGET_IDS.regenerateCommands,
      form: WIDGET_IDS.regenerateForm,
    },
    sortOrder: 5,
    title: recoveryTable.regenerateTitle,
    openActionKey: RECOVERY_CODE_ACTIONS.regenerate,
    // What pressing the button does, before it is pressed: the dialog is the confirmation.
    bodyWidgets: [{
      id: WIDGET_IDS.regenerateText,
      typeKey: "simple-text",
      label: recoveryTable.regenerateTitle,
      config: { text: recoveryTable.regenerateDescription, tone: "secondary" },
    }],
    form: {
      formId: PHI_AUTH_RECOVERY_CODES_REGENERATE_FORM_ID,
      descriptor: PHI_AUTH_RECOVERY_CODES_REGENERATE_FORM_DESCRIPTOR,
      label: recoveryTable.regenerateTitle,
      submitLabel: recoveryTable.regenerate,
      successRoutes: [
        // Core's new codes into the view that shows them, then its dialog, then the list read again.
        confirmedRoute("security-recovery-regenerate-codes", regeneratedCodesAddress),
        {
          routeKey: "security-recovery-regenerate-show",
          channel: "dialog",
          action: "activate",
          valueType: "none",
          receiver: createPhiSignalAddress("cms", OVERLAY_IDS.dialogRegenerated),
        },
        {
          routeKey: "security-recovery-regenerate-reload",
          channel: "reload",
          action: "activate",
          valueType: "none",
          receiver: recoveryCodesAddress,
        },
      ],
    },
  });
  const regeneratedDialog = buildPhiSecurityDialog({
    nodes,
    workflow: "security-recovery-regenerated",
    ids: {
      overlay: OVERLAY_IDS.dialogRegenerated,
      body: LAYOUT_IDS.regeneratedBody,
      footer: LAYOUT_IDS.regeneratedFooter,
      commands: WIDGET_IDS.regeneratedCommands,
    },
    sortOrder: 6,
    title: recoveryTable.regeneratedTitle,
    bodyWidgets: [{
      id: WIDGET_IDS.regeneratedCodes,
      typeKey: "auth-totp-enrolment",
      label: recoveryTable.regeneratedTitle,
      config: {
        view: "recovery-codes",
        signalRoutes: {
          listens: [{ ...confirmedRoute("security-recovery-regenerated-codes", regeneratedCodesAddress), capabilityId: "confirmed", scope: "page" }],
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
              }, { ...reloadRecoveryCodes("security-authenticator-removed"), capabilityId: "changed", scope: "page" }],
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
        nodeKey: "panelPasskeys",
        title: labels.passkeys,
        description: labels.passkeysDescription,
        sections: [{
          nodeKey: "widgetPasskeys",
          typeKey: "table",
          label: passkeyTable.label,
          config: {
            source: {
              providerKey: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.passkeys,
              resourceKey: "passkeys",
              // Core's refusals of a removal, in the reader's words: the Provider has no Label Set.
              params: {
                [PHI_AUTH_TABLE_PARAM_KEYS.lastRequiredFactorText]: passkeyTable.lastRequiredFactor,
                [PHI_AUTH_TABLE_PARAM_KEYS.lastSignInMethodText]: passkeyTable.lastSignInMethod,
                [PHI_AUTH_TABLE_PARAM_KEYS.removeFailedText]: passkeyTable.removeFailed,
              },
            },
            presentation: {
              controlSize: "small",
              borders: true,
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                {
                  key: "label",
                  fieldKey: "label",
                  title: passkeyTable.columns.name,
                  sizing: { mode: "fill", minWidth: 160 },
                  // A passkey of a host the Site has left says so under its name: it can no longer sign in.
                  secondary: {
                    fieldKey: "usability",
                    renderer: "badge",
                    valueMap: { "other-domain": passkeyTable.otherDomain },
                    tagColorMap: { "other-domain": "warning" },
                  },
                },
                {
                  key: "storage",
                  fieldKey: "storage",
                  title: passkeyTable.columns.stored,
                  renderer: "badge",
                  valueMap: { synced: passkeyTable.synced, device: passkeyTable.singleDevice },
                  tagColorMap: { synced: "processing", device: "default" },
                  sizing: { mode: "content" },
                },
                { key: "createdAt", fieldKey: "createdAt", title: passkeyTable.columns.added, renderer: "datetime", sizing: { mode: "content" } },
                { key: "lastUsedAt", fieldKey: "lastUsedAt", title: passkeyTable.columns.lastUsed, renderer: "datetime", sizing: { mode: "content" } },
              ],
              emptyState: { title: passkeyTable.empty },
              footer: {
                template: passkeyTable.footer,
                values: [{ key: "passkeys", value: { source: "core", fieldKey: "totalRows" } }],
                align: "start",
              },
            },
            features: {
              pagination: { enabled: false },
              sorting: { mode: "none" },
              tools: { mode: "self-contained", reset: false, reload: true },
              actions: {
                toolbar: [{
                  key: PASSKEY_ACTIONS.add,
                  label: passkeyTable.add,
                  icon: "plus",
                  display: "icon-label",
                  mode: "primary",
                  execution: "signal",
                }],
                row: [
                  { key: PASSKEY_ACTIONS.rename, label: passkeyTable.rename, icon: "edit", display: "icon", execution: "signal" },
                  {
                    key: "delete",
                    label: passkeyTable.remove,
                    icon: "antd:delete",
                    display: "icon",
                    mode: "danger",
                    execution: "provider",
                    confirm: {
                      title: passkeyTable.removeTitle,
                      description: passkeyTable.removeDescription,
                      okText: passkeyTable.remove,
                      cancelText: labels.sessionsTable.cancel,
                    },
                  },
                ],
              },
            },
            signalRoutes: {
              // One announcement, each dialog and the rename Form listening; each decides by the action's key.
              emits: [
                tableActionRoute("security-passkeys-open-add", createPhiSignalAddress("cms", OVERLAY_IDS.dialogPasskey)),
                tableActionRoute("security-passkeys-open-rename", createPhiSignalAddress("cms", OVERLAY_IDS.dialogPasskeyRename)),
                tableActionRoute("security-passkeys-record-rename", createPhiSignalAddress("cms", WIDGET_IDS.passkeyRenameForm)),
                // A removed passkey; the codes Table only needs to hear that something happened.
                { ...reloadRecoveryCodes("security-passkeys-removed"), capabilityId: "mutationChange", scope: "page" },
              ],
              listens: [{
                routeKey: "security-passkeys-reload",
                capabilityId: "reload",
                scope: "page",
                channel: "reload",
                action: "activate",
                valueType: "none",
                receiver: passkeysAddress,
              }],
            },
          },
        }],
      },
      {
        nodeKey: "panelRecoveryCodes",
        title: labels.recoveryCodes,
        description: labels.recoveryCodesDescription,
        sections: [{
          nodeKey: "widgetRecoveryCodes",
          typeKey: "table",
          label: recoveryTable.label,
          config: {
            source: {
              providerKey: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.recoveryCodes,
              resourceKey: "recoveryCodes",
              params: { [PHI_AUTH_TABLE_PARAM_KEYS.codeTemplate]: recoveryTable.codeTemplate },
            },
            presentation: {
              controlSize: "small",
              borders: true,
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                { key: "code", fieldKey: "code", title: recoveryTable.columns.code, sizing: { mode: "fill", minWidth: 120 } },
                {
                  key: "usedAt",
                  fieldKey: "usedAt",
                  title: recoveryTable.columns.used,
                  renderer: "datetime",
                  emptyText: recoveryTable.unused,
                  sizing: { mode: "content" },
                },
              ],
              // Without a second factor there is no set to list, and this says where one comes from.
              emptyState: { title: recoveryTable.empty },
              footer: {
                template: recoveryTable.footer,
                values: [
                  { key: "remaining", value: { source: "provider", fieldKey: "remaining" } },
                  { key: "total", value: { source: "provider", fieldKey: "total" } },
                ],
                align: "start",
                variants: [
                  // No set, nothing to count: the empty state above says why.
                  { when: { value: { source: "provider", fieldKey: "total" }, operator: "falsy" }, template: "" },
                  {
                    when: { value: { source: "provider", fieldKey: "fewLeft" }, operator: "truthy" },
                    template: recoveryTable.footerFew,
                    values: [
                      { key: "remaining", value: { source: "provider", fieldKey: "remaining" } },
                      { key: "total", value: { source: "provider", fieldKey: "total" } },
                    ],
                  },
                ],
              },
            },
            features: {
              pagination: { enabled: false },
              sorting: { mode: "none" },
              tools: { mode: "self-contained", reset: false, reload: true },
              actions: {
                toolbar: [{
                  key: RECOVERY_CODE_ACTIONS.regenerate,
                  label: recoveryTable.regenerate,
                  icon: "reload",
                  display: "icon-label",
                  mode: "primary",
                  execution: "signal",
                  // Only beside a set: the Provider lists one only while the account has a second factor.
                  visibleWhen: {
                    source: "widget",
                    widgetAddress: recoveryCodesAddress,
                    valuePath: "totalRows",
                    operator: "truthy",
                  },
                }],
                row: [],
              },
            },
            signalRoutes: {
              emits: [tableActionRoute("security-recovery-codes-open-regenerate", createPhiSignalAddress("cms", OVERLAY_IDS.dialogRegenerate))],
              listens: [{
                routeKey: "security-recovery-codes-reload",
                capabilityId: "reload",
                scope: "page",
                channel: "reload",
                action: "activate",
                valueType: "none",
                receiver: recoveryCodesAddress,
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
              params: {
                [PHI_AUTH_TABLE_PARAM_KEYS.deviceTemplate]: labels.sessionsTable.deviceTemplate,
                [PHI_AUTH_TABLE_PARAM_KEYS.revokedOthersText]: labels.sessionsTable.revokedOthers,
              },
            },
            presentation: {
              controlSize: "small",
              borders: true,
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                { key: "device", fieldKey: "device", title: labels.sessionsTable.columns.device, sizing: { mode: "fill", minWidth: 160 } },
                {
                  key: "authMethods",
                  fieldKey: "authMethods",
                  title: labels.sessionsTable.columns.method,
                  renderer: "tags",
                  valueMap: {
                    password: sessionMethods.password,
                    passkey: sessionMethods.passkey,
                    totp: sessionMethods.totp,
                    "recovery-code": sessionMethods.recoveryCode,
                    google: "Google",
                    apple: "Apple",
                    github: "GitHub",
                    microsoft: "Microsoft",
                  },
                  sizing: { mode: "content" },
                },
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
                toolbar: [{
                  key: "revokeOthers",
                  label: labels.sessionsTable.revokeOthers,
                  icon: "antd:logout",
                  display: "icon-label",
                  mode: "danger",
                  execution: "provider",
                  confirm: {
                    title: labels.sessionsTable.revokeOthersTitle,
                    description: labels.sessionsTable.revokeOthersDescription,
                    okText: labels.sessionsTable.revokeOthers,
                    cancelText: labels.sessionsTable.cancel,
                  },
                }],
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
    overlays: [
      ...tree.overlays,
      totpDialog.overlay,
      recoveryDialog.overlay,
      passkeyDialog.overlay,
      passkeyRecoveryDialog.overlay,
      passkeyRenameDialog.overlay,
      regenerateDialog.overlay,
      regeneratedDialog.overlay,
    ],
    layoutNodes: [
      ...tree.layoutNodes,
      ...totpDialog.layouts,
      ...recoveryDialog.layouts,
      ...passkeyDialog.layouts,
      ...passkeyRecoveryDialog.layouts,
      ...passkeyRenameDialog.layouts,
      ...regenerateDialog.layouts,
      ...regeneratedDialog.layouts,
    ],
    contentWidgets: [
      ...tree.contentWidgets,
      ...totpDialog.widgets,
      ...recoveryDialog.widgets,
      ...passkeyDialog.widgets,
      ...passkeyRecoveryDialog.widgets,
      ...passkeyRenameDialog.widgets,
      ...regenerateDialog.widgets,
      ...regeneratedDialog.widgets,
    ],
    pageMeta: {
      title: { msgId: 0, source: "Security", value: labels.page },
      description: null,
    },
  };
}
