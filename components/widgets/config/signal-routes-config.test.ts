import { describe, expect, it } from "vitest";

import { parsePhiControlSignalConfig } from "./control-signal-config";

const route = (routeKey: string) => ({
  routeKey,
  capabilityId: "change",
  scope: "page",
  channel: "value",
  action: "change",
  valueType: "string",
  receiver: "broadcast",
});

const parse = (signalRoutes: unknown) => parsePhiControlSignalConfig({ signalRoutes }, { key: "input" }).signalRoutes;

describe("a config's signal routes", () => {
  it("reads none as none", () => {
    expect(parse(undefined)).toBeNull();
    expect(parse({})).toBeNull();
    expect(parse({ emits: [], listens: null })).toBeNull();
  });

  it("names the route nobody can read", () => {
    expect(() => parse({ emits: [route("a"), { ...route("b"), scope: "nowhere" }] }))
      .toThrow(/"signalRoutes\.emits\[1\]"/u);
    expect(() => parse({ emits: [route("a")], listens: [route("a")] }))
      .toThrow(/"signalRoutes\.listens\[0\]\.routeKey"/u);
    expect(() => parse({ listens: "all" })).toThrow(/"signalRoutes\.listens"/u);
  });
});
