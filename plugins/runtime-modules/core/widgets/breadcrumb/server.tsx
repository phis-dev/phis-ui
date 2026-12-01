import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import { PhiRuntimeModuleRenderClientHost } from "../../../../../components/runtime/runtime-module-render-client-manifest";
import { PhiWidgetFailureServer } from "../../../../../components/widgets/shared/widget-failure.server";
import { fetchSiteNavigationFolderTarget } from "../../../../../gateway/site-nav";
import { resolvePhiLinkHref, type PhiLinkTargetReference } from "../../../../../helpers/link-target";
import { resolvePhiSitePublicBase } from "../../../../../helpers/site-public-base";
import { readPhiServerApiCredentials } from "../../../../../helpers/phis-server-credentials";
import { readPhiSiteRuntimeConfigSync } from "../../../../../helpers/site-runtime";
import { resolvePhiLinkTargetReferences } from "../../../../../server-helpers/cms-link-targets";
import { resolvePhiRecordSource } from "../../../../../server-helpers/record-source";
import { resolvePhiWidgetRecordField } from "../../../../../server-helpers/record-fields";
import { resolvePhiRequestModuleFolderTargets } from "../../../../../server-helpers/module-folder-targets";
import type { PhiBlockRuntime, PhiCmsInstanceId } from "../../../../../types";
import { readPhiBreadcrumbTrail } from "../../../../../types/breadcrumb-trail";
import type { PhiBreadcrumbTrailStepView, PhiBreadcrumbWidgetProps } from "./client";

export type PhiBreadcrumbWidgetServerProps = Omit<PhiBreadcrumbWidgetProps, "runtime"> & {
  /** The whole runtime of the render: the record read needs more of it than the client does. */
  runtime: PhiBlockRuntime;
  /** Where the page record is answered; absent outside a page render, where nothing is bound. */
  registry?: Parameters<typeof resolvePhiWidgetRecordField>[0]["registry"] & Parameters<typeof resolvePhiRecordSource>[0]["registry"];
  /** The node's id, which a failure of the trail Provider is reported with. */
  widgetId?: PhiCmsInstanceId | null;
};

export type {
  PhiBreadcrumbWidgetConfig,
  PhiBreadcrumbWidgetLabels,
  PhiBreadcrumbWidgetProps,
} from "./client";

/** The folders a Page path lies in, outermost first: `/docs/guides/a` gives `/docs` and `/docs/guides`. */
export function listPhiBreadcrumbFolderPaths(pagePath: string) {
  const segments = pagePath.split("/").filter(Boolean);
  return segments.slice(0, -1).map((_segment, index) => `/${segments.slice(0, index + 1).join("/")}`);
}

/**
 * Which folders of the Page's path lead somewhere, so the client links exactly those.
 *
 * A folder segment is a link when its folder address resolves to a Page (REFERENCES.md, "Folder
 * addresses") or a Module container's `folderTarget` leads it to one; one that resolves to nothing
 * would be a link into a 404. Asked once per folder of the
 * path, which is the depth of the path and not the size of the Site, and only when the trail shows the
 * path at all. A failed lookup leaves that segment unlinked rather than failing the trail.
 */
async function resolveLinkedFolderPaths(props: PhiBreadcrumbWidgetServerProps): Promise<string[]> {
  const { config, runtime } = props;
  const pagePath = runtime?.page?.path;
  if (!pagePath || !runtime?.site?.key || config?.showPath === false || config?.pathLabel?.trim()) {
    return [];
  }
  const folders = listPhiBreadcrumbFolderPaths(pagePath);
  if (folders.length === 0) return [];
  const { apiBaseUrl, internalToken } = readPhiServerApiCredentials();
  const answers = await Promise.all(folders.map((path) => fetchSiteNavigationFolderTarget({
    apiBaseUrl,
    internalToken,
    siteKey: runtime.site.key,
    area: String(runtime.area),
    path,
  }).catch(() => null)));
  // Where the Site chose no target, a Module container's own (`folderTarget`) answers, as on a request.
  const unanswered = folders.filter((_path, index) => answers[index] == null);
  const moduleTargets = unanswered.length > 0
    ? resolvePhiRequestModuleFolderTargets(runtime.area, unanswered)
    : new Map<string, string>();
  return folders.filter((path, index) => answers[index] != null || moduleTargets.has(path));
}

/**
 * The title of the record the Page is about, for the trail's last item; `null` leaves the path segment.
 *
 * The field is the one the route's `pageRecord` made the Page's title (`runtime.page.record.titleField`),
 * read like any Widget bound to a field of the page record: the memoised read Core made for the title, so
 * this costs the Provider no second one. No `titleField`, no record, a record that is missing or
 * unavailable, no registry, a field that is empty and a failure of any kind all give `null`: the trail
 * never fails for it.
 */
async function resolvePageTitle({ config, runtime, registry }: PhiBreadcrumbWidgetServerProps): Promise<string | null> {
  const titleField = runtime?.page?.record?.titleField;
  if (!titleField || !registry || config?.showPath === false || config?.pathLabel?.trim()) {
    return null;
  }
  try {
    const answer = await resolvePhiWidgetRecordField({ registry, runtime, key: titleField, kinds: ["text"] });
    return (answer.bound && answer.field?.value.trim()) || null;
  } catch {
    return null;
  }
}

