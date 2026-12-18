// @vitest-environment happy-dom
import { render } from "@testing-library/react";
import { Suspense } from "react";
import { describe, expect, it } from "vitest";

import { PhiRuntimeModuleProvider } from "./runtime-module-context";
import {
  PhiRuntimeModulePaymentCheckoutAdapterClientManifestProvider,
  createPhiRuntimeModulePaymentCheckoutAdapterClientManifest,
  extendPhiRuntimeModulePaymentCheckoutAdapterClientManifest,
} from "./runtime-module-payment-checkout-adapter-client-manifest";
import { usePhiPaymentCheckoutAdapter } from "./runtime-payment-checkout-mount";
import { collectPhiRuntimeModuleClientUse } from "./runtime-module-client-use";
import {
  phiPaymentCheckoutAdapterId,
  type PhiPaymentCheckoutAdapterClient,
  type PhiPaymentCheckoutAdapterProps,
} from "../../types/payments";

/*
 * The mount is not rendered here: Suspense with `use` does not settle in this test environment, and the
 * package tests no markup (vitest.config.ts). Payment checkout adapters mirror the Calendar adapters: a Module declares them, a door contributes the
 * Client half, and the hook resolves one by Module id and key.
 */

const STRIPE = "@acme/pay/modules/pay" as const;
const OTHER = "@acme/other/modules/other" as const;
const KEY = "embedded-checkout";

function adapter(onProps: (props: PhiPaymentCheckoutAdapterProps) => void): PhiPaymentCheckoutAdapterClient {
  return {
    key: KEY,
    Checkout: (props) => {
      onProps(props);
      return <button type="button" onClick={props.onComplete}>pay</button>;
    },
  };
}

function Providers({ children, load, declared = [phiPaymentCheckoutAdapterId(STRIPE, KEY)] }: {
  children: React.ReactNode;
  load: () => Promise<PhiPaymentCheckoutAdapterClient>;
  declared?: readonly string[];
}) {
  return (
    <PhiRuntimeModuleProvider
      moduleIds={[STRIPE]}
      widgetTypes={[]}
      layoutTypes={[]}
      paymentCheckoutAdapterDescriptorsById={new Map(declared.map((id) => [id as never, { key: KEY }]))}
    >
      <PhiRuntimeModulePaymentCheckoutAdapterClientManifestProvider
        manifest={createPhiRuntimeModulePaymentCheckoutAdapterClientManifest([{ moduleId: STRIPE, key: KEY, load }])}
      >
        {children}
      </PhiRuntimeModulePaymentCheckoutAdapterClientManifestProvider>
    </PhiRuntimeModuleProvider>
  );
}


describe("payment checkout adapter manifest", () => {
  it("addresses an adapter by Module and key and refuses a duplicate", () => {
    const base = createPhiRuntimeModulePaymentCheckoutAdapterClientManifest([{ moduleId: STRIPE, key: KEY, load: async () => adapter(() => {}) }]);
    expect(base.has(phiPaymentCheckoutAdapterId(STRIPE, KEY))).toBe(true);
    expect(extendPhiRuntimeModulePaymentCheckoutAdapterClientManifest(base, [
      { moduleId: OTHER, key: KEY, load: async () => adapter(() => {}) },
    ]).size).toBe(2);
    expect(() => extendPhiRuntimeModulePaymentCheckoutAdapterClientManifest(base, [
      { moduleId: STRIPE, key: KEY, load: async () => adapter(() => {}) },
    ])).toThrow(/Duplicate payment checkout adapter/);
  });

  it("opens a Module's door for any scope when it declares an adapter", () => {
    const used = collectPhiRuntimeModuleClientUse({
      trees: [],
      moduleSet: {
        activeModuleIds: new Set([STRIPE, OTHER]),
        ownerModuleIdByControllerType: new Map(),
        calendarAdapterDescriptorsByKey: new Map(),
        mediaSourceDescriptorsByKey: new Map(),
        paymentCheckoutAdapterDescriptorsById: new Map([[phiPaymentCheckoutAdapterId(STRIPE, KEY), { key: KEY }]]),
      },
    });
    expect(used).toEqual([STRIPE]);
  });

  it("names the adapter the Module does not declare or the Site did not install", async () => {
    const errors: string[] = [];
    function Probe({ moduleId }: { moduleId: typeof STRIPE | typeof OTHER }) {
      try {
        usePhiPaymentCheckoutAdapter(moduleId, KEY);
      } catch (error) {
        if (error instanceof Promise) throw error;
        errors.push((error as Error).message);
      }
      return null;
    }
    render(
      <Providers load={async () => adapter(() => {})}>
        <Suspense fallback={null}><Probe moduleId={OTHER} /></Suspense>
      </Providers>,
    );
    expect(errors[0]).toMatch(/is not available from the active runtime modules/);
    errors.length = 0;
    render(
      <Providers load={async () => adapter(() => {})} declared={[phiPaymentCheckoutAdapterId(OTHER, KEY)]}>
        <Suspense fallback={null}><Probe moduleId={OTHER} /></Suspense>
      </Providers>,
    );
    expect(errors[0]).toMatch(/has no Client loader/);
  });
});
