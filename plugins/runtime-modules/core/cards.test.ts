import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ runtime: vi.fn(), log: vi.fn(), access: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("../../../gateway/site-runtime", () => ({ readPhiSiteRuntime: mocks.runtime }));
vi.mock("../../../net/log", () => ({ logRuntimeEvent: mocks.log }));
vi.mock("../../../gateway/tr", () => ({ PHI_TR_CTX_WEB_UI_LABEL: "web ui label" }));
vi.mock("../../../gateway/label-set", () => ({
  definePhiRuntimeModuleLabelSet: (_identity: unknown, set: unknown) => set,
  getPhiLabelSet: async (_options: unknown, set: { labels: Record<string, string> }) => set.labels,
}));
vi.mock("../../../types/access", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../types/access")>()),
  canPhiViewerAccess: mocks.access,
}));

import { PHI_CORE_RUNTIME_MODULE_DASHBOARD_CARDS } from "./cards";

const context = {
  apiBaseUrl: "https://core.test", internalToken: "t", siteKey: "site", cookieHeader: "", locale: "en", viewer: {},
} as never;

async function resolveUptime() {
  const [uptime] = await PHI_CORE_RUNTIME_MODULE_DASHBOARD_CARDS.listCards(context);
  return PHI_CORE_RUNTIME_MODULE_DASHBOARD_CARDS.resolveCard(uptime!.cardId, context);
}

describe("the uptime card", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.access.mockReturnValue(true);
  });

  it("names the versions and instances where the runtime is read", async () => {
    mocks.runtime.mockResolvedValue({ coreVersion: "0.16.0", uiVersion: "0.16.0", siteInstance: "1", coreInstance: "core-a" });
    const payload = await resolveUptime();
    expect(payload.meta).toContain("Core 0.16.0");
  });

  it("falls back to the plain meta, and logs, where Core cannot be asked", async () => {
    mocks.runtime.mockRejectedValue(new Error("Core is down"));
    const payload = await resolveUptime();
    expect(payload.meta).toBe("Running on the current worker");
    expect(payload.value).toMatch(/^\d+[smhd]/);
    expect(payload.error).toBeNull();
    expect(mocks.log).toHaveBeenCalledWith("warn", "dashboard.cards.uptime_runtime_failed", expect.any(Object));
  });
});
