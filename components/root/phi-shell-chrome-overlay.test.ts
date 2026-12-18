import { describe, expect, it } from "vitest";

import {
  phiRegionUsesShellChromeOverlay,
  resolvePhiShellChromeOverlayStyle,
  resolvePhiShellChromeOverlayVariables,
  resolvePhiShellChromePaneShadow,
  resolvePhiShellChromePaneShadows,
  resolvePhiShellChromePaneStickyTop,
  resolvePhiShellHeaderBottomPaneStickyTop,
  resolvePhiShellHeaderMainStack,
  resolvePhiShellHeaderPaneStickyTop,
  resolvePhiShellHeaderSinglePane,
} from "./phi-shell-chrome-overlay";

/**
 * The overlay travels as custom properties because the Regions that paint it are rendered far below the
 * Theme provider. Both modes are published at once and the switch stays in CSS, so a mode with nothing
 * configured has to publish nothing rather than an empty value that would win over the Region's ground.
 */
describe("shell chrome overlay variables", () => {
  it("publishes nothing when no overlay is configured", () => {
    expect(resolvePhiShellChromeOverlayVariables(null)).toEqual({});
    expect(resolvePhiShellChromeOverlayVariables({ background: { light: { base: { kind: "color", color: "#fff" } } } })).toEqual({});
  });

  it("publishes only the mode that is configured", () => {
    const variables = resolvePhiShellChromeOverlayVariables({
      chrome: { light: { base: { kind: "color" as const, color: "#ffffff80" } } },
    });
    expect(variables["--phi-shell-chrome-color-light"]).toBe("#ffffff80");
    expect(variables["--phi-shell-chrome-color-dark"]).toBeUndefined();
  });

  it("publishes both modes independently", () => {
    const variables = resolvePhiShellChromeOverlayVariables({
      chrome: {
        light: { base: { kind: "color" as const, color: "#ffffff80" } },
        dark: { base: { kind: "color" as const, color: "#00000080" } },
      },
    });
    expect(variables["--phi-shell-chrome-color-light"]).toBe("#ffffff80");
    expect(variables["--phi-shell-chrome-color-dark"]).toBe("#00000080");
  });

  it("publishes the picture a gradient and a Pattern paint", () => {
    const variables = resolvePhiShellChromeOverlayVariables({
      chrome: {
        light: {
          base: {
            kind: "gradient" as const,
            direction: "to bottom" as const,
            stops: [
              { color: "#ffffff", percent: 0 },
              { color: "#e0e0ff", percent: 100 },
            ],
          },
          overlay: { kind: "noise" as const, grain: "fine" as const, opacity: 0.2 },
        },
      },
    });
    expect(variables["--phi-shell-chrome-image-light"]).toContain(
      "linear-gradient(to bottom, #ffffff 0%, #e0e0ff 100%)",
    );
    expect(variables["--phi-shell-chrome-size-light"]).toBeTruthy();
    expect(variables["--phi-shell-chrome-repeat-light"]).toBeTruthy();
  });
});

/**
 * The overlay is the Chrome's own ground, handed to the Regions as custom properties, with no layer of
 * its own for `blur` to soften. Only the two glass strengths act on what is behind the Region; `blur` is
 * resolved away without rewriting what is stored.
 */
describe("shell chrome overlay filters", () => {
  it("frosts what is behind the Chrome under glass", () => {
    const style = resolvePhiShellChromeOverlayStyle({ chrome: { light: { base: { kind: "none" as const }, filter: "glass" as const } } }, "light");
    expect(style?.backdropFilter).toBeTruthy();
    expect(String(style?.backgroundColor)).toContain("color-mix");
  });

  it("frosts strongest under haze, the strongest of the three panes", () => {
    const style = resolvePhiShellChromeOverlayStyle(
      { chrome: { light: { base: { kind: "color" as const, color: "#123456" }, filter: "haze" as const } } },
      "light",
    );
    expect(String(style?.backdropFilter)).toContain("blur(48px)");
    expect(String(style?.backgroundColor)).toContain("48%");
  });

  it("resolves a Filter it does not offer away", () => {
    for (const filter of ["blur"] as const) {
      const style = resolvePhiShellChromeOverlayStyle(
        { chrome: { light: { base: { kind: "color" as const, color: "#123456" }, filter } } },
        "light",
      );
      expect(style?.filter).toBeUndefined();
      expect(style?.boxShadow).toBeUndefined();
      expect(style?.backgroundColor).toBe("#123456");
    }
  });

  it("has no style at all for an unconfigured mode", () => {
    expect(
      resolvePhiShellChromeOverlayStyle({ chrome: { light: { base: { kind: "none" as const } } } }, "dark"),
    ).toBeNull();
  });
});

