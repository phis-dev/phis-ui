import { readPhiInternalPath } from "./internal-path";

/** The query parameter a sign-in address carries the page to come back to in: `/login?next=/download`. */
export const PHI_LOGIN_NEXT_PARAM = "next";

/**
 * A sign-in address with the way back attached, the shape the Area guard and the Login page already use.
 *
 * `loginHref` is the address the Site gave the login Page (`resolvePhiLoginHref`, `@phis/ui/module/references`);
 * `next` is where the visitor is sent once signed in, read by the same check as the Login page reads it
 * (`readPhiInternalPath`), so an address that leaves this Site never travels. One that fails the check is
 * left off and the plain sign-in address is returned: signing in still works, it just lands on the account's
 * own front page.
 *
 * Client-safe on purpose: a Widget that learns where the visitor is only in the browser appends the way
 * back there, to the address its server half resolved.
 */
export function withPhiLoginNext(loginHref: string, next: string | null | undefined): string {
  const target = readPhiInternalPath(next);
  if (!target) {
    return loginHref;
  }
  const [path, fragment] = loginHref.split("#", 2);
  const separator = path.includes("?") ? "&" : "?";
  const query = new URLSearchParams({ [PHI_LOGIN_NEXT_PARAM]: target }).toString();
  return `${path}${separator}${query}${fragment === undefined ? "" : `#${fragment}`}`;
}
