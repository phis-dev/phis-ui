import "server-only";

import type { CSSProperties } from "react";

import type { PhiSiteTheme } from "../types/site-config";
import { buildPhiCssVars, buildPhiShellCssVars } from "./phi-css-vars";

export type PhiPublishedRootStyle = CSSProperties & Record<`--${string}`, string>;
export type PhiPublishedRootTheme = {
  style: PhiPublishedRootStyle;
};

export function resolvePhiPublishedRootTheme({
  siteTheme,
  themeToken,
}: {
  siteTheme: PhiSiteTheme;
  /** The alias tokens of the mode the page is rendered in, as the root resolved them. */
  themeToken: Record<string, unknown>;
}): PhiPublishedRootTheme {
  return {
    style: {
      ...buildPhiCssVars(themeToken),
      ...buildPhiShellCssVars({
        shellTheme: siteTheme.shell,
        themeTokens: themeToken,
      }),
    },
  };
}
