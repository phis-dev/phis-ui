import "server-only";

import type { NextRequest } from "next/server";
import {
  formatPhisSiteTransferPageScope,
  PHIS_SITE_IMPORT_PUBLISH_ROUTE,
  PHIS_SITE_IMPORT_ROUTE,
  readPhisSiteTransferFile,
  type PhisSiteTransferContent,
  type PhisSiteTransferFile,
} from "@phis/contracts/site-transfer";

import { isPhiCmsAreaKey } from "../constants/cms-areas";
import { isPhiRecord } from "../helpers/is-record";
import { parsePhiRuntimeControllerConfig } from "../plugins/registries/runtime-controller-config";
import { buildPhiRuntimeModuleWidgetType } from "../plugins/runtime-modules/contracts";
import type { PhiCmsWidgetPluginDefinition, PhiRuntimeModuleCatalog } from "../types/cms-plugins";
import { isPhiCmsOverlayType, type PhiCmsOverlayType } from "../types/cms-overlay";
import { parseStoredPhiCmsOverlayConfig } from "../types/cms-overlay-stored-config";
import { isPhiConfigError } from "../components/widgets/config/strict-config-reader";
import {
  checkPhiWidgetBinding,
  checkPhiWidgetConfigIcons,
  type PhiBindingCheckProvider,
} from "../helpers/widget-binding-check";
import { jsonResponse } from "./route-handler-helpers";
import type { PhiSiteAreaBridgeLoader } from "./site-area-bridges";

/*
 * A CMS write is refused when it would store a Widget config the Widget cannot read, or an Overlay config
 * the Overlay cannot.
 *
 * Reading is strict (`components/widgets/config/strict-config-reader.ts`): a value that is present and
 * wrong throws, and a live page then leaves that Widget out. Storing such a value is where it can still
 * be stopped, so the Site checks every Widget a write carries before it goes to Core -- Core knows
 * nothing about Widgets, and the Site holds every Widget's own parser. The answer names the field, so
 * the author is told what to correct instead of saving something that disappears.
 *
 * Whatever `parseConfig` throws refuses the write: a Widget that cannot read its config is not rendered,
 * however it says so. The check is the Widget's `parseConfig`, run against the catalog of the Area the
 * write is for. A Widget type that catalog does not know is left alone: whether a type may be stored at
 * all is Core's and the Module system's question, not this one's.
 *
 * And what a live Widget no longer checks for itself (owner, 2026-11-24: contract checks belong where a
 * config is made, never in the browser): a Table, Tree or record Widget bound to a resource its Provider
 * does not declare or does not fit (`checkPhiWidgetBinding`, the check a package's preset tests run), and
 * an icon `PhiIcon` does not know in a field the Inspector offers as an icon -- a Button's, a Collection
 * View action's (`checkPhiWidgetConfigIcons`). The Providers are the ones the Area's catalog declares; a
 * Widget bound to a Provider no Module of the catalog declares is the Area's state, not the config's, and
 * passes. This runs on the Builder's save of a Page, an Area or an Overlay, never while a page is drawn.
 */

type PhiCmsWriteConfigIssue = ({ widgetType: string } | { overlayType: PhiCmsOverlayType }) & {
  nodeId: unknown;
  path: string | null;
  message: string;
};

function buildDataProvidersByKey(catalog: PhiRuntimeModuleCatalog) {
  const providers = new Map<string, PhiBindingCheckProvider>();
  for (const entry of catalog.values()) {
    for (const provider of entry.definition.dataProviders ?? []) providers.set(provider.key, provider);
  }
  return providers;
}

function buildWidgetDefinitionsByType(catalog: PhiRuntimeModuleCatalog) {
  const definitions = new Map<string, PhiCmsWidgetPluginDefinition<unknown>>();
  for (const entry of catalog.values()) {
    for (const widget of entry.widgets) {
      definitions.set(buildPhiRuntimeModuleWidgetType(widget), widget.definition);
    }
  }
  return definitions;
}

/**
 * The same check for what a tree tells its Controllers (`controllerSettings`): the Controller's own
 * `parseConfig`, read off the Module that owns the type. A live page leaves out a Controller that
 * cannot read its setting, so such a setting is not stored.
 */
