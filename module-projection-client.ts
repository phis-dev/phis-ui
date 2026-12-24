"use client";

import type { PhiSiteModuleClientContributions, PhiSiteModuleClientDoor } from "./plugins/runtime-modules/site-modules-client";

export { openPhiSiteModuleClientDoor } from "./plugins/runtime-modules/site-module-client-doors";
export type { PhiSiteModuleClientDoor, PhiSiteModuleClientDoorProps } from "./plugins/runtime-modules/site-modules-client";

/**
 * The Client counterpart of `collectPhiSiteModuleServerAreaContributions`: the doors of one Area.
 *
 * Called once per Area, by that Area's own generated file. `phis-site module` read every package's
 * `package.json#phis` and wrote one door per package with a Module for that Area -- the Modules it
 * places there, and its `./client` behind a literal `next/dynamic` call:
 *
 *   { moduleIds: ["@acme/shop/modules/shop"],
 *     Door: dynamic(() => import("@acme/shop/client").then(openPhiSiteModuleClientDoor)) }
 *
 * Nothing of a package is loaded by this call or by importing the file. A server render opens the doors
 * of the Modules its trees use (`PhiRuntimeModuleClientDoors`), so the Shop's Client code reaches the
 * Pages that hold the Shop and no other; the `dynamic` call is what lets that render preload the chunk.
 * A package that contributes for a Module the door does not place has that contribution dropped where the
 * door opens: a package with Modules for different Areas brings all of them through its one door.
 *
 * Authoring contributions are not here at all. They have their own projection and their own generated
 * file, because a value this object can reach is a value every Area host that imports it must ship --
 * see `collectPhiSiteModuleAuthoringContributions`.
 */
export function collectPhiSiteModuleClientContributions(input: {
  doors: readonly PhiSiteModuleClientDoor[];
}): PhiSiteModuleClientContributions {
  const seen = new Set<string>();
  for (const door of input.doors) {
    if (door.moduleIds.length === 0) {
      throw new Error("A Client door places no Module; `phis-site module` writes a door only for a package with one.");
    }
    for (const moduleId of door.moduleIds) {
      if (seen.has(moduleId)) {
        throw new Error(`Runtime module "${moduleId}" is placed by two Client doors.`);
      }
      seen.add(moduleId);
    }
  }
  return { doors: input.doors };
}
