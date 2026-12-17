import "server-only";

import { readPhiSiteRelease } from "./ready-route";
import { fetchPhiSiteApi } from "./site-api-request";
import { readPhiSiteInstanceId } from "./site-instance";

/**
 * What the runtime card reads (`GET /api/site/admin/runtime`): Core's version and instance and the memory
 * of this Site's process and of Core over six hours, with what only this process knows -- its instance and
 * the `@phis/ui` it runs. The measurements are reported by `site-runtime-report.ts`.
 */

export type PhiSiteRuntimeSample = { at: string; rssBytes: number };

/** What the runtime card draws: Core's answer and what only this process knows. */
export type PhiSiteRuntime = {
  coreVersion: string;
  coreInstance: string;
  siteInstance: string;
  /** The `@phis/ui` this Site runs; `null` under `next dev` and for a Site the phis CLI did not build. */
  uiVersion: string | null;
  site: PhiSiteRuntimeSample[];
  core: PhiSiteRuntimeSample[];
};

function readSamples(value: unknown, name: string): PhiSiteRuntimeSample[] {
  if (!Array.isArray(value)) {
    throw new Error(`The runtime answered without its ${name} samples.`);
  }
  return value.map((sample: unknown) => {
    const { at, rssBytes } = (sample ?? {}) as { at?: unknown; rssBytes?: unknown };
    if (typeof at !== "string" || typeof rssBytes !== "number" || !Number.isFinite(rssBytes)) {
      throw new Error(`The runtime answered a malformed ${name} sample.`);
    }
    return { at, rssBytes };
  });
}

export async function readPhiSiteRuntime(options: {
  apiBaseUrl: string;
  internalToken: string;
  siteKey: string;
  /** The viewer's session: the route is for maintainers and answers from it. */
  cookieHeader: string;
}): Promise<PhiSiteRuntime> {
  const siteInstance = readPhiSiteInstanceId();
  const payload = await fetchPhiSiteApi<{
    coreVersion?: unknown;
    instanceId?: unknown;
    memory?: { site?: unknown; core?: unknown };
  }>({
    context: "readPhiSiteRuntime",
    ...options,
    path: "/api/site/admin/runtime",
    searchParams: { siteInstance },
    failure: "Failed to read the runtime",
  });
  if (typeof payload?.coreVersion !== "string" || typeof payload.instanceId !== "string" || !payload.memory) {
    throw new Error("The runtime answered without its version, instance and memory.");
  }
  return {
    coreVersion: payload.coreVersion,
    coreInstance: payload.instanceId,
    siteInstance,
    uiVersion: readPhiSiteRelease()?.uiVersion ?? null,
    site: readSamples(payload.memory.site, "Site"),
    core: readSamples(payload.memory.core, "Core"),
  };
}
