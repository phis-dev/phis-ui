import { describe, expect, it, vi } from "vitest";

/* `React.cache` memoizes inside a server render only; this stands in for one render (by identity, as it does). */
vi.mock("react", () => ({
  cache: (load: (...args: unknown[]) => unknown) => {
    const calls: { args: unknown[]; result: unknown }[] = [];
    return (...args: unknown[]) => {
      let call = calls.find((entry) => entry.args.length === args.length && entry.args.every((arg, i) => arg === args[i]));
      if (!call) {
        call = { args, result: load(...args) };
        calls.push(call);
      }
      return call.result;
    };
  },
}));

const passes = vi.hoisted(() => ({ translate: vi.fn(async (tree: unknown) => tree) }));
vi.mock("../../server-helpers/cms-widget-texts", () => ({ translatePhiCmsTreeWidgetTexts: passes.translate }));
vi.mock("../../server-helpers/cms-node-features", () => ({
  resolvePhiCmsTreeFeatures: async () => ({ features: null, failures: new Map() }),
}));
vi.mock("../../server-helpers/cms-node-record", () => ({ resolvePhiCmsTreeRecordConditionFields: async () => null }));
vi.mock("../../server-helpers/cms-link-targets", () => ({ resolvePhiCmsTreeLinkTargets: async () => new Map() }));
vi.mock("../../helpers/cms-access-policy", () => ({
  filterPhiCmsRenderableTreeForViewer: ({ tree }: { tree: object }) => ({ ...tree }),
}));

import { preparePhiCmsTree } from "./phi-cms-prepared-tree";

const tree = () => ({ regions: [], overlays: [], layoutNodes: [], contentWidgets: [] });

describe("preparePhiCmsTree", () => {
  it("runs the whole-tree passes once for every Region asking with the same tree", async () => {
    const pageTree = tree();
    const registry = {};
    const runtime = { viewer: {} };
    const ask = (of: unknown) => preparePhiCmsTree(of as never, registry as never, runtime as never);

    const [first, second] = await Promise.all([ask(pageTree), ask(pageTree)]);
    expect(second).toBe(first);
    expect(passes.translate).toHaveBeenCalledTimes(1);

    await ask(tree());
    expect(passes.translate).toHaveBeenCalledTimes(2);
  });
});
