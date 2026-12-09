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
vi.mock("../../../../components/widgets/label-sets/profile", () => ({
  getPhiProfileEmailWidgetLabels: async () => ({ description: "e", currentLabel: "c" }),
  getPhiProfilePasswordWidgetLabels: async () => ({ description: "p" }),
}));

import { PhiCmsPageType, PhiCmsStatus } from "../../../../constants/phi-cms";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../../../types/access";
import type { PhiCmsPageNode } from "../../../../types/cms";
import { parsePhiAuthSecurityWidgetConfig } from "../widgets/security/config";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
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
    expect(config.slotTitles).toEqual(["Password", "Email", "Authenticator app", "Sessions"]);
    expect(config.slotDescriptions[2]).toBe("Manage authenticator apps.");
    expect(config.slotDescriptions[3]).toBe("Devices and browsers signed in to your account.");
    const table = tree.contentWidgets.find((widget) => (widget.config as { source?: unknown } | null)?.source)?.config as {
      source: { providerKey: string; resourceKey: string };
      features: { actions: { row: Array<{ key: string; mode?: string; confirm?: unknown }> } };
    };
    expect(table.source).toEqual({ providerKey: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.sessions, resourceKey: "sessions" });
    expect(table.features.actions.row).toMatchObject([{ key: "revoke", mode: "danger", confirm: expect.anything() }]);
    expect(JSON.stringify(tree)).not.toContain('"section"');
  });

  it("gives the security Widget no section option any more", () => {
    expect(parsePhiAuthSecurityWidgetConfig({ section: "sessions", padding: 3 })).toEqual({ padding: 3 });
  });
});
