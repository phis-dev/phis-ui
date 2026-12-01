import type { PhiPresetPageNode } from "./cms-page-catalog";
import type { PhiCmsActiveRouteTable } from "../types/cms-module-descriptors";
import type { PhiRuntimeModuleId } from "../types";
import type { PhiRuntimeDataProviderKey } from "../types/runtime-data-provider";
import { createPhiPresetCmsPageId } from "../types/cms-instance-id";
import { buildPhiRuntimeModulePackageRoutePrefix } from "./runtime-module-route-path";

function humanizePageKey(value: string) {
  const label = value.replace(/[-_]+/g, " ").trim();
  return label ? label.replace(/\b\w/g, (letter) => letter.toUpperCase()) : value;
}

/**
 * Puts one Module route into a Page tree, under the folders its path names.
 *
 * Shared by the Builder's catalog of every installed route and by the list of the Pages an Area answers
 * on today, which a link picker offers (`gateway/page-references-route.ts`).
 */
export function insertPhiPresetPageTarget(
  roots: PhiPresetPageNode[],
  target: {
    path: string;
    area: string;
    title: string;
    ownerModuleId: PhiRuntimeModuleId;
    presetKey: string;
    presetVersion: number;
    defaultPageFlags?: number;
    landingPage?: true;
    pageRecord?: { providerKey: PhiRuntimeDataProviderKey };
  },
) {
  const sourcePreset = {
    ownerModuleId: target.ownerModuleId,
    presetKey: target.presetKey,
    sourcePresetVersion: target.presetVersion,
  } as const;
  const pageId = createPhiPresetCmsPageId({
    ownerModuleId: target.ownerModuleId,
    presetKey: target.presetKey,
  });
  /*
   * The package namespace is an addressing device, not structure a person authored.
   *
   * Every Page of a Module outside Public answers under `/<scope>/<package>`, so leaving those segments
   * in would bury every Page two folders deep under the same two words and say nothing about how the
   * Pages relate. The tree shows what the Module arranged below its namespace; the address keeps it.
   */
  const namespace = target.area === "public"
    ? ""
    : buildPhiRuntimeModulePackageRoutePrefix(target.ownerModuleId);
  const treePath = namespace && target.path.startsWith(`${namespace}/`)
    ? target.path.slice(namespace.length)
    : target.path;
  const segments = treePath.split("/").filter(Boolean);
  if (segments.length === 0) {
    roots.push({
      key: pageId,
      title: target.title,
      storagePath: target.path,
      catalogPath: treePath,
      sourcePreset,
      ...(target.defaultPageFlags ? { defaultPageFlags: target.defaultPageFlags } : {}),
      ...(target.landingPage ? { landingPage: true as const } : {}),
      ...(target.pageRecord ? { pageRecord: { providerKey: target.pageRecord.providerKey } } : {}),
    });
    return;
  }

  /*
   * A segment is one node, whether a Page answers on it or it only holds what lies beneath: a folder
   * and a Page of the same address side by side read as two entries for one place. The one nesting
   * routes may have is a route deeper than another only by parameter segments (`/blog/:slug` under
   * `/blog`, `/categories/:l1/:l2` under `/categories/:l1`, `helpers/route-address-check.ts`), so it
   * hangs beneath that Page; whichever route comes first, the Page takes the folder's place and keeps
   * what it held.
   *
   * A parameter segment is never a folder: it names a family of entries, not a place. Where no route
   * answers on it, what lies beneath it stands beside the family's siblings, marked by its parameters,
   * and moves beneath the route that answers on it once that one arrives.
   */
  let siblings = roots;
  let folderPath = "";
  for (const segment of segments.slice(0, -1)) {
    folderPath = `${folderPath}/${segment}`;
    const page = siblings.find((node) => node.catalogPath === folderPath);
    if (!page && segment.startsWith(":")) {
      continue;
    }
    let group = page ?? siblings.find((node) => node.key === segment && !node.storagePath);
    if (!group) {
      group = { key: segment, title: humanizePageKey(segment), children: [] };
      siblings.push(group);
    }
    group.children ??= [];
    siblings = group.children;
  }

  const last = segments[segments.length - 1]!;
  const folderIndex = siblings.findIndex((node) => node.key === last && !node.storagePath);
  const held = folderIndex >= 0 ? siblings.splice(folderIndex, 1)[0]!.children ?? [] : [];
  // What stood beside the family's siblings for want of this Page, deeper than it only by parameters.
  for (let index = siblings.length - 1; index >= 0; index -= 1) {
    if (siblings[index]!.catalogPath?.startsWith(`${treePath}/`)) {
      held.unshift(siblings.splice(index, 1)[0]!);
    }
  }
  const routeParameters = segments.filter((segment) => segment.startsWith(":")).map((segment) => segment.slice(1));
  siblings.push({
    key: pageId,
    title: target.title,
    storagePath: target.path,
    catalogPath: treePath,
    sourcePreset,
    ...(target.defaultPageFlags ? { defaultPageFlags: target.defaultPageFlags } : {}),
    ...(target.landingPage ? { landingPage: true as const } : {}),
    ...(target.pageRecord ? { pageRecord: { providerKey: target.pageRecord.providerKey } } : {}),
    ...(routeParameters.length > 0 ? { routeParameters } : {}),
    ...(held.length > 0 ? { children: held } : {}),
  });
}

/**
 * The Module Pages one Area answers on today, as catalog nodes.
 *
 * The routes that answer, not every one that was declared: this is what a link may point at, so a Page
 * of a Module the Area has switched off is not offered, and of two routes claiming one address only the
 * one the table lets answer is. A route with a parameter is left out -- `/news/:id` is a family of Pages,
 * and a link names one -- which reading the exact paths does by itself.
 */
export function buildPhiAreaActivePresetPages(routeTable: PhiCmsActiveRouteTable): PhiPresetPageNode[] {
  const roots: PhiPresetPageNode[] = [];
  for (const descriptor of routeTable.exactByPath.values()) {
    insertPhiPresetPageTarget(roots, descriptor);
  }
  return roots;
}