async function findControllerConfigIssue(body: Record<string, unknown>, catalog: PhiRuntimeModuleCatalog) {
  const settings = Array.isArray(body.controllerSettings) ? body.controllerSettings : [];
  for (const setting of settings) {
    if (!isPhiRecord(setting) || typeof setting.type !== "string") continue;
    const entry = [...catalog.values()].find(({ definition }) =>
      "controllerType" in definition && definition.controllerType === setting.type);
    const definition = entry ? (await entry.load()).controllerDefinition : undefined;
    if (!definition) continue;
    try {
      parsePhiRuntimeControllerConfig(definition, isPhiRecord(setting.config) ? setting.config : null);
    } catch (error) {
      return {
        controllerType: setting.type,
        path: isPhiConfigError(error) ? error.path : null,
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }
  return null;
}

function findConfigIssue(
  body: unknown,
  definitions: ReadonlyMap<string, PhiCmsWidgetPluginDefinition<unknown>>,
  providers: ReadonlyMap<string, PhiBindingCheckProvider>,
): PhiCmsWriteConfigIssue | null {
  const pending: unknown[] = [body];
  while (pending.length > 0) {
    const value = pending.pop();
    if (Array.isArray(value)) {
      pending.push(...value);
      continue;
    }
    if (!isPhiRecord(value)) continue;
    const widgetType = value.widgetType;
    const overlayType = value.overlayType;
    const config = value.config;
    if (isPhiCmsOverlayType(overlayType) && isPhiRecord(config)) {
      try {
        parseStoredPhiCmsOverlayConfig(config, overlayType);
      } catch (error) {
        return {
          overlayType,
          nodeId: value.id ?? null,
          path: isPhiConfigError(error) ? error.path : null,
          message: error instanceof Error ? error.message : String(error),
        };
      }
    }
    if (typeof widgetType === "string" && isPhiRecord(config)) {
      const definition = definitions.get(widgetType);
      if (definition) {
        let parsed: unknown;
        try {
          parsed = definition.parseConfig(config);
        } catch (error) {
          /*
           * Any error, not only the strict reader's: a Widget from another package may refuse its config
           * in its own words, and the live page leaves that Widget out just the same. Only the strict
           * reader can say which field it was.
           */
          return {
            widgetType,
            nodeId: value.id ?? null,
            path: isPhiConfigError(error) ? error.path : null,
            message: error instanceof Error ? error.message : String(error),
          };
        }
        const [icon] = checkPhiWidgetConfigIcons(definition.fields, config);
        const [binding] = checkPhiWidgetBinding(widgetType, isPhiRecord(parsed) ? parsed : config, providers);
        const message = binding ?? icon;
        if (message) {
          return { widgetType, nodeId: value.id ?? null, path: null, message };
        }
      }
    }
    pending.push(...Object.values(value));
  }
  return null;
}

/** The 422 for the first config in `body` that the Area's catalog cannot read, or `null`. */
async function refuseUnreadableConfig(
  body: Record<string, unknown>,
  catalog: PhiRuntimeModuleCatalog,
  scope?: string,
): Promise<Response | null> {
  const place = scope ? `${scope} ` : "";
  const named = scope ? { scope } : {};
  const issue = findConfigIssue(body, buildWidgetDefinitionsByType(catalog), buildDataProvidersByKey(catalog));
  if (!issue) {
    const controllerIssue = await findControllerConfigIssue(body, catalog);
    return controllerIssue
      ? jsonResponse({
        error: `${place}${controllerIssue.controllerType}: ${controllerIssue.message}`,
        code: "invalid-config",
        ...named,
        controllerType: controllerIssue.controllerType,
        field: controllerIssue.path,
      }, 422)
      : null;
  }
  const owner = "widgetType" in issue ? { widgetType: issue.widgetType } : { overlayType: issue.overlayType };
  return jsonResponse({
    error: `${place}${"widgetType" in issue ? issue.widgetType : `overlay:${issue.overlayType}`}: ${issue.message}`,
    code: "invalid-config",
    ...named,
    ...owner,
    nodeId: issue.nodeId,
    field: issue.path,
  }, 422);
}

/**
 * The 422 for a write that carries an unreadable Widget config, or `null` to let it through.
 *
 * The body is read from a clone, so the request still goes upstream untouched.
 */
export async function validatePhiCmsStructureWrite(
  request: NextRequest,
  loadAreaBridge: PhiSiteAreaBridgeLoader,
): Promise<Response | null> {
  const body = await request.clone().json().catch(() => null);
  if (!isPhiRecord(body)) return null;
  const area = typeof body.area === "string" ? body.area.trim().toLowerCase() : "";
  if (!isPhiCmsAreaKey(area)) return null;
  const bridge = await loadAreaBridge(area);
  return bridge ? refuseUnreadableConfig(body, bridge.runtimeModuleCatalog) : null;
}

/** The two import routes that write trees; translations and settings carry no config. */
export function isPhiCmsImportPath(path: readonly string[]) {
  const route = `/api/site/${path.join("/")}`;
  return route === PHIS_SITE_IMPORT_ROUTE || route === PHIS_SITE_IMPORT_PUBLISH_ROUTE;
}

/**
 * A transfer file keeps bound content beside its tree; a Widget reads it in its config, where the import
 * puts it before the save.
 */
function inlineTransferContent(tree: Record<string, unknown>, content: PhisSiteTransferContent) {
  if (!Array.isArray(tree.contentWidgets)) return tree;
  return {
    ...tree,
    contentWidgets: tree.contentWidgets.map((widget: unknown) => {
      if (!isPhiRecord(widget) || typeof widget.id !== "string") return widget;
      const binding = widget.contentBinding;
      const entry = content[widget.id];
      if (!entry || !isPhiRecord(binding) || typeof binding.sourceField !== "string") return widget;
      const config = isPhiRecord(widget.config) ? widget.config : {};
      return { ...widget, config: { ...config, [binding.sourceField]: entry.value } };
    }),
  };
}

/** What an import would write, each with the Area whose catalog reads it, named as Core's plan names it. */
function listImportTrees(file: PhisSiteTransferFile, wanted: (part: string) => boolean) {
  const trees: Array<{ scope: string; area: string; body: Record<string, unknown> }> = [];
  const { modules, structure, pages } = file.parts;
  if (modules && wanted("modules")) {
    for (const [area, entry] of Object.entries(modules.areas)) {
      trees.push({ scope: `modules:${area}`, area, body: { area, config: entry.config } });
    }
  }
  if (structure && wanted("structure")) {
    for (const [area, entry] of Object.entries(structure.areas)) {
      trees.push({ scope: `structure:${area}`, area, body: inlineTransferContent(entry.tree, entry.content) });
    }
  }
  if (pages && wanted("pages")) {
    for (const page of pages.pages) {
      trees.push({
        scope: formatPhisSiteTransferPageScope(page),
        area: page.area,
        body: inlineTransferContent(page.tree, page.content),
      });
    }
  }
  return trees;
}

/** What Core reads of an import; the Site holds the body to it before anybody is authenticated. */
const IMPORT_BODY_MAX_BYTES = 32 * 1024 * 1024;

/**
 * The import's body from a clone, at most `IMPORT_BODY_MAX_BYTES`: refused by `content-length` before
 * anything is read, and counted while reading where that is absent or says less than what comes.
 * `value` is `undefined` for a body that cannot be read as JSON.
 */
async function readImportBody(request: NextRequest): Promise<{ tooLarge: true } | { tooLarge: false; value: unknown }> {
  if (Number(request.headers.get("content-length") ?? "0") > IMPORT_BODY_MAX_BYTES) return { tooLarge: true };
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    const reader = request.clone().body?.getReader();
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > IMPORT_BODY_MAX_BYTES) {
        // Not awaited: one branch of a tee finishes cancelling only when the other one does.
        void reader.cancel().catch(() => undefined);
        return { tooLarge: true };
      }
      chunks.push(value);
    }
    return { tooLarge: false, value: JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown };
  } catch {
    return { tooLarge: false, value: undefined };
  }
}

