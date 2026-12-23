import { describe, expect, it, vi } from "vitest";

/* `React.cache` memoizes inside a server render only; this stands in for one render (by identity, as it does). */
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  cache: (load: (first: unknown, ...rest: unknown[]) => unknown) => {
    const answers = new Map<unknown, unknown>();
    return (first: unknown, ...rest: unknown[]) => {
      if (!answers.has(first)) answers.set(first, load(first, ...rest));
      return answers.get(first);
    };
  },
}));
vi.mock("server-only", () => ({}));

import { PHI_ASSET_CONTROLLER_TYPE } from "../../components/media/asset-controller-address";
import { PHI_ASSET_RUNTIME_MODULE_ID } from "./asset/ids";
import { PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG } from "./catalog";
import { createPhiRuntimeModuleCatalog } from "./contracts";
import { resolvePhiRuntimeControllerDefinitions, resolvePhiRuntimeModuleSet } from "./resolver";

describe("loading a Module within one request", () => {
  it("loads and checks a catalog entry once for every caller that needs it", async () => {
    const base = PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG;
    const load = vi.fn(base.get(PHI_ASSET_RUNTIME_MODULE_ID)!.load);
    const catalog = createPhiRuntimeModuleCatalog(
      [...base.values()].map((entry) =>
        entry.definition.moduleId === PHI_ASSET_RUNTIME_MODULE_ID ? { ...entry, load } : entry),
      base.areaDefinitions,
    );
    const moduleSet = await resolvePhiRuntimeModuleSet({ catalog, area: "admin", moduleIds: [] });
    load.mockClear();
    const ask = () => resolvePhiRuntimeControllerDefinitions({
      catalog,
      moduleSet,
      settings: [{ type: PHI_ASSET_CONTROLLER_TYPE }] as never,
    });

    const [first, second] = await Promise.all([ask(), ask()]);

    expect(second.get(PHI_ASSET_CONTROLLER_TYPE)).toBe(first.get(PHI_ASSET_CONTROLLER_TYPE));
    expect(load).toHaveBeenCalledTimes(1);
  });
});
