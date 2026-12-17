import type { PhiRuntimeModuleCatalog } from "./cms-plugins";
import type { PhiCmsAreaKey } from "../constants/cms-areas";
import { createPhiModuleIdentifier, isPhiModuleScopedIdentifier } from "../constants/module-identity";
import type { PhiTimelineEntry } from "@phis/contracts/timeline";

import type { PhiAccessViewer, PhiViewerAccessPolicy } from "./access";

/**
 * What a Module offers a Dashboard, and what it is asked for afterwards.
 *
 * A Dashboard is a Collection whose items are cards, so nothing here describes a component: a Module
 * states what its card is called and what it leads to, and Core draws it with the card presentation
 * every other Collection already uses. See DASHBOARD.md.
 *
 * Two shapes, because the list and the payload are two answers. The list is assembled from every active
 * Module at once and has to be cheap; a payload is one Module doing real work for one card, and it
 * arrives per card so that twelve of them cost the slowest one rather than the sum.
 */

/** `<owner>/cards/<leaf>`: the identity a card keeps across restarts. */
export type PhiDashboardCardId = `${string}/cards/${string}`;

export function isPhiDashboardCardId(value: unknown): value is PhiDashboardCardId {
  return isPhiModuleScopedIdentifier("cards", value);
}

/**
 * A card's id, written the way every other module-scoped identifier is.
 *
 * `cards` joins the closed set of namespaces a package's artifacts live under. A third party invents
 * Modules and leaves, not namespaces, so this is Core widening the grammar once -- and the reader above
 * is widened in the same file, because a grammar widened on the writing side alone turns stored data
 * into rejected data.
 */
export function createPhiDashboardCardId(moduleId: string, leaf: string): PhiDashboardCardId {
  return createPhiModuleIdentifier(moduleId, "cards", leaf, "segment") as PhiDashboardCardId;
}

/**
 * The card forms Core draws.
 *
 * `stat` is a figure, what it is, and where to go for more. `list` is a handful of entries -- what
 * changed, what is waiting -- each a line with an optional time and tone; the Builder's Dashboard is the
 * case that asked for it, because what a structure author looks for first is what is open rather than
 * how many. `series` is a figure over time -- a day's views, clones or downloads for the last month --
 * drawn as a line per series under its headline; the project-stats Add-on is the case that asked for it
 * (DASHBOARD.md section 9). The form names a renderer and the payload fills it, and a form Core offers
 * is a promise it then keeps.
 */
export type PhiDashboardCardForm = "stat" | "list" | "series";

/**
 * How many entries a `list` card draws. A card shows little and leads out (DASHBOARD.md section 2); a
 * provider that has more says so in `meta` and lets the card's target show the rest.
 */
export const PHI_DASHBOARD_CARD_LIST_LIMIT = 5;

/**
 * How many series a `series` card draws. Two or three lines on a card's width still read as a comparison
 * -- views and unique visitors -- and a fourth is a chart that wants a page of its own; a provider that has
 * more puts them on separate cards or on the card's target.
 */
export const PHI_DASHBOARD_CARD_SERIES_LIMIT = 3;

/**
 * A `series` card's figures over time.
 *
 * Point by point, oldest first, because that is how a provider counts: one row per day, each with a value
 * for every series. `labels` names the series in the order each point's `values` states them, so a point
 * carries exactly one number per label -- a day nothing was counted on is a `0`, not a missing value,
 * because a gap a line would have to bridge or break is a decision the card should not be making.
 *
 * `at` is when the point stands: an ISO date (`2026-11-05`) for a day, or an instant. The card formats it
 * in the page's locale, a date as the calendar day it names. `unit` is a word for what is counted,
 * already translated ("views", "downloads"), drawn after the figure in the chart's spoken label.
 *
 * The headline is the payload's `value`, as on a `stat` card: a figure the provider states -- a total
 * over the period, which the points cannot add up to when the provider counts uniques. Absent, the card
 * shows the latest point of the first series.
 */
export type PhiDashboardCardSeries = {
  labels: string[];
  points: PhiDashboardCardSeriesPoint[];
  unit?: string;
};

export type PhiDashboardCardSeriesPoint = {
  at: string;
  values: number[];
};

/**
 * The shortest time, in seconds, between two requests for one card's payload, however short a Module
 * declared its staleness (DASHBOARD.md section 4). The Dashboard's clock applies it; a Module never does.
 */
export const PHI_DASHBOARD_CARD_STALENESS_FLOOR_SECONDS = 60;

