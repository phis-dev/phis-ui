"use client";

import { createContext, useEffect, useRef, useState } from "react";

import { usePhiHydrated } from "../../state/use-phi-hydrated";
import { PHI_SPACE } from "../../../theme/antd-css-var-contract";
import { PhiButtonControl } from "../../controls/phi-button-control";
import { writePhiClipboardText } from "../../controls/phi-clipboard";
import { PhiIcon } from "../../shell/phi-icon";
import type { PhiMarkdownWidgetLabels } from "../label-types/markdown";

/**
 * The words of the copy button on a code block, provided where the Markdown Widget draws its text.
 * Absent -- the Widget's `codeCopy` is off, or the text is drawn where no Widget set it -- a code block
 * is drawn as it always was, without a button.
 */
export const PhiMarkdownCodeCopyContext = createContext<PhiMarkdownWidgetLabels | null>(null);

/** How long the button says "Copied" before it offers copying again. */
const PHI_MARKDOWN_CODE_COPIED_MS = 2000;

/*
 * Mounted on the client only: before hydration a button could do nothing, and the page's HTML for a
 * crawler is the code block alone.
 */
export function PhiMarkdownCodeCopyButton({ text, labels }: { text: string; labels: PhiMarkdownWidgetLabels }) {
  const hydrated = usePhiHydrated();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  if (!hydrated) return null;

  const copy = async () => {
    if (!(await writePhiClipboardText(text))) return;
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), PHI_MARKDOWN_CODE_COPIED_MS);
  };

  const label = copied ? labels.copied : labels.copyCode;
  return (
    <PhiButtonControl
      ariaLabel={label}
      tooltip={label}
      type="text"
      size="small"
      icon={<PhiIcon name={copied ? "check" : "copy"} size="inherit" />}
      style={{ position: "absolute", insetBlockStart: PHI_SPACE.xs, insetInlineEnd: PHI_SPACE.xs }}
      onClick={() => void copy()}
    />
  );
}
