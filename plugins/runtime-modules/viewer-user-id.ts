import { isPhiRecord } from "../../helpers/is-record";

/*
 * Apart from the grant vocabulary, so a surface that needs only the signed-in account's id -- the App's
 * Groups page, to leave a group -- carries none of it.
 */
let viewerUserId: Promise<number | null> | null = null;

/**
 * The signed-in account's id, asked once per page load (`/api/auth/me`): a grant surface must not offer
 * a person a change to their own account, which Core refuses (`self`).
 */
export function fetchPhiGrantViewerUserId(): Promise<number | null> {
  viewerUserId ??= fetch("/api/auth/me", { cache: "no-store", credentials: "include", headers: { accept: "application/json" } })
    .then((response) => response.ok ? response.json() : null)
    .then((payload: unknown) => {
      const user = isPhiRecord(payload) && isPhiRecord(payload.user) ? payload.user : null;
      return user && Number.isSafeInteger(user.id) ? user.id as number : null;
    })
    .catch(() => null)
    .then((id: number | null) => {
      // Only an answer naming somebody is kept: a failed or refused one is asked again next time.
      if (id === null) viewerUserId = null;
      return id;
    });
  return viewerUserId;
}
