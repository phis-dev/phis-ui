import {
  createPhiResponseReader,
  requirePhiField,
  type PhiConfigReader,
} from "../../../../components/widgets/config/strict-config-reader";
import {
  PHI_EDITOR_PAGES_AREA_PARAM,
  PHI_EDITOR_PAGES_PAGE_PARAM,
  PHI_EDITOR_PAGES_PATH,
  PHI_EDITOR_PAGES_SHELL_VALUE,
} from "../ids";
import { toPhiCmsTextWords } from "../../../../helpers/cms-text-words";
import { createPhiPageReference } from "../../../../types/references";

/*
 * Core's rows of `GET /api/site/editor/texts` as the Table and its dialog read them. Kept apart from the
 * Provider so it is read and tested without one.
 */

export type PhiEditorTextRow = {
  id: number;
  instanceId: string;
  storage: "text" | "html" | "markdown";
  /** The words for the list: markup left out. */
  text: string;
  /** The words as written, which the dialog edits. */
  value: string;
  where: string;
  area: string;
  /** Core's word for it; a withdrawn text that stands submitted is `submitted`. */
  state: "draft" | "submitted" | "published" | "withdrawn";
  withdrawn: boolean;
  writtenBy: string;
  writtenAt: string;
  baseVersionId: number;
  canSubmit: boolean;
  canPublish: boolean;
  /** A submission stands: a Publisher sends it back, everybody else withdraws it (the same request). */
  canSendBack: boolean;
  /** A version is on the live Site, whatever the state says: a newer draft or a submission may stand over it. */
  canTakeOffLive: boolean;
  /** The Pages workspace on the Page or shell that shows the text; empty where the place names none. */
  pageHref: string;
};

/** How much of a text one row shows. */
const PHI_EDITOR_TEXT_PREVIEW_LENGTH = 200;

function toPreview(storage: string, value: string) {
  const line = toPhiCmsTextWords(value, storage);
  return line.length > PHI_EDITOR_TEXT_PREVIEW_LENGTH ? `${line.slice(0, PHI_EDITOR_TEXT_PREVIEW_LENGTH)}…` : line;
}

/** The Pages workspace on a Page or a shell; none for the Builder's own, which it does not offer. */
export function buildPhiEditorPagesHref(area: string, page: string) {
  if (area === "builder") return "";
  const params = new URLSearchParams({
    [PHI_EDITOR_PAGES_AREA_PARAM]: area,
    [PHI_EDITOR_PAGES_PAGE_PARAM]: page,
  });
  return `${PHI_EDITOR_PAGES_PATH}?${params.toString()}`;
}

/** Where a text is shown, as Core answers it: a Page, an Area's shell, or nowhere known. */
export function readPhiEditorTextPlace(reader: PhiConfigReader) {
  const place = reader.object("place", (entry) => {
    const scope = requirePhiField(entry, "scope", "page or area", (key) => entry.oneOf(key, ["page", "area"]));
    const area = requirePhiField(entry, "area", "a text", entry.string);
    if (scope === "area") {
      return { area, where: area, href: buildPhiEditorPagesHref(area, PHI_EDITOR_PAGES_SHELL_VALUE) };
    }
    const address = entry.string("path") || entry.string("presetKey");
    const pageScopeId = entry.integer("pageScopeId");
    const ownerModuleId = entry.string("ownerModuleId");
    const presetKey = entry.string("presetKey");
    // A Module's Page is named by its identity, stored or not; a Page the Site made by its scope.
    const reference = ownerModuleId && presetKey
      ? createPhiPageReference({ kind: "module", ownerModuleId, presetKey })
      : pageScopeId === undefined ? null : createPhiPageReference({ kind: "site", pageScopeId });
    return {
      area,
      where: address ? `${area} · ${address}` : area,
      href: reference === null ? "" : buildPhiEditorPagesHref(area, reference),
    };
  });
  return place ?? { area: "", where: "", href: "" };
}

/** One row of Core's answer; a row of any other shape is an error, never a row less. */
export function toPhiEditorTextRow(item: unknown): PhiEditorTextRow {
  const reader = createPhiResponseReader(item, "The Texts list");
  const integer = (key: string) => requirePhiField(reader, key, "a whole number", reader.integer);
  const contentId = integer("contentId");
  const currentVersionId = integer("currentVersionId");
  const publishedVersionId = reader.integer("publishedVersionId") ?? null;
  const submittedVersionId = reader.integer("submittedVersionId") ?? null;
  const storage = requirePhiField(reader, "storage", "text, html or markdown",
    (key) => reader.oneOf(key, ["text", "html", "markdown"]));
  const state = requirePhiField(reader, "state", "draft, submitted, published or withdrawn",
    (key) => reader.oneOf(key, ["draft", "submitted", "published", "withdrawn"]));
  const withdrawn = requirePhiField(reader, "withdrawn", "true or false", reader.boolean);
  // Words may be empty, which the reader would take for a missing field.
  const value = typeof reader.record.value === "string" ? reader.record.value : reader.fail("value", "a text");
  const writtenBy = reader.object("writtenBy",
    (person) => person.string("name") || person.string("email") || "") ?? "";
  const place = readPhiEditorTextPlace(reader);
  const unpublished = publishedVersionId !== currentVersionId;
  return {
    id: contentId,
    instanceId: requirePhiField(reader, "instanceId", "a text", reader.string),
    storage,
    text: toPreview(storage, value),
    value,
    where: place.where,
    area: place.area || "public",
    state,
    withdrawn,
    writtenBy,
    writtenAt: requirePhiField(reader, "writtenAt", "a text", reader.string),
    baseVersionId: currentVersionId,
    canSubmit: unpublished && submittedVersionId !== currentVersionId,
    canPublish: unpublished,
    canSendBack: submittedVersionId !== null,
    canTakeOffLive: publishedVersionId !== null,
    pageHref: place.href,
  };
}
