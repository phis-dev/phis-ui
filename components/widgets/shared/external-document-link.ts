/*
 * What a link or picture in a fetched Markdown or HTML document may point at. Both readers ask here, so
 * the two source formats cannot differ in what they let through.
 */

/** The address as a browser would end up reading it, to see a `phis:` reference through its spellings. */
function normalizePotentialPhiScheme(value: string) {
  let current = value.trim().replace(/&colon;/giu, ":").replace(/&#0*58;|&#x0*3a;/giu, ":");
  for (let index = 0; index < 3; index += 1) {
    try {
      const decoded = decodeURIComponent(current);
      if (decoded === current) break;
      current = decoded;
    } catch {
      break;
    }
  }
  return current.replace(/[\u0000-\u0020]+/gu, "").toLowerCase();
}

/*
 * The schemes a link or picture in a fetched document may carry: the same list the inline path allows.
 * A relative address is resolved against the document and comes out `http(s):`; an absolute one is kept
 * only on this list, since `URL` accepts `javascript:` and `data:` as well.
 */
const PHI_EXTERNAL_DOCUMENT_URL_SCHEMES = /^(?:https?:|mailto:|tel:)$/iu;

export function resolveExternalDocumentUrl(value: string, sourceUrl: string) {
  const normalized = value.trim();
  if (!normalized || normalizePotentialPhiScheme(normalized).startsWith("phis:")) return null;
  if (normalized.startsWith("#")) return normalized;
  try {
    const resolved = new URL(normalized, sourceUrl);
    return PHI_EXTERNAL_DOCUMENT_URL_SCHEMES.test(resolved.protocol) ? resolved.toString() : null;
  } catch {
    return null;
  }
}
