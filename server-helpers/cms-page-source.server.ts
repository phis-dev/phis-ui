import "server-only";

import { getCurrentCmsPageDraft, getResolvedCmsPage } from "../gateway/site-page";
import type { PhiCmsPresetIdentity } from "../types/cms-module-descriptors";

/**
 * The address a Page of an Area is read at, from the path it is stored under: Public is the Site's own
 * address space, every other Area stands under its key.
 */
export function resolvePhiCmsPageFetchPath(area: string, storagePath: string) {
  if (area === "public") {
    return storagePath;
  }
  return storagePath === "/" ? `/${area}` : `/${area}${storagePath}`;
}

/**
 * What the Site stores about one Page: the open draft, else what is published (read only where there is
 * no draft), with each bound Widget's current content. The two reads the Builder's Page views and the
 * Editor's Pages workspace share, so both stand on the same answer. A read that fails is thrown with the
 * words `subject` names it by.
 */
export async function readPhiCmsPageSource({
  apiBaseUrl,
  internalToken,
  siteKey,
  locale,
  cookieHeader,
  area,
  pageKey,
  storagePath,
  fetchPath,
  sourcePreset,
  subject,
}: {
  apiBaseUrl: string;
  internalToken: string;
  siteKey: string;
  locale: string;
  cookieHeader: string;
  area: string;
  pageKey: string;
  storagePath: string;
  fetchPath: string;
  sourcePreset: PhiCmsPresetIdentity | null;
  subject: string;
}) {
  const draftPage = await getCurrentCmsPageDraft({
    apiBaseUrl,
    internalToken,
    siteKey,
    area,
    path: storagePath,
    locale,
    cookieHeader,
    sourcePreset,
  }).catch((error) => {
    throw new Error(
      `Failed to resolve ${subject} draft page for area "${area}" page "${pageKey}" at "${storagePath}".`,
      { cause: error },
    );
  });
  if (draftPage?.page) {
    return { draftPage, resolvedPage: null };
  }
  const resolvedPage = await getResolvedCmsPage({
    apiBaseUrl,
    internalToken,
    siteKey,
    path: fetchPath,
    locale,
    cookieHeader,
    sourcePreset,
    // What is published, as the base of the next draft: with the current content in each bound field.
    stage: "current",
  }).catch((error) => {
    throw new Error(
      `Failed to resolve ${subject} page for area "${area}" page "${pageKey}" at "${fetchPath}".`,
      { cause: error },
    );
  });
  return { draftPage, resolvedPage };
}
