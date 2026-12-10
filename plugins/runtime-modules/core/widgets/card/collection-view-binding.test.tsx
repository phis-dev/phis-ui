// @vitest-environment happy-dom
import { cleanup, render as renderBare } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PhiCollectionViewBindingModel } from "../../../../../types/collection-provider";
import type { PhiCmsCollectionViewWidgetConfig } from "../../../../../types/collection-view-widget";
import { PhiConfigProvider } from "../../../../../components/root/phi-config-provider";
import { resolvePhiRootThemeState } from "../../../../../components/root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../../../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../../../../theme/phi-theme-palette";
import { PhiCardCollectionViewBinding } from "./collection-view-binding";

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

function render(children: ReactNode) {
  return renderBare(
    <PhiConfigProvider
      locale={undefined}
      fonts={{}}
      fontFamilies={[]}
      mode="light"
      theme={themeState.themes.light}
      presets={PHI_CORE_THEME_PRESET_PLUGINS}
      customColors={resolvePhiPublishedThemeCustomColors(siteTheme, "light", PHI_CORE_THEME_PRESET_PLUGINS)}
      rootClassName=""
      rootStyle={{}}
      controlShape="rounded"
    >
      {children}
    </PhiConfigProvider>,
  );
}

/* The Collection control needs the app's root providers; what is under test is the cards it is handed. */
vi.mock("../../../../../components/controls/phi-collection-view-control", () => ({
  PhiCollectionViewControl: ({ items }: { items: ReactNode[] }) => <div>{items}</div>,
}));

/* No signal runtime stands around the test; the card is not wired to one anyway. */
vi.mock("../../../../../components/widgets/client/shared/phi-control-signals", () => ({
  usePhiControlSignalController: () => ({ sendSignal: vi.fn(), disabled: false, readOnly: false }),
}));

afterEach(cleanup);

function renderPlans(billingPeriod: "monthly" | "yearly", item: Record<string, unknown>) {
  const binding = {
    query: {},
    data: { items: [item], total: 1 },
    loading: false,
    error: null,
    openPanelKey: null,
    setQuery: vi.fn(),
    setOpenPanelKey: vi.fn(),
    reload: vi.fn(),
    activate: vi.fn(),
  } as unknown as PhiCollectionViewBindingModel;
  const config = {
    presentation: {
      mode: "grid",
      card: {
        body: "plan",
        title: "name",
        price: "price",
        priceYearly: "priceYearly",
        priceDescription: "note",
        priceDescriptionYearly: "noteYearly",
        billingPeriod,
      },
    },
    features: { tools: { mode: "self-contained" } },
  } as unknown as PhiCmsCollectionViewWidgetConfig;
  return render(<PhiCardCollectionViewBinding config={config} binding={binding} />);
}

describe("plan card record paths for the line under the price", () => {
  const item = { id: 1, name: "Pro", price: "9", priceYearly: "90", note: "plus VAT", noteYearly: "billed annually" };

  it("shows the monthly line in the monthly period", () => {
    const view = renderPlans("monthly", item);
    expect(view.container.textContent).toContain("plus VAT");
    expect(view.container.textContent).not.toContain("billed annually");
  });

  it("shows the yearly line in the yearly period", () => {
    const view = renderPlans("yearly", item);
    expect(view.container.textContent).toContain("billed annually");
    expect(view.container.textContent).not.toContain("plus VAT");
  });

  it("falls back to the monthly line when the record has no yearly one", () => {
    const view = renderPlans("yearly", { ...item, noteYearly: undefined });
    expect(view.container.textContent).toContain("plus VAT");
  });
});