/**
 * The frame paints a picture like any other ground. Anchored to the viewport, the Header, Siders and
 * Footer show their own window onto one painting, so what they draw together is a passepartout around
 * the Page rather than four separate pictures meeting at the corners.
 */
describe("shell chrome overlay base", () => {
  it("paints a picture, as one viewport-sized painting the frame shows windows onto", () => {
    const style = resolvePhiShellChromeOverlayStyle(
      {
        chrome: {
          light: {
            base: {
              kind: "image" as const,
              sourceKind: "url" as const,
              sourceUrl: "https://example.test/frame.jpg",
            },
          },
        },
      },
      "light",
    );
    expect(String(style?.backgroundImage)).toContain("https://example.test/frame.jpg");
  });

  /*
   * Glass is a pane: it frosts what shows THROUGH a surface, and it does that by thinning the Base to
   * let the backdrop read. A picture is opaque material with nothing to thin, so the frost would land
   * behind paint that hides it. The shared resolver answers this for every surface, not just here.
   */
  it("drops a glass that the picture underneath it leaves nothing to frost", () => {
    const style = resolvePhiShellChromeOverlayStyle(
      {
        chrome: {
          light: {
            base: {
              kind: "image" as const,
              sourceKind: "url" as const,
              sourceUrl: "https://example.test/frame.jpg",
            },
            filter: "glass" as const,
          },
        },
      },
      "light",
    );
    expect(style?.backdropFilter).toBeUndefined();
    expect(String(style?.backgroundImage)).toContain("https://example.test/frame.jpg");
  });

  it("keeps a gradient and its Pattern, which are treatments rather than pictures", () => {
    const variables = resolvePhiShellChromeOverlayVariables({
      chrome: {
        light: {
          base: {
            kind: "gradient" as const,
            direction: "135deg" as const,
            stops: [
              { color: "rgba(0,0,0,0.4)", percent: 0 },
              { color: "rgba(0,0,0,0)", percent: 100 },
            ],
          },
        },
      },
    });
    expect(variables["--phi-shell-chrome-image-light"]).toContain("linear-gradient(135deg");
  });
});

/**
 * A Region that authored its own chrome paints over the Theme. Every carrier counts: reading only the
 * structured config let the Builder's Sider take the Site's overlay on top of the container ground it
 * paints on purpose, while its Headers stayed out because they carry an Effect.
 */
describe("shell chrome overlay participation", () => {
  const chromeRegion = { regionKey: "sider_left", grounds: [] as readonly (string | null)[] };

  it("takes an unauthored Chrome Region", () => {
    expect(phiRegionUsesShellChromeOverlay({ ...chromeRegion, grounds: [null, undefined] })).toBe(true);
  });

  it("leaves Content, Hero and Drawers out", () => {
    for (const regionKey of ["content", "hero", "drawer_left", "drawer_right"]) {
      expect(phiRegionUsesShellChromeOverlay({ regionKey, grounds: [] })).toBe(false);
    }
  });

  it("stays out of a Region that authored a ground as a plain colour", () => {
    expect(
      phiRegionUsesShellChromeOverlay({ ...chromeRegion, grounds: ["var(--phi-color-bg-container)"] }),
    ).toBe(false);
  });

  it("stays out of a Region that authored a structured Background", () => {
    expect(
      phiRegionUsesShellChromeOverlay({
        ...chromeRegion,
        backgroundConfig: { base: { kind: "color", color: "#123456" } },
        grounds: [null],
      }),
    ).toBe(false);
  });

  it("stays out of a Region that authored an Effect", () => {
    expect(
      phiRegionUsesShellChromeOverlay({ regionKey: "header_main", pane: "glass", grounds: [null] }),
    ).toBe(false);
  });
});

