import { describe, expect, it } from "vitest";

import { mapPhiSecretInstanceError, readPhiSecretInstanceStatus } from "./secret-instance-api";

const reply = (status: number, payload: unknown) => ({ status, payload });

describe("the mapping of Core's refusals", () => {
  it("shows Core's own fixed sentence for invalid, which names the field and never a value", () => {
    const error = mapPhiSecretInstanceError(reply(400, { error: "Field password is required.", code: "invalid" }), "create");
    expect(error.message).toBe("Field password is required.");
    expect(error.code).toBe("invalid");
  });

  it("reads forbidden and not_found in the page's words, not Core's", () => {
    expect(mapPhiSecretInstanceError(reply(403, { error: "x", code: "forbidden" }), "grant").message).toMatch(/may not/u);
    expect(mapPhiSecretInstanceError(reply(404, { error: "x", code: "not_found" }), "replace").message).toMatch(/no longer exists/u);
  });

  it("says a delete of a bound credential is refused and names what uses it", () => {
    const error = mapPhiSecretInstanceError(reply(409, { error: "x", code: "conflict" }), "delete", undefined, "Domains: ionos");
    expect(error.status).toBe(409);
    expect(error.message).toContain("Domains: ionos");
    expect(error.message).toMatch(/Withdraw it instead/u);
  });

  it("says a withdrawn credential cannot be replaced, and any other conflict generically", () => {
    expect(mapPhiSecretInstanceError(reply(409, { code: "conflict" }), "replace").message).toMatch(/withdrawn/u);
    expect(mapPhiSecretInstanceError(reply(409, { code: "conflict" }), "withdraw").message).toMatch(/state that does not allow/u);
  });

  it("explains 503 as the old key format", () => {
    expect(mapPhiSecretInstanceError(reply(503, { error: "x", code: "unreadable" }), "create").message).toMatch(/rotate-key/u);
  });

  it("answers an unknown or missing code as unreadable without echoing the body", () => {
    const error = mapPhiSecretInstanceError(reply(500, { error: "secret=abc" }), "create");
    expect(error.message).not.toContain("abc");
    expect(mapPhiSecretInstanceError(reply(502, null), "read").message).toMatch(/could not be processed/u);
  });
});

describe("an instance's status", () => {
  it("is withdrawn, unused (active and never bound) or active", () => {
    expect(readPhiSecretInstanceStatus({ state: "withdrawn", boundLabel: "x" })).toBe("withdrawn");
    expect(readPhiSecretInstanceStatus({ state: "active", boundLabel: null })).toBe("unused");
    expect(readPhiSecretInstanceStatus({ state: "active", boundLabel: "Domains" })).toBe("active");
  });
});
