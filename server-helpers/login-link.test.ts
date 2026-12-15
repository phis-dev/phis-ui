import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const linkTargets = vi.hoisted(() => vi.fn());
vi.mock("./cms-link-targets", () => ({ resolvePhiLinkTargetReferences: linkTargets }));

import { PHI_PUBLIC_LOGIN_ROUTE_IDENTITY } from "../constants/public-login-route";
import type { PhiBlockRuntime } from "../types";
import { createPhiPageReference } from "../types/references";
import { resolvePhiLoginHref } from "./login-link";

const runtime = { site: { key: "site" }, locale: { current: "de" }, area: "app", viewer: { authenticated: false } } as unknown as PhiBlockRuntime;
const reference = createPhiPageReference({ kind: "module", ...PHI_PUBLIC_LOGIN_ROUTE_IDENTITY });

describe("resolvePhiLoginHref", () => {
  beforeEach(() => linkTargets.mockReset());

  it("asks Public for the login Page by identity and answers where the Site put it", async () => {
    linkTargets.mockResolvedValue(new Map([[reference, "/de/sign-in"]]));

    await expect(resolvePhiLoginHref(runtime)).resolves.toBe("/de/sign-in");
    expect(linkTargets).toHaveBeenCalledWith(new Map([["linkTarget", { reference, area: "public" }]]), runtime);
  });

  it("attaches the way back through the same parameter the Login page reads", async () => {
    linkTargets.mockResolvedValue(new Map([[reference, "/de/sign-in"]]));

    await expect(resolvePhiLoginHref(runtime, { next: "/de/download?x=1" })).resolves.toBe(
      "/de/sign-in?next=%2Fde%2Fdownload%3Fx%3D1",
    );
    await expect(resolvePhiLoginHref(runtime, { next: "https://evil.example/" })).resolves.toBe("/de/sign-in");
  });

  it("answers null where nobody owns the login Page", async () => {
    linkTargets.mockResolvedValue(null);
    await expect(resolvePhiLoginHref(runtime)).resolves.toBeNull();
  });
});
