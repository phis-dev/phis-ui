import { readPhiJsonError, readPhiJsonPayload, readPhiRefusalText, type PhiJsonReply } from "../../../../helpers/client-json-request";
import { PhiTableProviderError } from "../../../../types/table-widget";

export type ReadPhiTableProviderResponseOptions = {
  /** Who was asked, for the sentence a refusal without one of its own gets: "Groups request failed". */
  subject: string;
  /** Which body keys carry the refusal, in order. Default: `readPhiRefusalText`. */
  errorKeys?: readonly string[];
};

/** The `request-failed` error for a reply already read by `requestPhiJson`. */
export function readPhiTableJsonRefusal(
  reply: PhiJsonReply<unknown>,
  subject: string,
  errorKeys: readonly string[] = ["error", "message"],
) {
  return new PhiTableProviderError(
    "request-failed",
    readPhiJsonError(reply.payload, `${subject} failed with status ${reply.status}.`, errorKeys),
  );
}

/**
 * A Table Provider's answer from its route, or the `request-failed` error the Table shows for it.
 *
 * A Table Provider fails in its own vocabulary
 * (`PhiTableProviderError`), which is why this is not the plain `readPhiJsonError`.
 */
export async function readPhiTableProviderResponse<T>(
  response: Response,
  { subject, errorKeys }: ReadPhiTableProviderResponseOptions,
): Promise<T | null> {
  const payload = await readPhiJsonPayload<T>(response);
  if (!response.ok) {
    const fallback = `${subject} request failed with status ${response.status}.`;
    throw new PhiTableProviderError(
      "request-failed",
      errorKeys ? readPhiJsonError(payload, fallback, errorKeys) : readPhiRefusalText(payload) ?? fallback,
    );
  }
  return payload;
}

/**
 * A write to a Site route on the Provider's request `init`, answered as `readPhiTableProviderResponse`
 * reads it. A `body` is sent as JSON; without one the request carries none.
 */
export async function sendPhiTableProviderRequest<T>(
  url: string,
  init: RequestInit,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  options: ReadPhiTableProviderResponseOptions,
  body?: unknown,
): Promise<T | null> {
  return readPhiTableProviderResponse<T>(await fetch(url, body === undefined
    ? { ...init, method }
    : {
        ...init,
        method,
        headers: { ...init.headers, "content-type": "application/json" },
        body: JSON.stringify(body),
      }), options);
}
