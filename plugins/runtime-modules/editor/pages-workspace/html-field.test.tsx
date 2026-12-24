// @vitest-environment happy-dom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { resolvePhiHtmlWidgetEditorBridge } from "../../../../components/widgets/client/html-editor-bridge";
import type { PhiCmsInstanceId } from "../../../../types/cms-instance-id";
import { PhiEditorHtmlField } from "./html-field";

vi.mock("../../../../components/root/phi-config-provider", () => ({
  usePhiConfig: () => ({ fonts: {}, token: { fontSize: 13 } }),
}));
vi.mock("../../../../components/widgets/client/shared/phi-widget-tool-buttons", () => ({
  PhiHtmlWidgetToolbarTools: () => null,
}));

const BLOCK = "html-field-test" as PhiCmsInstanceId;

async function settle(run: () => void = () => {}) {
  await act(async () => {
    run();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function leave(editor: HTMLElement) {
  await settle(() => editor.focus());
  await settle(() => editor.blur());
}

afterEach(cleanup);

describe("the workspace's rich text", () => {
  /* Typed elsewhere: the editor writes this out differently than it is stored. */
  const stored = "<p>Hello <b>world</b></p>";

  it("reports nothing for a text that was only looked into", async () => {
    const onChange = vi.fn();
    const view = render(
      <PhiEditorHtmlField blockId={BLOCK} html={stored} fontFamily={null} fontSize={null} onChange={onChange} />,
    );
    await settle();
    const editor = view.container.querySelector<HTMLElement>(".phi-html-widget-editor__content")!;
    await leave(editor);
    await leave(editor);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("reports what was edited", async () => {
    const onChange = vi.fn();
    const view = render(
      <PhiEditorHtmlField blockId={BLOCK} html={stored} fontFamily={null} fontSize={null} onChange={onChange} />,
    );
    await settle();
    const editor = view.container.querySelector<HTMLElement>(".phi-html-widget-editor__content")!;
    await settle(() => editor.focus());
    await settle(() => resolvePhiHtmlWidgetEditorBridge(BLOCK)!.insertImage("/a.png", "a"));
    await settle(() => editor.blur());
    expect(onChange).toHaveBeenCalledWith(expect.stringContaining("/a.png"));
  });
});
