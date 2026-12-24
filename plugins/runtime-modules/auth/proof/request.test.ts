import { afterEach, describe, expect, it, vi } from "vitest";

import { postPhiAuthWithProof, type PhiAuthProofStepState } from "./request";

vi.mock("../../../../helpers/csrf-token", () => ({ readPhiCsrfToken: async () => "csrf" }));

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  vi.fn(async (_path: string, _init: RequestInit) => new Response(JSON.stringify(body), { status, headers }));

const proofStep: PhiAuthProofStepState = { kind: "proof", methods: ["password", "totp"], problem: null };

afterEach(() => { vi.unstubAllGlobals(); });

describe("a call Core asks proof for", () => {
  it("sends `{}` first and shows the methods Core names", async () => {
    const fetch = reply(403, { code: "proof_required", methods: ["totp", "password", "other"] });
    vi.stubGlobal("fetch", fetch);
    expect(await postPhiAuthWithProof("/x", null)).toEqual({
      ok: false,
      step: { kind: "proof", methods: ["password", "totp"], problem: null },
    });
    expect(fetch.mock.calls[0]![1].body).toBe("{}");
  });

  it("repeats it with the proof and answers Core's payload", async () => {
    const fetch = reply(200, { options: 1 });
    vi.stubGlobal("fetch", fetch);
    expect(await postPhiAuthWithProof("/x", { password: "p" }, proofStep)).toEqual({ ok: true, payload: { options: 1 } });
    expect(fetch.mock.calls[0]![1].body).toBe(JSON.stringify({ password: "p" }));
  });

  it("keeps the step for a wrong entry, which is no lost session, and for a spent budget with its wait", async () => {
    vi.stubGlobal("fetch", reply(401, { code: "factor_refused" }));
    expect(await postPhiAuthWithProof("/x", null, proofStep)).toEqual({ ok: false, step: { ...proofStep, problem: { kind: "factor" } } });
    vi.stubGlobal("fetch", reply(429, { code: "too_many_attempts" }, { "retry-after": "30" }));
    expect(await postPhiAuthWithProof("/x", null, proofStep))
      .toEqual({ ok: false, step: { ...proofStep, problem: { kind: "too-many", seconds: 30 } } });
  });

  it("names the way to a young sign-in and to the password change", async () => {
    vi.stubGlobal("fetch", reply(403, { code: "fresh_sign_in_required" }));
    expect(await postPhiAuthWithProof("/x", null)).toEqual({ ok: false, step: { kind: "sign-in" } });
    vi.stubGlobal("fetch", reply(403, { code: "password_change_required" }));
    expect(await postPhiAuthWithProof("/x", null)).toEqual({ ok: false, step: { kind: "password-change" } });
  });
});
