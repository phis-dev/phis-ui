import type { PhiRuntimeControllerDefinition } from "../../types/cms-plugins";

/**
 * A Controller's config over its defaults, as its own parser reads it. Apart from `runtime-controller-core`
 * so the save check in the gateway carries this and not the whole Controller registry.
 */
export function parsePhiRuntimeControllerConfig<TConfig>(
  definition: Pick<PhiRuntimeControllerDefinition<TConfig, unknown>, "defaultConfig" | "parseConfig">,
  raw: Record<string, unknown> | null | undefined,
): TConfig {
  return definition.parseConfig({
    ...(definition.defaultConfig as Record<string, unknown> | undefined),
    ...(raw ?? {}),
  });
}
