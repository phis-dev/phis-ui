/**
 * The Areas a Site has, read from the one registry in `@phis/contracts/cms` (`PHI_CMS_AREAS`).
 *
 * Every list, mask, label, path and entry rule the site UI needs about Areas is derived from that table
 * here. They used to stand as copies -- a mask map, a label table, a path chain, the Builder's dropdown,
 * an access policy per Area definition -- and a new Area was missing wherever somebody forgot one, which
 * for the path chain meant its pages were read as Public without anything looking wrong.
 */
export {
  PHI_CMS_AREAS,
  PHI_CMS_AREA_BY_KEY,
  PHI_CMS_AREA_KEYS,
  PHI_CMS_STAFF_AREA_KEYS,
  isPhiCmsAreaKey,
  isPhiCmsStaffAreaKey,
  phiCmsAreaAccessPolicy,
  type PhiCmsAreaDescriptor,
  type PhiCmsAreaKey,
} from "@phis/contracts/cms";

import {
  PHI_CMS_AREAS,
  PHI_CMS_AREA_BIT_BY_KEY,
  PHI_CMS_AREA_KEYS,
  readPhiCmsAreaKeyByBit,
  type PhiCmsAreaKey,
} from "@phis/contracts/cms";

/** Every Area but Public: the ones with an address segment of their own. */
export const PHI_CMS_SPECIAL_AREA_KEYS = PHI_CMS_AREA_KEYS.filter(
  (area): area is Exclude<PhiCmsAreaKey, "public"> => area !== "public",
);

/**
 * The Areas the Builder can open. A different question from the Areas a Site has (see
 * `resolvePhiCmsAreaAsBuilderArea`), answered today by the same list.
 */
export const PHI_BUILDER_AREA_KEYS: readonly PhiCmsAreaKey[] = PHI_CMS_AREA_KEYS;

export type PhiBuilderAreaKey = PhiCmsAreaKey;

const BUILDER_AREA_SET = new Set<string>(PHI_BUILDER_AREA_KEYS);

/** The Builder's Area choices, in registry order, labelled with the registry's English source text. */
export const PHI_BUILDER_AREA_OPTIONS: ReadonlyArray<{ value: PhiBuilderAreaKey; label: string }> = PHI_CMS_AREAS
  .filter((area) => BUILDER_AREA_SET.has(area.key))
  .map((area) => ({ value: area.key, label: area.label }));

export function isPhiBuilderAreaKey(value: unknown): value is PhiBuilderAreaKey {
  return typeof value === "string" && BUILDER_AREA_SET.has(value);
}

/** An Area's visibility bit. Typed to the registry's keys: there is no Area to fall back to. */
export function resolvePhiCmsAreaMask(area: PhiCmsAreaKey): number {
  const mask = PHI_CMS_AREA_BIT_BY_KEY[area];
  if (mask === undefined) {
    throw new Error(`"${String(area)}" is not an Area of the registry.`);
  }
  return mask;
}

/**
 * The Area one bit names. A bit the registry does not hold is a fault of the caller, which derived it
 * from somewhere other than `resolvePhiCmsAreaMask`, and is refused rather than read as Public -- that
 * fallback put a staff Page in front of everybody the day an Area was added without its row here.
 */
export function resolvePhiCmsAreaKey(areaMask: number): PhiCmsAreaKey {
  const area = readPhiCmsAreaKeyByBit(areaMask);
  if (!area) {
    throw new Error(`Area mask ${areaMask} names no Area of the registry.`);
  }
  return area;
}

/**
 * The address root of an Area: `/` for Public, its own key as the first segment for every other one
 * (`/admin`, `/intra`, ...). The key is the segment, which is why no table maps the two.
 */
export function resolvePhiCmsAreaRootPath(area: PhiCmsAreaKey): string {
  return area === "public" ? "/" : `/${area}`;
}

export function resolvePhiBuilderAreaMask(area: PhiBuilderAreaKey) {
  return resolvePhiCmsAreaMask(resolvePhiBuilderAreaAsCmsArea(area));
}

/** The CMS Area a Builder Area edits; the two lists name the same Areas today. */
export function resolvePhiBuilderAreaAsCmsArea(area: PhiBuilderAreaKey): PhiCmsAreaKey {
  return area;
}

/**
 * The Builder Area that edits this CMS Area, or `null` where none does.
 *
 * The two lists hold the same names today and are still two questions: one is the Areas a Site has, the
 * other the Areas the Builder can open. `null` is the honest answer for an Area nobody edits, and the
 * caller that gets it has no catalog to show -- which is different from an empty one.
 */
export function resolvePhiCmsAreaAsBuilderArea(area: PhiCmsAreaKey): PhiBuilderAreaKey | null {
  return BUILDER_AREA_SET.has(area) ? area : null;
}
