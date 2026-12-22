// @vitest-environment happy-dom
import { act, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({ openKeys: [] as string[], change: ((keys: string[]) => void keys) as (keys: string[]) => void }));

vi.mock("next/dynamic", () => ({
  default: () => ({ openKeys, onOpenKeysChange }: { openKeys?: string[]; onOpenKeysChange?: (keys: string[]) => void }) => {
    if (openKeys && onOpenKeysChange) {
      harness.openKeys = openKeys;
      harness.change = onOpenKeysChange;
    }
    return null;
  },
}));
vi.mock("../../runtime/runtime-signal-identity", () => ({ usePhiSignalEmitter: () => () => undefined }));
vi.mock("../../root/phi-config-provider", () => ({
  usePhiConfig: () => ({ token: { lineHeight: 1.5, fontSize: 16, marginSM: 12, margin: 16 } }),
}));

import { PhiMarkdownWidgetClient, type PhiMarkdownBlock } from "./markdown-body-client";

const blocks: PhiMarkdownBlock[] = [{ kind: "heading", id: "question", level: 2, inlines: [{ kind: "text", text: "Q" }] }];
const config = { blocks, foldSections: "independent" as const };

describe("folded Markdown", () => {
  it("stays closed across renders after the reader closed the section the address names", () => {
    window.location.hash = "#question";
    const view = render(<PhiMarkdownWidgetClient labels={{}} config={config} />);
    expect(harness.openKeys).toEqual(["question"]);

    act(() => harness.change([]));
    view.rerender(<PhiMarkdownWidgetClient labels={{}} config={config} />);

    expect(harness.openKeys).toEqual([]);
  });
});