/**
 * The same refusal for an import (`PhisSiteImportInput`): Area by Area over the Modules, structure and
 * Pages of the file, those `parts` names where it is given, each against its Area's catalog. The answer
 * names the place (`scope`). A dry run is checked too, so it says what the import would be refused for.
 *
 * The file is read with the reader Core reads it with: what this Site cannot read it cannot check, and is
 * refused -- a body past 32 MiB (413) or one that is no JSON object (400) included, so that nothing goes
 * to Core unchecked. An Area this Site does not host is refused for the same reason.
 *
 * The content a file carries on no stored tree (`contents` of the `pages` and `structure` parts) passes: it is a
 * value on a preset Widget's id with no Widget config beside it, so there is nothing for a `parseConfig` to
 * read. Whether the storage fits that Widget's binding is not checked either, which would take building every
 * preset; whether the Module is built on the target is Core's plan.
 */
export async function validatePhiCmsImport(
  request: NextRequest,
  loadAreaBridge: PhiSiteAreaBridgeLoader,
): Promise<Response | null> {
  // Only a POST writes; anything else is Core's to answer.
  if (request.method !== "POST") return null;
  const read = await readImportBody(request);
  if (read.tooLarge) return jsonResponse({ error: "Request body too large.", code: "too_large" }, 413);
  const body = read.value;
  if (!isPhiRecord(body)) return jsonResponse({ error: "The body must be a JSON object." }, 400);
  let file: PhisSiteTransferFile;
  try {
    file = readPhisSiteTransferFile(body.file);
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : String(error) }, 400);
  }
  const parts = Array.isArray(body.parts) ? body.parts : null;
  for (const tree of listImportTrees(file, (part) => parts === null || parts.includes(part))) {
    const bridge = isPhiCmsAreaKey(tree.area) ? await loadAreaBridge(tree.area) : null;
    if (!bridge) {
      return jsonResponse({
        error: `${tree.scope}: this Site does not host the Area "${tree.area}", so its configs cannot be checked.`,
        code: "invalid-config",
        scope: tree.scope,
      }, 422);
    }
    const refusal = await refuseUnreadableConfig(tree.body, bridge.runtimeModuleCatalog, tree.scope);
    if (refusal) return refusal;
  }
  return null;
}
