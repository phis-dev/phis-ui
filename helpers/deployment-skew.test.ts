// @vitest-environment happy-dom
import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { reloadOnPhiDeploymentSkew } from "./deployment-skew";

describe("reloadOnPhiDeploymentSkew", () => {
  const reload = vi.fn();

  beforeEach(() => {
    window.sessionStorage.clear();
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, reload } as Location);
  });
  afterEach(() => vi.restoreAllMocks());

  it("reloads a page whose Server Action the answering release does not know, once a minute at most", () => {
    const skew = new UnrecognizedActionError("Server Action \"x\" was not found on the server.");
    expect(reloadOnPhiDeploymentSkew(skew)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    // The next one within the minute is a failure, not another reload.
    expect(reloadOnPhiDeploymentSkew(skew)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("leaves every other failure to the caller", () => {
    expect(reloadOnPhiDeploymentSkew(new Error("The request failed."))).toBe(false);
    expect(reloadOnPhiDeploymentSkew(null)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
