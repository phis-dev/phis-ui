// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../runtime/runtime-signal-identity", () => ({ usePhiSignalEmitter: () => () => undefined }));
vi.mock("../../root/phi-config-provider", () => ({
  usePhiConfig: () => ({ token: { lineHeight: 1.5, fontSize: 16, marginSM: 12, margin: 16 } }),
}));

import { PhiMarkdownWidgetClient, type PhiMarkdownBlock } from "./markdown-body-client";

/*
 * A code block's copy button writes the block's own text -- the tokens' texts, joined -- and nothing is
 * added. Without `codeCopy` the block is the `pre` alone.
 */

const code: PhiMarkdownBlock = {
  kind: "code",
  language: "bash",
  tokens: [
    { kind: "plain", text: "pnpm " },
    { kind: "string", text: "\"add\"" },
    { kind: "plain", text: " phis\n  --flag" },
  ],
};
const labels = { copyCode: "Copy code", copied: "Copied" };

afterEach(cleanup);

describe("the copy button on a code block", () => {
  it("copies the block's exact text and says it was copied", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });

    const { getByRole, container } = render(<PhiMarkdownWidgetClient labels={labels} config={{ blocks: [code], codeCopy: true }} />);
    expect(container.querySelector("pre")?.textContent).toBe("pnpm \"add\" phis\n  --flag");
    const button = getByRole("button", { name: "Copy code" });
    await act(async () => {
      fireEvent.click(button);
    });

    expect(writeText).toHaveBeenCalledExactlyOnceWith("pnpm \"add\" phis\n  --flag");
    expect(getByRole("button", { name: "Copied" })).toBeTruthy();
  });

  it("draws no button, and only the pre, without codeCopy", () => {
    const off = render(<PhiMarkdownWidgetClient labels={labels} config={{ blocks: [code], codeCopy: false }} />);
    expect(off.container.querySelector("button")).toBeNull();
    expect(off.container.querySelector("pre")?.parentElement?.className).toBe("phi-markdown-text");
    off.unmount();

    const absent = render(<PhiMarkdownWidgetClient labels={labels} config={{ blocks: [code] }} />);
    expect(absent.container.querySelector("button")).toBeNull();
  });
});
