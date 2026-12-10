import type { CSSProperties, ReactNode } from "react";

import type { PhiCmsRegionConfig, PhiCmsRegionKey } from "../../types";
import { resolvePhiCmsRegionShell, type PhiCmsRegionShellTheme } from "./phi-cms-region-shell";
import { PhiSurfaceGroundLayer } from "../surface/phi-surface-ground";
import { PhiSurfaceTone } from "../surface/phi-surface-tone";

export type PhiCmsRegionStaticProps = {
  children: ReactNode;
  className?: string;
  regionKey: PhiCmsRegionKey;
  /** A Sider's name as a landmark (`PhiCmsRegionShellInput.landmarkLabel`). */
  landmarkLabel?: string;
  config?: PhiCmsRegionConfig;
  shellTheme?: PhiCmsRegionShellTheme;
  style?: CSSProperties;
  regionType?: number;
  previewMode?: boolean;
  /** Whether the Region's top Layout paints a ground of its own (`phiCmsRegionRootLayoutPaintsGround`). */
  rootPaintsGround?: boolean;
  /** Whether the Region's top Layout names a value per profile (`phiBlockGeometryQueriesRoom`). */
  rootQueriesRoom?: boolean;
};

/**
 * A Region with nothing to do after it has rendered. Everything it draws comes from the Region-shell
 * resolver it shares with the client renderer; it does not know the colour mode, so it publishes both
 * and lets `shell.css` switch them.
 */
export function PhiCmsRegionStatic({
  children,
  className,
  regionKey,
  landmarkLabel,
  config = {},
  shellTheme,
  style,
  regionType,
  previewMode = false,
  rootPaintsGround = false,
  rootQueriesRoom = false,
}: PhiCmsRegionStaticProps) {
  const shell = resolvePhiCmsRegionShell({
    regionKey,
    landmarkLabel,
    config,
    shellTheme,
    paint: { kind: "published" },
    previewMode,
    regionType,
    className,
    style,
    rootPaintsGround,
    rootQueriesRoom,
  });
  if (shell == null) {
    return null;
  }

  const Element = shell.element;
  const element = (
    <Element {...shell.attributes} style={shell.style}>
      <PhiSurfaceGroundLayer ground={shell.ground} />
      <div className="phi-cms-region-shell__content" {...shell.contentAttributes} style={shell.contentStyle}>
        {children}
      </div>
    </Element>
  );
  return shell.tone ? <PhiSurfaceTone tone={shell.tone}>{element}</PhiSurfaceTone> : element;
}
