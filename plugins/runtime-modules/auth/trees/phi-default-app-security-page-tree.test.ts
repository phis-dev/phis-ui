import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://x", internalToken: "t" }),
}));
vi.mock("./security-label-set", () => ({
  getPhiSecurityPageLabels: async () => ({
    page: "Security",
    password: "Password",
    email: "Email",
    authenticators: "Authenticator app",
    authenticatorsDescription: "Manage authenticator apps.",
    providers: "Linked login providers",
    providersDescription: "External accounts linked to this account.",
    providersTable: {
      empty: "No external login provider linked.",
      footer: "%1 linked",
      columns: { provider: "Provider", issuer: "Issuer", linked: "Linked", lastUsed: "Last used" },
    },
    sessions: "Sessions",
    sessionsDescription: "Devices and browsers signed in to your account.",
    sessionsTable: {
      label: "Sessions",
      columns: { device: "Device", ip: "IP address", signedIn: "Signed in", lastActive: "Last active", current: "This device" },
      thisDevice: "This device",
      empty: "No other session is signed in.",
      footer: "%1 signed in",
      end: "End session",
      endTitle: "End this session?",
      endDescription: "The device is signed out.",
      cancel: "Cancel",
    },
  }),
}));
vi.mock("../../../../components/widgets/label-sets/auth-workflow", () => ({
  getPhiAuthWorkflowBodyLabels: async () => ({
    errors: { setupFailed: "s", verifyFailed: "v" },
    recovery: { title: "Authenticator configured", description: "Save these codes.", acknowledge: "I saved the recovery codes" },
    enroll: { title: "Set up an authenticator app", intro: "Scan.", start: "Start", codeAriaLabel: "Authenticator code" },
    challenge: { title: "t", codePlaceholder: "c", recoveryPlaceholder: "r", useRecovery: "u", useAuthenticator: "a" },
    verify: "Verify and continue",
  }),
}));
vi.mock("../../../../components/widgets/label-sets/profile", () => ({
  getPhiProfileEmailWidgetLabels: async () => ({ description: "e", currentLabel: "c" }),
  getPhiProfilePasswordWidgetLabels: async () => ({ description: "p" }),
}));

import { PhiCmsPageType, PhiCmsStatus } from "../../../../constants/phi-cms";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../../../types/access";
import type { PhiCmsPageNode } from "../../../../types/cms";
import { parsePhiAuthSecurityWidgetConfig } from "../widgets/security/config";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { PHI_AUTH_RUNTIME_MODULE_FORMS } from "../forms";
import { PHI_AUTH_TOTP_CONFIRM_FORM_ID } from "../totp-confirm-form";
import { checkPhiPresetTreeContract } from "../../../../helpers/preset-tree-contract-check";
import { PHI_DIALOG_BODY_CONFIG, PHI_DIALOG_WIDTH_SINGLE_COLUMN } from "../../../../helpers/cms-dialog";
import { buildPhiDefaultAppSecurityPageTree } from "./phi-default-app-security-page-tree";

const PAGE = {
  id: 11,
  siteId: 1,
  areaMask: 8,
  path: "/settings/example",
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: 8,
  accessPolicy: PHI_VIEWER_ACCESS_ANYONE,
  titleMsgId: null,
  descriptionMsgId: null,
  heroRootLayoutNodeId: null,
  headerBottomRootLayoutNodeId: null,
  siderRightRootLayoutNodeId: null,
  footerTopRootLayoutNodeId: null,
  drawerRightRootLayoutNodeId: null,
  contentRootLayoutNodeId: null,
  layoutConfig: {},
} satisfies PhiCmsPageNode;

