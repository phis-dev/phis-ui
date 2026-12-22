import { beforeEach, describe, expect, it, vi } from "vitest";

import { PhiBaseRole } from "../../../constants/phi-base-roles";
import { PHI_CORE_ROLE_PROVIDER_ID } from "../../../types/access";

vi.mock("server-only", () => ({}));

const scope = vi.hoisted(() => ({ viewer: null as unknown }));

vi.mock("../../../server-helpers/runtime", () => ({
  loadPhiSiteRequestContext: async () => ({ viewer: scope.viewer }),
}));
vi.mock("../../../helpers/site-runtime", () => ({ readPhiSiteRuntimeConfigSync: () => ({ site: { key: "skeleton" } }) }));
vi.mock("../../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://core.test", internalToken: "t" }),
}));

import { POST } from "../../../builder-api-route";
import {
  loadPhiBuilderPreviewSnapshot,
  PHI_BUILDER_PREVIEW_MAX_PER_OWNER,
} from "./preview-store";

const ANONYMOUS = {
  access: "public", resolvedArea: "public", roleClaims: [], groupClaims: [], authorizationRevision: 0,
  userName: null, userEmail: null,
};
const author = (userEmail: string) => ({
  ...ANONYMOUS,
  access: "authenticated",
  userEmail,
  roleClaims: [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags: PhiBaseRole.Builder }],
});
const SNAPSHOT = JSON.stringify({ version: 2, area: "public", pageKey: "/", runtimeModuleIds: [], regionDrafts: {} });

function post(body: string) {
  return POST(
    new Request("http://site.test/builder/api/preview", { method: "POST", body }),
    { params: Promise.resolve({ path: ["preview"] }) },
  );
}

async function save() {
  return ((await (await post(SNAPSHOT)).json()) as { id: string }).id;
}

describe("the Builder preview route", () => {
  beforeEach(() => {
    scope.viewer = author("a@site.test");
  });

  it("refuses a caller without Builder access", async () => {
    scope.viewer = ANONYMOUS;
    expect((await post(SNAPSHOT)).status).toBe(403);
    scope.viewer = { ...author("u@site.test"), roleClaims: [] };
    expect((await post(SNAPSHOT)).status).toBe(403);
  });

  it("refuses an oversized body", async () => {
    expect((await post("x".repeat(2 * 1024 * 1024 + 1))).status).toBe(413);
  });

  it("keeps only the newest snapshots of one author", async () => {
    const first = await save();
    scope.viewer = author("b@site.test");
    const other = await save();
    scope.viewer = author("a@site.test");
    for (let index = 0; index < PHI_BUILDER_PREVIEW_MAX_PER_OWNER; index += 1) {
      await save();
    }
    expect(loadPhiBuilderPreviewSnapshot(first)).toBeNull();
    expect(loadPhiBuilderPreviewSnapshot(other)).not.toBeNull();
  });
});
