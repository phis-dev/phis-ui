import { createPhiResponseReader } from "../../../../components/widgets/config/strict-config-reader";
import { PHI_EDITOR_PAGES_SHELL_VALUE } from "../ids";
import { toPhiCmsTextWords } from "../../../../helpers/cms-text-words";
import { createPhiPageReference } from "../../../../types/references";
import { buildPhiEditorPagesHref, readPhiEditorTextPlace } from "./texts-rows";

/*
 * Core's queue (`GET /api/site/editor/releases`, phis-server CONTENT.md, Submission) as the Releases tree
 * table draws it: one row per waiting thing, the texts of a submitted Page or Shell as rows under it, and
 * the request each of a row's two acts makes.
 */

/** One acting request: where it goes and how. Kept per row so an action never reconstructs it. */
export type PhiReleaseAct = { path: string; method: "POST" | "DELETE"; body?: Record<string, unknown> };

export type PhiReleaseRow = Record<string, unknown> & {
  id: string;
  parentId: string | null;
  publish: PhiReleaseAct | null;
  reject: PhiReleaseAct | null;
};

type Item = Record<string, unknown>;

function readText(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function readPerson(value: unknown) {
  const person = (value ?? null) as { name?: unknown; email?: unknown } | null;
  return readText(person?.name) ?? readText(person?.email) ?? "";
}

function joinPlace(area: unknown, address: unknown) {
  return [readText(area), readText(address)].filter(Boolean).join(" · ");
}

/** Where a text stands: its Page's address, or its Area's shell. */
function describeTextPlace(value: unknown) {
  const place = (value ?? {}) as Item;
  return joinPlace(place.area, readText(place.path) ?? place.presetKey);
}

function submittedRoute(kind: string, address: Record<string, unknown>): PhiReleaseAct {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(address)) {
    if (value !== null && value !== undefined) params.set(key, String(value));
  }
  return { path: `/api/site/cms/${kind}/submit?${params.toString()}`, method: "DELETE" };
}

const publishRoute = (kind: string, body: Record<string, unknown>): PhiReleaseAct =>
  ({ path: `/api/site/cms/${kind}/publish`, method: "POST", body });

function publishContent(contentId: unknown, versionId: unknown): PhiReleaseAct {
  return { path: "/api/site/editor/content/publish", method: "POST", body: { items: [{ contentId, versionId }] } };
}

const withdrawContent = (contentId: unknown): PhiReleaseAct =>
  ({ path: `/api/site/editor/content/submit?contentId=${String(contentId)}`, method: "DELETE" });

function row(input: {
  id: string;
  parentId?: string;
  kind: string;
  what: string;
  where?: string;
  by: string;
  at: unknown;
  /** The Pages workspace on what the row releases; empty where it shows none. */
  pageHref?: string;
  change?: string[];
  emptyTexts?: number;
  publish: PhiReleaseAct | null;
  reject: PhiReleaseAct | null;
}): PhiReleaseRow {
  return {
    id: input.id,
    parentId: input.parentId ?? null,
    kind: input.kind,
    what: input.what,
    where: input.where ?? "",
    by: input.by,
    at: input.at,
    pageHref: input.pageHref ?? "",
    change: input.change ?? [],
    emptyTexts: input.emptyTexts ? input.emptyTexts : null,
    publishable: input.publish !== null,
    rejectable: input.reject !== null,
    publish: input.publish,
    reject: input.reject,
  };
}

/** The texts of a submitted Page or Shell: each can be published alone, a submitted one also sent back. */
function textRows(parentId: string, pageHref: string, texts: readonly Item[], imageLabel: string) {
  return texts.map((text) => row({
    id: `${parentId}:text:${String(text.contentId)}`,
    parentId,
    kind: "text",
    what: describeContent(text, imageLabel),
    pageHref,
    by: readPerson(text.writtenBy),
    at: text.writtenAt,
    publish: publishContent(text.contentId, text.versionId),
    reject: text.submitted === true ? withdrawContent(text.contentId) : null,
  }));
}

/** A release's text in words: an image is named as one, not by the number Core previews it with. */
function describeContent(item: Item, imageLabel: string) {
  if (item.storage === "asset") return imageLabel;
  const words = toPhiCmsTextWords(readText(item.preview) ?? "", readText(item.storage) ?? "");
  return words || (readText(item.storage) ?? "");
}

/** What a Page or Shell release names about its texts: the submitted versions the list showed. */
function confirmedVersions(texts: readonly Item[]) {
  return texts.map((text) => text.versionId);
}

function submittedChange(item: Item, change: string[]) {
  return item.draftAhead === true ? [...change, "ahead"] : change;
}

