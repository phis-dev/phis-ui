import { describe, expect, it, vi } from "vitest";

/*
 * What a Widget bound to a record is handed (`types/record-provider.ts`): the record, none by those
 * parameters, or none to be had -- three answers it draws three ways, so none of them may pass for another.
 * And who it is read for (owner, 2026-12-13): a `viewer` Provider gets the request's cookies only in a
 * signed-in Area and only for a signed-in viewer; everybody else's read never reaches it.
 */

vi.mock("server-only", () => ({}));
vi.mock("./phi-runtime", () => ({
  phiRuntime: () => ({ apiBaseUrl: "http://core.test", internalToken: "token", siteKey: "site" }),
}));

import { resolvePhiRecordSource } from "./record-source";
import { runWithPhiRequestRuntime, setPhiRequestViewerCookieHeader } from "./request-runtime";
import type { PhiBlockRuntime } from "../types";
import type { PhiRecordAudience } from "../types/record-provider";

const runtime = { site: { key: "site" }, locale: { current: "en" }, area: "public" } as unknown as PhiBlockRuntime;
const binding = { providerKey: "@acme/shop/records/product" as const, params: { slug: "chair" } };

function runtimeIn(area: "public" | "app", access: "public" | "authenticated") {
  return { ...runtime, area, viewer: { access, roleClaims: [], groupClaims: [], authorizationRevision: 0 } } as unknown as PhiBlockRuntime;
}

function registryWith(resolve?: (params: Readonly<Record<string, unknown>>, context: unknown) => Promise<unknown>, audience?: PhiRecordAudience) {
  return {
    recordProviderLoadersByKey: new Map(resolve ? [[binding.providerKey, async () => resolve]] : []),
    recordDeclarationsByKey: new Map(audience ? [[binding.providerKey, { audience, fields: [] }] as const] : []),
  };
}

/** One read as a request with these cookies would make it: the scope is the request's store. */
function readAs(cookieHeader: string, read: () => ReturnType<typeof resolvePhiRecordSource>) {
  return runWithPhiRequestRuntime(runtime, () => {
    setPhiRequestViewerCookieHeader(cookieHeader);
    return read();
  });
}

describe("resolvePhiRecordSource", () => {
  it("hands the record the Provider answered for the binding's parameters", async () => {
    const resolve = vi.fn(async (params: Readonly<Record<string, unknown>>) => ({ name: params.slug }));
    const result = await resolvePhiRecordSource({ registry: registryWith(resolve), runtime, binding });
    expect(result).toEqual({ status: "ok", record: { name: "chair" } });
    expect(resolve).toHaveBeenCalledWith({ slug: "chair" }, expect.objectContaining({ siteKey: "site", locale: "en", runtime, viewer: null }));
  });

  it("says there is none where the Provider answers null", async () => {
    const result = await resolvePhiRecordSource({ registry: registryWith(async () => null), runtime, binding });
    expect(result).toEqual({ status: "missing" });
  });

  it("says there is none where nothing is bound", async () => {
    const result = await resolvePhiRecordSource({ registry: registryWith(), runtime, binding: null });
    expect(result).toEqual({ status: "missing" });
  });

  it("says the record is unavailable where no active Module serves the Provider", async () => {
    const result = await resolvePhiRecordSource({ registry: registryWith(), runtime, binding });
    expect(result).toMatchObject({ status: "unavailable" });
  });

  it("says the record is unavailable, not missing, where the Provider throws", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await resolvePhiRecordSource({
      registry: registryWith(async () => { throw new Error("store down"); }),
      runtime,
      binding,
    });
    expect(result).toEqual({ status: "unavailable", reason: "store down" });
    error.mockRestore();
  });
});

describe("resolvePhiRecordSource: whose record", () => {
  it("hands a public Provider no viewer, even to a signed-in viewer in a signed-in Area", async () => {
    const resolve = vi.fn(async () => ({ name: "Chair" }));
    const signedIn = runtimeIn("app", "authenticated");
    for (const audience of ["public", undefined] as const) {
      resolve.mockClear();
      // `undefined`: a Provider that declares no `record` counts as `public`.
      await readAs("sid=1", () => resolvePhiRecordSource({ registry: registryWith(resolve, audience), runtime: signedIn, binding }));
      expect(resolve).toHaveBeenCalledWith({ slug: "chair" }, expect.objectContaining({ viewer: null }));
    }
  });

  it("does not read a viewer record in Public, whoever asks", async () => {
    const resolve = vi.fn(async () => ({ name: "Chair" }));
    const result = await readAs("sid=1", () =>
      resolvePhiRecordSource({ registry: registryWith(resolve, "viewer"), runtime: runtimeIn("public", "authenticated"), binding }));
    expect(result).toMatchObject({ status: "unavailable" });
    expect(resolve).not.toHaveBeenCalled();
  });

  it("finds no viewer record for nobody, without asking: anonymous, or without cookies (index, sitemap)", async () => {
    const resolve = vi.fn(async () => ({ name: "Chair" }));
    const anonymous = await readAs("sid=1", () =>
      resolvePhiRecordSource({ registry: registryWith(resolve, "viewer"), runtime: runtimeIn("app", "public"), binding }));
    const cookieless = await readAs("", () =>
      resolvePhiRecordSource({ registry: registryWith(resolve, "viewer"), runtime: runtimeIn("app", "authenticated"), binding }));
    // A store nobody set holds no cookies either.
    const unscoped = await resolvePhiRecordSource({ registry: registryWith(resolve, "viewer"), runtime: runtimeIn("app", "authenticated"), binding });
    expect([anonymous, cookieless, unscoped]).toEqual([{ status: "missing" }, { status: "missing" }, { status: "missing" }]);
    expect(resolve).not.toHaveBeenCalled();
  });

  it("hands a viewer Provider the request's cookies in a signed-in Area", async () => {
    const resolve = vi.fn(async () => ({ name: "Chair" }));
    const result = await readAs("sid=1", () =>
      resolvePhiRecordSource({ registry: registryWith(resolve, "viewer"), runtime: runtimeIn("app", "authenticated"), binding }));
    expect(result).toEqual({ status: "ok", record: { name: "Chair" } });
    expect(resolve).toHaveBeenCalledWith({ slug: "chair" }, expect.objectContaining({ viewer: { cookieHeader: "sid=1" } }));
  });
});
