import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const lookup = vi.hoisted(() => vi.fn());
vi.mock("./cms-lookup", () => ({ resolvePhiCmsLookup: lookup }));
vi.mock("./runtime", () => ({ loadPhiSiteRequestContext: vi.fn(async () => ({})) }));

import { PhiCmsPageType } from "../constants/phi-cms";
import { readPhiAccessRecordsState } from "../gateway/access-state";
import type { PhiCmsSiteBridge } from "../types/cms-plugins";
import { registerPhiPublicAccessStatus } from "./access-status-resolver";

const bridge = { runtime: { siteKey: "s", apiBaseUrl: "http://core.test", internalToken: "t" } } as unknown as PhiCmsSiteBridge;

function found(accessPolicy: unknown = undefined, pageType: number = PhiCmsPageType.Standard, layoutConfig: unknown = undefined) {
  return { page: { page: { path: "/a", pageType, layoutConfig, accessPolicy } }, runtime: { viewer: { signedIn: false } } };
}

function ask(path: string) {
  return readPhiAccessRecordsState().statusResolver!({ path, locale: "en" });
}

beforeEach(() => {
  delete (globalThis as Record<symbol, unknown>)[Symbol.for("@phis/ui/access-records")];
  registerPhiPublicAccessStatus(bridge);
});

afterEach(() => {
  lookup.mockReset();
});

describe("the status resolver for static requests", () => {
  it("answers 200 for a Page open to everybody and looks it up without the locale prefix or a cookie", async () => {
    lookup.mockResolvedValue(found());
    expect(await ask("/en/about")).toBe(200);
    expect(lookup).toHaveBeenCalledWith(expect.objectContaining({ area: "public", locale: "en", path: "/about", cookieHeader: "" }));
    await ask("/en");
    expect(lookup).toHaveBeenLastCalledWith(expect.objectContaining({ path: "/" }));
  });

  it("answers 404 where nothing resolves, or the loader called notFound()", async () => {
    lookup.mockResolvedValueOnce(null);
    expect(await ask("/en/nope")).toBe(404);
    lookup.mockRejectedValueOnce(Object.assign(new Error("NEXT_HTTP_ERROR_FALLBACK;404"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" }));
    expect(await ask("/en/nope")).toBe(404);
  });

  it("answers 307 for a forwarding Page and for a redirect() thrown by a loader", async () => {
    lookup.mockResolvedValueOnce(found(undefined, PhiCmsPageType.Redirect, { redirect: { target: { area: "public", path: "/x" }, status: 307 } }));
    expect(await ask("/en/old")).toBe(307);
    lookup.mockRejectedValueOnce(Object.assign(new Error("r"), { digest: "NEXT_REDIRECT;replace;/en/x;307;" }));
    expect(await ask("/en/old")).toBe(307);
    lookup.mockRejectedValueOnce(Object.assign(new Error("r"), { digest: "NEXT_REDIRECT;replace;/en/x;308;" }));
    expect(await ask("/en/old")).toBe(308);
  });

  it("leaves null for an access refusal, a restricted Page and another Area's root", async () => {
    lookup.mockRejectedValueOnce(Object.assign(new Error("u"), { digest: "NEXT_HTTP_ERROR_FALLBACK;401" }));
    expect(await ask("/en/a")).toBeNull();
    lookup.mockRejectedValueOnce(Object.assign(new Error("f"), { digest: "NEXT_HTTP_ERROR_FALLBACK;403" }));
    expect(await ask("/en/a")).toBeNull();
    lookup.mockResolvedValueOnce(found({ minRole: "staff" }));
    expect(await ask("/en/members")).toBeNull();
    lookup.mockClear();
    expect(await ask("/en/app/x")).toBeNull();
    expect(lookup).not.toHaveBeenCalled();
  });

  it("throws on a real failure, so the buffer does not remember it", async () => {
    lookup.mockRejectedValueOnce(new Error("core down"));
    await expect(ask("/en/a")).rejects.toThrow("core down");
  });
});
