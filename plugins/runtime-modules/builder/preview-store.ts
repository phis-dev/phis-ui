import {
  PHI_BUILDER_PREVIEW_TTL_MS,
  type PhiBuilderPreviewSnapshot,
  type PhiBuilderPreviewSnapshotId,
} from "./preview-transport";

/** One author's snapshots held at once; the next one drops their oldest. */
export const PHI_BUILDER_PREVIEW_MAX_PER_OWNER = 10;

type PhiBuilderPreviewStoreEntry = {
  owner: string;
  snapshot: PhiBuilderPreviewSnapshot;
  expiresAt: number;
};

const GLOBAL_STORE_KEY = Symbol.for("@phis/ui/builder-preview-store");

function getStore(): Map<PhiBuilderPreviewSnapshotId, PhiBuilderPreviewStoreEntry> {
  const globalScope = globalThis as typeof globalThis & {
    [GLOBAL_STORE_KEY]?: Map<PhiBuilderPreviewSnapshotId, PhiBuilderPreviewStoreEntry>;
  };

  globalScope[GLOBAL_STORE_KEY] ??= new Map();
  return globalScope[GLOBAL_STORE_KEY];
}

function pruneExpiredPreviewSnapshots(now = Date.now()) {
  for (const [id, entry] of getStore()) {
    if (entry.expiresAt <= now) {
      getStore().delete(id);
    }
  }
}

function createPreviewSnapshotId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function savePhiBuilderPreviewSnapshot(
  snapshot: PhiBuilderPreviewSnapshot,
  owner: string,
): PhiBuilderPreviewSnapshotId {
  const now = Date.now();
  pruneExpiredPreviewSnapshots(now);
  // A Map iterates in insertion order, so the first of these are the oldest.
  const owned = [...getStore()].filter(([, entry]) => entry.owner === owner);
  for (const [ownedId] of owned.slice(0, Math.max(0, owned.length - PHI_BUILDER_PREVIEW_MAX_PER_OWNER + 1))) {
    getStore().delete(ownedId);
  }

  const id = createPreviewSnapshotId();
  getStore().set(id, {
    owner,
    snapshot,
    expiresAt: now + PHI_BUILDER_PREVIEW_TTL_MS,
  });

  return id;
}

export function loadPhiBuilderPreviewSnapshot(
  id: string | null | undefined,
): PhiBuilderPreviewSnapshot | null {
  if (!id) {
    return null;
  }

  const now = Date.now();
  const entry = getStore().get(id);

  if (!entry) {
    return null;
  }

  if (entry.expiresAt <= now) {
    getStore().delete(id);
    return null;
  }

  entry.expiresAt = now + PHI_BUILDER_PREVIEW_TTL_MS;
  return entry.snapshot;
}
