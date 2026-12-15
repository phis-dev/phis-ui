import "server-only";

import { PHI_PUBLIC_LOGIN_ROUTE_IDENTITY } from "../constants/public-login-route";
import { resolvePhiLinkHref } from "../helpers/link-target";
import { withPhiLoginNext } from "../helpers/login-href";
import type { PhiBlockRuntime } from "../types";
import { createPhiPageReference } from "../types/references";
import { resolvePhiLinkTargetReferences } from "./cms-link-targets";

/**
 * Where a visitor signs in on this Site, as the Site's own route table answers it, or `null` where nobody
 * owns the sign-in Page (the Auth Module is switched off) -- a Module draws no link then, as for any Page
 * that does not resolve.
 *
 * The Page is asked for by its identity (`PHI_PUBLIC_LOGIN_ROUTE_IDENTITY`), the same one the Area guard
 * looks up, never by `/login`: the path is the Site's to assign. The answer is locale-correct. `next` is the
 * Page to come back to after signing in, checked and attached by `withPhiLoginNext`, which is also what a
 * client half uses once it knows the current location.
 *
 * One round trip per call; a Widget that draws several links resolves once and reuses the answer.
 */
export async function resolvePhiLoginHref(
  runtime: Pick<PhiBlockRuntime, "site" | "locale" | "area" | "viewer">,
  options: { next?: string | null } = {},
): Promise<string | null> {
  const reference = createPhiPageReference({ kind: "module", ...PHI_PUBLIC_LOGIN_ROUTE_IDENTITY });
  const target = { kind: "page", reference, area: "public" } as const;
  const resolved = await resolvePhiLinkTargetReferences(
    new Map([["linkTarget", { reference, area: "public" }]]),
    runtime,
  );
  const href = resolvePhiLinkHref(target, resolved)?.href;
  return href ? withPhiLoginNext(href, options.next) : null;
}
