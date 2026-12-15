import { unstable_isUnrecognizedActionError } from "next/navigation";

import type { PhiDeploymentSkew } from "../types/deployment-skew";

/**
 * A page from one release whose Server Action reached an instance on another (a rollout over several
 * instances, phis docs/CLI.md "Several instances of a Site on one host"; NEXT_INTEGRATION.md, "Versions
 * side by side").
 *
 * Next handles a navigation itself: a payload that names another build loads the target as a whole
 * document. A Server Action it does not: every release of a Site is built with the Site's one Server
 * Actions key, so an action that did not change keeps its id and is found on the other release, and Next
 * hands its result to the page whatever build rendered it -- only the route payload beside it is dropped.
 * A result that is rendered names the answering build's Client modules, which the page would then load
 * beside its own. So the Actions that render (an Overlay's zones, the root error page) carry the page's
 * build, and an instance on another build answers `PhiDeploymentSkew` instead. An action that changed or
 * went is not found at all, and Next reports `UnrecognizedActionError`.
 *
 * Either way the page is out of date and is loaded again, once: a second time within a minute in the same
 * tab is reported as a failure like any other, so a rollout that has not reached every instance yet does
 * not turn into a loop. Without session storage there is no way to tell, and nothing is reloaded.
 *
 * Answers whether it reloads, so the caller drops what it was about to show.
 */
const RELOADED_AT = "phis:deployment-skew-reload";
const RELOAD_SPACING_MS = 60_000;

/** Whether a Server Action answered that the page belongs to another build than the instance asked. */
export function isPhiDeploymentSkew(value: unknown): value is PhiDeploymentSkew {
  return typeof value === "object" && value !== null && (value as { skew?: unknown }).skew === true;
}

/** Takes what an Action answered, or the error it failed with. */
export function reloadOnPhiDeploymentSkew(outcome: unknown): boolean {
  if (!isPhiDeploymentSkew(outcome) && !unstable_isUnrecognizedActionError(outcome)) return false;
  try {
    const last = Number(window.sessionStorage.getItem(RELOADED_AT));
    if (last > 0 && Date.now() - last < RELOAD_SPACING_MS) return false;
    window.sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}