describe("the App security page", () => {
  it("lists the sessions as a Table over the own-sessions Provider, apart from the authenticators", async () => {
    const tree = await buildPhiDefaultAppSecurityPageTree({
      page: PAGE,
      runtime: { locale: { current: "en" }, viewer: { userEmail: null } } as never,
    });
    const config = tree.layoutNodes.find((node) => Array.isArray(node.config?.slotTitles))?.config as {
      slotTitles: string[];
      slotDescriptions: string[];
    };
    expect(config.slotTitles).toEqual(["Password", "Email", "Authenticator app", "Linked login providers", "Sessions"]);
    expect(config.slotDescriptions[2]).toBe("Manage authenticator apps.");
    expect(config.slotDescriptions[3]).toBe("External accounts linked to this account.");
    expect(config.slotDescriptions[4]).toBe("Devices and browsers signed in to your account.");
    const sources = tree.contentWidgets
      .map((widget) => (widget.config as { source?: { providerKey: string } } | null)?.source?.providerKey)
      .filter(Boolean);
    expect(sources).toEqual([PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.identities, PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.sessions]);
    const table = tree.contentWidgets.find((widget) =>
      (widget.config as { source?: { providerKey?: string } } | null)?.source?.providerKey === PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.sessions)?.config as {
      source: { providerKey: string; resourceKey: string };
      features: { actions: { row: Array<{ key: string; mode?: string; confirm?: unknown }> } };
    };
    expect(table.source).toEqual({ providerKey: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.sessions, resourceKey: "sessions" });
    expect(table.features.actions.row).toMatchObject([{ key: "revoke", mode: "danger", confirm: expect.anything() }]);
    expect(JSON.stringify(tree)).not.toContain('"section"');
  });

  it("gives the security Widget no section option any more", () => {
    expect(parsePhiAuthSecurityWidgetConfig({ section: "sessions", padding: 3 })).toMatchObject({ padding: 3 });
    expect(parsePhiAuthSecurityWidgetConfig({ section: "sessions" })).not.toHaveProperty("section");
  });

  it("adds an authenticator in two canonical dialogs: the enrolment with the confirm Form, then the recovery codes", async () => {
    const tree = await buildPhiDefaultAppSecurityPageTree({
      page: PAGE,
      runtime: { locale: { current: "en" }, viewer: { userEmail: null } } as never,
    });
    expect(checkPhiPresetTreeContract(tree, { forms: PHI_AUTH_RUNTIME_MODULE_FORMS })).toEqual([]);
    expect(tree.overlays.map((overlay) => (overlay.config as { title?: string }).title))
      .toEqual(["Set up an authenticator app", "Authenticator configured"]);
    const [totp, recovery] = tree.overlays;
    // The body is the dialog's: the Theme's wash and inset, and the Form's one-column width.
    const body = tree.layoutNodes.find((node) => node.id === totp!.bodyLayoutNodeId)!;
    expect(body.config).toMatchObject(PHI_DIALOG_BODY_CONFIG);
    expect((totp!.config as { size?: unknown }).size).toEqual({ width: PHI_DIALOG_WIDTH_SINGLE_COLUMN });

    type Route = { capabilityId: string; channel: string; action: string; receiver: string };
    const widgets = tree.contentWidgets as unknown as Array<{ id: string; widgetType: string; parentLayoutNodeId: string | null; config: { signalRoutes?: { emits?: Route[] }; formId?: string; view?: string } }>;
    const address = (id: unknown) => `cms:${String(id)}`;
    const security = widgets.find((widget) => widget.widgetType.endsWith("/auth-security"))!;
    const form = widgets.find((widget) => widget.config.formId === PHI_AUTH_TOTP_CONFIRM_FORM_ID)!;
    const setup = widgets.find((widget) => widget.config.view === "setup")!;
    const codes = widgets.find((widget) => widget.config.view === "recovery-codes")!;
    expect(form.parentLayoutNodeId).toBe(totp!.bodyLayoutNodeId);
    expect(setup.parentLayoutNodeId).toBe(totp!.bodyLayoutNodeId);
    expect(codes.parentLayoutNodeId).toBe(recovery!.bodyLayoutNodeId);

    // Add opens the enrolment; the enrolment hands the Form its factor.
    expect(security.config.signalRoutes?.emits).toEqual([expect.objectContaining({
      capabilityId: "addAuthenticator", channel: "dialog", action: "activate", receiver: address(totp!.id),
    })]);
    expect(setup.config.signalRoutes?.emits).toEqual([expect.objectContaining({
      capabilityId: "enrolment", channel: "values", action: "change", receiver: address(form.id),
    })]);
    // A confirmation tells the enrolment first, then shows the codes, reloads the list and closes.
    const success = (form.config.signalRoutes?.emits ?? []).filter((route) => route.capabilityId === "submitSuccess");
    expect(success.map((route) => [route.channel, route.action, route.receiver])).toEqual([
      ["submit", "activate", address(setup.id)],
      ["submit", "activate", address(codes.id)],
      ["dialog", "activate", address(recovery!.id)],
      ["reload", "activate", address(security.id)],
      ["dialog", "close", address(totp!.id)],
    ]);
  });
});
