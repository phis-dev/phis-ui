import type { CSSProperties } from "react";

import {
  PHI_LETTER_SPACING_STEPS,
  type PhiLetterSpacingStep,
  type PhiTextTransform,
} from "../../../../../components/widgets/config/text-case-vocabulary";
import type { PhiTextTone } from "../../../../../components/widgets/config/text-tone";
import { resolvePhiTextToneColor } from "../../../../../components/widgets/shared/text-tone-color";

const PHI_SIMPLE_TEXT_LINE_HEIGHT = 1.6;
export const PHI_SIMPLE_TEXT_GAP = 8;

/**
 * What the Simple Text's two drawings -- the Client (live page) and the Editor (the canvas's edit field)
 * -- both set on the text: the wrapper, and the type of the words. One resolver, so they cannot drift.
 */
export function resolvePhiSimpleTextStyle(input: {
  fontSize: string | number | undefined;
  fontFamily: string | undefined;
  /** The author's own colour; wins over the tone. */
  color: string | undefined;
  tone: PhiTextTone | undefined;
  textTransform: PhiTextTransform | undefined;
  letterSpacing: PhiLetterSpacingStep | undefined;
}) {
  const lineHeight = input.fontSize ? PHI_SIMPLE_TEXT_LINE_HEIGHT : "inherit";
  const wrapper: CSSProperties = {
    width: "fit-content",
    maxWidth: "100%",
    minWidth: 0,
    fontSize: input.fontSize ?? "inherit",
    lineHeight,
    color: input.color,
    fontFamily: input.fontFamily,
  };
  const text: CSSProperties = {
    fontSize: input.fontSize ?? "inherit",
    lineHeight,
    ...(input.fontFamily ? { fontFamily: input.fontFamily } : {}),
    ...(input.textTransform === "uppercase" ? { textTransform: "uppercase" as const } : {}),
    ...(input.letterSpacing ? { letterSpacing: PHI_LETTER_SPACING_STEPS[input.letterSpacing] } : {}),
  };
  return { wrapper, text, toneColor: input.color ? undefined : resolvePhiTextToneColor(input.tone) };
}
