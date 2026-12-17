import { describe, expect, it } from "vitest";

import { PHI_REVEAL_ONCE_DIALOG_DEFAULT_LABELS } from "./phi-reveal-once-dialog-labels";

/** A value shown once, copied and closed (TABLES.md, "A value shown once"). */
describe("the reveal-once Dialog's copy", () => {
  /* The clipboard write itself is phi-clipboard.test.ts's; the Dialog closes only where it answered true. */
  it("names its copy action", () => {
    expect(PHI_REVEAL_ONCE_DIALOG_DEFAULT_LABELS.copyAndClose).toBe("Copy and close");
  });
});
