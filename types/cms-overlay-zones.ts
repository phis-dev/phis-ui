import type { ReactNode } from "react";

import type { PhiCmsAreaKey } from "../constants/cms-areas";
import type { PhiCmsInstanceId } from "./cms-instance-id";
import type { PhiDeploymentSkew } from "./deployment-skew";

/**
 * What a closed Overlay asks for the first time it opens: its zones, rendered on the server.
 *
 * A closed Overlay used to carry its zones in the page's server payload anyway, and with them every
 * Client implementation inside -- the sign-in Form, its Controls, the validation library -- on every page
 * of the Area, for the few visitors who ever open it. It now carries this instead: where it stands, so the
 * server can render the same Area for the same viewer again, and which Overlay it is.
 */
export type PhiCmsOverlayZonesRequest = {
  area: PhiCmsAreaKey;
  /** The root segment the Area Boundary rendered under -- an Area key, or a locale in Public. */
  root: string;
  /** The path segments the Area Boundary resolved, when it was given some. */
  path: string[] | null;
  overlayId: PhiCmsInstanceId;
  /**
   * The build that rendered the page (`getPhiSiteBuildId`). An instance on another build renders nothing
   * for it and answers `PhiDeploymentSkew` (NEXT_INTEGRATION.md, "Versions side by side").
   */
  build: string;
};

export type PhiCmsOverlayZones = {
  header: ReactNode;
  body: ReactNode;
  footer: ReactNode;
};

/** What the Site's Server Action answers with: the zones, and what has to be mounted beside them. */
export type PhiCmsLoadedOverlayZones = PhiCmsOverlayZones & {
  /**
   * The Controllers the zones' Widgets ask for, which the Area left out while the Overlay was closed.
   *
   * Mounted beside the shell, not inside it, and kept once they have arrived: a mount policy that drops
   * the body on close must not take the Controllers' state with it.
   */
  controllers: ReactNode;
};

/** The Server Action a Site provides, named by the root layout and handed to every Overlay. */
export type PhiCmsOverlayZonesLoader = (
  request: PhiCmsOverlayZonesRequest,
) => Promise<PhiCmsLoadedOverlayZones | PhiDeploymentSkew | null>;
