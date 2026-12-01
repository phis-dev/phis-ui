import { isPhiRecord } from "../helpers/is-record";
import { readPhiLinkTarget, type PhiLinkTarget } from "./references";

/*
 * A breadcrumb trail a Module supplies for a Page (MODULES.md, "A trail a Module states").
 *
 * The Breadcrumb Widget draws the Page's own path by default. Where the Page's place is not its path -- a
 * product under its category under the category above it -- the Module that knows the place answers it: a
 * `record` Provider bound as the Widget's `trail` (`source: "provider"`) answers these steps, and the Widget
 * draws them after its root and Area, links each step that resolves, and writes the trail into the page as
 * schema.org `BreadcrumbList` structured data.
 */

/**
 * One step: its words, finished and in the page's language, and where it leads -- a Page by its reference,
 * with the route's `params` where the route has any (`{ slug: "audio" }`), or an explicitly external
 * address; never a path. `null` for a step that leads nowhere, as the last one, the Page itself, usually does.
 */
export type PhiBreadcrumbTrailItem = { label: string; target: PhiLinkTarget | null };

/** What a trail Provider answers: its steps, outermost first. Empty is a Page with no place to state. */
export type PhiBreadcrumbTrail = readonly PhiBreadcrumbTrailItem[];

/**
 * A trail as a Provider answered it, read strictly: a list of steps, each with a label that is not empty and
 * a target that is a link target or null. Anything else is not a trail -- `null` -- and the Widget says the
 * trail is unavailable rather than drawing part of it.
 */
export function readPhiBreadcrumbTrail(value: unknown): PhiBreadcrumbTrail | null {
  if (!Array.isArray(value)) return null;
  const steps: PhiBreadcrumbTrailItem[] = [];
  for (const entry of value) {
    if (!isPhiRecord(entry)) return null;
    const { label, target } = entry;
    if (typeof label !== "string" || !label.trim()) return null;
    if (target === null || target === undefined) {
      steps.push({ label: label.trim(), target: null });
      continue;
    }
    const read = readPhiLinkTarget(target);
    if (!read) return null;
    steps.push({ label: label.trim(), target: read });
  }
  return steps;
}
