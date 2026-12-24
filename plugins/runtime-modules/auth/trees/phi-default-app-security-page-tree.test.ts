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
    passkeys: "Passkeys",
    passkeysDescription: "Sign in with a passkey.",
    passkeysTable: {
      label: "Passkeys",
      columns: { name: "Name", stored: "Stored", added: "Added", lastUsed: "Last used" },
      synced: "Synced",
      singleDevice: "Single device",
      otherDomain: "No longer usable on this domain",
      empty: "No passkey added yet.",
      footer: "%1 added",
      add: "Add passkey",
      addTitle: "Add a passkey",
      rename: "Rename",
      renameTitle: "Rename passkey",
      remove: "Remove",
      removeTitle: "Remove this passkey?",
      removeDescription: "It can no longer be used.",
      lastRequiredFactor: "last factor",
      lastSignInMethod: "last sign-in",
      removeFailed: "failed",
    },
    passkeyForm: { name: "Name", namePlaceholder: "MacBook", save: "Save" },
    emailCode: "Email code",
    emailCodeDescription: "A code by email.",
    emailCodePanel: {},
    recoveryCodes: "Recovery codes",
    recoveryCodesDescription: "One-time codes.",
    recoveryCodesTable: {
      label: "Recovery codes",
      columns: { code: "Code", used: "Used on" },
      codeTemplate: "Code %1",
      unused: "Not used",
      empty: "Recovery codes come with a second factor.",
      footer: "%1 of %2 left",
      footerFew: "Only %1 of %2 left.",
      regenerate: "Generate new codes",
      regenerateTitle: "Generate new recovery codes",
      regenerateDescription: "Your current codes stop working.",
      regeneratedTitle: "New recovery codes",
      secondFactorRequired: "Add a second factor first.",
      tooManyAttempts: "Too many attempts.",
    },
    tokens: "Access tokens",
    tokensDescription: "Tokens act as you.",
    tokensTable: {
      label: "Access tokens",
      columns: { name: "Name", scopes: "May", created: "Made", expires: "Ends", lastUsed: "Last used", address: "Last used from" },
      operatorIssued: "Operator",
      empty: "No access token.",
      footer: "%1 active",
      add: "New token",
      addTitle: "New access token",
      revoke: "Revoke",
      revokeTitle: "Revoke this token?",
      revokeDescription: "It stops working.",
      issuedTitle: "Your new token",
      issuedSaved: "I saved the token",
    },
    tokenForm: {
      submit: "Make token",
      scope: Object.fromEntries(["read", "content", "structure", "publish", "members", "settings", "commands", "media"]
        .map((key) => [key, { label: key, description: key }])),
    },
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
      columns: { device: "Device", method: "Sign-in method", ip: "IP address", signedIn: "Signed in", lastActive: "Last active", current: "This device" },
      thisDevice: "This device",
      deviceTemplate: "%1 on %2",
      methods: { password: "Password", passkey: "Passkey", totp: "Authenticator app", recoveryCode: "Recovery code", emailCode: "Email code" },
      revokeOthers: "Sign out all other sessions",
      revokeOthersTitle: "Sign out all other sessions?",
      revokeOthersDescription: "Every other device is signed out.",
      revokedOthers: "%1 other sessions signed out.",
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
    passkey: {
      use: "Use a passkey",
      setUp: "Set up a passkey",
      chooseTitle: "Set up a second factor",
      chooseIntro: "Choose.",
      waiting: "Confirm.",
      created: "Created.",
      added: "Passkey added",
      retry: "Try again",
      errors: { unsupported: "u", address: "a", cancelled: "c", exists: "e", unknown: "k", otherAddress: "o", expired: "x", failed: "f" },
    },
  }),
}));
const recoveryCodesOn = vi.hoisted(() => ({ value: true }));
const emailCodeOn = vi.hoisted(() => ({ value: true }));
vi.mock("../../../../gateway/site-auth-settings", () => ({
  getResolvedSiteAuthAdminSettings: async () => ({ factorPolicy: { recoveryCodes: recoveryCodesOn.value, emailCode: emailCodeOn.value } }),
}));
vi.mock("../../../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://core.test", internalToken: "t" }),
}));
vi.mock("../../../../components/widgets/label-sets/profile", () => ({
  getPhiProfileEmailWidgetLabels: async () => ({ description: "e", currentLabel: "c" }),
  getPhiProfilePasswordWidgetLabels: async () => ({ description: "p" }),
}));

