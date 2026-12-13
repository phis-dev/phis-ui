/**
 * What a Module package needs to serve a record Provider and to draw what one answers, and nothing else
 * (MODULES.md, Record Providers).
 *
 * Narrow for the reason `@phis/ui/module/dashboard-cards` is: a package outside this one reads it from the
 * Server half every route of the Site imports. A Provider's resolver is the package's own function; the
 * types say what it is asked with, `fetchPhiSiteApi` asks Core with the credentials the context carries --
 * for a `viewer` Provider also the signed-in viewer's cookies (`PhiRecordViewer`, owner, 2026-12-13) --
 * and `resolvePhiRecordSource` is how one of the package's Server Widgets reads the record its binding
 * names -- once per request, however many Widgets are bound to it. `resolvePhiPageRecordFields` reads the
 * declared fields of the record the Page is about, through the same read; `readPhiPageRecordField` picks
 * one of them by kind, and `resolvePhiWidgetRecordField` is the whole step a bound Widget takes -- the
 * same one Core's own Widgets take.
 *
 * A Provider that states a Page's place for the Breadcrumb Widget (`source: "provider"`) answers a
 * `PhiBreadcrumbTrail`: its steps, each `PhiBreadcrumbTrailItem` -- finished words and a link target.
 *
 * `PhiWidgetFailureServer` is what such a Widget renders when that read, or its binding, fails: the error
 * card in the Builder, nothing on a live page, and the `cms.widget.unavailable` warning either way. It is
 * here rather than in a shared barrel because it is Server-only; its browser twin, `PhiWidgetFailure`, is
 * in `@phis/ui/runtime/data-provider-client`.
 */

import "server-only";

export { PhiRecordMarkdownFlag, type PhiRecordFieldKind } from "./constants/record-field-kinds";
export type {
  PhiRecordField,
  PhiRecordFieldValueByKind,
  PhiRecordLink,
  PhiRecordMarkdown,
  PhiRecordPicture,
  PhiRecordSample,
  PhiRecordTag,
  PhiRecordViewer,
  PhiRuntimeModuleRecordProviderServerDefinition,
  PhiRuntimeRecordFieldsReader,
  PhiRuntimeRecordProviderContext,
  PhiRuntimeRecordProviderResolver,
  PhiRuntimeRecordResolverContext,
  PhiRuntimeRecordSamplesReader,
} from "./types/record-provider";
export { resolvePhiRecordSource, type PhiRecordSourceResult } from "./server-helpers/record-source";
export type { PhiBreadcrumbTrail, PhiBreadcrumbTrailItem } from "./types/breadcrumb-trail";
export {
  readPhiPageRecordField,
  resolvePhiPageRecordFields,
  resolvePhiWidgetRecordField,
  type PhiPageRecordFieldsResult,
  type PhiWidgetRecordField,
} from "./server-helpers/record-fields";
export { fetchPhiSiteApi, type PhiSiteApiRequest } from "./gateway/site-api-request";
export { PhiWidgetFailureServer } from "./components/widgets/shared/widget-failure.server";
export type { PhiWidgetFailureProps } from "./components/widgets/shared/widget-failure";
