import { beforeEach, describe, expect, it, vi } from "vitest";

const requestPhiJson = vi.fn();
vi.mock("../../helpers/client-json-request", () => ({ requestPhiJson: (...args: unknown[]) => requestPhiJson(...args) }));

const { resolveSafePostLoginTarget } = await import("./login-redirect");

/** The Site's `navigation-target` answer: which paths of which Area are there (it reads the path without its query). */
function answering(available: Record<string, string[]>) {
  requestPhiJson.mockImplementation(async (url: string) => {
    const query = new URL(url, "https://site.test").searchParams;
    return { ok: true, payload: { available: (available[query.get("area") ?? ""] ?? []).includes((query.get("path") ?? "").split("?")[0]) } };
  });
}

describe("resolveSafePostLoginTarget", () => {
  beforeEach(() => requestPhiJson.mockReset());

  it("keeps the Area a target names: an administrator sent to sign in from an App page goes back to it", async () => {
    answering({ app: ["/app/phis/shop/subscribe/phivoice-ai/monthly"] });
    expect(await resolveSafePostLoginTarget("/app/phis/shop/subscribe/phivoice-ai/monthly", "de", "admin")).toBe("/app/phis/shop/subscribe/phivoice-ai/monthly");
    expect(requestPhiJson).toHaveBeenCalledWith(expect.stringContaining("area=app"));
  });

  it("falls back on the account's own Area root where the named page is not there for the viewer", async () => {
    answering({});
    expect(await resolveSafePostLoginTarget("/app/phis/shop/subscribe/gone/monthly", "de", "admin")).toBe("/admin");
  });

  it("goes to the named Area's root without asking when the target is that root", async () => {
    expect(await resolveSafePostLoginTarget("/app", "de", "admin")).toBe("/app");
    expect(requestPhiJson).not.toHaveBeenCalled();
  });

  it("goes back to a Public page with its query, as the shop's checkout is, for a customer whose Area is App", async () => {
    answering({ public: ["/de/shop/checkout"], app: [] });
    expect(await resolveSafePostLoginTarget("/de/shop/checkout?step=contact", "de", "app")).toBe("/de/shop/checkout?step=contact");
    expect(requestPhiJson).toHaveBeenCalledWith(expect.stringContaining("area=public"));
  });

  it("places a path that names no Area in the account's Area, as before", async () => {
    answering({ app: ["/app/settings"] });
    expect(await resolveSafePostLoginTarget("/de/settings", "de", "app")).toBe("/app/settings");
  });

  it("sends a sign-in from the login page itself to the account's Area root", async () => {
    expect(await resolveSafePostLoginTarget("/de/login", "de", "admin")).toBe("/admin");
  });
});
