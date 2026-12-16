// No runtime imports: the shared eyebrow style takes its letter spacing from here without the text case vocabulary.

export const PHI_LETTER_SPACING_STEPS = {
  normal: "normal",
  wide: "0.04em",
  wider: "0.08em",
} as const;
export type PhiLetterSpacingStep = keyof typeof PHI_LETTER_SPACING_STEPS;
