"use client";

import dynamic from "next/dynamic";
import { Suspense, type ReactNode, type Ref } from "react";

import type { PhiControlSize, PhiControlVariant } from "../../types/control";
import { PhiLabeledControl, usePhiControlLabel } from "./phi-labeled-control";
import { usePhiConfig } from "../root/phi-config-provider";

/*
 * The cells: Ant Design's `Input.OTP`, from the file every text field loads the Input stack from
 * (`phi-text-control-adapter.tsx`), so a code Form beside a text field loads it once.
 */
const PhiOtpControlAdapter = dynamic(() =>
  import("./phi-text-control-adapter").then((module) => module.PhiOtpControlAdapter));

/**
 * A code of known length, entered one character per cell.
 *
 * Its own Control rather than a presentation of the text Control: a code is not free text that happens
 * to be short. It has a length before anything is typed, it is complete or it is not, and a mistyped
 * character shows in the cell where it happened -- the shape people recognise from every authenticator
 * prompt, and one Ant Design ships as a component of its own.
 */

export type PhiOtpControlCharacters = "digits" | "alphanumeric";

/**
 * What a surface may ask of the cells from outside: to take focus or give it up.
 *
 * A handle of its own rather than Ant Design's ref type, so that asking for focus does not put the
 * adapter's component interface into this package's API.
 */
export type PhiOtpControlHandle = {
  focus: () => void;
  blur: () => void;
};

export type PhiOtpControlProps = {
  value?: string | null;
  label?: ReactNode;
  description?: ReactNode;
  ariaLabel?: string;
  /** How many cells; six, the length authenticator apps use, unless stated. */
  length?: number;
  /**
   * What a cell accepts. `digits` also asks a phone for its digit keypad and drops anything else as it
   * is typed or pasted, which is what a code sent by an authenticator or a text message consists of.
   */
  characters?: PhiOtpControlCharacters;
  /** Hides what was typed, for a code that should not stay readable over somebody's shoulder. */
  mask?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  autoFocus?: boolean;
  size?: PhiControlSize;
  variant?: PhiControlVariant;
  /** Every edit, with what the cells hold so far -- a code that is still being typed is a value too. */
  onChange?: (value: string) => void;
  /** Once every cell holds a character, with the complete code. */
  onComplete?: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  handleRef?: Ref<PhiOtpControlHandle>;
};


export function PhiOtpControl({ label, description, ...cells }: PhiOtpControlProps) {
  const { labelId, labelledBy } = usePhiControlLabel(label, cells.ariaLabel);
  const { token } = usePhiConfig();
  const height = cells.size === "small"
    ? token.controlHeightSM
    : cells.size === "large" ? token.controlHeightLG : token.controlHeight;
  // Until the primitive has loaded -- cells mounted in the browser -- their row is held at the height it will take.
  return (
    <PhiLabeledControl label={label} labelId={labelId} description={description}>
      <Suspense fallback={<div style={{ minHeight: height }} />}>
        <PhiOtpControlAdapter {...cells} labelledBy={labelledBy} />
      </Suspense>
    </PhiLabeledControl>
  );
}
