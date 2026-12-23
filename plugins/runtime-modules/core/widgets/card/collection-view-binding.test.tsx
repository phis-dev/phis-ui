// @vitest-environment happy-dom
import { cleanup, render as renderBare, waitFor } from "@testing-library/react";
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
import { clearPhiRecordPageLinks } from "../../../../../components/widgets/client/shared/phi-record-links";
import { createPhiPageReference } from "../../../../../types/references";
import { PhiCollectionReorderContext } from "../../../../../components/controls/phi-collection-reorder-context";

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

/* The page the cards stand on, as the browser opened it. */
const page = vi.hoisted(() => ({ pathname: "/en/webhosting" }));
vi.mock("../../../../../components/runtime/use-phi-pathname", () => ({ usePhiPathname: () => page.pathname }));

afterEach(() => {
  cleanup();
  clearPhiRecordPageLinks();
  vi.unstubAllGlobals();
  page.pathname = "/en/webhosting";
});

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
        priceReference: "was",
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

describe("links in rows, resolved for the page (COLLECTIONS.md, \"Links in rows\")", () => {
  const DOCS = createPhiPageReference({ kind: "site", pageScopeId: 7 });
  const GONE = createPhiPageReference({ kind: "site", pageScopeId: 8 });
  const config = PHI_COLLECTION_VIEW_WIDGET_DEFINITION.parseConfig({
    presentation: {
      mode: "grid",
      card: { body: "plan", title: "title", subtitle: "subtitle", price: "price", href: "href", actionHref: "link", actionLabel: "linkLabel" },
    },
    features: { tools: { mode: "self-contained" } },
  });

  /* The Site's door, answering each Page it knows by the order it was asked in. */
  function stubSite(known: Record<string, string>) {
    const fetch = vi.fn(async (_url: string, init: RequestInit) => {
      const { targets } = JSON.parse(String(init.body)) as { targets: { reference: string }[] };
      return Response.json({
        links: targets.map((target) => (known[target.reference] ? { href: known[target.reference], newTab: false, external: false } : null)),
      });
    });
    vi.stubGlobal("fetch", fetch);
    return fetch;
  }

  it("asks the Site once for the Pages of the rows loaded in the browser, and draws the button with its answer", async () => {
    const fetch = stubSite({ [DOCS]: "/en/docs" });
    const rows = [
      { id: "a", title: "WebHosting Private", price: "CHF 6", href: "/en/shop/products/a?plan=monthly", link: { kind: "page", reference: DOCS }, linkLabel: "Details" },
      { id: "b", title: "WebHosting Premium", price: "CHF 9", href: "/en/shop/products/b?plan=monthly", link: { kind: "page", reference: DOCS }, linkLabel: "Details" },
    ];
    const view = render(<PhiCardCollectionViewBinding config={config} binding={bindingOf(rows)} />);
    // Not answered yet: the whole card leads where its row says, the button waits.
    expect(view.container.querySelector(".phi-card__action")).toBeNull();
    expect(view.container.querySelector("a.phi-card__link")?.getAttribute("href")).toBe("/en/shop/products/a?plan=monthly");
    await waitFor(() => expect(view.container.querySelectorAll(".phi-card__action a")).toHaveLength(2));
    expect(view.container.querySelector(".phi-card__action a")?.getAttribute("href")).toBe("/en/docs");
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("/api/site/link-targets");
    expect(JSON.parse(String(init.body))).toEqual({ path: "/en/webhosting", targets: [{ kind: "page", reference: DOCS }] });

    // A second load of the same rows asks nothing again.
    cleanup();
    const again = render(<PhiCardCollectionViewBinding config={config} binding={bindingOf(rows)} />);
    expect(again.container.querySelectorAll(".phi-card__action a")).toHaveLength(2);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("draws an address elsewhere without asking, and no button where the Page does not resolve -- and no error", async () => {
    const fetch = stubSite({});
    const view = render(<PhiCardCollectionViewBinding config={config} binding={bindingOf([
      { id: "a", title: "A", price: "1", link: { kind: "external", href: "https://example.org/a", newTab: true }, linkLabel: "Docs" },
      { id: "b", title: "B", price: "2", link: { kind: "page", reference: GONE }, linkLabel: "Details" },
    ])} />);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    const [first, second] = [...view.container.querySelectorAll(".phi-card")];
    expect(first!.querySelector(".phi-card__action a")?.getAttribute("href")).toBe("https://example.org/a");
    await waitFor(() => expect(second!.querySelector(".phi-card__action")).toBeNull());
    expect(view.container.querySelector("[role=alert]")).toBeNull();
  });

  it("draws no button that leads to the page it stands on, query and fragment aside", async () => {
    const OTHER = createPhiPageReference({ kind: "site", pageScopeId: 9 });
    stubSite({ [DOCS]: "/en/webhosting", [OTHER]: "/en/other" });
    const view = render(<PhiCardCollectionViewBinding config={config} binding={bindingOf([
      { id: "a", title: "A", price: "1", link: "/en/webhosting?plan=pro#details", linkLabel: "Details" },
      { id: "b", title: "B", price: "2", link: { kind: "page", reference: DOCS }, linkLabel: "Details" },
      { id: "c", title: "C", price: "3", link: "/en/docs", linkLabel: "Details" },
      { id: "d", title: "D", price: "4", link: { kind: "page", reference: OTHER }, linkLabel: "Details" },
    ])} />);
    const card = (index: number) => view.container.querySelectorAll(".phi-card")[index]!;
    // The Site has answered once the other Page's button is there.
    await waitFor(() => expect(card(3).querySelector(".phi-card__action a")?.getAttribute("href")).toBe("/en/other"));
    expect(card(0).querySelector(".phi-card__action")).toBeNull();
    // The Page answered with this page's address: no button either.
    expect(card(1).querySelector(".phi-card__action")).toBeNull();
    expect(card(2).querySelector(".phi-card__action a")?.getAttribute("href")).toBe("/en/docs");
  });

  it("draws a row's subtitle under its title", () => {
    const view = render(<PhiCardCollectionViewBinding config={config} binding={bindingOf([
      { id: "a", title: "PhiVision AI Looks", subtitle: "Yearly", price: "1" },
      { id: "b", title: "Nextcloud Private", price: "2" },
    ])} />);
    const [first, second] = [...view.container.querySelectorAll(".phi-card")];
    expect(first!.textContent).toContain("PhiVision AI LooksYearly");
    expect(second!.textContent).not.toContain("Yearly");
  });
});

describe("leading cards, before the provider's rows (COLLECTIONS.md, \"Leading cards\")", () => {
  /* The phisys shape: a provider's plan rows, and a free plan the Site writes in front of them. */
  const config = PHI_COLLECTION_VIEW_WIDGET_DEFINITION.parseConfig({
    presentation: {
      mode: "grid",
      card: {
        body: "plan",
        title: "name",
        price: "amount",
        features: "includes",
        href: "href",
        hoverEffect: "lift",
        badgeStyle: "ribbon",
      },
      leadingCards: [{
        key: "free",
        title: "PhiVision AI Free",
        price: "Free",
        badge: "Start here",
        features: [{ text: "Live preview", state: "included" }, { text: "Export", state: "excluded" }],
      }],
    },
    features: { tools: { mode: "self-contained" } },
  });
  const rows = [
    { id: "pro", name: "Pro", amount: "CHF 9", includes: [{ text: "Everything" }], href: "/en/shop/pro" },
    { id: "team", name: "Team", amount: "CHF 29", href: "/en/shop/team" },
  ];

  it("draws them first, in the same list, set as the rows' cards are and read in the card's own words", () => {
    const view = render(<PhiCardCollectionViewBinding config={config} binding={bindingOf(rows)} />);
    const cards = [...view.container.querySelectorAll(".phi-card")];
    expect(cards).toHaveLength(3);
    expect(cards[0]!.textContent).toContain("PhiVision AI Free");
    expect(cards[0]!.textContent).toContain("Free");
    expect(cards[0]!.textContent).toContain("Live preview");
    expect(cards[0]!.textContent).toContain("Export");
    // The band, drawn around the card as the View sets every band; the rows name none.
    const ribbons = [...view.container.querySelectorAll(".phi-card-ribbon")];
    expect(ribbons).toHaveLength(1);
    expect(ribbons[0]!.textContent).toContain("Start here");
    expect(cards[1]!.textContent).toContain("Pro");
    expect(cards[2]!.textContent).toContain("Team");
    // No link of its own: not a link, no button, no answer to the pointer -- the rows' cards are links.
    expect(cards[0]!.querySelector(".phi-card__link")).toBeNull();
    expect(cards[0]!.querySelector(".phi-card__action")).toBeNull();
    expect(cards[0]!.className).not.toContain("phi-card--hover");
    expect(cards[1]!.querySelector("a.phi-card__link")?.getAttribute("href")).toBe("/en/shop/pro");
  });

  it("leads where its own link target says", () => {
    const linked = PHI_COLLECTION_VIEW_WIDGET_DEFINITION.parseConfig({
      presentation: {
        mode: "grid",
        card: { body: "plan", title: "name", price: "amount", hoverEffect: "lift" },
        leadingCards: [{ key: "free", title: "Free", price: "0", linkTarget: { kind: "external", href: "https://example.org/free" } }],
      },
      features: { tools: { mode: "self-contained" } },
    });
    const view = render(<PhiCardCollectionViewBinding config={linked} binding={bindingOf(rows)} />);
    const first = view.container.querySelector(".phi-card")!;
    expect(first.querySelector("a.phi-card__link")?.getAttribute("href")).toBe("https://example.org/free");
    expect(first.classList.contains("phi-card--hover-lift")).toBe(true);
  });

  it("stands alone where the provider has no rows, without the empty note", () => {
    const view = render(<PhiCardCollectionViewBinding config={config} binding={bindingOf([])} />);
    expect(view.container.querySelectorAll(".phi-card")).toHaveLength(1);
    expect(view.container.textContent).not.toContain("Nothing here yet.");
  });

  it("waits for the provider's answer, so they come with the rows", () => {
    const binding = { ...bindingOf([]), data: null, loading: true } as unknown as PhiCollectionViewBindingModel;
    const view = render(<PhiCardCollectionViewBinding config={config} binding={binding} />);
    expect(view.container.querySelectorAll(".phi-card")).toHaveLength(0);
  });

  it("is left out on a later page and while a search narrows the rows", () => {
    const paged = { ...bindingOf(rows), query: { page: 2 } } as unknown as PhiCollectionViewBindingModel;
    expect(render(<PhiCardCollectionViewBinding config={config} binding={paged} />).container.textContent)
      .not.toContain("PhiVision AI Free");
    cleanup();
    const searched = { ...bindingOf(rows), query: { page: 1, search: "pro" } } as unknown as PhiCollectionViewBindingModel;
    const view = render(<PhiCardCollectionViewBinding config={config} binding={searched} />);
    expect(view.container.textContent).not.toContain("PhiVision AI Free");
    expect(view.container.querySelectorAll(".phi-card")).toHaveLength(2);
  });

  it("is left out while drag reordering is offered, so the handles stay on the rows", () => {
    const view = render(
      <PhiCollectionReorderContext.Provider value={{ itemKeys: ["pro", "team"], onReorder: vi.fn(), handleLabel: "Move" }}>
        <PhiCardCollectionViewBinding config={config} binding={bindingOf(rows)} />
      </PhiCollectionReorderContext.Provider>,
    );
    expect(view.container.textContent).not.toContain("PhiVision AI Free");
    expect(view.container.querySelectorAll(".phi-card")).toHaveLength(2);
  });
});

describe("tools a Card collection does not draw", () => {
  it("leaves them out and draws the cards, also with what the Inspector writes by default", () => {
    const parsed = PHI_COLLECTION_VIEW_WIDGET_DEFINITION.parseConfig({
      presentation: { card: { title: "name" } },
      features: {
        tools: { mode: "self-contained", reload: true, reset: true },
        filters: [{ key: "filter", control: "select" }],
        actions: { toolbar: [{ key: "action", display: "icon", mode: "normal" }] },
      },
    });
    const view = render(<PhiCardCollectionViewBinding config={parsed} binding={bindingOf([{ id: "a", name: "Alpha" }])} />);
    expect(view.container.textContent).toContain("Alpha");
  });
});

describe("plan card record path for the struck price", () => {
  const item = { id: 1, name: "Pro", price: "9", priceYearly: "90", was: "12" };

  it("strikes it beside the monthly price", () => {
    const view = renderPlans("monthly", item);
    expect(view.container.querySelector("del")?.textContent).toBe("12");
  });

  it("strikes nothing beside a yearly price, or where the row names none", () => {
    expect(renderPlans("yearly", item).container.querySelector("del")).toBeNull();
    expect(renderPlans("monthly", { ...item, was: undefined }).container.querySelector("del")).toBeNull();
  });
});
