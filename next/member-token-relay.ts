import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

import type { NextRequest } from "next/server";
import { PHIS_MEMBER_TOKEN_HEADER, PHIS_TOKEN_HEADER } from "@phis/contracts/http";
import type { PhiMemberTokenRefusal } from "@phis/contracts/member-token";

import { readPhiServerApiCredentials } from "../helpers/phis-server-credentials";

/** What a socket on this host reports as its peer, IPv4, IPv6 and IPv4 through an IPv6 socket. */
const LOOPBACK_PEERS = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

function digest(value: string) {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * The member token a request may carry to Core, or the 403 it is refused with; null where it carries none.
 * Accepted only where `x-phis-token` equals this Site's own key and the caller connected directly from loopback.
 *
 * The key is the proof: only the Site's own Linux account can read it. The address is the second line, for a
 * web server set up wrongly -- Next writes the socket's peer into `X-Forwarded-For` only where nothing wrote
 * it before, and a proxy in front adds what it saw, so anything but one loopback entry did not come directly.
 * That line holds only behind a web server that sets or appends `X-Forwarded-For`, with the Site listening on
 * loopback: a caller who reaches the Site's port directly writes the header itself, and the key is then all
 * that stands. Core is told nothing of this and judges no locality itself.
 */
export function readPhiMemberTokenRelay(request: NextRequest): { token: string } | { refusal: Response } | null {
  const token = request.headers.get(PHIS_MEMBER_TOKEN_HEADER);
  if (token === null) return null;

  const key = request.headers.get(PHIS_TOKEN_HEADER) ?? "";
  const holdsSiteKey = timingSafeEqual(digest(key), digest(readPhiServerApiCredentials().internalToken));
  const peer = request.headers.get("x-forwarded-for")?.trim() ?? "";
  if (!holdsSiteKey || !LOOPBACK_PEERS.has(peer)) {
    const body: PhiMemberTokenRefusal = {
      error: "A member token is accepted only from a program on the Site's own host that holds the Site's key.",
      code: "member_token_not_local",
    };
    return { refusal: Response.json(body, { status: 403 }) };
  }
  return { token };
}
