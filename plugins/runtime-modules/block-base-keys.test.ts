import { describe, expect, it } from "vitest";

import {
  findPhiBlockBaseKeyCollisions,
  PHI_RENDERABLE_BLOCK_BASE_CONFIG_KEYS,
} from "../../helpers/config-field-keys";
import { PHI_RENDERABLE_BLOCK_PLUGIN_FIELDS } from "../../helpers/renderable-block-plugin-fields";
import type { PhiRenderableBlockBase } from "../../types/renderable-block";
import { PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG } from "./catalog";

/* A package's `opacity` is also the slot frame's: the key list has to be the envelope's own. */
describe("the block envelope's config keys", () => {
  it("are every key of PhiRenderableBlockBase", () => {
    const envelope: Record<keyof PhiRenderableBlockBase, true> = {
      renderMode: true, visibility: true, accessPolicy: true, viewportFlags: true, enabled: true,
      debugMode: true, anchor: true, zIndex: true, opacity: true, surface: true, className: true,
      size: true, minSize: true, maxSize: true, collapsedSizeHint: true, effects: true,
    };
    expect([...PHI_RENDERABLE_BLOCK_BASE_CONFIG_KEYS].sort()).toEqual(Object.keys(envelope).sort());
  });

  it("are refused as a Widget's own field, and the house's shared fields are not", () => {
    expect(findPhiBlockBaseKeyCollisions({ fields: [{ key: "opacity", type: "number", label: "Bar opacity" }] })).toEqual(["opacity"]);
    expect(findPhiBlockBaseKeyCollisions({ fields: [{ key: "className", type: "string", label: "Class" }, { key: "title", type: "string", label: "Title" }] })).toEqual(["className"]);
    expect(findPhiBlockBaseKeyCollisions({
      fields: [{ key: "padding", type: "padding", label: "Padding", paddingKey: "zIndex" }],
    })).toEqual(["zIndex"]);
    expect(findPhiBlockBaseKeyCollisions({ fields: [...PHI_RENDERABLE_BLOCK_PLUGIN_FIELDS] }, PHI_RENDERABLE_BLOCK_PLUGIN_FIELDS)).toEqual([]);
  });

  it("are held when a catalog is made, so the first-party one has none of its own", () => {
    // Building the catalog runs the check on every first-party Widget and Layout (`createPhiRuntimeModuleCatalog`).
    expect(PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG).toBeDefined();
  });
});
