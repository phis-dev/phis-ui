"use client";

import { createContext, useContext, useMemo, type ComponentType, type ReactNode } from "react";

import type { PhiRuntimeModuleId } from "../../types/cms-module-descriptors";

/**
 * A package's Client door, opened where a rendered tree uses one of its Modules.
 *
 * `Door` is the package's `./client` behind a literal `next/dynamic(() => import(...))` written by
 * `phis-site module` into the Area's generated Client file, so the server render preloads its chunk on a Page
 * that renders it and nothing of it reaches a Page that does not. Rendered, it extends the Area's Client
 * manifests with what the package contributes for `moduleIds` (`openPhiSiteModuleClientDoor`).
 */
export type PhiSiteModuleClientDoorProps = {
  /** The package's Modules placed in this Area; the door contributes theirs and drops the rest. */
  moduleIds: readonly PhiRuntimeModuleId[];
  children: ReactNode;
};

export type PhiSiteModuleClientDoor = {
  moduleIds: readonly PhiRuntimeModuleId[];
  Door: ComponentType<PhiSiteModuleClientDoorProps>;
};

type PhiSiteModuleClientDoorsState = {
  doors: readonly PhiSiteModuleClientDoor[];
  /** The doors an enclosing scope -- the Area's shell, the Page -- already opened. */
  open: ReadonlySet<PhiSiteModuleClientDoor>;
};

const PhiSiteModuleClientDoorsContext = createContext<PhiSiteModuleClientDoorsState | null>(null);
const NO_OPEN_DOORS: ReadonlySet<PhiSiteModuleClientDoor> = new Set();

/** The Area's doors, given by its Client boundary from the generated projection; none opened yet. */
export function PhiSiteModuleClientDoorsProvider({
  doors,
  children,
}: {
  doors: readonly PhiSiteModuleClientDoor[];
  children: ReactNode;
}) {
  const state = useMemo(() => ({ doors, open: NO_OPEN_DOORS }), [doors]);
  return doors.length === 0 ? children : (
    <PhiSiteModuleClientDoorsContext.Provider value={state}>{children}</PhiSiteModuleClientDoorsContext.Provider>
  );
}

/**
 * Opens the doors of the Modules a rendered tree uses, around what renders them.
 *
 * `moduleIds` is the server's answer for the tree below (`collectPhiRuntimeModuleClientUse`): the Area's
 * shell asks for its own, a Page for its own, a Form for the Modules its fields come from. A door an
 * enclosing scope opened is not opened twice; an id no installed package's door serves -- every
 * first-party Module -- is nothing to open. On a client navigation the next Page's list arrives with it,
 * and a door it needs that is not open yet loads then, like any `next/dynamic` chunk.
 */
export function PhiRuntimeModuleClientDoors({
  moduleIds,
  children,
}: {
  moduleIds: readonly string[];
  children: ReactNode;
}) {
  const state = useContext(PhiSiteModuleClientDoorsContext);
  const asked = useMemo(() => new Set(moduleIds), [moduleIds]);
  const opening = useMemo(
    () => state?.doors.filter((door) => !state.open.has(door) && door.moduleIds.some((id) => asked.has(id))) ?? [],
    [asked, state],
  );
  const inner = useMemo(
    () => state && opening.length > 0 ? { doors: state.doors, open: new Set([...state.open, ...opening]) } : null,
    [opening, state],
  );
  if (!state || !inner) return children;
  return opening.reduceRight<ReactNode>(
    (content, { Door, moduleIds: placed }) => <Door moduleIds={placed}>{content}</Door>,
    <PhiSiteModuleClientDoorsContext.Provider value={inner}>{children}</PhiSiteModuleClientDoorsContext.Provider>,
  );
}
