import { describe, expect, it, vi } from "vitest";

import { resolvePhiRuntimeModuleIdsForArea } from "./settings";

const logRuntimeEvent = vi.hoisted(() => vi.fn());
vi.mock("../../net/log", () => ({ logRuntimeEvent }));

describe("an unresolved Module selection", () => {
  it("is logged once however often a request reads it", () => {
    const stored = ["@acme/gone"] as never;
    expect(resolvePhiRuntimeModuleIdsForArea("public", stored, [])).toEqual([]);
    resolvePhiRuntimeModuleIdsForArea("public", stored, []);
    expect(logRuntimeEvent).toHaveBeenCalledTimes(1);
    resolvePhiRuntimeModuleIdsForArea("app", stored, []);
    expect(logRuntimeEvent).toHaveBeenCalledTimes(2);
  });
});
