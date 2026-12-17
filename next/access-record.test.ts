import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../helpers/site-runtime", () => ({
  readPhiSiteRuntimeConfigSync: () => ({ site: { key: "skeleton" }, phis: { apiBaseUrl: "http://core.test" } }),
}));
vi.mock("../server-helpers/site-locale", () => ({
  fetchResolvedSiteLocale: vi.fn(async () => ({ locale: "en" })),
  fetchSiteLocaleConfig: vi.fn(async () => ({ defaultLocale: "en", availableLocales: [{ code: "en" }, { code: "de" }] })),
}));
vi.mock("../gateway/area-root-door", () => ({ peekPhiAreaRootDoor: vi.fn(async () => null) }));
vi.mock("../gateway/site-config", () => ({ getResolvedSiteConfig: vi.fn() }));
vi.mock("../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://core.test", internalToken: "t" }),
}));

import { getResolvedSiteConfig } from "../gateway/site-config";
import { clearPhiAccessRecords, readPhiAccessRecordsState } from "../gateway/access-buffer";
import { PHIS_ACCESS_REQUEST_ID_HEADER } from "../constants/http-headers";
import { buildPhiAccessRecord, isPhiPrefetchRequest, resolvePhiAccessRecording } from "./access-record";
import { proxyPhiNextSiteRequest } from "./site-proxy";

const site = vi.mocked(getResolvedSiteConfig);

function recordsOf() {
  return [...readPhiAccessRecordsState().records.values()];
}

function request(path: string, headers: Record<string, string> = {}) {
  return new NextRequest(`http://localhost:3000${path}`, { headers: { host: "example.test", ...headers } });
}

function resetState() {
  clearPhiAccessRecords();
  const state = readPhiAccessRecordsState();
  state.config.checkedAt = 0;
  state.config.recording = false;
  state.config.loading = null;
}

beforeEach(() => {
  resetState();
  vi.stubEnv("TRUST_PROXY", "1");
  site.mockResolvedValue({ accessRecording: true, accessSendIntervalSeconds: 30 } as never);
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
});

afterEach(() => {
  resetState();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  site.mockReset();
});

