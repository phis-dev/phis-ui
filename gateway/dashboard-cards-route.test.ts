import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

/**
 * The fan-in's own rules, with the request chain stood in for.
 *
 * What is under test is what the door does with the answers it collects: whose card it accepts, what it
 * does when a contributor fails, and who is allowed to see one. Resolving the route, the Area's preset
 * and the viewer is each of those contracts' own business, and importing the real ones here would pull
 * half the Site into a unit test. They answer the same way every time; the providers are the variable.
 *
 * Deliberately left real: `canPhiViewerAccess` and the card id grammar. Those are the rules, and a test
 * that mocked them would only be checking that it had mocked them.
 */

vi.mock("server-only", () => ({}));

// The Admin Area is the registry's to open: a Maintainer enters it, a visitor does not.
const MAINTAINER = {
  access: "authenticated" as const,
  roleClaims: [{ providerId: "@phis/server/core" as const, flags: 16 }],
};
const scope = vi.hoisted(() => ({
  viewer: null as unknown,
  activeModuleIds: new Set<string>(),
}));

vi.mock("../server-helpers/runtime", () => ({
  loadPhiSiteRequestContext: async () => ({ viewer: scope.viewer, serverCapabilities: 0 }),
  buildPhiBlockRuntime: () => ({}),
}));
vi.mock("../server-helpers/request-runtime", () => ({
  runWithPhiRequestRuntime: async (_runtime: unknown, run: () => unknown) => run(),
}));
vi.mock("../server-helpers/cms", () => ({
  getPhiExactSiteArea: async () => null,
}));
vi.mock("../server-helpers/cms-route", () => ({
  resolveCmsRootRoute: async () => ({ area: "admin", locale: "en", cmsPath: "/dashboard" }),
}));
vi.mock("../server-helpers/cms-request", () => ({
  resolveActivePresetModuleKeys: () => scope.activeModuleIds,
  // No route matches, so no card resolves an href. Where a target leads is `resolveCardHref`'s own
  // question and turns on a route table this test has no business compiling.
  resolvePhiAreaRouteScope: () => ({ activeModuleIds: scope.activeModuleIds, routeTable: { exactByPath: new Map() } }),
}));
vi.mock("../plugins/runtime-modules/descriptor-compiler", () => ({
  resolvePhiCmsDescriptorCatalog: () => ({
    areaDefinitions: new Map([["admin", { area: "admin" }]]),
  }),
  resolvePhiCmsAreaBaseShellPresetBinding: () => ({
    descriptor: { ownerModuleId: "@phis/ui/modules/admin", presetKey: "admin-area-preset" },
  }),
}));
vi.mock("../helpers/cms-area-config", () => ({
  readPhiAreaPublicRoutePaths: () => [],
  readPhiAreaLandingSelection: () => null,
}));

import { PHI_SHARED_PACKAGE_NAME } from "../constants/package";
import { createPhiRuntimeModuleId } from "../constants/module-identity";
import { PHI_VIEWER_ACCESS_SITE_ADMIN } from "../types/access";
import {
  createPhiDashboardCardId,
  type PhiDashboardCardDescriptor,
  type PhiDashboardCardProvider,
  type PhiDashboardCardRow,
} from "../types/dashboard-cards";
import type { PhiCmsSiteBridge } from "../types/cms-plugins";
import { buildPhiDashboardCardsRouteHandler } from "./dashboard-cards-route";

const CORE = createPhiRuntimeModuleId(PHI_SHARED_PACKAGE_NAME, "core");
const LOCALIZATION = createPhiRuntimeModuleId(PHI_SHARED_PACKAGE_NAME, "localization");
const CORE_CARD = createPhiDashboardCardId(CORE, "uptime");
const LOCALIZATION_CARD = createPhiDashboardCardId(LOCALIZATION, "current-locale");

function card(cardId: string, rest: Partial<PhiDashboardCardDescriptor> = {}) {
  return { cardId, form: "stat", title: cardId, ...rest } as PhiDashboardCardDescriptor;
}

