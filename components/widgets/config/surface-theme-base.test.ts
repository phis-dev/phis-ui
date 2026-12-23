import { describe, expect, it } from "vitest";

import { readRenderableBlockConfig } from "./parser-primitives";

describe("a stored Surface", () => {
  it("may stand on the Theme's ground, and on no kind the normalizer does not know", () => {
    const read = (kind: string) => readRenderableBlockConfig({ surface: { background: { base: { kind } } } });
    expect(read("theme").surface?.background?.base).toEqual({ kind: "theme" });
    expect(() => read("chrome")).toThrow(/base/u);
  });
});
