import { describe, expect, it } from "vitest";

import { createPhiSignalAddress, readPhiSignalRouteSet } from "../types/signals";
import { createPhiPresetCmsInstanceIdMap } from "../types/cms-instance-id";
import * as routes from "./preset-signal-routes";

describe("preset signal routes", () => {
  const receiver = createPhiSignalAddress("cms", createPhiPresetCmsInstanceIdMap({ domain: "page", ownerModuleId: "@phis/ui/modules/test", presetKey: "test" }, ["widget"]).widget);

  it("writes routes the route reader accepts as they are", () => {
    for (const build of Object.values(routes)) {
      const route = build("key", receiver);
      expect(readPhiSignalRouteSet({ listens: [route] })?.listens?.[0]).toMatchObject(route);
    }
  });
});
