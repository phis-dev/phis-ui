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
import { PHI_COLLECTION_VIEW_WIDGET_DEFINITION } from "../collection-view/config";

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

function bindingOf(items: Record<string, unknown>[]) {
  return {
    query: {},
    data: { items, total: items.length },
    loading: false,
    error: null,
    openPanelKey: null,
    setQuery: vi.fn(),
    setOpenPanelKey: vi.fn(),
    reload: vi.fn(),
    activate: vi.fn(),
  } as unknown as PhiCollectionViewBindingModel;
}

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

describe("plan cards from rows, set as a placed plan card is", () => {
  /* The View's config as a Site states it, read by the Widget's own reader. */
  const config = PHI_COLLECTION_VIEW_WIDGET_DEFINITION.parseConfig({
    presentation: {
      mode: "grid",
      card: {
        body: "plan",
        title: "title",
        price: "price",
        href: "href",
        actionHref: "actionHref",
        actionLabel: "actionLabel",
        badge: "badge",
        highlight: "highlight",
        surface: { shadow: "soft" },
        hoverEffect: "lift",
        badgeStyle: "ribbon",
        badgeGradient: "gradient1",
        actionVariant: "glass",
        actionGradient: "nope",
      },
    },
    features: { tools: { mode: "self-contained" } },
  });
  const pro = {
    id: "a:pro", title: "Pro", price: "CHF 9", href: "/shop/products/a?plan=pro", badge: "Popular", highlight: true,
    actionHref: "/pro", actionLabel: "Docs and download",
  };

  it("reads the cards' look in the Card Widget's words, and drops a value it does not know", () => {
    expect(config.presentation.card).toMatchObject({
      hoverEffect: "lift", badgeStyle: "ribbon", badgeGradient: "gradient1", actionVariant: "glass", surface: { shadow: "soft" },
    });
    expect(config.presentation.card?.actionGradient).toBeUndefined();
  });

  it("makes the whole card the row's link, named by its title, with the button a link of its own beside it", () => {
    const view = render(<PhiCardCollectionViewBinding config={config} binding={bindingOf([pro])} />);
    const card = view.container.querySelector(".phi-card")!;
    expect(card.classList.contains("phi-card--link")).toBe(true);
    expect(card.classList.contains("phi-card--hover-lift")).toBe(true);
    expect(card.classList.contains("phi-card--highlight")).toBe(true);
    const cardLink = card.querySelector<HTMLAnchorElement>("a.phi-card__link")!;
    expect(cardLink.getAttribute("href")).toBe("/shop/products/a?plan=pro");
    expect(cardLink.textContent).toBe("Pro");
    const button = card.querySelector<HTMLAnchorElement>(".phi-card__action a")!;
    expect(button.getAttribute("href")).toBe("/pro");
    expect(button.textContent).toContain("Docs and download");
    // No link inside a link: the card's anchor holds only its name.
    expect(cardLink.querySelector("a")).toBeNull();
    expect(button.closest(".phi-card__link")).toBeNull();
    // The band, as a ribbon around the card.
    expect(view.container.querySelector(".phi-card-ribbon")?.textContent).toContain("Popular");
  });

  it("draws no button for a row without one, and a card without a link does not answer the pointer", () => {
    const view = render(<PhiCardCollectionViewBinding config={config} binding={bindingOf([{ id: "b", title: "Base", price: "Free" }])} />);
    const card = view.container.querySelector(".phi-card")!;
    expect(card.querySelector(".phi-card__action")).toBeNull();
    expect(card.querySelector(".phi-card__link")).toBeNull();
    expect(card.className).not.toContain("phi-card--hover");
    expect(card.classList.contains("phi-card--highlight")).toBe(false);
  });
});
