import type { PhiTextTone } from "../../../../../components/widgets/config/text-tone";
import { resolvePhiTextToneColor } from "../../../../../components/widgets/shared/text-tone-color";
import { PHI_FONT_SIZE, PHI_LINE_HEIGHT } from "../../../../../theme/antd-css-var-contract";

/**
 * What the Description's two drawings -- the Client (live page and canvas) and the Editor (the canvas's
 * edit surface) -- have in common: spacing, type sizes and the description's colour. Both read it, so a
 * look is changed once.
 */
export function resolvePhiDescriptionStyle(
  token: { paddingLG: number; paddingMD: number; paddingXS: number; colorTextSecondary: string },
  tone: PhiTextTone | undefined,
) {
  return {
    stackGap: token.paddingLG,
    asideGap: token.paddingMD,
    titleGap: token.paddingXS,
    titleFontSize: PHI_FONT_SIZE.heading2,
    titleLineHeight: PHI_LINE_HEIGHT.heading2,
    bodyFontSize: PHI_FONT_SIZE.base,
    bodyLineHeight: PHI_LINE_HEIGHT.base,
    descriptionColor: resolvePhiTextToneColor(tone) ?? token.colorTextSecondary,
  };
}
