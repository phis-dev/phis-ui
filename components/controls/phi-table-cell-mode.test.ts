import { describe, expect, it } from "vitest";

import { resolvePhiTableCellMode } from "./phi-table-cell-mode";

const mode = (editor: { type: string; control?: string }, disabled: boolean) =>
  resolvePhiTableCellMode({ editor: editor as never, disabled });

describe("resolvePhiTableCellMode", () => {
  it("shows the value for a disabled text editor", () => {
    expect(mode({ type: "string" }, true)).toBe("text");
    expect(mode({ type: "string", control: "textarea" }, true)).toBe("text");
  });
  it("shows the value for a disabled number editor", () => expect(mode({ type: "number" }, true)).toBe("text"));
  it("keeps a disabled control for non text-like editors", () => {
    expect(mode({ type: "boolean" }, true)).toBe("editor");
    expect(mode({ type: "string", control: "select" }, true)).toBe("editor");
    expect(mode({ type: "enum" }, true)).toBe("editor");
    expect(mode({ type: "enum[]" }, true)).toBe("editor");
    expect(mode({ type: "date" }, true)).toBe("editor");
  });
  it("keeps the editor when enabled", () => {
    expect(mode({ type: "string" }, false)).toBe("editor");
    expect(mode({ type: "number" }, false)).toBe("editor");
  });
});
