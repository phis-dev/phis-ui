/*
 * The texts of the Page the Pages workspace shows, as it holds and sends them. Pure, so the rules are
 * read and tested apart from the screen. The workspace keeps them in its own state: nothing here is the
 * Builder's store, and nothing but the bound value ever leaves a field.
 */

import {
  createPhiResponseReader,
  requirePhiField,
  type PhiConfigReader,
} from "../../../../components/widgets/config/strict-config-reader";

export type PhiEditorTextStorage = "text" | "markdown" | "html" | "asset";

export type PhiEditorTextWriter = { userId: number | null; name: string };

export type PhiEditorPageTextValue = string | number | null;

/** What Core answers about one bound Widget's content (`GET /api/site/editor/content`). */
export type PhiEditorContentState = {
  instanceId: string;
  contentId: number;
  currentVersionId: number | null;
  publishedVersionId: number | null;
  submittedVersionId: number | null;
  /** Taken off the live Site; only publishing this content by itself puts it back. */
  withdrawn: boolean;
  value: PhiEditorPageTextValue;
  writtenBy: PhiEditorTextWriter | null;
  writtenAt: string | null;
};

export type PhiEditorPageText = {
  instanceId: string;
  /** The Widget's name in the tree, for a list that shows it apart from the Page. */
  label: string;
  storage: PhiEditorTextStorage;
  /** The config field the Widget keeps its content in: the only one a field may change. */
  sourceField: string;
  fontSize: string | null;
  fontFamily: string | null;
  value: PhiEditorPageTextValue;
  savedValue: PhiEditorPageTextValue;
  /** Null where nobody has written content for the Widget yet. */
  contentId: number | null;
  versionId: number | null;
  publishedVersionId: number | null;
  submittedVersionId: number | null;
  withdrawn: boolean;
  writtenBy: PhiEditorTextWriter | null;
  writtenAt: string | null;
  /** Somebody else's version a save ran into; it stands until "Use theirs" or "Keep mine". */
  conflict: PhiEditorContentState | null;
  /** Raised when the field has to take `value` anew, as an editor that only reads its start value must. */
  reloadKey: number;
};

export type PhiEditorContentItem = { contentId: number; versionId: number };

/** The most contents one submit or publish names (phis-server). */
const PHI_EDITOR_CONTENT_ITEMS_LIMIT = 200;

/**
 * The bound value out of what an editor hands back: the one field the Widget keeps content in, and
 * nothing else. A picker that also states a variant or a size speaks about the structure, which is not
 * the Author's, so it is dropped here. `undefined` where the patch says nothing about the content.
 */
export function readPhiEditorBoundPatch(
  patch: Readonly<Record<string, unknown>>,
  sourceField: string,
): string | number | undefined {
  const value = patch[sourceField];
  return typeof value === "string" || typeof value === "number" ? value : undefined;
}

export function isPhiEditorTextDirty(text: PhiEditorPageText) {
  return text.value !== text.savedValue;
}

/** Takes what Core says about a text; words typed and not yet saved stay. */
export function applyPhiEditorContentState(
  text: PhiEditorPageText,
  state: PhiEditorContentState,
): PhiEditorPageText {
  const dirty = isPhiEditorTextDirty(text);
  return {
    ...text,
    contentId: state.contentId,
    // A dirty text keeps the version it builds on, so the next save says what it was written against.
    versionId: dirty ? text.versionId : state.currentVersionId,
    publishedVersionId: state.publishedVersionId,
    submittedVersionId: state.submittedVersionId,
    withdrawn: state.withdrawn,
    writtenBy: state.writtenBy,
    writtenAt: state.writtenAt,
    value: dirty ? text.value : state.value,
    savedValue: dirty ? text.savedValue : state.value,
    // Words written elsewhere reach a field that only reads its start value by mounting it anew.
    reloadKey: !dirty && state.value !== text.value ? text.reloadKey + 1 : text.reloadKey,
  };
}

