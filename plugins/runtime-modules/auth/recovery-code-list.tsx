"use client";

import { PhiFlexControl } from "../../../components/controls/phi-flex-control";
import { PhiTypographyControl } from "../../../components/controls/phi-typography-control";

/**
 * Recovery codes as Core answers them, in position order, each with its number: "1." before the first. The
 * number is the code's position in its set, which the Security Page names a used code by ("Code 3"), so a
 * list printed or written down from here matches what the page says later. Copying takes the code alone.
 */
export function PhiAuthRecoveryCodeList({ codes }: { codes: readonly string[] }) {
  return (
    <PhiFlexControl vertical gap="small">
      {codes.map((code, index) => (
        <PhiFlexControl key={code} gap="small" align="baseline">
          <PhiTypographyControl type="secondary">{`${index + 1}.`}</PhiTypographyControl>
          <PhiTypographyControl copyable={{ text: code }} code>{code}</PhiTypographyControl>
        </PhiFlexControl>
      ))}
    </PhiFlexControl>
  );
}
