import { describe, expect, it } from "vitest";

import {
  estimatePhiTextWidthCh,
  formatPhiSelectContentWidth,
  measurePhiSelectContent,
  widenPhiSelectContent,
} from "./phi-select-content-width";

/*
 * A Select fitted to its options (`fitOptions`): as wide as its widest option and its placeholder,
 * estimated from the texts so the server and the browser draw the same box (owner, 2026-12-09).
 */
describe("the width of a text in ch", () => {
  it("counts narrow letters half, capitals and wide letters more, full-width scripts double", () => {
    expect(estimatePhiTextWidthCh("abc")).toBe(3);
    expect(estimatePhiTextWidthCh("ill")).toBe(1.5);
    expect(estimatePhiTextWidthCh("ABC")).toBe(4);
    expect(estimatePhiTextWidthCh("MW")).toBe(3);
    expect(estimatePhiTextWidthCh("日本")).toBe(4);
  });

  it("rounds up to half a ch", () => {
    expect(estimatePhiTextWidthCh("A")).toBe(1.5);
    expect(estimatePhiTextWidthCh("")).toBe(0);
  });
});

describe("what a Select shows", () => {
  it("is its widest option, and its placeholder where that is wider", () => {
    expect(measurePhiSelectContent([{ label: "Draft" }, { label: "Published" }])).toEqual([{ leadPx: 0, ch: 8.5 }]);
    expect(measurePhiSelectContent([{ label: "Yes" }, { label: "No" }], { placeholder: "Every state" }))
      .toEqual([{ leadPx: 0, ch: 9.5 }]);
  });

  it("keeps an option with an icon or a swatch apart, by the room it takes before its label", () => {
    expect(measurePhiSelectContent([
      { label: "Plain text" },
      { label: "Star", icon: "star" },
      { label: "Ground", preview: { kind: "background", backgroundColor: "#fff" } },
    ])).toEqual([{ leadPx: 0, ch: 8 }, { leadPx: 22, ch: 3.5 }, { leadPx: 32, ch: 6 }]);
  });

});

describe("the width a Select keeps", () => {
  it("grows with options that arrive later and keeps itself where nothing grew", () => {
    const first = measurePhiSelectContent([{ label: "Alpine" }]);
    const grown = widenPhiSelectContent(first, measurePhiSelectContent([{ label: "Mediterranean" }]));
    expect(grown).toEqual([{ leadPx: 0, ch: 11.5 }]);
    expect(widenPhiSelectContent(grown, measurePhiSelectContent([{ label: "Me" }]))).toBe(grown);
    expect(widenPhiSelectContent(grown, [])).toBe(grown);
  });
});

describe("the CSS width", () => {
  it("is the text in ch, the box's padding and border in px and its arrow in em", () => {
    expect(formatPhiSelectContentWidth([{ leadPx: 0, ch: 9.5 }])).toBe("max(calc(9.5ch + 26px + 1.25em), 144px)");
    expect(formatPhiSelectContentWidth([{ leadPx: 0, ch: 9.5 }], "small")).toBe("max(calc(9.5ch + 18px + 1.25em), 144px)");
  });

  it("takes the widest of several lead-ins with max()", () => {
    expect(formatPhiSelectContentWidth([{ leadPx: 0, ch: 9.5 }, { leadPx: 22, ch: 7 }]))
      .toBe("max(calc(max(9.5ch, 7ch + 22px) + 26px + 1.25em), 144px)");
  });

  it("stops a single select at 233, a multi select's floor does not", () => {
    expect(formatPhiSelectContentWidth([{ leadPx: 0, ch: 80 }], undefined, { capped: true }))
      .toBe("min(max(calc(80ch + 26px + 1.25em), 144px), 233px)");
    expect(formatPhiSelectContentWidth([{ leadPx: 0, ch: 80 }])).toBe("max(calc(80ch + 26px + 1.25em), 144px)");
  });

  it("keeps a box waiting for its options a box", () => {
    expect(formatPhiSelectContentWidth([])).toBe("max(calc(6ch + 26px + 1.25em), 144px)");
    expect(formatPhiSelectContentWidth([{ leadPx: 0, ch: 2 }])).toBe("max(calc(6ch + 26px + 1.25em), 144px)");
  });
});
