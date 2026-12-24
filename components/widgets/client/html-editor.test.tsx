// @vitest-environment happy-dom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PhiCmsInstanceId } from "../../../types/cms-instance-id";
import { PhiHtmlWidgetEditor } from "./html-editor";
import { resolvePhiHtmlWidgetEditorBridge } from "./html-editor-bridge";

vi.mock("../../root/phi-config-provider", () => ({
  usePhiConfig: () => ({ fonts: {}, token: { fontSize: 13 } }),
}));

const BLOCK = "html-editor-test" as PhiCmsInstanceId;

async function settle(run: () => void = () => {}) {
  await act(async () => {
    run();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function open(html: string) {
  const onChange = vi.fn();
  const view = render(<PhiHtmlWidgetEditor blockId={BLOCK} html={html} onChange={onChange} />);
  await settle();
  const editor = view.container.querySelector<HTMLElement>(".phi-html-widget-editor__content")!;
  const blocks = () => [...editor.children].map((block) => `${block.tagName.toLowerCase()}:${block.textContent}`);
  return { editor, blocks, onChange };
}

afterEach(cleanup);

describe("stored markup in the HTML editor", () => {
  it.each([
    ["plain words", "Plain words only", ["p:Plain words only"]],
    ["an inline start", "Hello <b>world</b>", ["p:Hello world"]],
    ["blocks and inline mixed", "Lead <em>in</em>\n<p>Middle</p>\n<h2>Head</h2> tail <a href=\"https://a.test\">link</a>",
      ["p:Lead in", "p:Middle", "h2:Head", "p:tail link"]],
    ["valid markup", "<p>One</p>\n<p>Two</p>", ["p:One", "p:Two"]],
  ])("draws %s in blocks and rewrites nothing by looking", async (_name, html, expected) => {
    const { editor, blocks, onChange } = await open(html);
    expect(blocks().map((block) => block.trim())).toEqual(expected);
    await settle(() => editor.focus());
    await settle(() => editor.blur());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("writes the block form once something was changed", async () => {
    const { editor, onChange } = await open("Plain words only");
    await settle(() => editor.focus());
    await settle(() => resolvePhiHtmlWidgetEditorBridge(BLOCK)!.insertImage("/a.png", "a"));
    await settle(() => editor.blur());
    expect(onChange).toHaveBeenCalledWith(expect.stringMatching(/^<p[ >].*Plain words only.*\/a\.png/s));
  });

  it("reports nothing for a change taken back before the editor is left", async () => {
    const { editor, onChange } = await open("Plain words only");
    await settle(() => editor.focus());
    await settle(() => resolvePhiHtmlWidgetEditorBridge(BLOCK)!.insertImage("/a.png", "a"));
    await settle(() => resolvePhiHtmlWidgetEditorBridge(BLOCK)!.undo());
    expect(editor.querySelector("img")).toBeNull();
    await settle(() => editor.blur());
    expect(onChange).not.toHaveBeenCalled();
  });
});
