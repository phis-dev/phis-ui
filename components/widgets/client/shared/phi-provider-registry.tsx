"use client";

import {
  createContext,
  useContext,
  useMemo,
  type ComponentType,
  type ReactNode,
} from "react";

import type { PhiRuntimeDataProviderKey } from "../../../../types/runtime-data-provider";

/*
 * The registry each kind of data Provider keeps: nested Provider Clients add to the one above them, a key
 * is active once, and an isolation boundary starts over empty. `assert` throws for a registration the
 * kind cannot serve.
 */
export function createPhiProviderRegistry<TRegistration extends { key: PhiRuntimeDataProviderKey }>(
  kind: string,
  assert: (registration: TRegistration) => void,
) {
  const empty: ReadonlyMap<PhiRuntimeDataProviderKey, TRegistration> = new Map();
  const context = createContext(empty);

  function Client({ registration, children }: { registration: TRegistration; children: ReactNode }) {
    const parent = useContext(context);
    const registry = useMemo(() => {
      assert(registration);
      if (parent.has(registration.key)) {
        throw new Error(`Duplicate active ${kind} provider "${registration.key}".`);
      }
      const next = new Map(parent);
      next.set(registration.key, registration);
      return next;
    }, [parent, registration]);
    return <context.Provider value={registry}>{children}</context.Provider>;
  }

  return {
    Client,
    createClient(registration: TRegistration): ComponentType<{ children: ReactNode }> {
      assert(registration);
      return function PhiBoundProviderClient({ children }) {
        return <Client registration={registration}>{children}</Client>;
      };
    },
    IsolationBoundary({ children }: { children: ReactNode }) {
      return <context.Provider value={empty}>{children}</context.Provider>;
    },
    useRegistry() {
      return useContext(context);
    },
  };
}
