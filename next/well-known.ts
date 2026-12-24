import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { PHIS_SITE_KEY_HEADER } from "@phis/contracts/http";

import { logRuntimeEvent } from "../net/log";
import { getPhiInternalApiTimeoutMs } from "../helpers/site-runtime";
import { readPhiServerApiCredentials } from "../helpers/phis-server-credentials";
import { PHIS_UI_USER_AGENT } from "../helpers/site-api";

const PHI_WELL_KNOWN_ROOT = "/.well-known";

/** The account's security page of the Auth Module; only the Public Area carries a locale prefix. */
const PHI_CHANGE_PASSWORD_TARGET = "/app/phis/ui/settings/security";

/**
 * One segment of a name, as Core stores it. Nothing with `%`, no empty segment and none that starts with a
 * dot reaches Core, so no spelling of a path can name another Core route. Length and depth are Core's.
 */
const NAME_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u;

export function isPhiWellKnownPath(pathname: string) {
  return pathname === PHI_WELL_KNOWN_ROOT || pathname.startsWith(`${PHI_WELL_KNOWN_ROOT}/`);
}

function notFound() {
  return new NextResponse(null, { status: 404 });
}

/**
 * `/.well-known/<name>`: the Site's files that prove control of its domain, which Core keeps and this process
 * answers on every hostname it is served on. No locale, no cookie, no access record, and never a redirect on
 * Core's answer -- the fetchers of these files follow none.
 *
 * `change-password` is the one address that is a redirect (the W3C's). `acme-challenge` is the web server's
 * to answer before the Site is asked.
 */
export async function answerPhiWellKnownRequest(request: NextRequest, siteKey: string) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new NextResponse(null, { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const name = request.nextUrl.pathname.slice(PHI_WELL_KNOWN_ROOT.length + 1);
  if (name === "change-password") {
    return NextResponse.redirect(new URL(PHI_CHANGE_PASSWORD_TARGET, request.url), 302);
  }
  const segments = name.split("/");
  if (!segments.every((segment) => NAME_SEGMENT.test(segment)) || segments[0]!.toLowerCase() === "acme-challenge") {
    return notFound();
  }

  const { apiBaseUrl, internalToken } = readPhiServerApiCredentials();
  try {
    const answer = await fetch(`${apiBaseUrl}/api/v1/site/well-known/${segments.join("/")}`, {
      // This package's own name, never the visitor's: Core refuses agents that call themselves bots.
      headers: {
        authorization: `Bearer ${internalToken}`,
        [PHIS_SITE_KEY_HEADER]: siteKey,
        "user-agent": PHIS_UI_USER_AGENT,
      },
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(getPhiInternalApiTimeoutMs()),
    });
    if (answer.status === 404) return notFound();
    const contentType = answer.headers.get("content-type");
    if (answer.status !== 200 || !contentType) {
      throw new Error(`Core answered ${answer.status}.`);
    }
    const bytes = await answer.arrayBuffer();
    return new NextResponse(request.method === "HEAD" ? null : bytes, {
      headers: {
        "content-type": contentType,
        "content-length": String(bytes.byteLength),
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; sandbox",
        "cache-control": "public, max-age=300",
      },
    });
  } catch (error) {
    logRuntimeEvent("error", "site.well_known.failed", {
      area: "proxy",
      message: "A .well-known file could not be read from Core.",
      path: request.nextUrl.pathname,
      error,
    });
    return new NextResponse(null, { status: 502 });
  }
}