import { PhiCmsPageType, PhiCmsStatus } from "../../../../constants/phi-cms";
import { PHI_CORE_ROLE_PROVIDER_ID, PHI_VIEWER_ACCESS_ANYONE } from "../../../../types/access";
import { PhiBaseRole } from "@phis/contracts/access";
import type { PhiCmsPageNode } from "../../../../types/cms";
import { parsePhiAuthSecurityWidgetConfig } from "../widgets/security/config";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { PHI_AUTH_RUNTIME_MODULE_FORMS } from "../forms";
import { PHI_AUTH_TOTP_CONFIRM_FORM_DESCRIPTOR, PHI_AUTH_TOTP_CONFIRM_FORM_ID } from "../totp-confirm-form";
import { evaluatePhiRuntimeConditionExpression } from "../../../../types/runtime-condition";
import {
  PHI_AUTH_PASSKEY_REGISTER_FORM_DESCRIPTOR,
  PHI_AUTH_PASSKEY_REGISTER_FORM_ID,
  PHI_AUTH_PASSKEY_RENAME_FORM_ID,
} from "../passkey-forms";
import {
  PHI_AUTH_MEMBER_TOKEN_CREATE_FORM_DESCRIPTOR,
  PHI_AUTH_MEMBER_TOKEN_CREATE_FORM_ID,
} from "../member-token-form";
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

/** The dialog's footer: its submit starts greyed out and listens where the body's `ready` output sends. */
function expectSubmitAwaitsReady(
  tree: Awaited<ReturnType<typeof buildPhiDefaultAppSecurityPageTree>>,
  footerLayoutNodeId: unknown,
  emits: ReadonlyArray<{ capabilityId: string; receiver: string }>,
) {
  const commands = tree.contentWidgets.find((widget) => widget.parentLayoutNodeId === footerLayoutNodeId)!.config as {
    buttons: Array<{ key: string; disabled?: boolean }>;
    signalRoutes: { listens: Array<{ capabilityId: string; receiver: string }> };
  };
  expect(commands.buttons.find((button) => button.key === "submit")?.disabled).toBe(true);
  const listen = commands.signalRoutes.listens.find((route) => route.capabilityId === "enabled")!;
  expect(emits.find((route) => route.capabilityId === "ready")?.receiver).toBe(listen.receiver);
}

