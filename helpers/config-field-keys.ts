// Why this file exists: which config keys an Inspector field writes was worked out in
// validate-core-widget-placements.ts, and validate-widget-config-reads.ts asks the same question of every
// Widget. A composite field (padding, radius, image, a two-key dimension) writes other keys than its own,
// and any field may patch more on change; both validators and the Module contract check
// (`findPhiBlockBaseKeyCollisions`) have to see the same set.
import type { PhiCmsConfigField } from "../types/cms-plugins";

/** Every config path the field writes: its own key or the keys it writes instead, and what it patches. */
export function writtenConfigPaths(field: PhiCmsConfigField): string[] {
  const patched = [
    ...("patchOnChange" in field && field.patchOnChange ? Object.keys(field.patchOnChange) : []),
    ...("optionPresets" in field && field.optionPresets
      ? [...field.optionPresets.locks, ...(field.optionPresets.prefills ?? [])]
      : []),
  ];
  if (field.type === "radius") {
    return [field.topLeftKey, field.topRightKey, field.bottomLeftKey, field.bottomRightKey, ...patched];
  }
  if (field.type === "padding") {
    const keys = [
      field.paddingKey,
      field.gapKey,
      field.paddingTopKey,
      field.paddingRightKey,
      field.paddingBottomKey,
      field.paddingLeftKey,
    ].filter((key): key is string => key !== undefined);
    return [...(keys.length > 0 ? keys : [field.key]), ...patched];
  }
  if (field.type === "image") {
    return ["sourceKind", "assetId", "variantKey", "sourceUrl", "alt", ...patched];
  }
  if (field.type === "dimension" && (field.widthKey || field.heightKey)) {
    const keys = [field.widthKey, field.heightKey].filter((key): key is string => key !== undefined);
    return [...keys, ...patched];
  }
  return [field.key, ...patched];
}

/**
 * The keys of `PhiRenderableBlockBase`: the envelope every block is drawn in. The block renderer and the
 * slot frame read these from any config (`readRenderableBlockConfig`), so a Widget or Layout of a package
 * that offers one of them for its own purpose has it applied to the block as well -- an `opacity` meant
 * for a chart's bars fades the whole slot. Held to `PhiRenderableBlockBase` by a test.
 */
export const PHI_RENDERABLE_BLOCK_BASE_CONFIG_KEYS: readonly string[] = [
  "renderMode",
  "visibility",
  "accessPolicy",
  "viewportFlags",
  "enabled",
  "debugMode",
  "anchor",
  "zIndex",
  "opacity",
  "surface",
  "className",
  "size",
  "minSize",
  "maxSize",
  "collapsedSizeHint",
  "effects",
];

/**
 * The config keys an Inspector field of a Widget or Layout definition writes that are also the block
 * envelope's (a composite field by the keys it writes). A field the house offers on purpose -- the
 * geometry and opacity fields of `PHI_RENDERABLE_BLOCK_PLUGIN_FIELDS`, which the envelope is meant to
 * read -- is passed in `shared` and is not a collision. `defaultConfig` is not looked at: the block base a
 * Widget declares there is the envelope's own default (`defaultBlockBase`), and says nothing about a key
 * of the Widget's.
 */
export function findPhiBlockBaseKeyCollisions(
  definition: { fields?: readonly PhiCmsConfigField[] },
  shared: readonly PhiCmsConfigField[] = [],
): string[] {
  const base = new Set(PHI_RENDERABLE_BLOCK_BASE_CONFIG_KEYS);
  const found = new Set<string>();
  for (const field of definition.fields ?? []) {
    if (shared.includes(field)) continue;
    for (const key of writtenConfigPaths(field)) {
      if (base.has(key)) found.add(key);
    }
  }
  return [...found];
}
