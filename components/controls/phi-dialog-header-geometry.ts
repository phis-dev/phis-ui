/** Natural widths only: switching rows never changes this decision's inputs. */
export function dialogHeaderNeedsSecondRow({ width, titleWidth, tabsWidth, closeWidth, inset, gap }: {
  width: number; titleWidth: number; tabsWidth: number; closeWidth: number; inset: number; gap: number;
}): boolean {
  const start = inset + (titleWidth > 0 ? titleWidth + gap : 0);
  const end = closeWidth > 0 ? closeWidth + gap : inset;
  return tabsWidth + 2 * Math.max(start, end) > width;
}
