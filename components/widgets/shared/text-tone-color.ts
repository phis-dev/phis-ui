import { PHI_COLOR } from "../../../theme/antd-css-var-contract";
import type { PhiTextTone } from "../config/text-tone";

/**
 * The colour a tone stands for, for a surface that sets a colour itself (an edit field) rather than
 * leaving it to a Typography's `type`. Absent is the default tone, which has no colour of its own.
 */
export function resolvePhiTextToneColor(tone: PhiTextTone | undefined): string | undefined {
  switch (tone) {
    case "secondary":
      return PHI_COLOR.textSecondary;
    case "success":
      return PHI_COLOR.success;
    case "warning":
      return PHI_COLOR.warning;
    case "danger":
      return PHI_COLOR.error;
    default:
      return undefined;
  }
}
