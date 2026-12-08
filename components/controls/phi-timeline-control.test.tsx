import { readFile } from "node:fs/promises";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PhiTimelineControl } from "./phi-timeline-control";
import { PhiTimelineControlAdapter } from "./phi-timeline-control-adapter";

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
    // A size container takes no width from its content; it has to be given the room it measures.
    expect(css).toMatch(/\.phi-timeline--alternate\s*\{\s*container: phi-timeline \/ inline-size;[^}]*inline-size: 100%;/);
    expect(css).toMatch(/\.phi-timeline__single\s*\{\s*display: none;/);
    expect(css).toMatch(/@container phi-timeline \(width < 610px\)/);
  });
});

describe("PhiTimelineControlAdapter", () => {
  it("puts the title above the text where the entries stand on one side for want of room", () => {
    const html = renderToStaticMarkup(<PhiTimelineControlAdapter items={items} placement="start" titleAboveContent />);
    expect(html).toContain('class="phi-timeline__title">2020 · Idea</div>First.');
    // Ant Design would give a title a column of its own across the line, which is what had no room.
    expect(html).not.toContain("layout-alternate");
  });

  it("leaves the title in Ant Design's column otherwise", () => {
    const html = renderToStaticMarkup(<PhiTimelineControlAdapter items={items} placement="alternate" />);
    expect(html).not.toContain("phi-timeline__title");
    expect(html).toContain("layout-alternate");
  });
});