describe("the App security page", () => {
  it("has no recovery code panel, dialog or route while the Site has them off", async () => {
    recoveryCodesOn.value = false;
    const tree = await buildPhiDefaultAppSecurityPageTree({
      page: PAGE,
      runtime: { site: { key: "s" }, locale: { current: "en" }, viewer: { userEmail: null } } as never,
    });
    recoveryCodesOn.value = true;
    const text = JSON.stringify(tree);
    expect(text).not.toContain(PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.recoveryCodes);
    expect(text).not.toContain("security-totp-success-recovery");
    expect(text).not.toContain("security-recovery-regenerate");
    expect(tree.overlays).toHaveLength(4);
  });

  it("lists the sessions as a Table over the own-sessions Provider, apart from the authenticators", async () => {
    const tree = await buildPhiDefaultAppSecurityPageTree({
      page: PAGE,
      runtime: { site: { key: "s" }, locale: { current: "en" }, viewer: { userEmail: null } } as never,
    });
    const config = tree.layoutNodes.find((node) => Array.isArray(node.config?.slotTitles))?.config as {
      slotTitles: string[];
      slotDescriptions: string[];
    };
    expect(config.slotTitles).toEqual(["Password", "Email", "Authenticator app", "Passkeys", "Email code", "Recovery codes", "Linked login providers", "Sessions"]);
    expect(config.slotDescriptions[2]).toBe("Manage authenticator apps.");
    expect(config.slotDescriptions[3]).toBe("Sign in with a passkey.");
    expect(config.slotDescriptions[4]).toBe("A code by email.");
    expect(config.slotDescriptions[5]).toBe("One-time codes.");
    expect(config.slotDescriptions[6]).toBe("External accounts linked to this account.");
    expect(config.slotDescriptions[7]).toBe("Devices and browsers signed in to your account.");
    const sources = tree.contentWidgets
      .map((widget) => (widget.config as { source?: { providerKey: string } } | null)?.source?.providerKey)
      .filter(Boolean);
    expect(sources).toEqual([
      PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.passkeys,
      PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.recoveryCodes,
      PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.identities,
      PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.sessions,
      PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.passkeys,
    ]);
    const table = tree.contentWidgets.find((widget) =>
      (widget.config as { source?: { providerKey?: string } } | null)?.source?.providerKey === PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.sessions)?.config as {
      source: { providerKey: string; resourceKey: string; params: Record<string, string> };
      presentation: { columns: Array<{ key: string; sizing: { mode: string }; ellipsis?: unknown }> };
      features: { actions: { toolbar: Array<{ key: string; execution: string; confirm?: unknown }>; row: Array<{ key: string; mode?: string; confirm?: unknown }> } };
    };
    expect(table.source).toMatchObject({ providerKey: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.sessions, resourceKey: "sessions" });
    expect(table.source.params).toMatchObject({ deviceTemplate: "%1 on %2", revokedOthersText: "%1 other sessions signed out." });
    expect(table.features.actions.row).toMatchObject([{ key: "revoke", mode: "danger", confirm: expect.anything() }]);
    expect(table.features.actions.toolbar).toMatchObject([{ key: "revokeOthers", execution: "provider", confirm: expect.anything() }]);
    // One column fills, the others take their content's width, and nothing is cut short.
    expect(table.presentation.columns.map((column) => column.key)).toEqual(["device", "authMethods", "ipAddress", "createdAt", "lastSeenAt", "current"]);
    expect(table.presentation.columns.filter((column) => column.sizing.mode === "fill")).toHaveLength(1);
    expect(table.presentation.columns.every((column) => column.ellipsis === undefined)).toBe(true);
    expect(JSON.stringify(tree)).not.toContain('"section"');
  });

  it("has no email code panel or route while the Site has it off", async () => {
    emailCodeOn.value = false;
    const tree = await buildPhiDefaultAppSecurityPageTree({
      page: PAGE,
      runtime: { site: { key: "s" }, locale: { current: "en" }, viewer: { userEmail: null } } as never,
    });
    emailCodeOn.value = true;
    expect(JSON.stringify(tree)).not.toContain("auth-email-code");
    expect(JSON.stringify(tree)).not.toContain("email-code");
    expect(checkPhiPresetTreeContract(tree, { forms: PHI_AUTH_RUNTIME_MODULE_FORMS })).toEqual([]);
  });

  it("gives the security Widget no section option any more", () => {
    expect(parsePhiAuthSecurityWidgetConfig({ section: "sessions", padding: 3 })).toMatchObject({ padding: 3 });
    expect(parsePhiAuthSecurityWidgetConfig({ section: "sessions" })).not.toHaveProperty("section");
  });

  it("adds an authenticator in two canonical dialogs: the enrolment with the confirm Form, then the recovery codes", async () => {
    const tree = await buildPhiDefaultAppSecurityPageTree({
      page: PAGE,
      runtime: { site: { key: "s" }, locale: { current: "en" }, viewer: { userEmail: null } } as never,
    });
    expect(checkPhiPresetTreeContract(tree, { forms: PHI_AUTH_RUNTIME_MODULE_FORMS })).toEqual([]);
    expect(tree.overlays.map((overlay) => (overlay.config as { title?: string }).title))
      .toEqual([
        "Set up an authenticator app",
        "Authenticator configured",
        "Add a passkey",
        "Passkey added",
        "Rename passkey",
        "Generate new recovery codes",
        "New recovery codes",
      ]);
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

    const codesTable = widgets.find((widget) =>
      (widget.config as { source?: { providerKey?: string } }).source?.providerKey === PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.recoveryCodes)!;
    const emailCode = widgets.find((widget) => widget.widgetType.endsWith("/auth-email-code"))!;
    // Add opens the enrolment; the enrolment hands the Form its factor. A removal reads the codes again.
    expect(security.config.signalRoutes?.emits).toEqual([expect.objectContaining({
      capabilityId: "addAuthenticator", channel: "dialog", action: "activate", receiver: address(totp!.id),
    }), expect.objectContaining({
      capabilityId: "changed", channel: "reload", action: "activate", receiver: address(codesTable.id),
    }), expect.objectContaining({ capabilityId: "changed", channel: "reload", receiver: address(emailCode.id) })]);
    expect(setup.config.signalRoutes?.emits).toEqual([expect.objectContaining({
      capabilityId: "enrolment", channel: "values", action: "change", receiver: address(form.id),
    }), expect.objectContaining({ capabilityId: "ready", channel: "enabled" })]);
    // The confirm button is greyed out until the enrolment has a factor, and hears it under its own address.
    expectSubmitAwaitsReady(tree, totp!.footerLayoutNodeId, setup.config.signalRoutes!.emits!);
    // A confirmation tells the enrolment first, then shows the codes, reloads the list and closes.
    const success = (form.config.signalRoutes?.emits ?? []).filter((route) => route.capabilityId === "submitSuccess");
    expect(success.map((route) => [route.channel, route.action, route.receiver])).toEqual([
      ["submit", "activate", address(setup.id)],
      ["submit", "activate", address(codes.id)],
      ["dialog", "activate", address(recovery!.id)],
      ["reload", "activate", address(security.id)],
      ["reload", "activate", address(codesTable.id)],
      ["reload", "activate", address(emailCode.id)],
      ["dialog", "close", address(totp!.id)],
    ]);
  });

  it("asks for the name and the code only once there is something to name or confirm", () => {
    for (const [descriptor, fieldKey, madeKey] of [
      [PHI_AUTH_PASSKEY_REGISTER_FORM_DESCRIPTOR, "label", "response"],
      [PHI_AUTH_TOTP_CONFIRM_FORM_DESCRIPTOR, "code", "factorId"],
    ] as const) {
      const when = descriptor.fields.find((field) => field.key === fieldKey)!.visibleWhen!;
      expect(evaluatePhiRuntimeConditionExpression(when, { form: {} })).not.toBe("matched");
      expect(evaluatePhiRuntimeConditionExpression(when, { form: { [madeKey]: "made" } })).toBe("matched");
    }
  });

  it("adds a passkey from the Table: the enrolment hands its credential to the registration Form, the codes come only where Core answered some", async () => {
    const tree = await buildPhiDefaultAppSecurityPageTree({
      page: PAGE,
      runtime: { site: { key: "s" }, locale: { current: "en" }, viewer: { userEmail: null } } as never,
    });
    expect(checkPhiPresetTreeContract(tree, { forms: PHI_AUTH_RUNTIME_MODULE_FORMS })).toEqual([]);
    const [, , add, recovery, rename] = tree.overlays;
    expect((add!.config as { openActionKey?: string }).openActionKey).toBe("add");
    expect((rename!.config as { openActionKey?: string }).openActionKey).toBe("rename");
    expect((recovery!.config as { openActionKey?: string }).openActionKey).toBeUndefined();

    type Route = { capabilityId: string; channel: string; action: string; receiver: string };
    const widgets = tree.contentWidgets as unknown as Array<{
      id: string;
      widgetType: string;
      parentLayoutNodeId: string | null;
      config: { signalRoutes?: { emits?: Route[]; listens?: Route[] }; formId?: string; view?: string; source?: unknown; openActionKey?: string };
    }>;
    const address = (id: unknown) => `cms:${String(id)}`;
    const table = widgets.find((widget) =>
      (widget.config.source as { providerKey?: string } | null)?.providerKey === PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.passkeys &&
      widget.widgetType.endsWith("/table"))!;
    const enrolment = widgets.find((widget) => widget.widgetType.endsWith("/auth-passkey-enrolment"))!;
    const register = widgets.find((widget) => widget.config.formId === PHI_AUTH_PASSKEY_REGISTER_FORM_ID)!;
    const renameForm = widgets.find((widget) => widget.config.formId === PHI_AUTH_PASSKEY_RENAME_FORM_ID)!;
    const codes = widgets.find((widget) => widget.config.view === "recovery-codes" && widget.parentLayoutNodeId === recovery!.bodyLayoutNodeId)!;
    expect(enrolment.parentLayoutNodeId).toBe(add!.bodyLayoutNodeId);
    expect(register.parentLayoutNodeId).toBe(add!.bodyLayoutNodeId);
    expect(renameForm.parentLayoutNodeId).toBe(rename!.bodyLayoutNodeId);
    expect(renameForm.config.openActionKey).toBe("rename");
    expect(renameForm.config.source).toEqual({ providerKey: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.passkeys, resourceKey: "passkeys" });

    const codesTable = widgets.find((widget) =>
      (widget.config.source as { providerKey?: string } | null)?.providerKey === PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.recoveryCodes)!;
    // The Table announces its actions to both dialogs and the rename Form, and a removal to the codes Table.
    expect(table.config.signalRoutes?.emits?.map((route) => [route.capabilityId, route.receiver])).toEqual([
      ["actionActivate", address(add!.id)],
      ["actionActivate", address(rename!.id)],
      ["actionActivate", address(renameForm.id)],
      ["mutationChange", address(codesTable.id)],
      ["mutationChange", address(tree.contentWidgets.find((widget) => (widget as unknown as { widgetType: string }).widgetType.endsWith("/auth-email-code"))!.id)],
    ]);
    // The enrolment hands the credential to the Form, and opens the codes itself.
    expect(enrolment.config.signalRoutes?.emits?.map((route) => [route.capabilityId, route.channel, route.receiver])).toEqual([
      ["credential", "values", address(register.id)],
      ["ready", "enabled", expect.stringContaining("submit")],
      ["recoveryCodes", "submit", address(codes.id)],
      ["recovery", "dialog", address(recovery!.id)],
    ]);
    expectSubmitAwaitsReady(tree, add!.footerLayoutNodeId, enrolment.config.signalRoutes!.emits!);
    const success = (register.config.signalRoutes?.emits ?? []).filter((route) => route.capabilityId === "submitSuccess");
    expect(success.map((route) => [route.channel, route.action, route.receiver])).toEqual([
      ["submit", "activate", address(enrolment.id)],
      ["reload", "activate", address(table.id)],
      ["reload", "activate", address(codesTable.id)],
      ["reload", "activate", address(tree.contentWidgets.find((widget) => (widget as unknown as { widgetType: string }).widgetType.endsWith("/auth-email-code"))!.id)],
      ["dialog", "close", address(add!.id)],
    ]);
  });

  it("shows the recovery codes as a Table and makes a new set through a confirming dialog, then shows it once", async () => {
    const tree = await buildPhiDefaultAppSecurityPageTree({
      page: PAGE,
      runtime: { site: { key: "s" }, locale: { current: "en" }, viewer: { userEmail: null } } as never,
    });
    expect(checkPhiPresetTreeContract(tree, { forms: PHI_AUTH_RUNTIME_MODULE_FORMS })).toEqual([]);
    const [, , , , , regenerate, regenerated] = tree.overlays;
    expect((regenerate!.config as { openActionKey?: string }).openActionKey).toBe("regenerate");
    expect((regenerated!.config as { openActionKey?: string }).openActionKey).toBeUndefined();

    type Route = { capabilityId: string; channel: string; action: string; receiver: string };
    type Column = { key: string; renderer?: string; emptyText?: string; sizing: { mode: string }; ellipsis?: unknown };
    const widgets = tree.contentWidgets as unknown as Array<{
      id: string;
      widgetType: string;
      parentLayoutNodeId: string | null;
      label: string;
      config: {
        signalRoutes?: { emits?: Route[]; listens?: Route[] };
        formId?: string;
        view?: string;
        text?: string;
        source?: { providerKey?: string; resourceKey?: string; params?: Record<string, string> } | null;
        presentation?: {
          layout?: { mode?: string };
          columns?: Column[];
          footer?: { template: string; variants?: Array<{ when: { value: { fieldKey: string }; operator: string }; template: string }> };
        };
        features?: { actions?: { toolbar?: Array<{ key: string; execution: string; visibleWhen?: { source: string; widgetAddress: string; valuePath: string; operator: string } }> } };
      };
    }>;
    const address = (id: unknown) => `cms:${String(id)}`;
    const table = widgets.find((widget) => widget.config.source?.providerKey === PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.recoveryCodes)!;
    expect(table.widgetType.endsWith("/table")).toBe(true);
    expect(table.config.source).toEqual({
      providerKey: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.recoveryCodes,
      resourceKey: "recoveryCodes",
      params: { codeTemplate: "Code %1" },
    });
    // Automatic sizing, one column that fills, nothing cut short; an unused code says so in its date column.
    const presentation = table.config.presentation!;
    expect(presentation.layout?.mode).toBe("auto");
    expect(presentation.columns!.map((column) => column.key)).toEqual(["code", "usedAt"]);
    expect(presentation.columns!.filter((column) => column.sizing.mode === "fill")).toHaveLength(1);
    expect(presentation.columns!.every((column) => column.ellipsis === undefined)).toBe(true);
    expect(presentation.columns![1]).toMatchObject({ renderer: "datetime", emptyText: "Not used" });
    // "7 of 10 left", the warning at three or fewer, and nothing to count without a set.
    expect(presentation.footer!.template).toBe("%1 of %2 left");
    expect(presentation.footer!.variants!.map((variant) => [variant.when.value.fieldKey, variant.when.operator, variant.template])).toEqual([
      ["total", "falsy", ""],
      ["fewLeft", "truthy", "Only %1 of %2 left."],
    ]);
    // "Generate new codes" stands only beside a set and opens the confirming dialog.
    expect(table.config.features!.actions!.toolbar).toEqual([expect.objectContaining({
      key: "regenerate",
      execution: "signal",
      visibleWhen: { source: "widget", widgetAddress: address(table.id), valuePath: "totalRows", operator: "truthy" },
    })]);
    expect(table.config.signalRoutes?.emits?.map((route) => [route.capabilityId, route.channel, route.receiver])).toEqual([
      ["actionActivate", "action", address(regenerate!.id)],
    ]);

    // The confirming dialog: what happens to the old codes, and the Form its button submits.
    const text = widgets.find((widget) => widget.parentLayoutNodeId === regenerate!.bodyLayoutNodeId && widget.widgetType.endsWith("/simple-text"))!;
    expect(text.config.text).toBe("Your current codes stop working.");
    const button = widgets.find((widget) => widget.config.view === "regenerate")!;
    expect(button.parentLayoutNodeId).toBe(regenerate!.bodyLayoutNodeId);
    const codes = widgets.find((widget) => widget.config.view === "recovery-codes" && widget.parentLayoutNodeId === regenerated!.bodyLayoutNodeId)!;
    expect(codes).toBeDefined();
    // Core's new codes go to the view, its dialog opens, the Table reads again, and the question closes.
    const made = button.config.signalRoutes?.emits ?? [];
    expect(made.map((route) => [route.channel, route.action, route.receiver])).toEqual([
      ["submit", "activate", address(codes.id)],
      ["dialog", "activate", address(regenerated!.id)],
      ["reload", "activate", address(table.id)],
      ["dialog", "close", address(regenerate!.id)],
    ]);
    expect(codes.config.signalRoutes?.listens).toEqual([expect.objectContaining({ capabilityId: "confirmed", channel: "submit" })]);
    // The codes dialog closes with the same words as after an authenticator app.
    const closer = tree.contentWidgets.find((widget) =>
      (widget.config as { key?: string } | null)?.key === "security-recovery-regenerated-commands")!;
    expect((closer.config as { buttons: Array<{ label?: string }> }).buttons.map((button) => button.label))
      .toEqual(["I saved the recovery codes"]);
  });

  it("gives staff the access token panel: the second factor beside the Form, then the token once", async () => {
    const tree = await buildPhiDefaultAppSecurityPageTree({
      page: PAGE,
      runtime: {
        site: { key: "s" },
        locale: { current: "en" },
        viewer: { userEmail: null, access: "authenticated", roleClaims: [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags: PhiBaseRole.Staff }] },
      } as never,
    });
    expect(checkPhiPresetTreeContract(tree, { forms: PHI_AUTH_RUNTIME_MODULE_FORMS })).toEqual([]);
    const widgets = tree.contentWidgets as unknown as Array<{ id: string; widgetType: string; parentLayoutNodeId: string | null; config: { formId?: string; signalRoutes?: { emits?: Array<{ capabilityId: string; receiver: string }> }; source?: { providerKey?: string } | null } }>;
    const dialog = tree.overlays.find((overlay) => (overlay.config as { title?: string }).title === "New access token")!;
    const proof = widgets.find((widget) => widget.widgetType.endsWith("/auth-passkey-proof"))!;
    const form = widgets.find((widget) => widget.config.formId === PHI_AUTH_MEMBER_TOKEN_CREATE_FORM_ID)!;
    // The select holds text: a numeric period would draw as nothing chosen.
    const days = PHI_AUTH_MEMBER_TOKEN_CREATE_FORM_DESCRIPTOR.fields.find((field) => field.key === "days")!;
    expect(days.options?.map((option) => option.value)).toContain(days.initialValue);
    expect(days.options?.every((option) => typeof option.value === "string")).toBe(true);
    expect(proof.parentLayoutNodeId).toBe(dialog.bodyLayoutNodeId);
    expect(form.parentLayoutNodeId).toBe(dialog.bodyLayoutNodeId);
    expect(proof.config.signalRoutes?.emits).toEqual([expect.objectContaining({ capabilityId: "factor", receiver: `cms:${form.id}` })]);
    expect(form.config.signalRoutes?.emits?.map((route) => route.capabilityId))
      .toEqual(["submitSuccess", "submitSuccess", "submitSuccess", "submitError", "submitSuccess", "submitting", "submitting"]);
    expect(widgets.some((widget) => widget.widgetType.endsWith("/auth-member-token-view"))).toBe(true);
    expect(widgets.some((widget) => widget.config.source?.providerKey === PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.memberTokens)).toBe(true);
  });

  it("shows nobody else the access token panel", async () => {
    const tree = await buildPhiDefaultAppSecurityPageTree({
      page: PAGE,
      runtime: { site: { key: "s" }, locale: { current: "en" }, viewer: { userEmail: null, access: "authenticated" } } as never,
    });
    expect(JSON.stringify(tree)).not.toContain(PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.memberTokens);
  });

  it("lets a linked login provider be unlinked, and reads the sessions again", async () => {
    const tree = await buildPhiDefaultAppSecurityPageTree({
      page: PAGE,
      runtime: { site: { key: "s" }, locale: { current: "en" }, viewer: { userEmail: null } } as never,
    });
    const table = tree.contentWidgets.find((widget) =>
      (widget.config as { source?: { providerKey?: string } } | null)?.source?.providerKey === PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.identities)!;
    const config = table.config as { features: { actions: { row: Array<{ key: string; confirm?: unknown }> } }; signalRoutes: { emits: Array<{ receiver: string }> } };
    expect(config.features.actions.row).toMatchObject([{ key: "unlink", confirm: expect.anything() }]);
    const sessions = tree.contentWidgets.find((widget) =>
      (widget.config as { source?: { providerKey?: string } } | null)?.source?.providerKey === PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.sessions)!;
    expect(config.signalRoutes.emits[0]!.receiver).toBe(`cms:${sessions.id}`);
  });
});
