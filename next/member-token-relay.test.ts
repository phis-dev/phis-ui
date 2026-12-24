import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://core.test", internalToken: "site-key" }),
}));

import { readPhiMemberTokenRelay } from "./member-token-relay";

const TOKEN = "phismt_test";

function read(headers: Record<string, string>) {
  return readPhiMemberTokenRelay(new NextRequest("http://127.0.0.1:3000/api/site/cms/export", { headers }));
}

async function refusalOf(headers: Record<string, string>) {
  const relay = read(headers);
  if (!relay || !("refusal" in relay)) return relay;
  return { status: relay.refusal.status, code: (await relay.refusal.json()).code };
}

const local = { "x-phis-member-token": TOKEN, "x-phis-token": "site-key", "x-forwarded-for": "127.0.0.1" };
const refused = { status: 403, code: "member_token_not_local" };

describe("the member token a Site passes on", () => {
  it("is nothing where the request carries none", () => {
    expect(read({ "x-phis-token": "site-key" })).toBeNull();
  });

  it.each(["127.0.0.1", "::1", "::ffff:127.0.0.1"])("is let through from loopback %s with the Site's key", (peer) => {
    expect(read({ ...local, "x-forwarded-for": peer })).toEqual({ token: TOKEN });
  });

  it.each(["203.0.113.7", "10.0.0.2", "127.0.0.1, 203.0.113.7", "203.0.113.7, 127.0.0.1", ""])(
    "is refused from %j",
    async (peer) => {
      expect(await refusalOf({ ...local, "x-forwarded-for": peer })).toEqual(refused);
    },
  );

  it("is refused without a key, and where nothing says who called", async () => {
    expect(await refusalOf({ "x-phis-member-token": TOKEN, "x-forwarded-for": "127.0.0.1" })).toEqual(refused);
    expect(await refusalOf({ "x-phis-member-token": TOKEN, "x-phis-token": "site-key" })).toEqual(refused);
  });

  it("is refused with a wrong key", async () => {
    expect(await refusalOf({ ...local, "x-phis-token": "another-key" })).toEqual(refused);
  });
});
