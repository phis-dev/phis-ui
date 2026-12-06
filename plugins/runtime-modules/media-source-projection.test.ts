import { describe, expect, it } from "vitest";

import type { PhiMediaSourceClientDefinition } from "../../types/media-source";
import type { PhiRuntimeModuleId } from "../../types/cms-plugins";
import { createPhiRuntimeModuleMediaSourceClientManifest } from "../../components/runtime/runtime-module-media-source-client-manifest";
import {
  extendWithPhiSiteModuleClientManifests,
  readPhiSiteModuleClientDoorContributions,
} from "./site-module-client-manifests";

/** The Client half of a Module's media sources: carried by its package's door, extended into the manifest. */

const SHOP_ID = "@acme/shop/modules/shop" as PhiRuntimeModuleId;

function source(key: `${string}/${string}`): PhiMediaSourceClientDefinition {
  return {
    key,
    ownerModuleId: SHOP_ID,
    load: async () => ({
      describe: async () => ({ label: "Stock" }),
      list: async () => ({ items: [], nextCursor: null }),
      take: async () => { throw new Error("not taken"); },
    }),
  };
}

const base = () => ({
  controller: new Map(),
  render: new Map(),
  dataProvider: new Map(),
  calendarAdapter: new Map(),
  mediaSource: createPhiRuntimeModuleMediaSourceClientManifest([]),
  uiProvider: new Map(),
}) as unknown as Parameters<typeof extendWithPhiSiteModuleClientManifests>[1];

describe("media sources in a package's Client door", () => {
  it("come with the door, whichever of its Modules it places", () => {
    const contributions = readPhiSiteModuleClientDoorContributions(
      { modules: [{ moduleId: SHOP_ID }], mediaSources: [source("@acme/shop/stock")] },
      [SHOP_ID],
    );
    expect(contributions.mediaSources.map((entry) => entry.key)).toEqual(["@acme/shop/stock"]);
    expect(extendWithPhiSiteModuleClientManifests(contributions, base()).mediaSource.has("@acme/shop/stock")).toBe(true);
  });

  it("refuse a key the manifest around the door already holds", () => {
    const contributions = readPhiSiteModuleClientDoorContributions(
      { modules: [], mediaSources: [source("@acme/shop/stock")] },
      [SHOP_ID],
    );
    const taken = { ...base(), mediaSource: createPhiRuntimeModuleMediaSourceClientManifest([source("@acme/shop/stock")]) };
    expect(() => extendWithPhiSiteModuleClientManifests(contributions, taken))
      .toThrow(/Duplicate media source Client loader for "@acme\/shop\/stock"/);
  });
});
