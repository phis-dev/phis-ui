import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PHI_PASSKEY_SUGGESTION_RELEASE_MS } from "./passkey-ceremony";
import {
  PhiWebAuthnError,
  createPhiPasskey,
  decodePhiBase64Url,
  encodePhiBase64Url,
  getPhiPasskeyAssertion,
  readPhiPasskeyCreationOptions,
  readPhiPasskeyRequestOptions,
} from "./webauthn";

const bytes = (buffer: ArrayBuffer | BufferSource) => Array.from(new Uint8Array(buffer as ArrayBuffer));

describe("the passkey ceremony's JSON", () => {
  it("turns base64url into bytes and back, without padding", () => {
    const value = new Uint8Array([251, 255, 0, 1, 62, 63]);
    const text = encodePhiBase64Url(value);
    expect(text).toBe("-_8AAT4_");
    expect(bytes(decodePhiBase64Url(text))).toEqual(Array.from(value));
  });

  it("reads Core's creation options into buffers where the browser has no converter", () => {
    const options = readPhiPasskeyCreationOptions({
      challenge: "AQID",
      rp: { id: "example.test", name: "Example" },
      user: { id: "BAU", name: "a@example.test", displayName: "a@example.test" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      excludeCredentials: [{ type: "public-key", id: "Bgc" }],
    });
    expect(bytes(options.challenge)).toEqual([1, 2, 3]);
    expect(bytes(options.user.id)).toEqual([4, 5]);
    expect(options.excludeCredentials?.map((entry) => bytes(entry.id))).toEqual([[6, 7]]);
    expect(options.rp).toEqual({ id: "example.test", name: "Example" });
  });

  it("reads request options with no allowCredentials, as a passwordless sign-in has none", () => {
    const options = readPhiPasskeyRequestOptions({ challenge: "AQID", rpId: "example.test", userVerification: "required" });
    expect(bytes(options.challenge)).toEqual([1, 2, 3]);
    expect(options.allowCredentials).toBeUndefined();
    expect(options.userVerification).toBe("required");
  });
});

describe("why a ceremony ends without a credential", () => {
  afterEach(() => vi.unstubAllGlobals());

  async function failureOf(errorName: string) {
    vi.stubGlobal("window", { PublicKeyCredential: function PublicKeyCredential() {} });
    vi.stubGlobal("navigator", {
      credentials: { create: () => Promise.reject(new DOMException("refused", errorName)) },
    });
    const error = await createPhiPasskey({ challenge: "AQID", rp: { id: "example.test", name: "Example" }, user: { id: "BAU", name: "a", displayName: "a" }, pubKeyCredParams: [] }).catch((e) => e);
    expect(error).toBeInstanceOf(PhiWebAuthnError);
    return (error as PhiWebAuthnError).failure;
  }

  it("names a refused address apart from a browser that cannot do passkeys", async () => {
    expect(await failureOf("SecurityError")).toBe("address");
    expect(await failureOf("NotSupportedError")).toBe("unsupported");
    expect(await failureOf("NotAllowedError")).toBe("cancelled");
  });
});

describe("one ceremony at a time", () => {
  afterEach(() => vi.unstubAllGlobals());

  const options = { challenge: "AQID" };

  /** A browser as it is: a second request while one is pending is refused. */
  function browser() {
    const calls: Array<{ conditional: boolean; refuse: (name: string) => void }> = [];
    let pending = false;
    const ask = (input: { mediation?: string; signal?: AbortSignal }) => new Promise((_, reject) => {
      if (pending) return reject(new DOMException("A request is already pending.", "OperationError"));
      pending = true;
      const refuse = (name: string) => { pending = false; reject(new DOMException(name, name)); };
      // The browser lets go a moment after the abort, not within it.
      input.signal?.addEventListener("abort", () => setTimeout(() => refuse("AbortError"), 0));
      calls.push({ conditional: input.mediation === "conditional", refuse });
    });
    vi.stubGlobal("window", { PublicKeyCredential: function PublicKeyCredential() {} });
    vi.stubGlobal("navigator", { credentials: { get: ask, create: ask } });
    return calls;
  }

  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  const failureOf = (ceremony: Promise<unknown>) =>
    ceremony.then(() => "credential", (error: PhiWebAuthnError) => error.failure);

  it("gives the waiting suggestion up before a prompt opens, and says nothing of it", async () => {
    const calls = browser();
    const waiting = failureOf(getPhiPasskeyAssertion(options, { conditional: true }));
    await settle();
    const modal = failureOf(getPhiPasskeyAssertion(options));
    await settle();
    expect(await waiting).toBe("aborted");
    expect(calls.map((call) => call.conditional)).toEqual([true, false]);
    calls[1]!.refuse("NotAllowedError");
    expect(await modal).toBe("cancelled");
  });

  it("does so for a registration too", async () => {
    const calls = browser();
    const waiting = failureOf(getPhiPasskeyAssertion(options, { conditional: true }));
    await settle();
    const made = failureOf(createPhiPasskey({
      challenge: "AQID", rp: { id: "example.test", name: "Example" },
      user: { id: "BAU", name: "a", displayName: "a" }, pubKeyCredParams: [],
    }));
    await settle();
    expect(await waiting).toBe("aborted");
    expect(calls).toHaveLength(2);
    calls[1]!.refuse("NotAllowedError");
    await made;
  });

  it("does not start the suggestion while a prompt is open, and offers it again after", async () => {
    const calls = browser();
    const modal = failureOf(getPhiPasskeyAssertion(options));
    await settle();
    expect(await failureOf(getPhiPasskeyAssertion(options, { conditional: true }))).toBe("aborted");
    calls[0]!.refuse("NotAllowedError");
    await modal;
    const controller = new AbortController();
    const again = failureOf(getPhiPasskeyAssertion(options, { conditional: true, signal: controller.signal }));
    await settle();
    expect(calls).toHaveLength(2);
    controller.abort();
    expect(await again).toBe("aborted");
  });

  describe("where the browser never settles an aborted suggestion", () => {
    beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
    afterEach(() => vi.useRealTimers());

    function silentBrowser() {
      const get = vi.fn((_input: { mediation?: string }) => new Promise<never>(() => undefined));
      vi.stubGlobal("window", { PublicKeyCredential: function PublicKeyCredential() {} });
      vi.stubGlobal("navigator", { credentials: { get, create: get } });
      return get;
    }
    const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

    it("asks for the prompt once the bound has passed, and does not wait again for the next", async () => {
      const get = silentBrowser();
      const suggestion = failureOf(getPhiPasskeyAssertion(options, { conditional: true }));
      const first = new AbortController();
      const prompt = failureOf(getPhiPasskeyAssertion(options, { signal: first.signal }));
      await pass(PHI_PASSKEY_SUGGESTION_RELEASE_MS - 1);
      expect(get).toHaveBeenCalledTimes(1);
      await pass(1);
      expect(get).toHaveBeenCalledTimes(2);
      expect(get.mock.calls[1]![0]).not.toHaveProperty("mediation");
      expect(await suggestion).toBe("aborted");
      first.abort();
      expect(await prompt).toBe("aborted");
      const second = new AbortController();
      const next = failureOf(getPhiPasskeyAssertion(options, { signal: second.signal }));
      expect(get).toHaveBeenCalledTimes(3);
      second.abort();
      await next;
    });

    it("ends a ceremony given up during the wait at once, without asking the browser", async () => {
      const get = silentBrowser();
      const suggestion = failureOf(getPhiPasskeyAssertion(options, { conditional: true }));
      const ceremony = new AbortController();
      const prompt = failureOf(getPhiPasskeyAssertion(options, { signal: ceremony.signal }));
      await pass(100);
      ceremony.abort();
      expect(await prompt).toBe("aborted");
      await pass(PHI_PASSKEY_SUGGESTION_RELEASE_MS);
      expect(await suggestion).toBe("aborted");
      expect(get).toHaveBeenCalledTimes(1);
    });
  });
});
