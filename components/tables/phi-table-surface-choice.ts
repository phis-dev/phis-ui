import { PHI_COLOR } from "../../theme/antd-css-var-contract";
import { PHI_SURFACE_WASH, resolvePhiSurfacePresetId } from "../../helpers/surface-presets";
import { isPhiRecord } from "../../helpers/is-record";
import type { PhiSurface } from "../../types/surface";
import { isPhiTableSurfaceDrawable } from "./phi-table-surface";

/**
 * The Table Widget's Inspector field for `presentation.surface` (TABLES.md "Surface", BUILDER.md): the four
 * grounds an author picks, and the one that is none of them.
 *
 * - `theme`: the key is left out, the Table's own ground.
 * - `none`: `null`, no ground.
 * - `wash`: `PHI_SURFACE_WASH` written out as its values -- nothing stores a preset's name
 *   (`helpers/surface-presets.ts`).
 * - `color`: a Surface of one ground colour (with its opacity) and nothing else.
 * - `other`: a stated Surface that is none of these -- a Preset's, or one written by hand. The field shows
 *   it and does not rewrite it; only choosing another ground replaces it.
 */
export const PHI_TABLE_SURFACE_CHOICES = ["theme", "none", "wash", "color", "other"] as const;
export type PhiTableSurfaceChoice = (typeof PHI_TABLE_SURFACE_CHOICES)[number];

/** The ground a Table is given where `color` is chosen before a colour is: the Theme's container ground. */
export const PHI_TABLE_SURFACE_DEFAULT_COLOR = PHI_COLOR.bgContainer;

export type PhiTableSurfaceChoiceState = {
  choice: PhiTableSurfaceChoice;
  /** The ground colour, for `color`. */
  color?: string;
};

/** Which ground a stored `presentation.surface` is. */
export function readPhiTableSurfaceChoice(value: unknown): PhiTableSurfaceChoiceState {
  if (value === undefined) return { choice: "theme" };
  if (value === null) return { choice: "none" };
  if (!isPhiRecord(value)) return { choice: "other" };
  const surface = value as PhiSurface;
  if (!isPhiTableSurfaceDrawable(surface)) return { choice: "other" };
  if (resolvePhiSurfacePresetId(surface) === "wash") return { choice: "wash" };
  const base = surface.background?.base;
  if (base?.kind === "color" && typeof base.color === "string" && base.color.length > 0) {
    return { choice: "color", color: base.color };
  }
  return { choice: "other" };
}

/** A Surface of one ground colour and nothing else. */
function buildPhiTableColorSurface(color: string): PhiSurface {
  return { background: { base: { kind: "color", color } } };
}

/**
 * What `presentation.surface` holds for a chosen ground: `undefined` removes the key. `other` is never
 * written, only read: a stored Surface that is none of the grounds stays as it is until another is chosen.
 */
export function writePhiTableSurfaceChoice(
  choice: Exclude<PhiTableSurfaceChoice, "other">,
  color?: string,
): PhiSurface | null | undefined {
  switch (choice) {
    case "theme":
      return undefined;
    case "none":
      return null;
    case "wash":
      return JSON.parse(JSON.stringify(PHI_SURFACE_WASH)) as PhiSurface;
    case "color":
      return buildPhiTableColorSurface(color || PHI_TABLE_SURFACE_DEFAULT_COLOR);
  }
}
