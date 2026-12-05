import { describe, expect, it } from "vitest";
import { readPhiTableProviderMutationResult } from "./table-widget";

describe("readPhiTableProviderMutationResult", () => {
  it("passes a value shown once on an accepted answer", () => {
    expect(readPhiTableProviderMutationResult({ status: "accepted", invalidation: "view", revealValue: "ABCD-1234" }))
      .toMatchObject({ status: "accepted", invalidation: "view", revealValue: "ABCD-1234" });
  });

  it("refuses a value shown once that is empty, not text, or on a rejected answer", () => {
    expect(readPhiTableProviderMutationResult({ status: "accepted", invalidation: "view", revealValue: "" })).toBeNull();
    expect(readPhiTableProviderMutationResult({ status: "accepted", invalidation: "view", revealValue: 42 })).toBeNull();
    expect(readPhiTableProviderMutationResult({
      status: "rejected", invalidation: "none", errorCode: "refused", revealValue: "ABCD-1234",
    })).toBeNull();
  });

  it("refuses a member outside the result", () => {
    expect(readPhiTableProviderMutationResult({ status: "accepted", invalidation: "view", secret: "x" })).toBeNull();
  });
});
