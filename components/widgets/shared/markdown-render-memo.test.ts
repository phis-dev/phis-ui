import { describe, expect, it, vi } from "vitest";

/* `React.cache` memoizes inside a server render only; this stands in for one render. */
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  cache: (load: () => unknown) => {
    let answer: unknown;
    return () => answer ??= load();
  },
}));
vi.mock("server-only", () => ({}));
const translate = vi.hoisted(() => vi.fn(async (items: string[]) => items));
vi.mock("../../../server-helpers/translate", () => ({ trBulk: translate, trBulkForLocale: translate }));

import { resolveMarkdownRenderData } from "./markdown-render";

describe("resolveMarkdownRenderData within one request", () => {
  it("parses and translates a text once for the Widget and its table of contents", async () => {
    const config = () => ({ widgetId: 1, sourceMode: "inline" as const, markdown: "# One\n\nWords." });

    const [drawn, contents] = await Promise.all([
      resolveMarkdownRenderData(config()),
      resolveMarkdownRenderData(config()),
    ]);
    const calls = translate.mock.calls.length;

    expect(calls).toBeGreaterThan(0);
    expect(contents).toEqual(drawn);
    await resolveMarkdownRenderData(config());
    expect(translate.mock.calls.length).toBe(calls);

    await resolveMarkdownRenderData({ ...config(), widgetId: 2 });
    expect(translate.mock.calls.length).toBeGreaterThan(calls);
  });
});
