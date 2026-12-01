/*
 * The Site's absolute base, on its own: the head, the sitemap and a Widget's structured data all state absolute
 * addresses from it, and a Widget must not take the head's whole SEO helper into every Area's graph to get it.
 */

/**
 * The first of the given values that is an absolute http(s) URL, without a trailing slash.
 *
 * A Site without one is a configuration that has not been finished, not a vocabulary that was
 * violated: it still renders, it just cannot name its own addresses. Callers answer `null` by saying
 * nothing absolute -- no canonical, no alternates, no sitemap -- rather than by guessing a host.
 */
export function resolvePhiSitePublicBase(...candidates: ReadonlyArray<string | null | undefined>): string | null {
  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (!value) {
      continue;
    }
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      continue;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      continue;
    }
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  }
  return null;
}
