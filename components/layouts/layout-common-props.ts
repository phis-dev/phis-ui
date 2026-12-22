import type { PhiBaseLayoutProps } from "./phi-layout-view-model";

/** The config fields every Layout hands to its renderer as they stand. */
const PHI_LAYOUT_COMMON_PROP_KEYS = [
  "zIndex",
  "surface",
  "padding",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "labelEnd",
  "size",
  "minSize",
  "maxSize",
  "collapsedSizeHint",
] as const satisfies readonly (keyof PhiBaseLayoutProps)[];

type PhiLayoutCommonPropKey = (typeof PHI_LAYOUT_COMMON_PROP_KEYS)[number];

export function resolvePhiLayoutCommonProps<Config extends object>(config: Config) {
  return Object.fromEntries(
    PHI_LAYOUT_COMMON_PROP_KEYS.map((key) => [key, (config as Record<string, unknown>)[key]]),
  ) as Pick<Config, Extract<keyof Config, PhiLayoutCommonPropKey>>;
}
