"use client";

import { fetchPhiCsrfToken } from "../../../../helpers/csrf-token";
import { PhiTableProviderError } from "../../../../types/table-widget";

/* The shared reader throws a plain Error; a Table Provider has to fail in its own vocabulary. */
export async function fetchPhiAuthTableCsrfToken(signal?: AbortSignal) {
  try {
    return await fetchPhiCsrfToken({ signal });
  } catch {
    throw new PhiTableProviderError("request-failed", "Could not initialize the secure settings request.");
  }
}
