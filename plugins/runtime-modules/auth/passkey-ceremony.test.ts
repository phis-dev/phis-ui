import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PhiAuthPasskeyMessages } from "../../../components/widgets/label-types/auth-workflow";
import {
  createPhiPasskeyCredential,
  getPhiPasskeyCredential,
  PHI_PASSKEY_PROMPT_LIMIT_MS,
  PHI_PASSKEY_SUGGESTION_RELEASE_MS,
  type PhiPasskeyCeremonyError,
} from "./passkey-ceremony";

const messages = { cancelled: "Cancelled", failed: "Failed" } as PhiAuthPasskeyMessages;
const options = { challenge: "AQID" };
const creation = {
  challenge: "AQID", rp: { id: "example.test", name: "Example" },
  user: { id: "BAU", name: "a", displayName: "a" }, pubKeyCredParams: [],
};

describe("how long a passkey prompt may stay unanswered", () => {
  /** A browser that answers nothing, not even an abort. */
  const ask = vi.fn((_input: { signal: AbortSignal }) => new Promise<never>(() => undefined));
  const signalOf = (call: number) => ask.mock.calls[call]![0].signal;
  const watch = (ceremony: Promise<unknown>) => {
    const seen: { error: PhiPasskeyCeremonyError | null } = { error: null };
    ceremony.catch((error: PhiPasskeyCeremonyError) => { seen.error = error; });
    return seen;
  };

  beforeEach(async () => {
    ask.mockClear();
    vi.stubGlobal("window", { PublicKeyCredential: function PublicKeyCredential() {} });
    vi.stubGlobal("navigator", { credentials: { get: ask, create: ask } });
    // A fresh browser half each time (it remembers an unanswered prompt), loaded before time stands still.
    vi.resetModules();
    await import("./webauthn");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const opened = () => vi.waitFor(() => expect(ask).toHaveBeenCalled());

  it("ends at the limit as if the person had closed it, and gives the request up", async () => {
    const seen = watch(getPhiPasskeyCredential(options, messages));
    await opened();
    await vi.advanceTimersByTimeAsync(PHI_PASSKEY_PROMPT_LIMIT_MS);
    expect(seen.error).toMatchObject({ message: "Cancelled", quiet: false });
    expect(signalOf(0).aborted).toBe(true);
  });

  it("ends quietly when its caller gives it up", async () => {
    const caller = new AbortController();
    const seen = watch(getPhiPasskeyCredential(options, messages, { signal: caller.signal }));
    await opened();
    caller.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(seen.error?.quiet).toBe(true);
  });

  it("sets none for a new passkey, which its caller can give up all the same", async () => {
    const caller = new AbortController();
    const seen = watch(createPhiPasskeyCredential(creation, messages, { signal: caller.signal }));
    await opened();
    await vi.advanceTimersByTimeAsync(PHI_PASSKEY_PROMPT_LIMIT_MS * 2);
    expect(seen.error).toBeNull();
    caller.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(seen.error?.quiet).toBe(true);
  });

  it("sets none for the suggestion in the email field", async () => {
    const caller = new AbortController();
    const seen = watch(getPhiPasskeyCredential(options, messages, { signal: caller.signal, conditional: true }));
    await opened();
    await vi.advanceTimersByTimeAsync(PHI_PASSKEY_PROMPT_LIMIT_MS * 2);
    expect(seen.error).toBeNull();
    expect(signalOf(0).aborted).toBe(false);
    caller.abort();
    await vi.advanceTimersByTimeAsync(PHI_PASSKEY_SUGGESTION_RELEASE_MS);
    expect(seen.error?.quiet).toBe(true);
  });
});
