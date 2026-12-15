import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { readPhiSiteReadiness } from "./ready-route";

/** A Site instance's readiness: drained by a file its unit's runtime directory holds, never by asking Core. */
describe("readPhiSiteReadiness", () => {
  let root: string;
  let runtime: string;
  const readable = () => ({ apiBaseUrl: "http://core.test", internalToken: "key" });

  beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), "phis-ready-"));
    runtime = path.join(root, "run");
    mkdirSync(runtime);
    writeFileSync(path.join(root, "release.json"), JSON.stringify({ releaseId: "2026-12-15T10-00-00-000Z-abc", buildId: "b" }));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("is ready with its instance number and release, until it is drained", () => {
    const env = { RUNTIME_DIRECTORY: runtime, PHIS_SITE_INSTANCE: "2" };
    expect(readPhiSiteReadiness({ env, directory: root, readCredentials: readable }))
      .toEqual({ ready: true, instance: 2, release: "2026-12-15T10-00-00-000Z-abc" });

    writeFileSync(path.join(runtime, "drain"), "");
    expect(readPhiSiteReadiness({ env, directory: root, readCredentials: readable }))
      .toEqual({ ready: false, instance: 2, release: "2026-12-15T10-00-00-000Z-abc" });
  });

  it("is not ready without its transport key, since it reaches Core for nothing", () => {
    const missing = () => {
      throw new Error("No systemd credentials");
    };
    expect(readPhiSiteReadiness({ env: {}, directory: root, readCredentials: missing }).ready).toBe(false);
  });

  it("names no instance or release where a single unit or a development server runs it", () => {
    rmSync(path.join(root, "release.json"));
    expect(readPhiSiteReadiness({ env: {}, directory: root, readCredentials: readable }))
      .toEqual({ ready: true, instance: null, release: null });
  });

  it("refuses an instance number its unit cannot have given it", () => {
    for (const value of ["0", "x", "1.5", "02"]) {
      expect(() => readPhiSiteReadiness({ env: { PHIS_SITE_INSTANCE: value }, directory: root, readCredentials: readable }))
        .toThrow(/PHIS_SITE_INSTANCE/u);
    }
  });
});
