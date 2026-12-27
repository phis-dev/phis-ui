import "server-only";

import { cookies } from "next/headers";

import type { PhiAuthControllerPreload } from "./definition";
import { PHI_AUTH_COMPLETE_WORKFLOW } from "../machine";
import { fetchPhiAuthWorkflow } from "../../../../gateway/auth-public-manifest";
import { readPhiServerApiCredentials } from "../../../../helpers/phis-server-credentials";
import type { PhiBlockRuntime } from "../../../../types";

/**
 * Where the viewer stands in signing in, read while the page renders.
 *
 * This is what closes the gap the Auth Module has had all along: the second-factor state arrived as a
 * field on the login response and lived in a Widget's `useState`, so a reload part-way through lost a
 * state Core would still have answered for. Read here, a reload is the re-read.
 *
 * Two parts of one render ask: the Auth Controller, which owns the state from then on, and the step
 * Widget, which draws its first frame from it. That is one request to Core all the same: both ask with the
 * same address and headers, and `fetchPhiCoreRead` answers those once per render (gateway/CACHES.md, "Core
 * Reads").
 *
 * It costs nothing for the visitors who are not signing in. `fetchPhiAuthWorkflow` returns without a
 * request when there is no Session cookie, which is almost everybody, and a request that carries one is
 * never rendered statically ([STATIC_RENDERING.md](../../../../STATIC_RENDERING.md)) -- so a viewer part-way
 * through a factor gets a dynamic render and a real answer, and an anonymous one gets a cached page and
 * `anonymous`, which is the truth for them.
 */
export async function readPhiAuthWorkflowPreload(
  runtime: Pick<PhiBlockRuntime, "site" | "viewer">,
): Promise<PhiAuthControllerPreload> {
  /*
   * A viewer Core already counts as authenticated is `complete`, and asking would only confirm it.
   *
   * The Controller mounts in Public, Admin and App, so without this every page view by a signed-in
   * visitor would pay a round trip to be told what the Session cookie it arrived with already
   * settled. What is left is the case this exists for: a request that carries a Session which is not
   * finished -- somebody part-way through a second factor -- which is rare and worth one request.
   */
  if (runtime.viewer.access === "authenticated") {
    return { workflow: PHI_AUTH_COMPLETE_WORKFLOW, unavailable: false };
  }

  const credentials = readPhiServerApiCredentials();
  const cookieStore = await cookies();
  try {
    const workflow = await fetchPhiAuthWorkflow({
      apiBaseUrl: credentials.apiBaseUrl,
      internalToken: credentials.internalToken,
      siteKey: runtime.site.key,
      cookieHeader: cookieStore.toString(),
    });
    return workflow === "sign-in-lapsed"
      ? { workflow: null, unavailable: false, signInLapsed: true }
      : { workflow, unavailable: false };
  } catch {
    /*
     * A Login page that will not render because Core is slow is worse than one that cannot say where
     * somebody stands. The distinction is kept rather than swallowed, so the Controller can leave the
     * machine alone instead of claiming `anonymous`.
     */
    return { workflow: null, unavailable: true };
  }
}
