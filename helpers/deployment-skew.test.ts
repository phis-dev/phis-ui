// @vitest-environment happy-dom
import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isPhiDeploymentSkew, reloadOnPhiDeploymentSkew } from "./deployment-skew";

describe("reloadOnPhiDeploymentSkew", () => {
  const reload = vi.fn();

  beforeEach(() => {
    window.sessionStorage.clear();
    reload.mockClear();
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, reload } as Location);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("reloads a page whose Server Action the answering release does not know, once a minute at most", () => {
    const skew = new UnrecognizedActionError("Server Action \"x\" was not found on the server.");
    expect(reloadOnPhiDeploymentSkew(skew)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    // The next one within the minute is a failure, not another reload.
    expect(reloadOnPhiDeploymentSkew(skew)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads a page an instance on another build answered with nothing rendered, once a minute at most", () => {
    vi.useFakeTimers({ now: new Date("2026-12-15T12:00:00Z"), toFake: ["Date"] });
    expect(reloadOnPhiDeploymentSkew({ skew: true })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date("2026-12-15T12:00:59Z"));
    expect(reloadOnPhiDeploymentSkew({ skew: true })).toBe(false);
    // A minute later the rollout may have moved on; a page of another build is loaded again.
    vi.setSystemTime(new Date("2026-12-15T12:01:01Z"));
    expect(reloadOnPhiDeploymentSkew({ skew: true })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("reloads nothing without session storage, where a loop could not be told", () => {
    vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    expect(reloadOnPhiDeploymentSkew({ skew: true })).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("leaves every other answer and failure to the caller", () => {
    expect(reloadOnPhiDeploymentSkew(new Error("The request failed."))).toBe(false);
    expect(reloadOnPhiDeploymentSkew(null)).toBe(false);
    expect(reloadOnPhiDeploymentSkew({ header: null, body: null, footer: null, controllers: null })).toBe(false);
    expect(reloadOnPhiDeploymentSkew({ skew: "true" })).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("isPhiDeploymentSkew", () => {
  it("tells the answer for a page of another build from anything rendered", () => {
    expect(isPhiDeploymentSkew({ skew: true })).toBe(true);
    expect(isPhiDeploymentSkew(null)).toBe(false);
    expect(isPhiDeploymentSkew("skew")).toBe(false);
    expect(isPhiDeploymentSkew({ header: null, body: null, footer: null, controllers: null })).toBe(false);
  });
});
