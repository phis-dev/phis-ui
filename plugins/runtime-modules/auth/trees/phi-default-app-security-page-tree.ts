import { PHI_SHARED_FORM_IDS } from "../../../../components/forms/shared-form-ids";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS, PHI_AUTH_RUNTIME_MODULE_ID } from "../ids";
import type { PhiBlockRuntime } from "../../../../types";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import { buildPhiSettingsPageShellTree } from "../../../../components/regions/presets/phi-settings-page-shell-tree";
import { getPhiSecurityPageLabels } from "./security-label-set";
import { getPhiProfileEmailWidgetLabels, getPhiProfilePasswordWidgetLabels } from "../../../../components/widgets/label-sets/profile";
import { readPhiServerApiCredentials } from "../../../../helpers/phis-server-credentials";

const REGION_CONTENT_ID = -484;

/**
 * How somebody proves who they are, as Settings panels beside the profile they belong to.
 *
 * Password and email are registered Forms of this Module now, submitted through their handler Providers
 * by the Site Form gateway. They used to be Widgets that each built a descriptor in place, drew a Save
 * button and reached the server with a hand-written `fetch` -- CSRF token request and all -- which is
 * what SETTINGS.md section 6 rules out for anything inside the Settings container.
 *
 * The authenticators panel is the Auth Module's own security Widget (factors and linked identities); the
 * sessions are a Table over the Module's own-sessions Provider, like any other list in Settings.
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
  const [labels, passwordLabels, emailLabels] = await Promise.all([
    getPhiSecurityPageLabels(labelOptions),
    getPhiProfilePasswordWidgetLabels(labelOptions),
    getPhiProfileEmailWidgetLabels(labelOptions),
  ]);
  const currentEmail = runtime.viewer.userEmail?.trim();

  const tree = buildPhiSettingsPageShellTree({
    page,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    presetKey: "app-auth-security-page",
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
    pageMeta: {
      title: { msgId: 0, source: "Security", value: labels.page },
      description: null,
    },
  };
}