/**
 * The trail a Module states for the Page (`source: "provider"`): the `record` Provider bound as `trail` is read
 * like every record binding -- once per request (`resolvePhiRecordSource`) -- and its answer read as a trail
 * (`readPhiBreadcrumbTrail`). Each step's target is resolved here, the Page references of all of them in one
 * round trip (`resolvePhiLinkTargetReferences`), and becomes an `href` where it leads somewhere; one that does
 * not resolve is text. No record (`missing`) is a Page with no place to state: the root and the Area alone.
 */
async function resolvePhiBreadcrumbProviderTrail({ config, runtime, registry }: Pick<PhiBreadcrumbWidgetServerProps, "config" | "runtime" | "registry">): Promise<
  | { status: "ok"; steps: PhiBreadcrumbTrailStepView[] }
  | { status: "unavailable"; reason: string }
> {
  if (!config?.trail) return { status: "unavailable", reason: "No trail Provider is chosen." };
  if (!registry) return { status: "ok", steps: [] };
  const answer = await resolvePhiRecordSource({ registry, runtime, binding: config.trail });
  if (answer.status === "unavailable") return answer;
  if (answer.status === "missing") return { status: "ok", steps: [] };
  const trail = readPhiBreadcrumbTrail(answer.record);
  if (!trail) {
    return { status: "unavailable", reason: `The Provider "${config.trail.providerKey}" answered no trail: a list of steps, each { label, target }.` };
  }
  const references = new Map<string, PhiLinkTargetReference>();
  for (const step of trail) {
    if (step.target?.kind === "page") {
      const area = step.target.area ?? null;
      references.set(`${area ?? ""}|${step.target.reference}`, { reference: step.target.reference, area });
    }
  }
  const resolved = await resolvePhiLinkTargetReferences(references, runtime);
  return {
    status: "ok",
    steps: trail.map((step) => ({ label: step.label, href: resolvePhiLinkHref(step.target, resolved)?.href ?? null })),
  };
}

/**
 * The trail as schema.org `BreadcrumbList` structured data (JSON-LD), for search engines: each step a
 * `ListItem` at its position, with its absolute address as `item` where it leads somewhere. Nothing without
 * steps or without the Site's absolute base -- a Site that cannot name its own addresses states none, as it
 * states no canonical (NEXT_INTEGRATION.md).
 */
export function buildPhiBreadcrumbStructuredData(steps: readonly PhiBreadcrumbTrailStepView[], publicBase: string | null) {
  if (!publicBase || steps.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: steps.map((step, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: step.label,
      // A Page of the Site is the base and its path, as the canonical address is written; an external address as it is.
      ...(step.href ? { item: step.href.startsWith("/") ? `${publicBase}${step.href}` : step.href } : {}),
    })),
  };
}

async function PhiBreadcrumbProviderTrail({ registry, widgetId, ...props }: PhiBreadcrumbWidgetServerProps) {
  const trail = await resolvePhiBreadcrumbProviderTrail({ registry, ...props });
  if (trail.status === "unavailable") {
    return (
      <PhiWidgetFailureServer
        renderMode={props.config?.renderMode ?? "live"}
        widgetType={PhiCmsWidgetType.Breadcrumb}
        widgetId={widgetId ?? null}
        title="The breadcrumb trail could not be read."
        description={trail.reason}
      />
    );
  }
  // Only Public is read by search engines; a staff Area states nothing for them.
  const structured = props.runtime?.area === "public"
    ? buildPhiBreadcrumbStructuredData(trail.steps, resolvePhiSitePublicBase(props.runtime.site.publicUrl, readPhiSiteRuntimeConfigSync().site.publicUrl))
    : null;
  return (
    <>
      {structured ? (
        <script
          type="application/ld+json"
          // Data, never run; its `<` escaped so no label can close the element it stands in.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</gu, "\\u003c") }}
        />
      ) : null}
      <PhiRuntimeModuleRenderClientHost
        type={PhiCmsWidgetType.Breadcrumb}
        componentProps={{ ...props, trail: trail.steps }}
      />
    </>
  );
}

export async function PhiBreadcrumbWidget({ registry, ...props }: PhiBreadcrumbWidgetServerProps) {
  if (props.config?.source === "provider") {
    return PhiBreadcrumbProviderTrail({ registry, ...props });
  }
  const { widgetId: _widgetId, ...pageProps } = props;
  const [linkedFolderPaths, pageTitle] = await Promise.all([
    resolveLinkedFolderPaths({ registry, ...props }),
    resolvePageTitle({ registry, ...props }),
  ]);
  return (
    <PhiRuntimeModuleRenderClientHost
      type={PhiCmsWidgetType.Breadcrumb}
      componentProps={{ ...pageProps, pagePath: props.runtime?.page?.path ?? null, linkedFolderPaths, pageTitle }}
    />
  );
}
