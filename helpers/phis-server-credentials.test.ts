import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readPhiServerApiCredentials } from "./phis-server-credentials";

describe("readPhiServerApiCredentials", () => {
  let root: string;
  let credentials: string;
  let cwd: ReturnType<typeof vi.spyOn>;

  const writeConfig = (phis: Record<string, unknown>) => {
    writeFileSync(path.join(root, "config", "site-runtime.json"), JSON.stringify({ site: { key: "credentials" }, phis }));
  };
  const writeKey = (value: string) => writeFileSync(path.join(credentials, "phis-site-credential"), value);

  beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), "phis-credentials-"));
    mkdirSync(path.join(root, "config"));
    credentials = mkdtempSync(path.join(os.tmpdir(), "phis-credentials-dir-"));
    cwd = vi.spyOn(process, "cwd").mockReturnValue(root);
    vi.stubEnv("CREDENTIALS_DIRECTORY", credentials);
  });

  afterEach(() => {
    cwd.mockRestore();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
    rmSync(credentials, { recursive: true, force: true });
  });

  it("reads the API base from the Site's configuration and the key from its systemd credential, once per process", () => {
    writeConfig({ apiBaseUrl: " http://phis.local:3101/ " });
    writeKey("phisk_first\n");
    expect(readPhiServerApiCredentials()).toEqual({ apiBaseUrl: "http://phis.local:3101", internalToken: "phisk_first" });

    // A rotated key is not noticed: it takes effect when the Site restarts, and the previous key stays valid until revoked.
    writeKey("phisk_second");
    expect(readPhiServerApiCredentials().internalToken).toBe("phisk_first");
  });

  it("names the missing file instead of answering empty credentials", () => {
    expect(() => readPhiServerApiCredentials()).toThrow(/Missing config\/site-runtime\.json/);
  });

  it("refuses a Site started without the credential, and does not fall back to anything", () => {
    writeConfig({ apiBaseUrl: "http://phis.local:3101" });
    vi.stubEnv("CREDENTIALS_DIRECTORY", "");
    expect(() => readPhiServerApiCredentials()).toThrow(/LoadCredential=phis-site-credential/);

    vi.stubEnv("CREDENTIALS_DIRECTORY", credentials);
    expect(() => readPhiServerApiCredentials()).toThrow(/Missing the Site's key/);

    writeKey("  \n");
    expect(() => readPhiServerApiCredentials()).toThrow(/is empty/);
  });

  it("refuses a configuration that still holds the operator's token", () => {
    writeConfig({ apiBaseUrl: "http://phis.local:3101", internalToken: "operator-token" });
    writeKey("phisk_key");
    expect(() => readPhiServerApiCredentials()).toThrow(/still holds phis\.internalToken/);
  });
});
