import { readFile } from "node:fs/promises";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PhiTimelineControl } from "./phi-timeline-control";

const items = [
  { key: "a", time: "2020", title: "Idea", content: "First." },
  { key: "b", time: "2026", title: "Shape", content: "Then." },
];

describe("PhiTimelineControl", () => {
  it("draws a Timeline that takes turns both ways, so its room can pick one without a jump", () => {
    const html = renderToStaticMarkup(<PhiTimelineControl items={items} placement="alternate" />);
    expect(html).toContain("phi-timeline--alternate");
    expect(html.indexOf("phi-timeline__alternate")).toBeLessThan(html.indexOf("phi-timeline__single"));
  });

  it("draws any other Timeline once", () => {
    for (const placement of ["start", "end", undefined] as const) {
      const html = renderToStaticMarkup(<PhiTimelineControl items={items} placement={placement} />);
      expect(html).not.toContain("phi-timeline");
    }
  });

  it("shows the one-sided copy below 610px of room and the alternating one from there", async () => {
    const css = await readFile(new URL("../../styles/controls.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.phi-timeline--alternate\s*\{\s*container: phi-timeline \/ inline-size;/);
    expect(css).toMatch(/\.phi-timeline__single\s*\{\s*display: none;/);
    expect(css).toMatch(/@container phi-timeline \(width < 610px\)/);
  });
});
