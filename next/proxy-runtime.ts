import "server-only";

import type { NextRequest } from "next/server";
import { PHIS_RELAY_TOKEN_HEADER } from "@phis/contracts/http";

import {
  getPhiInternalApiTimeoutMs,
  readPhiSiteRuntimeConfigSync,
} from "../helpers/site-runtime";
import { PHIS_SITE_KEY_HEADER } from "../constants/http-headers";
import { readPhiServerApiCredentials } from "../helpers/phis-server-credentials";

import { readHeaderList, readPhiSiteClientIp, resolvePhiSiteTrustedProxyHops } from "./proxy-client-ip";

export { readPhiSiteClientIp } from "./proxy-client-ip";
export { readPhiMemberTokenRelay } from "./member-token-relay";

const HOP_BY_HOP_HEADERS = new Set(["connection", "content-length", "host"]);

/**
 * The browser's `accept-encoding` is its agreement with the Site, not with Core: encoding is each hop's
 * own. The Site's `fetch` negotiates its own and decodes, and the answer is compressed again towards the
 * browser by the runtime or nginx. Passed on, it let Core answer in an encoding this hop had not chosen.
 */
const ENCODING_NEGOTIATION_HEADER = "accept-encoding";

/** Headers Core reads as statements about the Site or the caller's standing. None may come from outside. */
const PHIS_HEADER_PREFIX = "x-phis-";

/**
 * Headers that say where the request came from. The Site states these itself, so whatever a caller sent
 * under these names stops here -- `x-real-ip` and `forwarded` included, which Core would otherwise read
 * where the Site sets no `x-forwarded-for`.
 */
const FORWARDING_HEADER_PREFIX = "x-forwarded-";
const FORWARDING_HEADERS = new Set(["forwarded", "x-real-ip"]);

export function getPhiNextUpstreamBaseUrl() {
  return readPhiSiteRuntimeConfigSync().phis.apiBaseUrl;
}

export function getPhiNextProxyTimeoutMs() {
  return getPhiInternalApiTimeoutMs();
}

/**
 * The scheme the browser used. Behind our proxy that is what the nearest proxy wrote (nginx sets it with
 * `$scheme`; one that appends puts its own value last); with no proxy it is the request's own, which is
 * what Next derives from the socket.
 */
export function readPhiSiteForwardedProto(request: NextRequest) {
  if (resolvePhiSiteTrustedProxyHops() > 0) {
    const stated = readHeaderList(request.headers, "x-forwarded-proto").at(-1)?.toLowerCase();
    if (stated === "http" || stated === "https") return stated;
  }
  return request.nextUrl.protocol.replace(":", "") || "https";
}

/**
 * What a Site forwards upstream, and what it must not.
 *
 * The Site key comes from the Site's own configuration rather than from the request, which is the whole
 * reason a door on the Site is worth having: a caller from outside cannot state which Site it means, and
 * a webhook sender could not be told to.
 *
 * `internalToken: false` is for a door that faces outward. The internal token says "this came from
 * inside" and travels on every other proxy because every other proxy carries the Site's own work; a
 * request that arrived from the open internet must not pick it up on the way through, or Core loses the
 * one distinction it has between the two. Such a door states the key as `x-phis-relay-token` instead,
 * which says who relays and nothing about who asks: Core's transport host, the way in for a Site on
 * another machine, lets an Add-on hook through for the Site's key and nobody else.
 */
export function buildPhiNextProxyHeaders(
  request: NextRequest,
  userAgent: string,
  options?: { internalToken?: boolean },
) {
  const runtimeConfig = readPhiSiteRuntimeConfigSync();
  const headers = new Headers();

  /*
   * Nothing a caller sends may speak for this Site. Core reads the Site from `x-phis-site-key` and the
   * caller's standing from the token headers, and one internal token serves every Site of an installation
   * -- so a forwarded `x-phis-site-key` made this Site's door a door to any other Site, carrying the
   * internal token with it. Every `x-phis-*` header and `authorization` are therefore dropped here and
   * only this Site's own values are set below. The forwarding headers likewise: Core keys rate limits
   * and the address recorded at login on them.
   */
  request.headers.forEach((value, key) => {
    const name = key.toLowerCase();
    if (
      !HOP_BY_HOP_HEADERS.has(name) &&
      name !== ENCODING_NEGOTIATION_HEADER &&
      !name.startsWith(PHIS_HEADER_PREFIX) &&
      name !== "authorization" &&
      !name.startsWith(FORWARDING_HEADER_PREFIX) &&
      !FORWARDING_HEADERS.has(name)
    ) {
      headers.set(key, value);
    }
  });

  if (!runtimeConfig.site.key) {
    throw new Error("The Site runtime config names no site.key; a proxy cannot say which Site it serves.");
  }
  headers.set(PHIS_SITE_KEY_HEADER, runtimeConfig.site.key);

  // A hook door faces outward and forwards no token: a request from the open internet must not pick up
  // the claim "this came from inside" on the way through.
  const { internalToken } = readPhiServerApiCredentials();
  if (internalToken) {
    if (options?.internalToken === false) {
      headers.set(PHIS_RELAY_TOKEN_HEADER, internalToken);
    } else {
      headers.set("authorization", `Bearer ${internalToken}`);
    }
  }

  headers.set("x-forwarded-host", request.headers.get("host") ?? "localhost");
  headers.set("x-forwarded-proto", readPhiSiteForwardedProto(request));
  // One entry, the address the Site vouches for. None where it vouches for nothing: Core then records no
  // address rather than one a caller chose.
  const clientIp = readPhiSiteClientIp(request.headers);
  if (clientIp) {
    headers.set("x-forwarded-for", clientIp);
  }

  /*
   * A range names bytes of the representation as stored. The Site hands the browser decoded bytes, so
   * what it asks Core for must be the bytes themselves: `identity`, or a range into a compressed body
   * would be cut out of the compressed stream and decoded into nothing.
   */
  if (headers.has("range")) {
    headers.set(ENCODING_NEGOTIATION_HEADER, "identity");
  }

  if (!headers.has("user-agent")) {
    headers.set("user-agent", userAgent);
  }

  return headers;
}