/** A Module that offers exactly these cards and resolves none of them. */
function offers(...cards: readonly PhiDashboardCardDescriptor[]): PhiDashboardCardProvider {
  return {
    listCards: () => cards,
    resolveCard: (cardId) => ({ cardId, resolvedAt: "", error: null }),
  };
}

/**
 * A Site running exactly these Modules, each contributing its card provider.
 *
 * An `Error` in place of a provider is a Module whose contribution does not load at all -- a separate
 * failure from a provider that loads and then throws, and the door has to survive both.
 */
function siteWith(
  modules: Readonly<Record<string, PhiDashboardCardProvider | Error>>,
  areas: Readonly<Record<string, readonly string[]>> = {},
) {
  scope.activeModuleIds = new Set(Object.keys(modules));
  return {
    runtime: { siteKey: "site", apiBaseUrl: "http://core.test", internalToken: "token" },
    runtimeModuleCatalog: new Map(
      Object.entries(modules).map(([moduleId, contribution]) => [
        moduleId,
        {
          dashboardCards: {
            areas: areas[moduleId] ?? ["admin"],
            load: async () => {
              if (contribution instanceof Error) {
                throw contribution;
              }
              return contribution;
            },
          },
        },
      ]),
    ),
  } as unknown as PhiCmsSiteBridge;
}

function ask(bridge: PhiCmsSiteBridge, query: Record<string, string> = {}) {
  const handler = buildPhiDashboardCardsRouteHandler({ loadAreaBridge: async () => bridge });
  const params = new URLSearchParams({ area: "admin", path: "/admin/dashboard", ...query });
  return handler({
    url: `http://site.test/api/site/dashboard-cards?${params.toString()}`,
    headers: new Headers(),
  } as unknown as NextRequest);
}

async function listedCardIds(bridge: PhiCmsSiteBridge) {
  const response = await ask(bridge);
  const body = (await response.json()) as { cards: readonly PhiDashboardCardRow[] };
  return body.cards.map((row) => row.cardId);
}