function toItem(text: PhiEditorPageText): PhiEditorContentItem | null {
  return text.contentId != null && text.versionId != null
    ? { contentId: text.contentId, versionId: text.versionId }
    : null;
}

/** The texts whose current version is not the published one. */
export function listPhiEditorUnpublishedTexts(texts: readonly PhiEditorPageText[]) {
  return texts.filter((text) => toItem(text) != null && text.versionId !== text.publishedVersionId);
}

/** What "Publish" takes along: a withdrawn text goes live by being published by itself, never with its Page. */
export function listPhiEditorPublishTexts(texts: readonly PhiEditorPageText[]) {
  return listPhiEditorUnpublishedTexts(texts).filter((text) => !text.withdrawn);
}

/** What "Submit" puts forward: every unpublished text that does not wait already. */
export function listPhiEditorSubmitTexts(texts: readonly PhiEditorPageText[]) {
  return listPhiEditorUnpublishedTexts(texts).filter((text) => text.submittedVersionId !== text.versionId);
}

/**
 * Of the texts to publish, those the question is about: a published version exists and somebody else
 * wrote the current one, so leaving it out keeps that version live. A text never published is always
 * published. A version without a writer counts as another's.
 */
export function listPhiEditorTextsByOthers(texts: readonly PhiEditorPageText[], viewerUserId: number | null) {
  return texts.filter((text) =>
    text.publishedVersionId != null &&
    (text.writtenBy?.userId == null || viewerUserId == null || text.writtenBy.userId !== viewerUserId));
}

export function buildPhiEditorContentItemChunks(texts: readonly PhiEditorPageText[]) {
  const items = texts.flatMap((text) => toItem(text) ?? []);
  const chunks: PhiEditorContentItem[][] = [];
  for (let start = 0; start < items.length; start += PHI_EDITOR_CONTENT_ITEMS_LIMIT) {
    chunks.push(items.slice(start, start + PHI_EDITOR_CONTENT_ITEMS_LIMIT));
  }
  return chunks;
}

function readNullable<T>(reader: PhiConfigReader, key: string, expected: string, is: (value: unknown) => value is T) {
  const value = reader.record[key];
  return value === null || is(value) ? value : reader.fail(key, expected);
}

const isInteger = (value: unknown): value is number => Number.isInteger(value);
const isString = (value: unknown): value is string => typeof value === "string";
const isValue = (value: unknown): value is string | number => isString(value) || isInteger(value);

/** One content as the Editor's read answers it; any other shape is an error, never a content less. */
function readPhiEditorContentState(reader: PhiConfigReader): PhiEditorContentState {
  const version = (key: string) => readNullable(reader, key, "a whole number or null", isInteger);
  return {
    instanceId: requirePhiField(reader, "instanceId", "a text", reader.string),
    contentId: requirePhiField(reader, "contentId", "a whole number", reader.integer),
    currentVersionId: version("currentVersionId"),
    publishedVersionId: version("publishedVersionId"),
    submittedVersionId: version("submittedVersionId"),
    withdrawn: requirePhiField(reader, "withdrawn", "true or false", reader.boolean),
    value: readNullable(reader, "value", "a text, a whole number or null", isValue),
    writtenBy: reader.object("currentWrittenBy", (writer) => ({
      userId: writer.integer("userId") ?? null,
      name: writer.string("name") || writer.string("email") || "",
    })) ?? null,
    writtenAt: reader.string("currentWrittenAt") ?? null,
  };
}

/** The answer of `GET /api/site/editor/content`, by instance id. */
export function readPhiEditorContentStates(answer: unknown) {
  const reader = createPhiResponseReader(answer, "The content read");
  const states = requirePhiField(reader, "contents", "a list", (key) => reader.list(key, readPhiEditorContentState));
  return new Map(states.map((state) => [state.instanceId, state]));
}
