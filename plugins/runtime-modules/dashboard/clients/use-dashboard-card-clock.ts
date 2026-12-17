"use client";

import { useEffect, useMemo, useState } from "react";

import type { PhiDashboardCardPayload, PhiDashboardCardRow } from "../../../../types/dashboard-cards";
import { readPhiDashboardCardPayload } from "../card-rows";
import { readPhiDashboardCardDelay, readPhiDashboardCardInterval, readPhiDashboardCardStagger } from "../card-clock";

/**
 * What a card is shown: its payload, and why it could not be refreshed where that is the case. `null`
 * until a first answer exists.
 */
export type PhiDashboardCardAnswer = {
  payload: PhiDashboardCardPayload | null;
  failure: string | null;
};

type Fetched = { payload: PhiDashboardCardPayload | null; failure: string | null };

type CardClock = {
  failures: number;
  /** When the card was last asked about, the answer's or the failure's moment. */
  askedAt: number;
  timer: ReturnType<typeof setTimeout> | null;
  controller: AbortController | null;
  /** Due while nobody was looking: asked as soon as the tab is visible again. */
  due: boolean;
};

function resolvedAtOf(payload: PhiDashboardCardPayload | null | undefined) {
  const at = payload ? Date.parse(payload.resolvedAt) : Number.NaN;
  return Number.isFinite(at) ? at : 0;
}

/**
 * The Dashboard's clock (DASHBOARD.md section 4): the one place that asks cards for their payload, after
 * the first paint the list brought. A card declares how old its figure may get (`staleness`) and this
 * decides the rest -- never under the floor, spread over the cards so they do not strike together, not at
 * all while the tab is hidden (the cards due are asked when it is shown again), and doubling the wait
 * after each failure in a row. A card that declared nothing is asked once, and only where the list came
 * without its payload.
 */
export function usePhiDashboardCardClock(
  rows: readonly PhiDashboardCardRow[],
  area: string,
  pathname: string,
): (row: PhiDashboardCardRow) => PhiDashboardCardAnswer | null {
  const scope = `${area}\u0000${pathname}`;
  const [fetched, setFetched] = useState<{ scope: string; byCard: Readonly<Record<string, Fetched>> }>({
    scope,
    byCard: {},
  });
  const plan = useMemo(() => rows.map((row, index) => ({
    cardId: row.cardId,
    index,
    staleness: row.staleness,
    delivered: row.payload ?? null,
  })), [rows]);

  useEffect(() => {
    const clocks = new Map<string, CardClock>();
    /** Set by the cleanup: a request that settles or a timer that fires after it must neither ask nor re-arm. */
    let disposed = false;

    const ask = (card: (typeof plan)[number], clock: CardClock) => {
      if (disposed) {
        return;
      }
      if (document.visibilityState === "hidden") {
        clock.due = true;
        return;
      }
      clock.due = false;
      clock.controller?.abort();
      const controller = new AbortController();
      clock.controller = controller;
      const params = new URLSearchParams({ area, path: pathname, card: card.cardId });
      fetch(`/api/site/dashboard-cards?${params.toString()}`, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        credentials: "include",
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) {
            throw new Error(`Card payload request failed (${response.status}).`);
          }
          return readPhiDashboardCardPayload(await response.json());
        })
        .then((payload) => {
          clock.failures = 0;
          clock.askedAt = Date.now();
          setFetched((current) => ({
            scope,
            byCard: { ...(current.scope === scope ? current.byCard : {}), [card.cardId]: { payload, failure: null } },
          }));
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) {
            return;
          }
          clock.failures += 1;
          clock.askedAt = Date.now();
          setFetched((current) => {
            const byCard = current.scope === scope ? current.byCard : {};
            return {
              scope,
              byCard: {
                ...byCard,
                [card.cardId]: {
                  payload: byCard[card.cardId]?.payload ?? null,
                  failure: error instanceof Error ? error.message : "This card is unavailable.",
                },
              },
            };
          });
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            schedule(card, clock);
          }
        });
    };

    /**
     * The one place a card's timer is set. A card has at most one pending ask: the tab going hidden and
     * visible again within the stagger armed a second timer over the first, which then ran unclearable
     * and asked twice (and, through `schedule`, started a second chain of asks that never ended).
     */
    const arm = (card: (typeof plan)[number], clock: CardClock, delay: number) => {
      if (clock.timer) {
        clearTimeout(clock.timer);
        clock.timer = null;
      }
      if (disposed) {
        return;
      }
      clock.timer = setTimeout(() => ask(card, clock), delay);
    };

    const schedule = (card: (typeof plan)[number], clock: CardClock) => {
      if (clock.timer) {
        clearTimeout(clock.timer);
        clock.timer = null;
      }
      const interval = readPhiDashboardCardInterval(card.staleness, clock.failures);
      if (interval === null) {
        return;
      }
      arm(card, clock, readPhiDashboardCardDelay({
        now: Date.now(),
        answeredAt: clock.askedAt,
        interval,
        index: card.index,
      }));
    };

    for (const card of plan) {
      const clock: CardClock = {
        failures: 0,
        askedAt: card.delivered ? resolvedAtOf(card.delivered) || Date.now() : Date.now(),
        timer: null,
        controller: null,
        due: false,
      };
      clocks.set(card.cardId, clock);
      if (card.delivered) {
        schedule(card, clock);
      } else {
        ask(card, clock);
      }
    }

    const onVisibility = () => {
      if (document.visibilityState !== "visible") {
        return;
      }
      for (const card of plan) {
        const clock = clocks.get(card.cardId);
        if (clock?.due) {
          arm(card, clock, readPhiDashboardCardStagger(card.index));
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      for (const clock of clocks.values()) {
        if (clock.timer) clearTimeout(clock.timer);
        clock.controller?.abort();
      }
    };
  }, [area, pathname, plan, scope]);

  return (row) => {
    const answered = fetched.scope === scope ? fetched.byCard[row.cardId] : undefined;
    if (answered?.payload && resolvedAtOf(answered.payload) >= resolvedAtOf(row.payload)) {
      return { payload: answered.payload, failure: answered.failure };
    }
    if (row.payload) {
      return { payload: row.payload, failure: answered?.failure ?? null };
    }
    return answered ?? null;
  };
}