describe("buildPhiDashboardCardsRouteHandler", () => {
  beforeEach(() => {
    scope.viewer = MAINTAINER;
    // The door reports every refusal it makes; a passing test should not have to print them.
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("answers the list with each card's first payload, from one resolution of the request", async () => {
    const response = await ask(siteWith({
      [CORE]: {
        listCards: () => [card(CORE_CARD)],
        resolveCard: (cardId) => ({ cardId, value: "42", resolvedAt: "2026-10-05T00:00:00.000Z", error: null }),
      },
      [LOCALIZATION]: offers(card(LOCALIZATION_CARD)),
    }));
    const body = (await response.json()) as { cards: readonly PhiDashboardCardRow[] };
    expect(body.cards.map((row) => [row.cardId, row.payload?.value ?? null])).toEqual([
      [CORE_CARD, "42"],
      [LOCALIZATION_CARD, null],
    ]);
    expect(body.cards.every((row) => row.payload?.cardId === row.cardId)).toBe(true);
  });

  it("keeps a failed first payload inside its own row", async () => {
    const response = await ask(siteWith({
      [CORE]: {
        listCards: () => [card(CORE_CARD)],
        resolveCard: () => {
          throw new Error("Core would not say.");
        },
      },
      [LOCALIZATION]: offers(card(LOCALIZATION_CARD)),
    }));
    const body = (await response.json()) as { cards: readonly PhiDashboardCardRow[] };
    expect(body.cards).toHaveLength(2);
    expect(body.cards[0]?.payload).toMatchObject({ cardId: CORE_CARD, error: "Core would not say." });
    expect(body.cards[1]?.payload?.error).toBeNull();
  });

  it("leaves out a card its own Module does not own", async () => {
    const ids = await listedCardIds(siteWith({
      [CORE]: offers(card(CORE_CARD), card(LOCALIZATION_CARD)),
    }));
    expect(ids).toEqual([CORE_CARD]);
  });

  it("leaves out a card named outside the grammar", async () => {
    const ids = await listedCardIds(siteWith({
      [CORE]: offers(card(CORE_CARD), card("uptime")),
    }));
    expect(ids).toEqual([CORE_CARD]);
  });

  it("answers a contributor whose list throws with one error card in its name, beside the others", async () => {
    const response = await ask(siteWith({
      [CORE]: {
        listCards: () => {
          throw new Error("no.");
        },
        resolveCard: (cardId) => ({ cardId, resolvedAt: "", error: null }),
      },
      [LOCALIZATION]: offers(card(LOCALIZATION_CARD)),
    }));
    const body = (await response.json()) as { cards: readonly PhiDashboardCardRow[] };
    expect(body.cards.map((row) => row.cardId)).toEqual([
      LOCALIZATION_CARD,
      createPhiDashboardCardId(CORE, "unavailable"),
    ]);
    const failed = body.cards[1]!;
    expect(failed.title).toBe(CORE);
    expect(failed.payload?.error).toBe("no.");
  });

  it("answers a contributor that cannot be loaded with one error card, not with silence", async () => {
    const response = await ask(siteWith({
      [CORE]: new Error("no."),
      [LOCALIZATION]: offers(card(LOCALIZATION_CARD)),
    }));
    const body = (await response.json()) as { cards: readonly PhiDashboardCardRow[] };
    expect(body.cards.map((row) => row.cardId)).toEqual([
      LOCALIZATION_CARD,
      createPhiDashboardCardId(CORE, "unavailable"),
    ]);
    expect(body.cards[1]!.payload?.error).toBe("no.");
  });

  it("leaves out a card this viewer may not see", async () => {
    const bridge = siteWith({
      [CORE]: offers(
        card(CORE_CARD, { accessPolicy: PHI_VIEWER_ACCESS_SITE_ADMIN }),
        card(createPhiDashboardCardId(CORE, "open")),
      ),
    });
    expect(await listedCardIds(bridge)).toEqual([createPhiDashboardCardId(CORE, "open")]);

    scope.viewer = { ...MAINTAINER, roleClaims: [{ providerId: "@phis/server/core", flags: 1 }] };
    expect(await listedCardIds(bridge)).toContain(CORE_CARD);
  });

  it("asks no card while the viewer must change the password, which Core would refuse", async () => {
    scope.viewer = { ...MAINTAINER, mustChangePassword: true };
    expect(await listedCardIds(siteWith({ [CORE]: offers(card(CORE_CARD)) }))).toEqual([]);
  });

  it("never loads a contribution that does not name this Area", async () => {
    const load = vi.fn();
    const bridge = siteWith(
      { [CORE]: offers(card(CORE_CARD)), [LOCALIZATION]: offers(card(LOCALIZATION_CARD)) },
      { [LOCALIZATION]: ["app"] },
    );
    const entry = bridge.runtimeModuleCatalog.get(LOCALIZATION)!.dashboardCards!;
    const original = entry.load;
    entry.load = () => {
      load();
      return original();
    };
    expect(await listedCardIds(bridge)).toEqual([CORE_CARD]);
    expect((await ask(bridge, { card: LOCALIZATION_CARD })).status).toBe(404);
    expect(load).not.toHaveBeenCalled();
  });

  it("refuses a payload for a card no active Module owns", async () => {
    const response = await ask(
      siteWith({ [CORE]: offers(card(CORE_CARD)) }),
      { card: LOCALIZATION_CARD },
    );
    expect(response.status).toBe(404);
  });

  it("refuses a card name that is not one", async () => {
    const response = await ask(siteWith({ [CORE]: offers(card(CORE_CARD)) }), { card: "uptime" });
    expect(response.status).toBe(400);
  });

  /*
   * A payload that throws is one card saying so. The card is already on screen -- it was in the list --
   * so the answer is an error inside it rather than a status the browser can only read as "the
   * Dashboard is unavailable".
   */
  it("answers a failed payload as an error in that card", async () => {
    const response = await ask(
      siteWith({
        [CORE]: {
          listCards: () => [card(CORE_CARD)],
          resolveCard: () => {
            throw new Error("Core would not say.");
          },
        },
      }),
      { card: CORE_CARD },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      cardId: CORE_CARD,
      error: "Core would not say.",
    });
  });
});
