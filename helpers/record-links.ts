import { resolvePhiLinkHref } from "./link-target";
import { readPhiLinkTarget, type PhiLinkTarget } from "../types/references";

/**
 * A link a row names, as a Collection View draws it (COLLECTIONS.md, "Links in rows"): the address, and how
 * it opens. The shape `resolvePhiLinkHref` answers, with the two flags absent for an address the row
 * already held -- it said nothing about them.
 */
export type PhiRecordLink = { href: string; newTab?: boolean; external?: boolean };

/**
 * What a row's link field holds: an address the row already resolved, or a `PhiLinkTarget` -- a Page by
 * its reference, an address elsewhere -- for the Site to resolve. Anything else names no link.
 */
type PhiRecordLinkValue =
  | { kind: "address"; href: string }
  | { kind: "target"; target: PhiLinkTarget };

function readPhiRecordLinkValue(value: unknown): PhiRecordLinkValue | null {
  if (typeof value === "string") {
    const href = value.trim();
    return href ? { kind: "address", href } : null;
  }
  const target = readPhiLinkTarget(value);
  return target ? { kind: "target", target } : null;
}

/**
 * The key one target is asked and kept under. `readPhiLinkTarget` writes its fields in one order, so the
 * same target read twice is the same key.
 */
export function phiRecordLinkTargetKey(target: PhiLinkTarget): string {
  return JSON.stringify(target);
}

/** The targets among link values that only the Site can resolve: Pages, each once. */
export function collectPhiRecordPageTargets(values: readonly unknown[]): PhiLinkTarget[] {
  const targets = new Map<string, PhiLinkTarget>();
  for (const value of values) {
    const read = readPhiRecordLinkValue(value);
    if (read?.kind === "target" && read.target.kind === "page") {
      targets.set(phiRecordLinkTargetKey(read.target), read.target);
    }
  }
  return [...targets.values()];
}

/**
 * Where a row's link value leads: an address as it stands, an address elsewhere as its target says, and a
 * Page as `pageLink` answers it -- the render's `links` on the server, the Site's answer in the browser.
 * `null` is no link: nothing to lead to, a Page that did not resolve, or one not answered yet.
 */
export function resolvePhiRecordLink(
  value: unknown,
  pageLink: (target: PhiLinkTarget) => PhiRecordLink | null,
): PhiRecordLink | null {
  const read = readPhiRecordLinkValue(value);
  if (!read) return null;
  if (read.kind === "address") return { href: read.href };
  return read.target.kind === "page" ? pageLink(read.target) : resolvePhiLinkHref(read.target);
}

/**
 * Whether an address leads to the page at `pathname` -- the same path, on this Site; its query and its
 * fragment do not make it another page. A button "Details" that would only reload the page the reader is
 * on is not drawn (COLLECTIONS.md). `origin` is the Site's, where it is known; without it only a
 * Site-relative address can be this page.
 */
export function isPhiSamePageHref(href: string, pathname: string, origin?: string | null): boolean {
  const base = origin ?? "https://phi.invalid";
  try {
    const url = new URL(href, `${base}${pathname}`);
    const trim = (path: string) => (path.length > 1 ? path.replace(/\/+$/u, "") : path);
    return url.origin === new URL(base).origin && trim(url.pathname) === trim(new URL(pathname, base).pathname);
  } catch {
    return false;
  }
}
