import { readPhiCsrfToken } from "../../../../helpers/csrf-token";
import { isPhiRecord } from "../../../../helpers/is-record";

/*
 * Proof before a factor is added (AUTHENTICATION.md, "Adding a factor needs proof"). Core asks it of the
 * routes that add a passkey or an authenticator app or renew the recovery codes: the call is made with
 * `{}`, a finished session is answered `403 proof_required` with the `methods` that count, and the same
 * call is repeated with the proof.
 */

export const PHI_AUTH_PROOF_PASSKEY_OPTIONS_PATH = "/api/auth/account/proof/options";

export type PhiAuthProofMethod = "password" | "totp" | "passkey";

export type PhiAuthProof =
  | { password: string }
  | { factor: { method: "totp"; code: string } | { method: "passkey"; response: Record<string, unknown> } };

export type PhiAuthProofProblem =
  | { kind: "password" }
  | { kind: "factor" }
  /** `seconds`: Core's `Retry-After`, or `null` where it named none. */
  | { kind: "too-many"; seconds: number | null };

/** What stands between the person and the action, instead of its answer. */
export type PhiAuthProofStepState =
  | { kind: "proof"; methods: readonly PhiAuthProofMethod[]; problem: PhiAuthProofProblem | null }
  | { kind: "sign-in" }
  | { kind: "password-change" }
  /** Any other refusal: its `code`, for the caller that has words for it, and Core's sentence. */
  | { kind: "failed"; status: number; code: string | null; message: string | null; problem: PhiAuthProofProblem | null };

export type PhiAuthProofReply<T> = { ok: true; payload: T } | { ok: false; step: PhiAuthProofStepState };

const METHODS: readonly PhiAuthProofMethod[] = ["password", "totp", "passkey"];

function readRetryAfter(response: Response): number | null {
  const seconds = Number(response.headers.get("retry-after"));
  return Number.isInteger(seconds) && seconds > 0 ? seconds : null;
}

/**
 * Posts `proof` (or `{}`) to `path`. `previous` is the step the proof was given in: a wrong entry or a
 * spent budget keeps it and says so, since `401` here is a refused entry and not a lost session.
 */
export async function postPhiAuthWithProof<T>(
  path: string,
  proof: PhiAuthProof | null,
  previous: PhiAuthProofStepState | null = null,
  signal?: AbortSignal,
): Promise<PhiAuthProofReply<T>> {
  const token = await readPhiCsrfToken(signal ? { signal } : {});
  const response = await fetch(path, {
    method: "POST",
    credentials: "include",
    cache: "no-store",
    headers: { accept: "application/json", "content-type": "application/json", "x-csrf-token": token },
    body: JSON.stringify(proof ?? {}),
    ...(signal ? { signal } : {}),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (response.ok && payload !== null) return { ok: true, payload: payload as T };

  const record = isPhiRecord(payload) ? payload : {};
  const code = typeof record.code === "string" ? record.code : null;
  const message = typeof record.error === "string" ? record.error : null;
  const kept = (problem: PhiAuthProofProblem): PhiAuthProofReply<T> => ({
    ok: false,
    step: previous?.kind === "proof"
      ? { ...previous, problem }
      : { kind: "failed", status: response.status, code, message, problem },
  });

  if (response.status === 429) return kept({ kind: "too-many", seconds: readRetryAfter(response) });
  if (code === "password_refused") return kept({ kind: "password" });
  if (code === "factor_refused") return kept({ kind: "factor" });
  if (code === "proof_required") {
    const methods = Array.isArray(record.methods)
      ? METHODS.filter((method) => (record.methods as unknown[]).includes(method))
      : [];
    if (methods.length > 0) return { ok: false, step: { kind: "proof", methods, problem: null } };
  }
  if (code === "fresh_sign_in_required") return { ok: false, step: { kind: "sign-in" } };
  if (code === "password_change_required") return { ok: false, step: { kind: "password-change" } };
  return { ok: false, step: { kind: "failed", status: response.status, code, message, problem: null } };
}