export type PhiDashboardCardDescriptor = {
  cardId: PhiDashboardCardId;
  form: PhiDashboardCardForm;
  /**
   * What the card says before its payload arrives, already translated.
   *
   * A descriptor is assembled on the server, where the label sets are, so a Module answers in the
   * viewer's language rather than handing Core a key to look up. `title` is what the figure will be
   * labelled with and it keeps that place afterwards, which is why a card that has not resolved reads
   * as itself and not as a grey box -- and why one that has resolved still says what it counted.
   */
  eyebrow?: string;
  title: string;
  description?: string;
  /**
   * The small sign beside the title: an icon a preset may name, resolved when it is named.
   *
   * `antd:` and a mark the Module ships in its own source qualify. A lookup does not -- `iconify:`
   * fetches from a third party in the visitor's browser and `asset:` names a file a fresh Site does not
   * have -- because nobody along the way chose this icon. MODULES.md states the rule; a card
   * contribution is the case it was written for.
   */
  mark?: string;
  /**
   * Where the card leads, as the contributing Module's own route preset.
   *
   * A preset key rather than a path, so the Dashboard never learns another Module's addresses and a
   * Site that moved the page keeps a working card. Core resolves it against the Area's active route
   * table, which means a target the viewer cannot reach simply yields no link.
   */
  target?: {
    ownerModuleId: string;
    presetKey: string;
  };
  /**
   * Who may see this card at all, when a policy is what decides it.
   *
   * The contributing Module answers the question either way: it states a policy here, or it leaves the
   * card out of its own list. Both are the provider answering, which is the point -- Core never guesses
   * from the Module's own access policy, because a Module a viewer may enter can still hold a card they
   * may not see.
   *
   * A card the viewer may not see is absent rather than empty: an empty card reports that the thing
   * exists, and it would reach the loading state to do it.
   */
  accessPolicy?: PhiViewerAccessPolicy | null;
  /**
   * After about how many seconds the card's payload is old, a statement about its own figure and not a
   * request for service (DASHBOARD.md section 4). The Dashboard's clock asks again after that long, never
   * under `PHI_DASHBOARD_CARD_STALENESS_FLOOR_SECONDS`, and spreads, pauses and backs off as it sees fit.
   * Absent: the payload stays true, and the card is asked once.
   */
  staleness?: number;
};

/**
 * What one card resolved to.
 *
 * `error` is a field rather than a thrown request: a payload that fails leaves its own card saying so,
 * and the other eleven are unaffected. `resolvedAt` is here so a card can be honest about its age,
 * which is better than every card pretending to be live.
 */
export type PhiDashboardCardPayload = {
  cardId: PhiDashboardCardId;
  /** A `stat` card's figure, drawn under the descriptor's title, and a `series` card's headline. */
  value?: string;
  /**
   * A `list` card's entries, newest or most pressing first, at most `PHI_DASHBOARD_CARD_LIST_LIMIT` of
   * them drawn. The Timeline's entry (`@phis/contracts/timeline`), so a time is stated as an instant the
   * card formats in the page's locale, or in words where words are what the provider has.
   */
  entries?: PhiTimelineEntry[];
  /** A `series` card's points, drawn under the headline `value`. */
  series?: PhiDashboardCardSeries;
  description?: string;
  meta?: string;
  error?: string | null;
  resolvedAt: string;
};

/**
 * What a Module's card provider is handed.
 *
 * The same credentials a feature resolver gets, plus the two things a card decision turns on: which
 * Area is asking, and who is looking.
 */
export type PhiDashboardCardContext = {
  apiBaseUrl: string;
  internalToken: string;
  siteKey: string;
  /**
   * The request's own cookies, for a card that counts something belonging to the person looking.
   *
   * The internal token says which installation is asking, never who. A Core route that answers "my
   * inbox" resolves the session and refuses without one, so a card about a person needs the credential
   * that names them -- `viewer` carries what somebody may reach, which is a different question from
   * who they are.
   *
   * It is not a widening of what a provider holds. `internalToken` is already here, and it is the
   * service credential: strictly more than one person's session.
   */
  cookieHeader: string;
  locale: string;
  area: PhiCmsAreaKey;
  viewer: PhiAccessViewer;
  /**
   * The Module catalog of the Area the Dashboard stands in.
   *
   * A card about structure -- which Area has an open draft -- has to know the Area shells, and the
   * only catalog it may know is the one it is running in. Importing the first-party catalog instead
   * would compile every Module into the provider (MODULES.md, "The dependency rule").
   */
  runtimeModuleCatalog: PhiRuntimeModuleCatalog;
};

/**
 * One Module's answer, loaded on the server and never reached from the browser.
 *
 * `listCards` is asked once per Dashboard request for every active Module; `resolveCard` is asked once
 * per card, by the card. A Module that contributes nothing to this Area answers with an empty list,
 * which is cheaper than Core deciding on its behalf.
 */
export type PhiDashboardCardProvider = {
  listCards: (
    context: PhiDashboardCardContext,
  ) => Promise<readonly PhiDashboardCardDescriptor[]> | readonly PhiDashboardCardDescriptor[];
  resolveCard: (
    cardId: PhiDashboardCardId,
    context: PhiDashboardCardContext,
  ) => Promise<PhiDashboardCardPayload> | PhiDashboardCardPayload;
};

/**
 * What the Dashboard's fan-in provider answers with, and what its card View reads.
 *
 * One row per card, because a Collection has rows. The descriptor's fields are flattened onto it so the
 * shared card presentation can point at them by path like any other resource -- `href` included, which
 * Core resolved from the target so the row carries an address rather than a preset key the browser
 * would have to look up.
 */
export type PhiDashboardCardRow = {
  cardId: PhiDashboardCardId;
  form: PhiDashboardCardForm;
  eyebrow?: string;
  title: string;
  description?: string;
  mark?: string;
  href?: string;
  /** The descriptor's `staleness`, in seconds. */
  staleness?: number;
  /**
   * The card's first payload, resolved with the list.
   *
   * The list used to carry descriptors only, and every card then asked for its payload in a request
   * of its own -- each resolving the locale, the viewer, the capabilities and the Area again, so a
   * Dashboard of five cards cost six request chains. The first paint comes with the list now; a
   * refresh asks the card's own endpoint, one card at a time (DASHBOARD.md section 3).
   */
  payload?: PhiDashboardCardPayload;
};
