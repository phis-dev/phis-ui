// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../root/phi-config-provider", () => ({
  usePhiConfig: () => ({ mode: "light", token: { colorPrimaryBg: "#fff" } }),
}));
vi.mock("../runtime/authoring-region-overrides", () => ({
  usePhiAuthoringRegionOverrides: () => ({ preview: false }),
}));

import type { PhiCmsPageBandFrame } from "../../types/cms-presets";
import { PhiStructureRegionLayout } from "./phi-structure-region-layout";

afterEach(cleanup);

const frame = {
  surface: { background: { base: { kind: "color", color: "#ffffff" } }, shadow: "soft" },
  inset: { top: "sm", inline: "base" },
  minHeight: 48,
} as unknown as PhiCmsPageBandFrame;

/*
 * The Shells canvas draws the frames the Shell states for the Page bands as empty cards in its page
 * placeholder (SHELL.md "The Shell's frame for a Page band").
 */
describe("the structure region layout's Page band frames", () => {
  it("draws an empty card at the top for header_bottom and at the bottom for footer_top", () => {
    const { container } = render(<PhiStructureRegionLayout pageBandFrames={{ headerBottom: frame, footerTop: frame }} />);
    const cards = [...container.querySelectorAll("[data-phi-page-band-frame-preview]")] as HTMLElement[];

    expect(cards.map((card) => card.getAttribute("data-phi-page-band-frame-preview"))).toEqual(["header_bottom", "footer_top"]);
    expect(cards[0]!.style.padding).toMatch(/^var\(--phi-padding-sm\) var\(--phi-padding\) 0(px)?$/);
    const card = cards[0]!.firstElementChild as HTMLElement;
    expect(card.style.minHeight).toBe("48px");
    expect(card.style.borderTopLeftRadius).toBe("var(--phi-surface-radius, 0)");
  });

  it("draws nothing where the Shell states no frame", () => {
    const { container } = render(<PhiStructureRegionLayout pageBandFrames={{ headerBottom: null }} />);
    expect(container.querySelector("[data-phi-page-band-frame-preview]")).toBeNull();
    const plain = render(<PhiStructureRegionLayout />);
    expect(plain.container.querySelector("[data-phi-page-band-frame-preview]")).toBeNull();
  });
});
