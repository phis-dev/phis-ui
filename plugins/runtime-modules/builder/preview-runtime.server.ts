import "server-only";

import { resolvePhiBuilderAreaAsCmsArea } from "../../../constants/cms-areas";
import type { PhiBlockRuntime, PhiRuntimeModuleCatalog, PhiRuntimeModuleId } from "../../../types";
import type { PhiAreaLandingSelection, PhiPublicRoutePathAssignment } from "../../../helpers/cms-area-config";
import {
  compilePhiCmsActiveRouteTable,
  resolvePhiCmsDescriptorCatalog,
} from "../descriptor-compiler";
import { resolvePhiAuthUiRuntimeProjection } from "../../../server-helpers/auth-ui-provider";
import { setPhiRequestPreviewNavigationContext } from "../../../server-helpers/request-runtime";
import {
  buildPhiBuilderAreaLandingSelection,
  buildPhiBuilderRuntimeModulesConfigForArea,
} from "./area-shell-presets.server";
import type { PhiDeveloperBuilderArea } from "./developer-workspace-types";

/**
 * The runtime the Builder's Preview tab renders the target Area with, or why there is none.
 *
 * Settled rather than thrown: the Shells and Pages workspaces hand it to every Region preview, which
 * draws the error in its place (`render-root-node-preview.server.tsx`), so a preview that cannot be
 * prepared says so instead of showing empty blocks -- and the Editor tab beside it keeps working.
 */
export type PhiBuilderPreviewRuntime =
  | { runtime: PhiBlockRuntime; error: null }
  | { runtime: null; error: Error };

/**
 * The target Area's runtime for the preview, with that Area's navigation context prepared in this request.
 *
 * What a page request of the Area prepares (`resolvePhiAreaRouteScope` in `server-helpers/cms-request.ts`),
 * from what the Builder is previewing rather than from what is live:
 *
 * - the active Modules are the preview's own -- the snapshot's selection, resolved by the canvas sandbox
 *   with the Platform, the base Module and every `activation: "always"` Module, as the render resolves
 *   them -- so the navigation links the Pages the previewed selection brings;
 * - the route table is compiled from them with the Area's config as the Builder reads it (the open draft
 *   first, then what is published): the Public addresses assigned to contested routes and the accepted
 *   application for `/`;
 * - `area` is the target Area and `authUiProvider` that Area's projection, so Widgets that branch on the
 *   Area (Header and Sidebar Navigation's default surface, Quick Links, the Locale switch, the search box's
 *   results Page) answer as on the live Area.
 *
 * The viewer stays the Builder user, the same viewer the canvas sandbox filters the previewed trees for:
 * an entry or a node only some viewers see is shown as this user would see it on the live Area.
 *
 * Previewing the Area the request serves -- the Builder previewing the Builder -- prepares nothing: that
 * Area's context is the request's own and is not replaced (`setPhiRequestPreviewNavigationContext`), so
 * the preview reads the served one.
 */
function buildPhiBuilderPreviewRuntime({
  runtime,
  targetArea,
  runtimeModuleCatalog,
  activeModuleIds,
  publicRoutePaths,
  landingSelection,
}: {
  runtime: PhiBlockRuntime;
  targetArea: PhiDeveloperBuilderArea;
  runtimeModuleCatalog: PhiRuntimeModuleCatalog;
  activeModuleIds: ReadonlySet<PhiRuntimeModuleId>;
  publicRoutePaths: readonly PhiPublicRoutePathAssignment[];
  landingSelection: PhiAreaLandingSelection | null;
}): PhiBlockRuntime {
  const area = resolvePhiBuilderAreaAsCmsArea(targetArea);
  if (area === runtime.area) {
    return runtime;
  }
  const catalog = resolvePhiCmsDescriptorCatalog(runtimeModuleCatalog);
  const routeTable = compilePhiCmsActiveRouteTable({
    catalog,
    area,
    activeModuleIds,
    publicRoutePaths,
    landingSelection,
  });
  setPhiRequestPreviewNavigationContext(area, catalog, activeModuleIds, routeTable);
  return {
    ...runtime,
    area,
    authUiProvider: resolvePhiAuthUiRuntimeProjection(runtimeModuleCatalog, activeModuleIds, area),
  };
}

/**
 * `buildPhiBuilderPreviewRuntime` with the Area config read the way every Builder view reads it.
 *
 * Called only where a Preview tab renders: the workspaces hand it to `buildPhiBuilderServerPreviewRegions`,
 * which starts it only for a preview snapshot. Both reads are the Builder's request-cached Area read, which
 * the workspace has already made for its own drafts, so the preparation asks Core nothing of its own.
 */
export async function preparePhiBuilderPreviewRuntime(input: {
  runtime: PhiBlockRuntime;
  targetArea: PhiDeveloperBuilderArea;
  runtimeModuleCatalog: PhiRuntimeModuleCatalog;
  activeModuleIds: ReadonlySet<PhiRuntimeModuleId>;
  /**
   * The title the previewed Page answers `runtime.page.title` with, for a view that has no Page of the
   * target Area to preview (the Shells workspace): without it the Page Title Widget of a previewed Shell
   * would show the title of the Builder's own Page. Absent keeps `runtime.page` as it is, which is right
   * where the caller already stands for the previewed Page (the Pages workspace).
   */
  pageTitle?: string | null;
}): Promise<PhiBuilderPreviewRuntime> {
  const { pageTitle, ...rest } = input;
  try {
    const [modulesConfig, landingSelection] = await Promise.all([
      buildPhiBuilderRuntimeModulesConfigForArea(input.runtime, input.targetArea, input.runtimeModuleCatalog),
      buildPhiBuilderAreaLandingSelection(input.runtime, input.targetArea, input.runtimeModuleCatalog),
    ]);
    const built = buildPhiBuilderPreviewRuntime({
      ...rest,
      publicRoutePaths: modulesConfig.publicRoutePaths,
      landingSelection,
    });
    return {
      runtime: pageTitle
        ? {
          ...built,
          page: {
            ...(built.page ?? { path: "", pageType: 0, titleMsgId: null, descriptionMsgId: null }),
            title: pageTitle,
            titleMsgId: null,
          },
        }
        : built,
      error: null,
    };
  } catch (error) {
    return {
      runtime: null,
      error: error instanceof Error
        ? error
        : new Error(`The preview of Area "${input.targetArea}" could not be prepared: ${String(error)}`),
    };
  }
}
