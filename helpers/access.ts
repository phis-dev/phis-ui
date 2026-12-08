import { PHI_CMS_SPECIAL_AREA_KEYS, type PhiCmsAreaKey } from "../constants/cms-areas";

function readFirstPathSegment(path: string | null | undefined) {
  return (path ?? "").trim().replace(/^\/+/, "").split("/")[0]?.toLowerCase() ?? "";
}

const SPECIAL_AREA_KEY_SET = new Set<string>(PHI_CMS_SPECIAL_AREA_KEYS);

/**
 * The Area an address belongs to, read from the registry: an Area's key is its first segment, and
 * Public owns the root and every first segment that is no Area's (`/imprint`, `/en/imprint`).
 *
 * The answer used to be an `if` chain naming each Area. An Area missing from it -- every new one, until
 * somebody remembered -- was read as Public without anything looking wrong; derived from the registry,
 * an Area is recognised the moment it has a row there.
 */
export function resolvePhiCmsAreaKeyFromPath(path: string | null | undefined): PhiCmsAreaKey {
  const segment = readFirstPathSegment(path);
  return SPECIAL_AREA_KEY_SET.has(segment) ? (segment as PhiCmsAreaKey) : "public";
}