describe("resolvePhiShellChromePaneStickyTop", () => {
  it("sticks at zero when every band sticks there", () => {
    expect(resolvePhiShellChromePaneStickyTop([
      { sticky: true, offsetTop: 0, height: "55px" },
      { sticky: true, offsetTop: 0, height: "55px" },
    ])).toBe("0px");
  });

  /*
   * The Builder's own Header: a 55px band that does not stick, above bands that do. The pane travels
   * the height of what scrolls away and stands still after that, as one element rather than two.
   */
  it("travels the height of the bands above the first sticky one", () => {
    expect(resolvePhiShellChromePaneStickyTop([
      { sticky: false, offsetTop: 0, height: "55px" },
      { sticky: true, offsetTop: 0, height: "55px" },
      { sticky: true, offsetTop: 55, height: "55px" },
    ])).toBe("-55px");
  });

  it("counts an absent band as no travel at all", () => {
    expect(resolvePhiShellChromePaneStickyTop([
      null,
      { sticky: true, offsetTop: 0, height: "55px" },
    ])).toBe("0px");
  });

  it("adds the first sticky band's own offset", () => {
    expect(resolvePhiShellChromePaneStickyTop([
      { sticky: false, height: 40 },
      { sticky: true, offsetTop: 10, height: "55px" },
    ])).toBe("-30px");
  });

  it("does not stick when no band does", () => {
    expect(resolvePhiShellChromePaneStickyTop([
      { sticky: false, height: "55px" },
      { height: "55px" },
    ])).toBeNull();
  });

  /*
   * An `auto` height above the first sticky band leaves the travel unknown. Not sticking is wrong only
   * while scrolling; sticking at a guessed offset is wrong at rest too.
   */
  it("does not stick when a band above the first sticky one has no pixel height", () => {
    expect(resolvePhiShellChromePaneStickyTop([
      { sticky: false, height: "auto" },
      { sticky: true, offsetTop: 0, height: "55px" },
    ])).toBeNull();
  });
});

describe("resolvePhiShellHeaderPaneStickyTop", () => {
  const headerMain = { sticky: true, offsetTop: 0, height: "55px" };
  const room = { extent: 34, stack: 34 };

  it("is the plain answer while `header_top` stands everywhere", () => {
    expect(resolvePhiShellHeaderPaneStickyTop(
      { sticky: false, offsetTop: 0, height: "34px" },
      headerMain,
      { scoped: false, reveal: "always" },
      room,
    )).toBe("-34px");
  });

  it("leaves a `hover` band out, because it holds no room", () => {
    expect(resolvePhiShellHeaderPaneStickyTop(
      { sticky: true, offsetTop: 0, height: "34px" },
      headerMain,
      { scoped: false, reveal: "hover" },
      room,
    )).toBe("0px");
  });

  it("rises by the part of a `scroll-up` band that has left", () => {
    expect(resolvePhiShellHeaderPaneStickyTop(
      { sticky: false, offsetTop: 0, height: "34px" },
      headerMain,
      { scoped: false, reveal: "scroll-up" },
      room,
    )).toBe("calc(0px - var(--phi-shell-header-top-extent, 34px) + var(--phi-shell-header-top-stack, 34px))");
  });

  it("travels the published extent of a scoped band that scrolls away", () => {
    expect(resolvePhiShellHeaderPaneStickyTop(
      { sticky: false, offsetTop: 0, height: "34px" },
      headerMain,
      { scoped: true, reveal: "always" },
      { extent: 0, stack: 0 },
    )).toBe("calc(0px - var(--phi-shell-header-top-extent, 0px))");
  });
});

