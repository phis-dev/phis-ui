"use client";

import { useEffect, useState, type ReactNode } from "react";

import type { PhiCmsErrorCode } from "../../constants/cms-error-pages";
import { isPhiDeploymentSkew, reloadOnPhiDeploymentSkew } from "../../helpers/deployment-skew";
import type { PhiDeploymentSkew } from "../../types/deployment-skew";
import { PhiCmsErrorFallback } from "./phi-cms-error-fallback";

/**
 * What the placeholder asks the Site's Action for: the code, and the build that rendered the page
 * (`getPhiSiteBuildId`), which an instance on another build answers with `PhiDeploymentSkew`.
 */
export type PhiCmsRootErrorPageRequest = { code: PhiCmsErrorCode; build: string };

/** The Site's Server Action that renders its error page for a code; null where it has none. */
export type PhiCmsRootErrorPageLoader = (request: PhiCmsRootErrorPageRequest) => Promise<ReactNode | PhiDeploymentSkew>;

/**
 * A refusal route's body, resolved only once it is shown.
 *
 * Next renders every refusal boundary of the matched segments into the response whether one is shown
 * or not. Resolved there, the Site's 404, 403 and 401 pages cost every successful page view six calls
 * to the server and their whole trees in the payload, for output almost nobody sees. Here the boundary
 * carries a code and an Action reference; the Action runs when a refusal is actually on screen.
 *
 * Until it answers, and wherever it does not, the plain copy stands: the status line has already said
 * what happened, so a visitor -- and a crawler, which runs nothing -- is never left with an empty page.
 * An instance on another build than the page's renders nothing for it; the page is loaded again once
 * (`reloadOnPhiDeploymentSkew`), and the plain copy stands where it is not.
 */
export function PhiCmsDeferredErrorPage({
  code,
  build,
  load,
}: {
  code: PhiCmsErrorCode;
  build: string;
  load: PhiCmsRootErrorPageLoader;
}) {
  const [page, setPage] = useState<ReactNode>(null);

  useEffect(() => {
    let current = true;
    load({ code, build }).then(
      (next) => {
        if (!current) return;
        if (isPhiDeploymentSkew(next)) {
          reloadOnPhiDeploymentSkew(next);
          return;
        }
        if (next != null) setPage(next);
      },
      // The plain copy is the answer when the Site's page cannot be had; there is nothing to retry into.
      (error: unknown) => {
        if (current) reloadOnPhiDeploymentSkew(error);
      },
    );
    return () => {
      current = false;
    };
  }, [build, code, load]);

  return page ?? <PhiCmsErrorFallback code={code} />;
}
