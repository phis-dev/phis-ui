import { useState } from "react";

import { PHI_LAYOUT } from "../../theme/phi-tokens";
import type { PhiControlSize } from "../../types/control";
import type { PhiControlOption } from "./phi-control-options";

/*
 * A (single) Select as wide as what it can show: its widest option, and the placeholder it shows while empty.
 *
 * Estimated from the texts, not measured. A measurement needs the box drawn first and then drawn again,
 * and a Table's filters would jump on every page load; an estimate is the same on the server and in the
 * browser. It is written in the box's own units -- `ch` for the text, `em` for the arrow -- so it follows
 * whatever font size the Select has, and only the fixed parts (padding, border, an option's icon) are
 * pixels: Ant Design's default spacing, which no Phi Theme changes.
 *
 * A text's width is counted in `ch`, the width of "0": narrow letters count half, capitals more, the
 * widest letters and full-width scripts more again. Generous rather than tight -- a box a little too wide
 * reads the same, one a little too narrow cuts the option it was sized for.
 *
 * A single Select stops at 233 (`PHI_SELECT_MAX_WIDTH`), the step of the 144/233/377 sequence a Table's
 * search box stands at, in a Form as in a Table's filters: options as long as names or addresses would
 * otherwise stretch the box over the whole row (owner, 2026-12-17, first 377, then 233). Longer options are
 * cut in the box and whole in the open list.
 *
 * A Multi Select is not fitted: its value is a growing list of tags, not one of its options (owner, 2026-12-09).
 */

/** The most a single Select fitted to its options takes (owner, 2026-12-17). */
const PHI_SELECT_MAX_WIDTH = 233;

/** The widest text behind each lead-in: `ch` of text after `leadPx` of icon, swatch or tag. */
export type PhiSelectContentExtent = readonly { leadPx: number; ch: number }[];

const NARROW = new Set("ijlftrI.,:;!|'\"()[] ");
const WIDE = new Set("mwMW@%");
/** Where a script draws every character a full em wide: CJK, Hangul, full-width forms. */
const FULL_WIDTH = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/u;

/** The width of a text in `ch`, estimated per character. */
export function estimatePhiTextWidthCh(text: string) {
  let width = 0;
  for (const character of text) {
    if (NARROW.has(character)) width += 0.5;
    else if (WIDE.has(character)) width += 1.5;
    else if (FULL_WIDTH.test(character)) width += 2;
    else if (character !== character.toLowerCase()) width += 1.2;
    else width += 1;
  }
  return Math.ceil(width * 2) / 2;
}

/** The selection draws an option's icon at 14px and its swatch at 24px, each 8px before the label. */
const PHI_SELECT_ICON_LEAD_PX = 14 + 8;
const PHI_SELECT_SWATCH_LEAD_PX = 24 + 8;
/** The smallest text an empty box keeps, so one still waiting for its options is still a box. */
const PHI_SELECT_MIN_TEXT_CH = 6;

/** What the box shows as its value or placeholder, grouped by lead-in: the widest text in each group. */
export function measurePhiSelectContent(
  options: readonly Pick<PhiControlOption<string | number>, "label" | "icon" | "preview">[],
  { placeholder }: { placeholder?: string } = {},
): PhiSelectContentExtent {
  const widest = new Map<number, number>();
  const add = (leadPx: number, text: string) => {
    const ch = estimatePhiTextWidthCh(text);
    if (ch > (widest.get(leadPx) ?? 0)) widest.set(leadPx, ch);
  };
  for (const option of options) {
    const affix = option.preview?.kind === "background"
      ? PHI_SELECT_SWATCH_LEAD_PX
      : option.icon ? PHI_SELECT_ICON_LEAD_PX : 0;
    add(affix, option.label);
  }
  if (placeholder) add(0, placeholder);
  return [...widest].map(([leadPx, ch]) => ({ leadPx, ch })).sort((left, right) => left.leadPx - right.leadPx);
}

/**
 * The wider of two extents, group by group -- the previous one itself where nothing grew.
 *
 * A box that grows once its options arrive but never shrinks: a Provider that answers a search answers
 * fewer options with every letter typed, and the box would otherwise narrow under the typing.
 */
export function widenPhiSelectContent(previous: PhiSelectContentExtent, next: PhiSelectContentExtent) {
  const widest = new Map(previous.map((entry) => [entry.leadPx, entry.ch]));
  let grew = false;
  for (const { leadPx, ch } of next) {
    if (ch > (widest.get(leadPx) ?? 0)) {
      widest.set(leadPx, ch);
      grew = true;
    }
  }
  return grew
    ? [...widest].map(([leadPx, ch]) => ({ leadPx, ch })).sort((left, right) => left.leadPx - right.leadPx)
    : previous;
}

/*
 * The box around the text: its border and padding on both sides (11px a side, 7px when small), and the
 * arrow at its end -- 1.25em, the space Ant Design keeps for it, where the clear icon takes its place.
 * 2px more for rounding.
 */
function resolveChromePx(size: PhiControlSize | undefined) {
  return (size === "small" ? 2 * 7 : 2 * 11) + 2 + 2;
}

/** The CSS width of a box that shows the extent: `calc()` over the widest group, `max()` where several. */
export function formatPhiSelectContentWidth(
  extent: PhiSelectContentExtent,
  size?: PhiControlSize,
  { capped = false }: { capped?: boolean } = {},
) {
  const terms = (extent.length > 0 ? extent : [{ leadPx: 0, ch: 0 }]).map(({ leadPx, ch }) => {
    const text = `${Math.max(ch, PHI_SELECT_MIN_TEXT_CH)}ch`;
    return leadPx > 0 ? `${text} + ${leadPx}px` : text;
  });
  const text = terms.length === 1 ? terms[0] : `max(${terms.join(", ")})`;
  // Never narrower than a compact control (number, time): boxes with short options line up (owner, 2026-12-09).
  const width = `max(calc(${text} + ${resolveChromePx(size)}px + 1.25em), ${PHI_LAYOUT.numberControlMax}px)`;
  return capped ? `min(${width}, ${PHI_SELECT_MAX_WIDTH}px)` : width;
}

/**
 * The width a Select fitted to its options takes: the widest it has needed so far, or `undefined` where
 * it is not fitted. `capped: false` leaves out the maximum, for the floor a Multi Select keeps.
 */
export function usePhiSelectContentWidth({
  enabled,
  options,
  placeholder,
  size,
  capped = true,
}: {
  enabled: boolean;
  capped?: boolean;
  options: readonly PhiControlOption<string | number>[];
  placeholder?: string;
  size?: PhiControlSize;
}) {
  const measured = enabled ? measurePhiSelectContent(options, { placeholder }) : [];
  const [widest, setWidest] = useState<PhiSelectContentExtent>(measured);
  const next = widenPhiSelectContent(widest, measured);
  // Grown since the last render: kept, so the box does not narrow again when the options do.
  if (next !== widest) setWidest(next);
  return enabled ? formatPhiSelectContentWidth(next, size, { capped }) : undefined;
}
