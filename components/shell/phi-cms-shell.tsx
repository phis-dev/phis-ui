import type { CSSProperties, ReactNode } from "react";
import "../../styles/shell.css";
import { PhiShellSiderDrawer } from "./phi-shell-sider-drawer";

/**
 * The id of the Shell's `<main>`, which the skip link ("Skip to content", SHELL.md) leads to. `main` takes
 * focus from the link (`tabIndex={-1}`), so the next Tab starts in the content and not back at the top.
 */
export const PHI_SHELL_MAIN_CONTENT_ID = "phi-main-content";

/**
 * The skip link (SHELL.md "Skip link", WCAG 2.4.1): the first stop of Tab, out of sight until it has focus
 * (`.phi-skip-link`, `styles/shell.css`), leading past the Header and the Sider to the Shell's `<main>`.
 * The Area draws it before the Shell, because only the Area knows the reader's language.
 */
export function PhiShellSkipLink({ label }: { label: string }) {
  return <a className="phi-skip-link" href={`#${PHI_SHELL_MAIN_CONTENT_ID}`}>{label}</a>;
}

export type PhiCmsShellProps = {
  content?: ReactNode;
  headerTop?: ReactNode;
  headerMain?: ReactNode;
  headerBottom?: ReactNode;
  hero?: ReactNode;
  siderLeft?: ReactNode;
  siderRight?: ReactNode;
  siderLeftFullHeight?: boolean;
  /** `sider_left` opens as a drawer on a phone (SHELL.md "The Sider on a phone"). */
  siderLeftMobileDrawer?: boolean;
  footerTop?: ReactNode;
  footerMain?: ReactNode;
  footerBottom?: ReactNode;
  drawer?: ReactNode;
  /**
   * Where the Header pane sticks, from `resolvePhiShellChromePaneStickyTop`, or nothing where it does
   * not stick. The Shell is handed the answer rather than the bands: the Area resolves the Region
   * configs already, and the Page-owned `header_bottom` never reaches here as anything but a subtree.
   */
  headerPaneStickyTop?: string | null;
  /**
   * Where the second Header pane, over the Page-owned `header_bottom` in the embedded topology, sticks:
   * the band's own sticky top (`resolvePhiShellHeaderBottomPaneStickyTop`). Nothing where the band does
   * not stick. Not read by the full-height-sider topology, whose one Header pane spans `header_bottom`.
   */
  headerBottomPaneStickyTop?: string | null;
  /** One Header pane over all three bands in the embedded topology without a Sider (SHELL.md "panes"). */
  headerPaneSpansBottom?: boolean;
  /**
   * The room a browser-decided `header_top` holds, as the server sees it for this Page (SHELL.md
   * "Region visibility per Page"). Set on the Shell element, where the Region updates it later and the
   * pane and the bands below read it.
   */
  headerTopRoom?: Record<`--phi-shell-header-top-${string}`, string>;
  /**
   * What a sticky `header_main` holds under the viewport's top (`--phi-shell-header-main-stack`), which a
   * sticky `header_bottom` counts its `offsetTop` from. Absent where `header_main` does not stick.
   */
  headerMainRoom?: Record<`--phi-shell-header-main-${string}`, string>;
  /**
   * The room the Header bands hold, as far as the configs state it (`--phi-shell-band-top`,
   * `--phi-shell-band-main`, and `--phi-shell-band-bottom` where the Page states it): what a Hero stands
   * behind on the first paint. The browser measures the rest (`use-phi-shell-header-bands.ts`).
   */
  headerBandRoom?: Record<`--phi-shell-band-${string}`, string>;
};

/**
 * One continuous pane per Chrome family (SHELL.md "Root Background and Shell Backdrop Layers").
 *
 * The Shell is the only place that can compose these, and it is where SHELL.md puts them: it is the
 * last hand the Page-owned `header_bottom` passes through, so it is the first place that knows which
 * bands a family actually has.
 *
 * A pane carries nothing of its own. It reads the same custom properties the Root Layout publishes for
 * the Shell Chrome Overlay, and where a mode has no overlay those resolve to nothing and it paints
 * nothing. Its geometry is the grid's, spanning from the family's first area to its last, so no height
 * is measured here or anywhere else.
 */
const PHI_SHELL_CHROME_PANE_PAINT: CSSProperties = {
  backgroundColor: "var(--phi-shell-chrome-color, transparent)",
  backgroundImage: "var(--phi-shell-chrome-image, none)",
  backgroundSize: "var(--phi-shell-chrome-size, auto)",
  backgroundPosition: "var(--phi-shell-chrome-position, 0 0)",
  backgroundRepeat: "var(--phi-shell-chrome-repeat, repeat)",
  /*
   * The same window onto one viewport-sized painting the Regions used to show. A pane spans its whole
   * family, so this only still matters where two panes exist: a gradient stays continuous from the
   * Header pane into the Sider pane beside it.
   */
  backgroundAttachment: "fixed",
  backdropFilter: "var(--phi-shell-chrome-filter, none)",
  WebkitBackdropFilter: "var(--phi-shell-chrome-filter, none)",
};

type PhiShellChromePaneName =
  | "header"
  | "header-bottom"
  | "sider"
  | "sider-right"
  | "footer";

/*
 * Which published Shadow a pane wears. The two Header panes of the embedded topology share the Header's
 * Shadow, and the left Sider's pane is named `sider` for the grid area it covers.
 */
