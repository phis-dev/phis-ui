"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";

import { usePhiPathname } from "../../../runtime/use-phi-pathname";
import {
  collectPhiRecordPageTargets,
  phiRecordLinkTargetKey,
  resolvePhiRecordLink,
  type PhiRecordLink,
} from "../../../../helpers/record-links";
import { isPhiRecord } from "../../../../helpers/is-record";
import type { PhiLinkTarget } from "../../../../types/references";

/**
 * The link targets of rows loaded in the browser, resolved by the Site (COLLECTIONS.md, "Links in rows").
 *
 * A row may name a Page by its reference, which a browser never resolves (REFERENCES.md). The Site does,
 * at `POST /api/site/link-targets` (`gateway/link-targets-route.ts`), for the page the browser stands on:
 * one request per load for every Page not asked about yet, and each answer kept for as long as the page
 * runs -- a second page of the same rows, a reload after a market switch, ask nothing again.
 */

/** As the route takes them at most; more go in several requests. */
const PHI_LINK_TARGETS_PER_REQUEST = 200;

/** Answers by page and target: an address, or `null` for a Page that does not resolve there. */
const answers = new Map<string, PhiRecordLink | null>();
/** What is being asked about right now, so two Views of the same rows send one request. */
const asking = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;

function keyOf(pathname: string, target: PhiLinkTarget) {
  return `${pathname}\n${phiRecordLinkTargetKey(target)}`;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readVersion() {
  return version;
}

function readLink(value: unknown): PhiRecordLink | null {
  if (!isPhiRecord(value) || typeof value.href !== "string" || !value.href) return null;
  return { href: value.href, newTab: value.newTab === true, external: value.external === true };
}

async function askSite(pathname: string, targets: readonly PhiLinkTarget[]) {
  try {
    const response = await fetch("/api/site/link-targets", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({ path: pathname, targets }),
    });
    const body: unknown = response.ok ? await response.json().catch(() => null) : null;
    const links = isPhiRecord(body) && Array.isArray(body.links) ? body.links : null;
    if (links) {
      targets.forEach((target, index) => answers.set(keyOf(pathname, target), readLink(links[index])));
    }
  } catch {
    // Not reached: no answer is kept, the links stay undrawn, and the next load asks again.
  } finally {
    for (const target of targets) asking.delete(keyOf(pathname, target));
    version += 1;
    for (const listener of listeners) listener();
  }
}

/** Asks the Site about the Pages among `targets` that have no answer yet and are not being asked about. */
function requestPhiRecordPageLinks(pathname: string, targets: readonly PhiLinkTarget[]) {
  const open = targets.filter((target) => {
    const key = keyOf(pathname, target);
    return !answers.has(key) && !asking.has(key);
  });
  for (const target of open) asking.add(keyOf(pathname, target));
  const requests: Promise<void>[] = [];
  for (let start = 0; start < open.length; start += PHI_LINK_TARGETS_PER_REQUEST) {
    requests.push(askSite(pathname, open.slice(start, start + PHI_LINK_TARGETS_PER_REQUEST)));
  }
  return Promise.all(requests).then(() => undefined);
}

/** Forgets every answer; for tests, which run many pages in one process. */
export function clearPhiRecordPageLinks() {
  answers.clear();
  asking.clear();
  version += 1;
  for (const listener of listeners) listener();
}

/**
 * Where the link values of the rows on screen lead, for the page the browser stands on.
 *
 * `values` are the rows' link fields as they stand (an address, a `PhiLinkTarget`, anything); the Pages
 * among them are asked about once the rows are drawn, and the answer redraws. Until then, and for a Page
 * that does not resolve, the link is `null`: no link, and no error.
 */
export function usePhiRecordLinks(values: readonly unknown[]) {
  const pathname = usePhiPathname();
  const current = useSyncExternalStore(subscribe, readVersion, readVersion);
  const pageTargets = useMemo(() => collectPhiRecordPageTargets(values), [values]);
  useEffect(() => {
    if (pageTargets.length > 0) void requestPhiRecordPageLinks(pathname, pageTargets);
  }, [pageTargets, pathname]);
  const resolve = useCallback(
    (value: unknown) => {
      void current;
      return resolvePhiRecordLink(value, (target) => answers.get(keyOf(pathname, target)) ?? null);
    },
    [current, pathname],
  );
  return { pathname, resolve };
}
