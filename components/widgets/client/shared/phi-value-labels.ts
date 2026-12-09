"use client";

import { useMemo } from "react";

import { usePhiControlOptionsProvider } from "../../../controls/phi-options-provider";
import type { PhiControlOptionsProviderConfig } from "../../../controls/phi-control-options";
import type { PhiRenderedValueDefinition } from "./phi-rendered-value";

/**
 * What a stored value is called, from one Options Provider: `{ value: label }` for every option it
 * answers, `undefined` while it has none (nothing declared, not loaded yet, or refused). Asked once by
 * the Widget -- a Table or a Record -- for all of its columns or fields, never once per cell.
 */
export function usePhiValueLabels(provider: PhiControlOptionsProviderConfig | null | undefined) {
  const { options } = usePhiControlOptionsProvider<string | number>({
    options: undefined,
    optionsProvider: provider ?? undefined,
  });
  return useMemo(() => {
    if (!provider || options.length === 0) return undefined;
    return Object.fromEntries(options.map((option) => [String(option.value), option.label ?? String(option.value)]));
  }, [options, provider]);
}

/**
 * The definition with the Provider's labels under its own `valueMap`: a value the placement names stays
 * as named, a value only the Provider knows takes its label, and one neither knows stays raw.
 */
export function applyPhiValueLabels<T extends PhiRenderedValueDefinition>(
  definition: T,
  labels: Readonly<Record<string, string>> | undefined,
): T {
  return labels ? { ...definition, valueMap: { ...labels, ...definition.valueMap } } : definition;
}