describe("resolvePhiShellChromePaneShadows", () => {
  it("points each family's preset at the edge that family owns", () => {
    const shadows = resolvePhiShellChromePaneShadows({
      chrome: { shadow: { header: "soft", sider: "soft", footer: "soft" } },
    });
    expect(shadows.header).toBe("0px 2px 8px rgba(0, 0, 0, 0.08)");
    expect(shadows.footer).toBe("0px -2px 8px rgba(0, 0, 0, 0.08)");
    expect(shadows["sider-left"]).toBe("2px 0px 8px rgba(0, 0, 0, 0.08)");
    expect(shadows["sider-right"]).toBe("-2px 0px 8px rgba(0, 0, 0, 0.08)");
  });

  it("carries the second step of weight the shared contract offers", () => {
    expect(resolvePhiShellChromePaneShadow("strong", "header")).toBe("0px 4px 16px rgba(0, 0, 0, 0.16)");
  });

  /* An author who wrote a Shadow by hand has already said where it goes. */
  it("passes a custom value through untouched", () => {
    expect(resolvePhiShellChromePaneShadow({ kind: "custom", value: "0 0 40px #f00" }, "footer"))
      .toBe("0 0 40px #f00");
  });

  it("casts nothing for none, and nothing where the Theme says nothing", () => {
    expect(resolvePhiShellChromePaneShadow("none", "header")).toBeUndefined();
    expect(resolvePhiShellChromePaneShadow(null, "header")).toBeUndefined();
    const empty = resolvePhiShellChromePaneShadows(null);
    expect(empty.header).toBeUndefined();
    expect(empty["sider-right"]).toBeUndefined();
  });

  /* Both Siders are the same edge seen from two sides, so one entry drives both. */
  it("gives both Siders the one Sider entry", () => {
    const shadows = resolvePhiShellChromePaneShadows({ chrome: { shadow: { sider: "strong" } } });
    expect(shadows["sider-left"]).toBe("4px 0px 16px rgba(0, 0, 0, 0.16)");
    expect(shadows["sider-right"]).toBe("-4px 0px 16px rgba(0, 0, 0, 0.16)");
    expect(shadows.header).toBeUndefined();
  });

  it("publishes a shadow variable per family that has one", () => {
    const variables = resolvePhiShellChromeOverlayVariables({
      chrome: { shadow: { header: "soft" } },
    });
    expect(variables["--phi-shell-chrome-shadow-header"]).toBe("0px 2px 8px rgba(0, 0, 0, 0.08)");
    expect(variables["--phi-shell-chrome-shadow-footer"]).toBeUndefined();
  });
});

describe("the room header_main holds for header_bottom", () => {
  it("is its offset plus its height while it sticks", () => {
    expect(resolvePhiShellHeaderMainStack({ sticky: true, offsetTop: 8, height: "72px" })).toBe(80);
    expect(resolvePhiShellHeaderMainStack({ sticky: true, height: 55 })).toBe(55);
  });

  it("is nothing where the band is absent, does not stick, or states no pixel height", () => {
    expect(resolvePhiShellHeaderMainStack(null)).toBe(0);
    expect(resolvePhiShellHeaderMainStack({ sticky: false, offsetTop: 0, height: "72px" })).toBe(0);
    expect(resolvePhiShellHeaderMainStack({ sticky: true, offsetTop: 0, height: "5rem" })).toBe(0);
    expect(resolvePhiShellHeaderMainStack({ sticky: true, offsetTop: 0 })).toBe(0);
  });

  it("leaves the pane's own offset alone: it reads header_top and header_main, never header_bottom", () => {
    expect(resolvePhiShellChromePaneStickyTop([null, { sticky: true, offsetTop: 0, height: 72 }])).toBe("0px");
  });
});

describe("resolvePhiShellHeaderBottomPaneStickyTop", () => {
  const stack = "var(--phi-shell-header-top-stack, 0px) + var(--phi-shell-header-main-stack, 0px)";

  it("sticks at the band's own sticky top, its offsetTop added, under header_main in header mode", () => {
    const header = { sticky: true, offsetFrom: "header" } as const;
    expect(resolvePhiShellHeaderBottomPaneStickyTop(header)).toBe(`calc(0px + ${stack})`);
    expect(resolvePhiShellHeaderBottomPaneStickyTop({ ...header, offsetTop: "12px" })).toBe(`calc(12px + ${stack})`);
    expect(resolvePhiShellHeaderBottomPaneStickyTop({ ...header, offsetTop: 8 })).toBe(`calc(8px + ${stack})`);
  });

  it("counts from the window's top by default: no main stack, the band may slide over header_main", () => {
    const own = "var(--phi-shell-header-top-stack, 0px)";
    expect(resolvePhiShellHeaderBottomPaneStickyTop({ sticky: true })).toBe(`calc(0px + ${own})`);
    expect(resolvePhiShellHeaderBottomPaneStickyTop({ sticky: true, offsetFrom: "window", offsetTop: 8 })).toBe(`calc(8px + ${own})`);
  });

  it("stays in the flow where the band does not stick or the offset is not a pixel value", () => {
    expect(resolvePhiShellHeaderBottomPaneStickyTop(null)).toBeNull();
    expect(resolvePhiShellHeaderBottomPaneStickyTop({ sticky: false, offsetTop: 4 })).toBeNull();
    expect(resolvePhiShellHeaderBottomPaneStickyTop({ sticky: true, offsetTop: "2rem" })).toBeNull();
  });
});