describe("which requests are recorded", () => {
  it("records a page request and gives its render the record's id", async () => {
    const response = await proxyPhiNextSiteRequest(request("/en/about?token=secret", { "user-agent": "Mozilla" }));
    expect(recordsOf()).toHaveLength(1);
    const forwarded = response.headers.get("x-middleware-request-" + PHIS_ACCESS_REQUEST_ID_HEADER);
    expect(forwarded).toBe([...readPhiAccessRecordsState().records.keys()][0]);
    expect(recordsOf()[0]).toMatchObject({ method: "GET", host: "example.test", path: "/en/about", locale: "en", status: null });
  });

  it("never carries the query in the path, nor anywhere else", async () => {
    await proxyPhiNextSiteRequest(request("/en/search?q=private&token=secret", { referer: "https://other.test/x" }));
    expect(recordsOf()[0]!.path).toBe("/en/search");
    expect(JSON.stringify(recordsOf())).not.toMatch(/private|secret/);
  });

  it.each(["/_next/static/chunks/app.js", "/api/site/x", "/favicon.ico", "/robots.txt", "/en/logo.png", "/apple-touch-icon.png"])(
    "does not record %s",
    async (path) => {
      await proxyPhiNextSiteRequest(request(path));
      expect(recordsOf()).toHaveLength(0);
    },
  );

  it("does not record the static tree's address", async () => {
    await proxyPhiNextSiteRequest(request("/static-render/m/light/en/about"));
    expect(recordsOf()).toHaveLength(0);
  });

  it.each([
    ["Sec-Purpose: prefetch", { "sec-purpose": "prefetch" }],
    ["Sec-Purpose: prefetch;prerender", { "sec-purpose": "prefetch;prerender" }],
    ["Purpose: prefetch", { purpose: "prefetch" }],
  ])("does not record a prefetch (%s)", async (_name, headers) => {
    await proxyPhiNextSiteRequest(request("/en/about", headers));
    expect(recordsOf()).toHaveLength(0);
  });

  it("reads only the prefetch headers a browser writes and the proxy can see", () => {
    expect(isPhiPrefetchRequest(new Headers({ "sec-purpose": "prefetch" }))).toBe(true);
    expect(isPhiPrefetchRequest(new Headers({ "sec-purpose": "prerender" }))).toBe(false);
    expect(isPhiPrefetchRequest(new Headers())).toBe(false);
  });

  it("records nothing while the Site does not record, and forgets what waits when it stops", async () => {
    site.mockResolvedValue({ accessRecording: false, accessSendIntervalSeconds: 10 } as never);
    await proxyPhiNextSiteRequest(request("/en/about"));
    expect(recordsOf()).toHaveLength(0);

    site.mockResolvedValue({ accessRecording: true, accessSendIntervalSeconds: 10 } as never);
    resetState();
    await proxyPhiNextSiteRequest(request("/en/about"));
    expect(recordsOf()).toHaveLength(1);
    // The config is read again once it is older than the refresh, in the background.
    site.mockResolvedValue({ accessRecording: false, accessSendIntervalSeconds: 10 } as never);
    readPhiAccessRecordsState().config.checkedAt = Date.now() - 10_000;
    await proxyPhiNextSiteRequest(request("/en/about"));
    await vi.waitFor(() => expect(readPhiAccessRecordsState().config.recording).toBe(false));
    // What waited is gone; only the request that raced the answer is left, and nothing joins it.
    expect(recordsOf()).toHaveLength(1);
    await proxyPhiNextSiteRequest(request("/en/about"));
    expect(recordsOf()).toHaveLength(1);
  });

  it("asks Core for the config once, not for every request", async () => {
    await proxyPhiNextSiteRequest(request("/en/a"));
    await proxyPhiNextSiteRequest(request("/en/b"));
    await proxyPhiNextSiteRequest(request("/en/c"));
    expect(site).toHaveBeenCalledTimes(1);
    expect(recordsOf()).toHaveLength(3);
  });

  it("goes on when the config cannot be read", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    site.mockRejectedValue(new Error("core down"));
    const response = await proxyPhiNextSiteRequest(request("/en/about"));
    expect(response.status).toBe(200);
    expect(recordsOf()).toHaveLength(0);
  });

  it("takes the send interval from the config, within 5 to 300 seconds", async () => {
    site.mockResolvedValue({ accessRecording: true, accessSendIntervalSeconds: 9_999 } as never);
    expect(await resolvePhiAccessRecording({ apiBaseUrl: "a", internalToken: "t", siteKey: "s" })).toEqual({ recording: true, intervalSeconds: 300 });
  });

  it("puts the status on the record where the proxy answers itself", async () => {
    const response = await proxyPhiNextSiteRequest(request("/about"));
    expect(response.status).toBe(307);
    expect(recordsOf()[0]).toMatchObject({ path: "/about", status: 307, locale: null });
  });

  it("removes an id the caller sent, so it names no record of the proxy's", async () => {
    site.mockResolvedValue({ accessRecording: false, accessSendIntervalSeconds: 10 } as never);
    const response = await proxyPhiNextSiteRequest(request("/en/about", { [PHIS_ACCESS_REQUEST_ID_HEADER]: "guess" }));
    expect(response.headers.get("x-middleware-request-" + PHIS_ACCESS_REQUEST_ID_HEADER)).toBeNull();
  });
});

