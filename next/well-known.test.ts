import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../helpers/site-runtime", () => ({
  readPhiSiteRuntimeConfigSync: () => ({ site: { key: "skeleton" }, phis: { apiBaseUrl: "http://core.test" } }),
  getPhiInternalApiTimeoutMs: () => 8000,
}));
vi.mock("../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://core.test", internalToken: "site-key" }),
}));
vi.mock("../server-helpers/site-locale", () => ({
  fetchResolvedSiteLocale: vi.fn(),
  fetchSiteLocaleConfig: vi.fn(),
}));
vi.mock("../gateway/area-root-door", () => ({ peekPhiAreaRootDoor: vi.fn() }));
vi.mock("../gateway/site-config", () => ({ getResolvedSiteConfig: vi.fn() }));
vi.mock("../net/log", () => ({ logRuntimeEvent: vi.fn() }));
vi.mock("./access-record", () => ({ recordPhiAccessRequest: vi.fn() }));

import { fetchSiteLocaleConfig } from "../server-helpers/site-locale";
import { recordPhiAccessRequest } from "./access-record";
import { proxyPhiNextSiteRequest } from "./site-proxy";

const core = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

function ask(path: string, init?: { method?: string; headers?: Record<string, string> }) {
  return proxyPhiNextSiteRequest(new NextRequest(`https://site.test${path}`, init));
}

beforeEach(() => {
  core.mockReset();
  core.mockImplementation(async () => new Response("{\"a\":1}", {
    status: 200,
    headers: { "content-type": "application/json", "set-cookie": "no=1", "cache-control": "no-store" },
  }));
  vi.stubGlobal("fetch", core);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("/.well-known/<name>", () => {
  it("answers Core's bytes with the delivery headers, with no locale, cookie or access record", async () => {
    const response = await ask("/.well-known/apple-app-site-association", {
      headers: { "user-agent": "AASA-Bot", cookie: "phis_session=abc" },
    });

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("{\"a\":1}");
    expect(Object.fromEntries(response.headers)).toEqual({
      "content-type": "application/json",
      "content-length": "7",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "cache-control": "public, max-age=300",
    });
    const [url, init] = core.mock.calls[0]!;
    expect(url).toBe("http://core.test/api/v1/site/well-known/apple-app-site-association");
    expect(init.headers).toEqual({
      authorization: "Bearer site-key",
      "x-phis-site-key": "skeleton",
      "user-agent": "phis-ui/1.0",
    });
    expect(fetchSiteLocaleConfig).not.toHaveBeenCalled();
    expect(recordPhiAccessRequest).not.toHaveBeenCalled();
  });

  it("keeps subfolders, and answers HEAD without the body", async () => {
    const response = await ask("/.well-known/pki/security.txt", { method: "HEAD" });

    expect(core.mock.calls[0]![0]).toBe("http://core.test/api/v1/site/well-known/pki/security.txt");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-length")).toBe("7");
    expect(await response.text()).toBe("");
  });

  it("is a 404 where Core has no such file, and a 502 where Core does not answer it", async () => {
    core.mockResolvedValueOnce(new Response("{}", { status: 404 }));
    expect((await ask("/.well-known/nothing")).status).toBe(404);
    core.mockResolvedValueOnce(new Response("{}", { status: 403 }));
    expect((await ask("/.well-known/nothing")).status).toBe(502);
    core.mockRejectedValueOnce(new Error("down"));
    expect((await ask("/.well-known/nothing")).status).toBe(502);
  });

  it.each([
    "/.well-known",
    "/.well-known/",
    "/.well-known/a//b",
    "/.well-known/a%2F..%2Fsite",
    "/.well-known/%2e%2e%2Fsite",
    "/.well-known/..%5Csite",
    "/.well-known/.hidden",
    "/.well-known/a%3Fx",
    "/.well-known/a%00",
    "/.well-known/acme-challenge/token",
  ])("asks Core nothing for %s", async (path) => {
    expect((await ask(path)).status).toBe(404);
    expect(core).not.toHaveBeenCalled();
  });

  it("is left to the ordinary handling once a traversal leads out of it", async () => {
    vi.mocked(fetchSiteLocaleConfig).mockRejectedValueOnce(new Error("locale handling"));

    await expect(ask("/.well-known/%2e%2e/secret")).rejects.toThrow("locale handling");
    expect(core).not.toHaveBeenCalled();
  });

  it("offers reading only", async () => {
    const response = await ask("/.well-known/security.txt", { method: "POST" });

    expect(response.status).toBe(405);
    expect(core).not.toHaveBeenCalled();
  });

  it("sends change-password to the account's security page", async () => {
    const response = await ask("/.well-known/change-password");

    expect(response.status).toBe(302);
    expect(new URL(response.headers.get("location")!).pathname).toBe("/app/phis/ui/settings/security");
    expect(core).not.toHaveBeenCalled();
  });
});
