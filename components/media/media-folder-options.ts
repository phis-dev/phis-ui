import type { PhiMediaAssetFolder } from "../../types/media";
import { isPhiMediaFolderLocked } from "./media-folder-lock";

/*
 * Folders as the media Controls offer them: a tree, a path of ids, a cascader value, and back. Pure
 * functions over the folder list, shared by every binding that lets somebody pick a folder -- the
 * picker, the upload, the gallery -- and by the Asset Module's own Controller.
 */

export function buildPhiMediaFolderOptions(folders: PhiMediaAssetFolder[]) {
  const byParentId = new Map<number | null, PhiMediaAssetFolder[]>();
  for (const folder of folders) {
    const bucket = byParentId.get(folder.parentId) ?? [];
    bucket.push(folder);
    byParentId.set(folder.parentId, bucket);
  }

  for (const bucket of byParentId.values()) {
    bucket.sort((left, right) => left.sortOrder - right.sortOrder || left.id - right.id);
  }

  function visit(folder: PhiMediaAssetFolder): {
    value: number;
    label: string;
    children?: ReturnType<typeof visit>[];
  } {
    const children = (byParentId.get(folder.id) ?? []).map((child) => visit(child));
    return children.length > 0
      ? { value: folder.id, label: folder.name, children }
      : { value: folder.id, label: folder.name };
  }

  return (byParentId.get(null) ?? []).map((folder) => visit(folder));
}

type PhiMediaFoldersById = ReadonlyMap<number, PhiMediaAssetFolder>;

function indexPhiMediaFolders(folders: PhiMediaAssetFolder[]): PhiMediaFoldersById {
  return new Map(folders.map((folder) => [folder.id, folder] as const));
}

function walkPhiMediaFolderPath(byId: PhiMediaFoldersById, folderId: number | null) {
  const path: number[] = [];
  const visited = new Set<number>();
  let currentId: number | null = folderId;

  while (currentId != null) {
    if (visited.has(currentId)) {
      break;
    }
    visited.add(currentId);

    const folder = byId.get(currentId);
    if (!folder) {
      break;
    }

    path.unshift(folder.id);
    currentId = folder.parentId;
  }

  return path;
}

export function buildPhiMediaFolderPathById(folders: PhiMediaAssetFolder[], folderId: number | null) {
  return folderId == null ? [] : walkPhiMediaFolderPath(indexPhiMediaFolders(folders), folderId);
}

/** The names of the folders from the root down to `folderId`, read like `buildPhiMediaFolderPathById`. */
export function buildPhiMediaFolderNamesById(folders: PhiMediaAssetFolder[], folderId: number | null) {
  const byId = indexPhiMediaFolders(folders);
  return walkPhiMediaFolderPath(byId, folderId).map((id) => byId.get(id)!.name);
}

function formatPhiMediaFolderValue(path: readonly number[]) {
  return path.length > 0 ? `/${path.join("/")}` : "/";
}

export function buildPhiMediaFolderValueById(folders: PhiMediaAssetFolder[], folderId: number | null) {
  return formatPhiMediaFolderValue(buildPhiMediaFolderPathById(folders, folderId));
}

/**
 * A locked Folder is drawn with a lock, and named so where the caller has the word for it: the option's
 * description is the hint every option row carries. It stays selectable -- a locked Folder is still read,
 * only what it holds does not change.
 */
export function buildPhiMediaFolderCascaderOptions(
  folders: PhiMediaAssetFolder[],
  presentation?: { lockedLabel?: string },
) {
  const byId = indexPhiMediaFolders(folders);
  const paths = new Map(folders.map((folder) => [folder.id, walkPhiMediaFolderPath(byId, folder.id)] as const));
  return [...folders]
    .sort((left, right) =>
      paths.get(left.id)!.length - paths.get(right.id)!.length ||
      left.sortOrder - right.sortOrder || left.id - right.id)
    .map((folder) => {
      const option = { value: formatPhiMediaFolderValue(paths.get(folder.id)!), label: folder.name };
      if (!isPhiMediaFolderLocked(folder)) return option;
      return {
        ...option,
        icon: "lock",
        ...(presentation?.lockedLabel ? { description: presentation.lockedLabel } : {}),
      };
    });
}

/**
 * Every Folder as a choice by its id, for a setting that names one: its own name, and the Folder it
 * stands in as its `parentValue`, so a cascader shows the tree and a Folder that holds others can be
 * chosen itself.
 */
export function buildPhiMediaFolderChoiceOptions(folders: readonly PhiMediaAssetFolder[]) {
  return [...folders]
    .sort((left, right) => left.name.localeCompare(right.name) || left.id - right.id)
    .map((folder) => ({
      value: String(folder.id),
      label: folder.name,
      ...(folder.parentId == null ? {} : { parentValue: String(folder.parentId) }),
    }));
}

export function resolvePhiMediaFolderIdFromValue(folders: PhiMediaAssetFolder[], value: string | null | undefined) {
  const trimmed = value?.trim() ?? "";
  if (!trimmed || trimmed === "/") {
    return null;
  }

  const lastSegment = trimmed.split("/").filter(Boolean).at(-1);
  if (!lastSegment) {
    return null;
  }

  const folderId = Number(lastSegment);
  return Number.isInteger(folderId) && folders.some((folder) => folder.id === folderId) ? folderId : null;
}

export function combinePhiMediaFlagValues(presentationFlags: number[]) {
  return presentationFlags.reduce((accumulator, flag) => accumulator | flag, 0);
}
