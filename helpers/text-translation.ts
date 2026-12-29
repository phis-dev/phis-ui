import { PhiCmsFlags } from "../constants/phi-cms";
import { hasPhiFlag } from "./flags";

/**
 * How the words of a node that translates its own text (`translatesOwnText`) reach the reader: `true`
 * translated, by the provider where the store has nothing yet; `"stored"` only in translations the store
 * holds, all of it as written where one is missing; `false` as written.
 */
export type PhiTextTranslation = boolean | "stored";

/** What a node's flags say; `NoTranslate` wins where both are set. */
export function readPhiTextTranslation(flags: number | null | undefined): PhiTextTranslation {
  if (hasPhiFlag(flags, PhiCmsFlags.NoTranslate)) return false;
  return hasPhiFlag(flags, PhiCmsFlags.StoredTranslationsOnly) ? "stored" : true;
}

/** The flags with the answer written into them and every other bit kept. */
export function withPhiTextTranslation(flags: number | null | undefined, translation: PhiTextTranslation): number {
  const rest = (flags ?? 0) & ~(PhiCmsFlags.NoTranslate | PhiCmsFlags.StoredTranslationsOnly);
  if (translation === true) return rest;
  return rest | (translation === "stored" ? PhiCmsFlags.StoredTranslationsOnly : PhiCmsFlags.NoTranslate);
}