describe("resolvePhiShellHeaderSinglePane", () => {
  const initial = { extent: 0, stack: 0 };
  type Band = { sticky?: boolean; offsetTop?: string | number; height?: string; offsetFrom?: "window" | "header" };
  const top: Band = { sticky: true, height: "30px" };
  const main: Band = { sticky: true, height: "44px" };
  const bottom: Band = { sticky: true, height: "50px", offsetFrom: "header" };
  const run = (t: Band | null, m: Band | null, b: Band | null, behaviour = null) =>
    resolvePhiShellHeaderSinglePane(t, m, b, behaviour, initial);

  it("no header_bottom: one pane, the top/main derivation", () => {
    expect(run(null, main, null)).toEqual({ single: true, stickyTop: "0px" });
    expect(run(null, { ...main, sticky: false }, null)).toEqual({ single: true, stickyTop: null });
  });

  it("nothing sticks: one pane in the flow", () => {
    expect(run(null, { ...main, sticky: false }, { ...bottom, sticky: false })).toEqual({ single: true, stickyTop: null });
  });

  it("header mode, main and bottom stick at offset 0: one pane at 0", () => {
    expect(run(null, main, bottom)).toEqual({ single: true, stickyTop: "0px" });
    expect(run(top, main, bottom)).toEqual({ single: true, stickyTop: "0px" });
  });

  it("main scrolls away, bottom sticks: one pane rising by main's height", () => {
    expect(run(null, { ...main, sticky: false }, bottom)).toEqual({ single: true, stickyTop: "-44px" });
    // `window` and `header` agree where there is no stack to count.
    expect(run(null, { ...main, sticky: false }, { ...bottom, offsetFrom: "window" })).toEqual({ single: true, stickyTop: "-44px" });
  });

  it("main sticks, bottom does not: two panes", () => {
    expect(run(null, main, { ...bottom, sticky: false }).single).toBe(false);
  });

  it("top sticks, main does not, bottom sticks: two panes", () => {
    expect(run(top, { ...main, sticky: false }, bottom).single).toBe(false);
  });

  it("header mode, bottom with an offsetTop above 0 or not in pixels: two panes", () => {
    expect(run(null, main, { ...bottom, offsetTop: "8px" }).single).toBe(false);
    expect(run(null, main, { ...bottom, offsetTop: "2rem" }).single).toBe(false);
  });

  it("main scrolls away with unknown height: two panes", () => {
    expect(run(null, { sticky: false }, bottom).single).toBe(false);
  });

  it("window mode (the default), offsetTop 0 over a sticky main: the band slides over it, two panes", () => {
    const window0 = { ...bottom, offsetFrom: "window" as const, offsetTop: 0 };
    expect(run(null, main, window0).single).toBe(false);
    expect(run(null, main, { ...bottom, offsetFrom: undefined }).single).toBe(false);
  });

  it("window mode, offsetTop equal to what header_main holds: where it stands anyway, one pane", () => {
    expect(run(null, main, { ...bottom, offsetFrom: "window", offsetTop: 44 })).toEqual({ single: true, stickyTop: "0px" });
    expect(run(null, { ...main, offsetTop: 4 }, { ...bottom, offsetFrom: "window", offsetTop: "48px" }).single).toBe(true);
    expect(run(null, main, { ...bottom, offsetFrom: "window", offsetTop: 50 }).single).toBe(false);
  });
});
