"use client";

import { createContext } from "react";

/**
 * Where a Form's Control says that its `submit.disabledWhen` holds, for the submit button drawn outside
 * it by the Form Widget. Null where nothing draws one.
 */
export const PhiFormSubmitDisabledContext = createContext<((disabled: boolean) => void) | null>(null);
