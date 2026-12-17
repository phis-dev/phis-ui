/*
 * What the Site knows about the proxies in front of it, apart from `proxy-runtime.ts`, so that the Proxy's
 * access records read the caller's address without loading the rest of that file.
 */

/**
 * How many reverse proxies in front of this Site are ours -- the same `TRUST_PROXY` Core reads, with the
 * same convention: unset or `true` is one (the shipped nginx profile, with the runtime bound to
 * `127.0.0.1`), `false` or `0` is none, a number is that many.
 */
export function resolvePhiSiteTrustedProxyHops() {
  const raw = process.env.TRUST_PROXY?.trim().toLowerCase() ?? "";
  if (raw === "false" || raw === "0") return 0;
  if (!raw || raw === "true") return 1;
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

export function readHeaderList(headers: Headers, name: string) {
  return (headers.get(name) ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/**
 * The caller's address as the outermost proxy we run observed it, or null where nothing vouches for one.
 *
 * Route handlers do not see the socket, so the address comes from `X-Forwarded-For`, counted from the
 * right: every proxy appends what it saw, so the first entry is the one a caller writes and the
 * rightmost `n` are our own `n` proxies'. The entry before our own hops is the last one no caller can
 * write past.
 * Core reads the list the same way; the Site hands it a list of exactly that one entry.
 */
export function readPhiSiteClientIp(headers: Headers) {
  const hops = resolvePhiSiteTrustedProxyHops();
  if (hops === 0) return null;
  const forwarded = readHeaderList(headers, "x-forwarded-for");
  // A chain shorter than the hops we claim did not come the way we think; nothing in it is vouched for.
  if (forwarded.length >= hops) return forwarded[forwarded.length - hops] ?? null;
  // Only where the list is absent: a proxy that sets this and no `X-Forwarded-For` overwrites it per
  // request, so it is the caller's only where there is no proxy -- the case ruled out above.
  return forwarded.length === 0 ? headers.get("x-real-ip")?.trim() || null : null;
}
