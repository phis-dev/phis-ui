import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { fetchPhiAuthWorkflow, fetchPhiPublicAuthManifest } from "./auth-public-manifest";
import { clearPhiSiteReadCache } from "./site-read-cache";

const SERVER = { apiBaseUrl: "https://core.test", internalToken: "token", siteKey: "site" };

function answerManifest() {
  return vi.fn(async () => new Response(
    JSON.stringify({ version: 1, registrationMode: "automatic", methods: [] }),
    { status: 200, headers: { "content-type": "application/json" } },
  ));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  clearPhiSiteReadCache();
});

/*
 * The manifest is the same for every visitor and a change to it moves the Site's read marker, so a Site
 * process keeps it in the read cache -- outside development, where a change has to show on reload.
 */
describe("the public auth manifest", () => {
  it("is asked for once per Site while it is kept", async () => {
    const fetchMock = answerManifest();
    vi.stubGlobal("fetch", fetchMock);

    await fetchPhiPublicAuthManifest(SERVER);
    await fetchPhiPublicAuthManifest(SERVER);
    await fetchPhiPublicAuthManifest({ ...SERVER, siteKey: "other" });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("is asked for again once the read cache was emptied", async () => {
    const fetchMock = answerManifest();
    vi.stubGlobal("fetch", fetchMock);

    await fetchPhiPublicAuthManifest(SERVER);
    clearPhiSiteReadCache();
    await fetchPhiPublicAuthManifest(SERVER);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("is not kept in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const fetchMock = answerManifest();
    vi.stubGlobal("fetch", fetchMock);

    await fetchPhiPublicAuthManifest(SERVER);
    await fetchPhiPublicAuthManifest(SERVER);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("the waiting sign-in", () => {
  const ask = (status: number, body: unknown) => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify(body),
      { status, headers: { "content-type": "application/json" } },
    )));
    return fetchPhiAuthWorkflow({ ...SERVER, cookieHeader: "session=x" });
  };

  it("says a lapsed one apart from no sign-in at all", async () => {
    await expect(ask(401, { authenticated: false, code: "sign_in_lapsed" })).resolves.toBe("sign-in-lapsed");
    await expect(ask(401, { authenticated: false })).resolves.toBeNull();
  });

  it("answers the step Core names", async () => {
    const workflow = { state: "factor-challenge-required", methodKeys: ["totp"], recoveryCodes: true, next: "/" };
    await expect(ask(200, { authenticated: false, workflow })).resolves.toEqual(workflow);
  });
});
