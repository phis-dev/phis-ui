/**
 * The sentence for a CMS save or publish Core refused. A reference to something that is gone is worded
 * here, with what the author does about it; Core's own sentence, which names the id, follows it.
 */
export function readPhiCmsRefusalMessage(
  body: { code?: unknown; error?: unknown } | null | undefined,
  fallback: string,
) {
  const message = typeof body?.error === "string" ? body.error : fallback;
  return body?.code === "cms_reference_missing"
    ? `A picture or Page used here no longer exists. Replace or remove it, then try again. (${message})`
    : message;
}