function toRows(item: Item, imageLabel: string): PhiReleaseRow[] {
  const texts = Array.isArray(item.texts) ? item.texts as Item[] : [];
  const submitted = { by: readPerson(item.submittedBy), at: item.submittedAt };
  const revisionId = item.revisionId;
  switch (item.kind) {
    case "content":
      return [row({
        id: `content:${String(item.contentId)}`,
        // A text on its own and one under a Page are the same kind of thing to a reader.
        kind: "text",
        what: describeContent(item, imageLabel),
        where: describeTextPlace(item.place),
        pageHref: readPhiEditorTextPlace(createPhiResponseReader(item, "The Releases list")).href,
        by: readPerson(item.writtenBy),
        at: item.writtenAt,
        publish: publishContent(item.contentId, item.submittedVersionId),
        reject: withdrawContent(item.contentId),
      })];
    case "entry": {
      const entryKind = String(item.entryKind ?? "");
      const base = `/api/site/editor/entries/${encodeURIComponent(entryKind)}`;
      return [row({
        id: `entry:${entryKind}:${String(item.contentId)}`,
        kind: "entry",
        what: readText(item.title) ?? readText(item.slug) ?? "",
        where: entryKind,
        by: readPerson(item.writtenBy),
        at: item.writtenAt,
        publish: {
          path: `${base}/publish`,
          method: "POST",
          body: { contentId: item.contentId, versionId: item.submittedVersionId },
        },
        reject: { path: `${base}/submit?contentId=${String(item.contentId)}`, method: "DELETE" },
      })];
    }
    case "page": {
      const id = `page:${String(revisionId)}`;
      // A Module's Page is named by its preset, which survives a changed path.
      const address = readText(item.ownerModuleId) && readText(item.presetKey)
        ? { area: item.area, ownerModuleId: item.ownerModuleId, presetKey: item.presetKey }
        : { area: item.area, path: item.path };
      const path = readText(item.path) ?? readText(item.presetKey) ?? "";
      const pendingPath = readText(item.pendingPath);
      // A deleted Page has none. A Module's is named by its identity; a Site Page, whose id the queue does
      // not carry, by its path.
      const ownerModuleId = readText(item.ownerModuleId);
      const presetKey = readText(item.presetKey);
      const named = item.change === "delete"
        ? null
        : ownerModuleId && presetKey
          ? createPhiPageReference({ kind: "module", ownerModuleId, presetKey })
          : readText(item.path);
      const pageHref = named ? buildPhiEditorPagesHref(String(item.area ?? ""), named) : "";
      return [
        row({
          id,
          kind: "page",
          what: pendingPath ? `${path} → ${pendingPath}` : path,
          where: readText(item.area) ?? "",
          pageHref,
          ...submitted,
          change: submittedChange(item, [String(item.change)]),
          emptyTexts: Number(item.emptyTexts),
          publish: publishRoute("page", {
            ...address,
            revisionId,
            texts: "submitted",
            confirmedVersionIds: confirmedVersions(texts),
            pendingPath: item.pendingPath ?? null,
          }),
          reject: submittedRoute("page", { ...address, revisionId }),
        }),
        ...textRows(id, pageHref, texts, imageLabel),
      ];
    }
    case "area": {
      const area = String(item.area ?? "");
      if (item.part === "modules") {
        return [row({
          id: `modules:${area}`,
          kind: "modules",
          what: area,
          where: area,
          ...submitted,
          change: submittedChange(item, []),
          publish: publishRoute("area/modules", { area, revisionId, submitted: true }),
          reject: submittedRoute("area/modules", { area, revisionId }),
        })];
      }
      const id = `area:${area}`;
      const address = { area, ownerModuleId: item.ownerModuleId, presetKey: item.presetKey };
      // A release and a withdrawal name the Shell preset the structure stands on.
      const named = readText(item.ownerModuleId) !== null && readText(item.presetKey) !== null;
      const pageHref = buildPhiEditorPagesHref(area, PHI_EDITOR_PAGES_SHELL_VALUE);
      return [
        row({
          id,
          kind: "area",
          what: readText(item.presetKey) ?? area,
          where: area,
          pageHref,
          ...submitted,
          change: submittedChange(item, []),
          emptyTexts: Number(item.emptyTexts),
          publish: named
            ? publishRoute("area", {
                ...address,
                revisionId,
                texts: "submitted",
                confirmedVersionIds: confirmedVersions(texts),
              })
            : null,
          reject: named ? submittedRoute("area", { ...address, revisionId }) : null,
        }),
        ...textRows(id, pageHref, texts, imageLabel),
      ];
    }
    case "navigation":
    case "theme": {
      const kind = item.kind;
      const key = String(item.key ?? "");
      return [row({
        id: `${kind}:${key}`,
        kind,
        what: readText(item.label) ?? key,
        where: kind === "navigation" ? readText(item.area) ?? "" : "",
        ...submitted,
        change: submittedChange(item, []),
        publish: publishRoute(kind, { key, revisionId, submitted: true }),
        reject: submittedRoute(kind, { key, revisionId }),
      })];
    }
    default:
      return [];
  }
}

/** The rows of the queue, a Page's texts straight after it. */
export function buildPhiReleaseRows(items: readonly Item[], imageLabel: string): PhiReleaseRow[] {
  return items.flatMap((item) => toRows(item, imageLabel));
}
