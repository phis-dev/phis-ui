"use client";

import { useEffect, useRef, useState } from "react";

import type { PhiPreparedPasskeyOptions } from "./passkey-ceremony";

/**
 * Whether a reset link's account is asked for a passkey here, and the options the next press answers. Asked
 * as the field appears, so the click opens the browser's prompt at once; `prepare` asks again once a
 * challenge is used up.
 */
export function usePhiAuthResetProofOffer(token: unknown, loadOptions: () => Promise<unknown>) {
  const preparedRef = useRef<PhiPreparedPasskeyOptions | null>(null);
  const [needed, setNeeded] = useState(false);

  async function prepare() {
    const options = await loadOptions().catch(() => null);
    if (!options) return false;
    preparedRef.current = { options, preparedAt: Date.now() };
    return true;
  }

  useEffect(() => {
    if (typeof token !== "string" || !token) return undefined;
    let active = true;
    void prepare().then((offered) => {
      if (active && offered) setNeeded(true);
    });
    return () => { active = false; };
    // One question per link; the messages are only read where asking fails.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return { needed, preparedRef, prepare };
}
