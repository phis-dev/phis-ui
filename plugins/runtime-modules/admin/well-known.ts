import { isPhiRecord } from "../../../helpers/is-record";

/*
 * A Site's `.well-known` files as the Admin's page speaks of them (phis-server
 * `/api/site/admin/well-known`). Core owns every rule about a name, a type and the content; only the size is
 * checked before a file is read here, so a large one is not read and encoded to be refused.
 */

export const PHI_WELL_KNOWN_PATH = "/api/site/admin/well-known";

/** Core's `PHIS_SITE_WELL_KNOWN_MAX_BYTES`. */
export const PHI_WELL_KNOWN_MAX_BYTES = 128 * 1024;

/** The content types Core takes; a name that fixes its type needs none. */
export const PHI_WELL_KNOWN_CONTENT_TYPES = [
  "application/json",
  "text/plain; charset=utf-8",
  "application/xml",
  "application/octet-stream",
] as const;

/** One file's address: the name's own slashes are path segments, everything else is encoded. */
export function buildPhiWellKnownFileUrl(name: string) {
  return `${PHI_WELL_KNOWN_PATH}/${name.split("/").map(encodeURIComponent).join("/")}`;
}

/** A `.` or `..` part: the request would resolve it away before Core reads the name. */
export function hasPhiWellKnownDotSegment(name: string) {
  return name.split("/").some((segment) => segment === "." || segment === "..");
}

/*
 * The names of the Table's last read, so the upload dialog can ask before it replaces one of them without
 * asking Core again. Written by the Table's Provider in the browser only.
 */
let listedNames: ReadonlySet<string> = new Set();

export function setPhiWellKnownListedNames(names: Iterable<string>) {
  listedNames = new Set(names);
}

export function isPhiWellKnownNameListed(name: string) {
  return listedNames.has(name);
}

export function encodePhiBase64(bytes: Uint8Array) {
  let binary = "";
  // In slices: a whole file as arguments of one call overflows the stack.
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

/** The list answer as rows, or null where it is malformed. */
export function readPhiWellKnownRows(payload: unknown) {
  if (!isPhiRecord(payload) || !Array.isArray(payload.files)) return null;
  const rows = [];
  for (const file of payload.files) {
    if (!isPhiRecord(file) || typeof file.name !== "string" || !file.name
      || typeof file.contentType !== "string" || typeof file.bytes !== "number" || typeof file.updatedAt !== "string") {
      return null;
    }
    rows.push({ name: file.name, contentType: file.contentType, bytes: file.bytes, updatedAt: file.updatedAt });
  }
  return rows;
}

/** A refusal in the Page's words by its `code`, else the `failed` sentence. */
export function readPhiWellKnownRefusal(payload: unknown, words: Readonly<Record<string, string>>) {
  const code = isPhiRecord(payload) && typeof payload.code === "string" ? payload.code : "";
  return { code: code || "failed", message: words[code] ?? words.failed ?? code };
}
