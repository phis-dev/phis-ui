import { unstable_isUnrecognizedActionError } from "next/navigation";

/**
 * A page from one release whose Server Action reached an instance on another (a rollout over several
 * instances, phis docs/CLI.md "Several instances of a Site on one host").
 *
 * Next handles the rest of that case itself: a navigation whose payload names another build loads the
 * target as a whole document. A Server Action it cannot find there it only reports, as
 * `UnrecognizedActionError`. Every release of a Site is built with the Site's one Server Actions key, so
 * an action that did not change keeps its id and is found; one that changed or went is not, and the page
 * that holds it is out of date. It is loaded again, once: a second such error within a minute in the same
 * tab is reported as a failure like any other, so a rollout that has not reached every instance yet does
 * not turn into a loop. Without session storage there is no way to tell, and nothing is reloaded.
 *
 * Answers whether it reloads, so the caller drops what it was about to show.
 */
const RELOADED_AT = "phis:deployment-skew-reload";
const RELOAD_SPACING_MS = 60_000;

export function reloadOnPhiDeploymentSkew(error: unknown): boolean {
  if (!unstable_isUnrecognizedActionError(error)) return false;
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
