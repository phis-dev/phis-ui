import { describe, expect, it } from "vitest";

import { readPhiSecretInstanceFieldConfig, readPhiSecretInstanceFieldValue } from "./secret-instance-field";

describe("the secret-instance field", () => {
  it("reads its kind strictly and refuses other config", () => {
    expect(readPhiSecretInstanceFieldConfig({ key: "cred", config: { kind: " registrar.ionos " } })).toEqual({ kind: "registrar.ionos" });
    expect(() => readPhiSecretInstanceFieldConfig({ key: "cred" })).toThrow(/config\.kind/u);
    expect(() => readPhiSecretInstanceFieldConfig({ key: "cred", config: { kind: "a", addonId: "x" } })).toThrow(/addonId/u);
  });

  it("holds an instance id or nothing", () => {
    expect(readPhiSecretInstanceFieldValue("0b9f2c3e-0000-4000-8000-000000000001")).toBe("0b9f2c3e-0000-4000-8000-000000000001");
    expect(readPhiSecretInstanceFieldValue("")).toBeNull();
    expect(readPhiSecretInstanceFieldValue(null)).toBeNull();
    expect(() => readPhiSecretInstanceFieldValue(7)).toThrow();
  });
});
