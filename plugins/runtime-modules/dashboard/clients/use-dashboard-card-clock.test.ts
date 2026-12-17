// @vitest-environment happy-dom
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PhiDashboardCardRow } from "../../../../types/dashboard-cards";
import { usePhiDashboardCardClock } from "./use-dashboard-card-clock";

/*
 * What is pinned is the number of asks. The tab going hidden and visible again inside a card's stagger
 * armed a second timer over the first without clearing it, so the card was asked twice, and a Dashboard
 * that was left kept asking afterwards.
 */
const HOUR_MS = 3_600_000;

function row(cardId: string): PhiDashboardCardRow {
  return {
    cardId,
    form: "metric",
    title: cardId,
    staleness: 3600,
    payload: { resolvedAt: new Date(Date.now()).toISOString() },
  } as unknown as PhiDashboardCardRow;
}

describe("the Dashboard card clock", () => {
  let visibility: "visible" | "hidden";
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    void input;
    return new Promise<Response>(() => undefined);
  });

  const setVisibility = (next: "visible" | "hidden") => {
    visibility = next;
    document.dispatchEvent(new Event("visibilitychange"));
  };
  const asked = (card: string) => fetchMock.mock.calls.filter(([url]) => String(url).includes(`card=${card}`)).length;

  beforeEach(() => {
    vi.useFakeTimers();
    visibility = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("asks a card once when the tab flips back and forth inside its stagger, and nothing after unmount", () => {
    const rows = [row("first"), row("second")];
    const { unmount } = renderHook(() => usePhiDashboardCardClock(rows, "app", "/"));

    // Both come due while nobody is looking.
    setVisibility("hidden");
    vi.advanceTimersByTime(HOUR_MS + 5_000);
    expect(fetchMock).not.toHaveBeenCalled();

    // Shown, hidden, shown again before the second card's stagger (1.5 s) has run out.
    setVisibility("visible");
    vi.advanceTimersByTime(100);
    setVisibility("hidden");
    setVisibility("visible");
    vi.advanceTimersByTime(2_000);
    expect(asked("first")).toBe(1);
    expect(asked("second")).toBe(1);

    unmount();
    fetchMock.mockClear();
    vi.advanceTimersByTime(3 * HOUR_MS);
    setVisibility("hidden");
    setVisibility("visible");
    vi.advanceTimersByTime(3 * HOUR_MS);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