describe("the static branch", () => {
  it("does not pass an id the caller sent into the static tree", async () => {
    vi.stubEnv("NODE_ENV", "production");
    site.mockResolvedValue({
      accessRecording: true, accessSendIntervalSeconds: 30, readMarker: "m", translationMarkers: { global: "g", site: "s" },
    } as never);
    const response = await proxyPhiNextSiteRequest(request("/en/about", { [PHIS_ACCESS_REQUEST_ID_HEADER]: "guess" }));
    // The rewrite to the static tree forwards the request's own headers, and the id is the proxy's word only.
    expect(response.headers.get("x-middleware-rewrite") ?? "").toContain("/static-render/");
    expect(response.headers.get("x-middleware-request-" + PHIS_ACCESS_REQUEST_ID_HEADER)).toBeNull();
    expect(recordsOf()).toHaveLength(1);
  });
});

describe("what a record says", () => {
  const base = { method: "get", pathname: "/en/about", locale: "en", navigation: false } as const;

  it("takes the address only from readPhiSiteClientIp, and sends none where it vouches for none", () => {
    vi.stubEnv("TRUST_PROXY", "1");
    // One trusted hop: the entry the proxy appended, not the one the caller wrote first.
    const vouched = buildPhiAccessRecord({ ...base, headers: new Headers({ "x-forwarded-for": "6.6.6.6, 203.0.113.9", "x-real-ip": "1.1.1.1" }) });
    expect(vouched!.clientAddress).toBe("203.0.113.9");
    vi.stubEnv("TRUST_PROXY", "false");
    const unvouched = buildPhiAccessRecord({ ...base, headers: new Headers({ "x-forwarded-for": "203.0.113.9", "x-real-ip": "1.1.1.1" }) });
    expect(unvouched!.clientAddress).toBeNull();
  });

  it("reads the visitor's words and cuts what is long", () => {
    const record = buildPhiAccessRecord({
      ...base,
      navigation: true,
      now: 1234,
      headers: new Headers({
        host: "Example.Test",
        "user-agent": "x".repeat(900),
        "accept-language": "de-CH,de;q=0.9,en;q=0.8",
        referer: "https://search.test/?q=a",
        "sec-gpc": "1",
      }),
    })!;
    expect(record).toEqual({
      ts: 1234,
      host: "example.test",
      method: "GET",
      path: "/en/about",
      status: null,
      clientAddress: null,
      userAgent: "x".repeat(512),
      language: "de-CH",
      referrer: "https://search.test/?q=a",
      gpc: true,
      navigation: true,
      locale: "en",
    });
  });

  it("cuts every text at the limit Core cuts it at, so a long header is never why a batch is refused", () => {
    const record = buildPhiAccessRecord({
      ...base,
      locale: "l".repeat(40),
      method: "m".repeat(40),
      headers: new Headers({
        host: "h".repeat(400),
        referer: `https://r.test/${"r".repeat(5000)}`,
        "accept-language": "a".repeat(300),
        "user-agent": "u".repeat(2000),
      }),
    })!;
    expect(record.host).toHaveLength(255);
    expect(record.method).toHaveLength(16);
    expect(record.referrer).toHaveLength(2048);
    expect(record.language).toHaveLength(64);
    expect(record.userAgent).toHaveLength(512);
    expect(record.locale).toHaveLength(16);
    vi.stubEnv("TRUST_PROXY", "1");
    const address = buildPhiAccessRecord({ ...base, headers: new Headers({ "x-forwarded-for": "9".repeat(200) }) })!;
    expect(address.clientAddress).toHaveLength(64);
  });

  it("says no for what is absent", () => {
    const record = buildPhiAccessRecord({ ...base, headers: new Headers({ "accept-language": "*", "sec-gpc": "0" }) })!;
    expect(record).toMatchObject({ userAgent: null, language: null, referrer: null, gpc: false });
  });

  it("reads Sec-Fetch-Dest: empty as a client navigation", async () => {
    await proxyPhiNextSiteRequest(request("/en/a", { "sec-fetch-dest": "empty" }));
    await proxyPhiNextSiteRequest(request("/en/b", { "sec-fetch-dest": "document" }));
    expect(recordsOf().map((record) => record.navigation)).toEqual([true, false]);
  });
});
