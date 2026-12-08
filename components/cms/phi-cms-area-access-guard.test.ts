import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const navigation = vi.hoisted(() => ({
  redirect: vi.fn((href: string) => {
    throw new Error(`redirect:${href}`);
  }),
  unauthorized: vi.fn(() => {
    throw new Error("unauthorized");
  }),
  forbidden: vi.fn(() => {
    throw new Error("forbidden");
  }),
}));
vi.mock("next/navigation", () => navigation);

// Who enters an Area is the registry's; the catalog only says which Areas this build declares.
const areaDefinitions = vi.hoisted(() => new Map<string, { area: string }>());
vi.mock("../../plugins/runtime-modules/descriptor-compiler", () => ({
  resolvePhiCmsDescriptorCatalog: () => ({ areaDefinitions }),
}));

const publicLogin = vi.hoisted(() => ({ href: "/en/login" as string | null }));
vi.mock("../../server-helpers/public-login-route", () => ({
  resolvePhiPublicLoginHref: vi.fn(async () => publicLogin.href),
}));

import type { PhiCmsSiteBridge } from "../../types/cms-plugins";
import type { PhiBlockRuntimeViewer } from "../../types/widget-runtime";
import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import { guardPhiCmsAreaAccess } from "./phi-cms-area-access-guard";

const cmsBridge = { runtimeModuleCatalog: new Map() } as unknown as PhiCmsSiteBridge;

function viewer(
  access: "public" | "authenticated",
  resolvedArea: "public" | "app" | "admin" | "accounting" | "intra" | null,
  roleFlags = 0,
) {
  return {
    access,
    resolvedArea,
    roleClaims: roleFlags ? [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags: roleFlags }] : [],
    groupClaims: [],
    authorizationRevision: 0,
  } as PhiBlockRuntimeViewer;
}

function guard(overrides: Partial<Parameters<typeof guardPhiCmsAreaAccess>[0]> = {}) {
  return guardPhiCmsAreaAccess({
    cmsBridge,
    resolvedRoute: { rootKind: "area", area: "admin", locale: "de" },
    viewer: viewer("public", "public"),
    pathname: "/admin/users",
    serverCapabilities: null,
    isRevisionPreview: false,
    ...overrides,
  });
}

describe("guardPhiCmsAreaAccess", () => {
  beforeEach(() => {
    areaDefinitions.clear();
    areaDefinitions.set("admin", { area: "admin" });
    areaDefinitions.set("app", { area: "app" });
    publicLogin.href = "/en/login";
  });

  it("sends a signed-out visitor to the Public login with the path to come back to", async () => {
    await expect(guard()).rejects.toThrow(
      `redirect:/en/login?${new URLSearchParams({ next: "/admin/users" })}`,
    );
  });

  it("falls back to the Area root as the way back when the request path is unknown", async () => {
    await expect(guard({ pathname: "  " })).rejects.toThrow(
      `redirect:/en/login?${new URLSearchParams({ next: "/admin" })}`,
    );
  });

  it("refuses outright where no Auth Module owns the login route", async () => {
    publicLogin.href = null;
    await expect(guard()).rejects.toThrow("unauthorized");
  });

  it("sends anyone else back to the root of the Area they resolve to", async () => {
    await expect(guard({ viewer: viewer("authenticated", "app") })).rejects.toThrow("redirect:/app");
  });

  it("sends a viewer home although this Area's catalog declares no other Area", async () => {
    // An Area's catalog holds that Area alone; the App's policy has to come from the Core's list.
    areaDefinitions.clear();
    areaDefinitions.set("admin", { area: "admin" });
    await expect(guard({ viewer: viewer("authenticated", "app") })).rejects.toThrow("redirect:/app");
  });

  it("refuses instead of forwarding where the way back would be refused as well", async () => {
    // Home is this very Area: a forward would land here again.
    await expect(guard({ viewer: viewer("authenticated", "admin") })).rejects.toThrow("forbidden");
    // Home refuses this viewer too: the registry lets nobody without a Core role into the Internal Area.
    await expect(guard({ viewer: viewer("authenticated", "intra") })).rejects.toThrow("forbidden");
    // Home is not an Area this build declares.
    await expect(
      guard({ viewer: { ...viewer("authenticated", "app"), resolvedArea: "nowhere" } as unknown as PhiBlockRuntimeViewer }),
    ).rejects.toThrow("forbidden");
  });

  it("lets a viewer through who may enter", async () => {
    await expect(guard({ viewer: viewer("authenticated", "admin", PhiBaseRole.Maintainer) })).resolves.toBeUndefined();
    await expect(guard({
      resolvedRoute: { rootKind: "area", area: "intra", locale: "de" },
      viewer: viewer("authenticated", "intra", PhiBaseRole.Staff),
    })).resolves.toBeUndefined();
  });

  it("keeps a Maintainer who is no Accountant out of Accounting, and sends them home", async () => {
    areaDefinitions.set("accounting", { area: "accounting" });
    await expect(guard({
      resolvedRoute: { rootKind: "area", area: "accounting", locale: "de" },
      viewer: viewer("authenticated", "admin", PhiBaseRole.Maintainer),
    })).rejects.toThrow("redirect:/admin");
  });

  it("does not guard a revision preview, a locale root, an unknown Area or an unresolved viewer", async () => {
    await expect(guard({ isRevisionPreview: true })).resolves.toBeUndefined();
    await expect(
      guard({ resolvedRoute: { rootKind: "locale", area: "admin", locale: "de" } }),
    ).resolves.toBeUndefined();
    await expect(guard({ viewer: viewer("public", null) })).resolves.toBeUndefined();
    areaDefinitions.clear();
    await expect(guard()).resolves.toBeUndefined();
  });
});