const PHI_SHELL_CHROME_PANE_SHADOW_SOURCE: Record<PhiShellChromePaneName, string> = {
  header: "header",
  "header-bottom": "header",
  sider: "sider-left",
  "sider-right": "sider-right",
  footer: "footer",
};

function PhiShellChromePane({
  family,
  stickyTop,
  spansFamily = false,
}: {
  family: PhiShellChromePaneName;
  stickyTop?: string | null;
  spansFamily?: boolean;
}) {
  const boxShadow = `var(--phi-shell-chrome-shadow-${PHI_SHELL_CHROME_PANE_SHADOW_SOURCE[family]}, none)`;
  return (
    <div
      aria-hidden
      className={`phi-shell-chrome-pane phi-shell-chrome-pane--${family}`}
      data-phi-shell-pane-span={spansFamily ? "family" : undefined}
      style={
        stickyTop == null
          ? { ...PHI_SHELL_CHROME_PANE_PAINT, boxShadow }
          : { ...PHI_SHELL_CHROME_PANE_PAINT, boxShadow, position: "sticky", top: stickyTop }
      }
    />
  );
}

export function PhiCmsShell({
  content,
  headerTop,
  headerMain,
  headerBottom,
  hero,
  siderLeft,
  siderRight,
  siderLeftFullHeight = false,
  siderLeftMobileDrawer = false,
  footerTop,
  footerMain,
  footerBottom,
  drawer,
  headerPaneStickyTop,
  headerBottomPaneStickyTop,
  headerPaneSpansBottom = false,
  headerTopRoom,
  headerMainRoom,
  headerBandRoom,
}: PhiCmsShellProps) {
  const roomStyle = headerTopRoom || headerMainRoom || headerBandRoom
    ? { ...headerTopRoom, ...headerMainRoom, ...headerBandRoom } as CSSProperties
    : undefined;
  const hasLeftFullHeightSidebar = siderLeftFullHeight && Boolean(siderLeft);
  const shellVariant = hasLeftFullHeightSidebar
    ? "full-height-sider"
    : siderLeft
      ? "embedded-sider"
      : "embedded-no-sider";
  /*
   * A family gets a pane only where it has a band to cover. An empty family would still collapse its
   * tracks to zero and paint nothing, but rendering the element anyway would put a frosting layer into
   * a Shell that has no chrome there at all.
   */
  const hasHeader = Boolean(headerTop || headerMain || headerBottom);
  const hasFooter = Boolean(footerTop || footerMain || footerBottom);
  // The Client is mounted only where a Sider asks for it: every other Shell stays without one.
  const siderDrawer = siderLeftMobileDrawer && siderLeft ? <PhiShellSiderDrawer /> : null;
  const siderDrawerAttribute = siderDrawer ? "sider_left" : undefined;

  if (hasLeftFullHeightSidebar) {
    return (
      <div
        className="shell-sider-full"
        data-phi-shell-layout="cms"
        data-phi-shell-variant={shellVariant}
        data-phi-shell-chrome-panes="true"
        data-phi-shell-sider-drawer={siderDrawerAttribute}
        style={roomStyle}
      >
        {siderDrawer}
        {hasHeader ? <PhiShellChromePane family="header" stickyTop={headerPaneStickyTop} /> : null}
        <PhiShellChromePane family="sider" />
        {siderRight ? <PhiShellChromePane family="sider-right" /> : null}
        {hasFooter ? <PhiShellChromePane family="footer" /> : null}
        {siderLeft}
        {headerTop}
        {headerMain}
        {headerBottom}
        {hero}
        <main id={PHI_SHELL_MAIN_CONTENT_ID} tabIndex={-1} className="content phi-shell-content-main">{content}</main>
        {siderRight}
        {footerTop}
        {footerMain}
        {footerBottom}
        {drawer}
      </div>
    );
  }

  return (
    <div
      className={siderLeft ? "shell-sider-embedded" : "shell-sider-embedded shell-sider-embedded--no-sider"}
      data-phi-shell-layout="cms"
      data-phi-shell-variant={shellVariant}
      data-phi-shell-chrome-panes="true"
      data-phi-shell-sider-drawer={siderDrawerAttribute}
      style={roomStyle}
    >
      {siderDrawer}
      {/*
        With a Sider, two Header panes: `header_bottom` sits beside it, so the family is an L and a grid
        item cannot be one; the seam falls on the row the Sider starts in. Without one the family is a
        rectangle and one pane spans it (`headerPaneSpansBottom`), unless the bands' stickiness cannot be
        served by one sticky pane, which keeps the two.
      */}
      {headerPaneSpansBottom && !siderLeft && hasHeader
        ? <PhiShellChromePane family="header" stickyTop={headerPaneStickyTop} spansFamily />
        : (
          <>
            {headerTop || headerMain ? <PhiShellChromePane family="header" stickyTop={headerPaneStickyTop} /> : null}
            {headerBottom ? <PhiShellChromePane family="header-bottom" stickyTop={headerBottomPaneStickyTop} /> : null}
          </>
        )}
      {siderLeft ? <PhiShellChromePane family="sider" /> : null}
      {siderRight ? <PhiShellChromePane family="sider-right" /> : null}
      {hasFooter ? <PhiShellChromePane family="footer" /> : null}
      {headerTop}
      {headerMain}
      {headerBottom}
      {hero}
      {siderLeft}
      <main id={PHI_SHELL_MAIN_CONTENT_ID} tabIndex={-1} className="content phi-shell-content-main">{content}</main>
      {siderRight}
      {footerTop}
      {footerMain}
      {footerBottom}
      {drawer}
    </div>
  );
}
