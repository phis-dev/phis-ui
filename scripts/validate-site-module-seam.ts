import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PHI_CMS_AREA_KEYS } from "@phis/contracts/cms";

import {
  readAllPhiSiteModuleServerAreaContributions,
  readPhiSiteModuleServerAreaContributions,
} from "../plugins/runtime-modules/site-module-contributions";
import {
  PHI_NO_SITE_MODULE_SERVER_AREA_CONTRIBUTIONS,
  type PhiSiteModuleServerAreaContributions,
} from "../plugins/runtime-modules/site-modules";
import type { PhiRuntimeModuleServerAreaContribution } from "../plugins/runtime-modules/area-contributions";
import type { PhiRuntimeModuleCatalogEntry } from "../types/cms-plugins";
import { collectPhiSiteModuleServerAreaContributions } from "../module-projection";
import { collectPhiSiteModuleClientContributions } from "../module-projection-client";
import { collectPhiSiteModuleAuthoringContributions } from "../module-projection-authoring-client";
import type { PhiSiteModuleAuthoringContributions } from "../plugins/runtime-modules/site-modules-authoring-client";
import {
  extendWithPhiSiteModuleClientManifests,
  readAllPhiSiteModuleAuthoringClientContributions,
  readPhiSiteModuleClientDoorContributions,
} from "../plugins/runtime-modules/site-module-client-manifests";
import { PHI_NO_SITE_MODULE_CLIENT_CONTRIBUTIONS } from "../plugins/runtime-modules/site-modules-client";

// Every Area of the registry has its hosts; the Builder is the one that is not a live Area.
const LIVE_AREA_KEYS = PHI_CMS_AREA_KEYS.filter((area) => area !== "builder");

/**
 * The seam a Site build replaces, checked from both sides.
 *
 * A Module living outside `@phis/ui` has no way into an Area catalog on its own: this package must not
 * know its name, and the Skeleton belongs to the Site operator and is not edited when a Module is
 * installed. `site-modules.ts` is the one module a Site build resolves elsewhere, and everything below
 * it has to behave the same whether that file is the shipped empty one or a generated one.
 *
 * The wiring is checked against the sources on purpose. A seventh Area catalog written without the seam
 * would compile perfectly and silently offer nothing the Site installed, which is exactly the failure
 * that would not be noticed until someone asks why their Module is missing.
 */

function contribution(moduleId: `${string}/${string}`): PhiRuntimeModuleServerAreaContribution {
  // The readers select and merge by module id and never look inside the entry, so a placeholder is
  // honest here; what a valid entry must contain is the catalog's contract and is checked where the
  // catalog is built.
  return { moduleId, catalogEntry: { definition: { moduleId } } as PhiRuntimeModuleCatalogEntry };
}

const installed: PhiSiteModuleServerAreaContributions = {
  public: [contribution("@acme/shop/modules/storefront")],
  admin: [
    contribution("@acme/shop/modules/storefront"),
    contribution("@acme/shop/modules/orders"),
  ],
};

// The shipped seam is empty, so an installation without Modules of its own composes as it always did.
assert.deepEqual(PHI_NO_SITE_MODULE_SERVER_AREA_CONTRIBUTIONS, {});
assert.deepEqual(readPhiSiteModuleServerAreaContributions(PHI_NO_SITE_MODULE_SERVER_AREA_CONTRIBUTIONS, "public"), []);

// An Area sees its own Modules and no others.
assert.deepEqual(
  readPhiSiteModuleServerAreaContributions(installed, "public").map((entry) => entry.moduleId),
  ["@acme/shop/modules/storefront"],
);
assert.deepEqual(readPhiSiteModuleServerAreaContributions(installed, "editor"), []);

// The Builder sees the union across Areas, and a Module contributing to several appears once.
assert.deepEqual(
  readAllPhiSiteModuleServerAreaContributions(installed).map((entry) => entry.moduleId).sort(),
  ["@acme/shop/modules/orders", "@acme/shop/modules/storefront"],
);

// Every Area catalog reads the seam through the one factory, and the Builder reads the union.
assert.match(
  readFileSync("plugins/runtime-modules/area-catalogs/area-catalog.ts", "utf8"),
  /readPhiSiteModuleServerAreaContributions\(siteModules, area\)/,
  "the Area catalog factory must compose the Site's own Modules",
);
for (const area of LIVE_AREA_KEYS) {
  assert.match(
    readFileSync(`plugins/runtime-modules/area-catalogs/${area}.ts`, "utf8"),
    new RegExp(`createPhiAreaRuntimeModuleCatalog\\(\\s*"${area}",[^)]*siteModules,\\s*\\)`),
    `the ${area} Area catalog must compose the Site's own Modules`,
  );
}
assert.match(
  readFileSync("plugins/runtime-modules/catalog.ts", "utf8"),
  /readAllPhiSiteModuleServerAreaContributions\(siteModules\)/,
  "the Builder catalog must compose the complete installed union",
);

// --- the client half -------------------------------------------------------------------------

// The shipped client seam is empty too, so the first-party manifests reach the boundary untouched.
assert.deepEqual(PHI_NO_SITE_MODULE_CLIENT_CONTRIBUTIONS.doors, []);

// What a package's door contributes when it opens: the Modules it places in this Area, and the package's
// Calendar adapters and media sources, which resolve by key wherever the door is open.
const shopClient = {
  modules: [
    { moduleId: "@acme/shop/modules/storefront", paymentCheckoutAdapters: [{ key: "embedded-checkout", load: async () => null }], Controller: () => null, renderClients: [["@acme/shop/cart", () => null]], dataProviders: [{ key: "@acme/shop/orders" }] },
    { moduleId: "@acme/shop/modules/reports", dataProviders: [{ key: "@acme/shop/reports" }] },
  ],
  calendarAdapters: [{ key: "@acme/shop/calendars/deliveries" }],
  mediaSources: [{ key: "@acme/shop/stock" }],
} as unknown as Parameters<typeof readPhiSiteModuleClientDoorContributions>[0];

const authoringInstalled = {
  authoring: [{ moduleId: "@acme/shop/modules/storefront", loadAuthoring: async () => null }],
} as unknown as PhiSiteModuleAuthoringContributions;

const emptyManifests = () => ({
  controller: new Map(),
  render: new Map(),
  dataProvider: new Map(),
  calendarAdapter: new Map(),
  paymentCheckoutAdapter: new Map(),
  mediaSource: new Map(),
  uiProvider: new Map(),
}) as unknown as Parameters<typeof extendWithPhiSiteModuleClientManifests>[1];

// A door placing only the storefront in this Area contributes the storefront's...
const publicManifests = extendWithPhiSiteModuleClientManifests(
  readPhiSiteModuleClientDoorContributions(shopClient, ["@acme/shop/modules/storefront"] as never),
  emptyManifests(),
);
assert.ok(publicManifests.controller.has("@acme/shop/modules/storefront"));
assert.ok(publicManifests.render.has("@acme/shop/cart"));
assert.ok(publicManifests.dataProvider.has("@acme/shop/orders"));
assert.ok(!publicManifests.dataProvider.has("@acme/shop/reports"), "a door must not open a Module it does not place here");
// ...and the package's Calendar adapters and media sources.
assert.ok(publicManifests.calendarAdapter.has("@acme/shop/calendars/deliveries"), "Calendar adapters come with the door");
assert.ok(publicManifests.mediaSource.has("@acme/shop/stock"), "media sources come with the door");
// Payment checkout adapters are per Module: placed with their Module, addressed by Module id and key.
assert.ok(publicManifests.paymentCheckoutAdapter.has("@acme/shop/modules/storefront#embedded-checkout"));
// A door opened twice in one scope is a wiring error, refused where it opens.
assert.throws(
  () => extendWithPhiSiteModuleClientManifests(
    readPhiSiteModuleClientDoorContributions(shopClient, ["@acme/shop/modules/storefront"] as never),
    publicManifests,
  ),
  /Duplicate/,
);

// The Builder reads the Authoring contributions whole; no Area holds any.
assert.deepEqual(
  readAllPhiSiteModuleAuthoringClientContributions(authoringInstalled).map((entry) => entry.moduleId),
  ["@acme/shop/modules/storefront"],
);
assert.ok(
  !Object.keys(PHI_NO_SITE_MODULE_CLIENT_CONTRIBUTIONS).includes("authoring"),
  "the live Client projection must not carry Authoring contributions at all",
);

// Every Client Area host hands the Site's doors on, and the Builder also extends the Authoring union.
// Most hosts do so through the shared boundary; the Editor and the Builder open every door themselves.
const DOORS_HANDED_ON = /<PhiSiteModuleClientDoorsProvider doors=\{siteModules\.doors\}>/;
assert.match(readFileSync("next/areas/area-client-boundary.tsx", "utf8"), DOORS_HANDED_ON);
for (const area of PHI_CMS_AREA_KEYS) {
  const host = readFileSync(`next/areas/${area}-client.tsx`, "utf8");
  assert.ok(
    DOORS_HANDED_ON.test(host) || /createPhiAreaClientBoundary\([\s\S]*?\n    siteModules,\n  \);/.test(host),
    `the ${area} Client Area host must hand on the Site's own Modules' doors`,
  );
}
assert.match(
  readFileSync("next/areas/builder-client.tsx", "utf8"),
  /readAllPhiSiteModuleAuthoringClientContributions\(siteModuleAuthoring\)/,
  "the Builder must extend the Authoring union with the Site's own Modules",
);

/*
 * The separation that keeps Builder implementations out of a live Area's bundle. It is an import
 * question rather than a type question: a value the live projection can reach is a value every Area
 * host that imports it has to ship, which is how `@phis/ui/runtime/authoring-client` -- the static
 * options picker and the static-resource editor -- once landed on the Public landing page.
 */
for (const area of LIVE_AREA_KEYS) {
  assert.doesNotMatch(
    readFileSync(`next/areas/${area}-client.tsx`, "utf8"),
    /site-modules-authoring-client|AuthoringContributions/,
    `the ${area} Client Area host must not reach the Authoring projection`,
  );
}

// --- the projection a generated file calls -----------------------------------------------------

// `phis-site` writes imports, the placements it read from each package.json#phis, and one call. The
// placement completes the definitions here; nothing loads a Module to work this out.
const storefront = "@acme/shop/modules/storefront";
const orders = "@acme/shop/modules/orders";
const placements = [
  { moduleId: storefront, eligibleAreas: ["public", "admin"] },
  { moduleId: orders, eligibleAreas: ["admin"] },
] as const;
const serverEntry = (moduleId: string) =>
  ({ moduleId, catalogEntry: { definition: { moduleId }, widgets: [], layouts: [] } });
const serverContributions = [
  serverEntry(storefront),
  serverEntry(orders),
] as unknown as Parameters<typeof collectPhiSiteModuleServerAreaContributions>[0]["contributions"];

const projected = collectPhiSiteModuleServerAreaContributions({
  placements,
  contributions: serverContributions,
});

assert.deepEqual(Object.keys(projected).sort(), ["admin", "public"]);
assert.deepEqual(projected.public?.map((entry) => entry.moduleId), [storefront]);
assert.deepEqual(projected.admin?.map((entry) => entry.moduleId), [storefront, orders]);
assert.equal(projected.editor, undefined, "an Area no Module named must stay absent");
assert.deepEqual(
  projected.admin?.map((entry) => entry.catalogEntry.definition.eligibleAreas),
  [["public", "admin"], ["admin"]],
  "the placement completes each definition, which names no Area itself",
);
// A Module the generator never placed, or a placement no package contributes for, is a projection that
// disagrees with its packages; neither builds on a guess.
assert.throws(
  () => collectPhiSiteModuleServerAreaContributions({
    placements: [placements[0]],
    contributions: serverContributions,
  }),
  /"@acme\/shop\/modules\/orders" is installed but not placed/,
);
assert.throws(
  () => collectPhiSiteModuleServerAreaContributions({
    placements,
    contributions: [serverContributions[0]],
  }),
  /"@acme\/shop\/modules\/orders" is placed but its package contributes nothing/,
);

// One door per package and Area, naming the Modules it places there; nothing of the package is loaded.
const Door = (() => null) as never;
const projectedClient = collectPhiSiteModuleClientContributions({
  doors: [{ moduleIds: [storefront, orders] as never, Door }],
});
assert.deepEqual(projectedClient.doors.map((door) => door.moduleIds), [[storefront, orders]]);
assert.throws(
  () => collectPhiSiteModuleClientContributions({
    doors: [{ moduleIds: [storefront] as never, Door }, { moduleIds: [storefront] as never, Door }],
  }),
  /placed by two Client doors/,
);

const projectedAuthoring = collectPhiSiteModuleAuthoringContributions({
  placements,
  authoring: [
    { moduleId: storefront, loadAuthoring: async () => null },
    { moduleId: orders, loadAuthoring: async () => null },
  ],
} as unknown as Parameters<typeof collectPhiSiteModuleAuthoringContributions>[0]);

// A Module in two Areas is held once, not once per Area, so nothing has to be de-duplicated later.
assert.deepEqual(projectedAuthoring.authoring.map((entry) => entry.moduleId), [storefront, orders]);
assert.ok(
  !Object.keys(projectedClient).includes("authoring"),
  "the live projection must not return Authoring contributions",
);

for (const area of PHI_CMS_AREA_KEYS) {
  for (const host of [`next/areas/${area}.ts`, `next/areas/${area}-client.tsx`]) {
    assert.match(
      readFileSync(host, "utf8"),
      /siteModules: PhiSiteModule\w+ =/,
      `${host} must take the projection as an argument rather than importing one`,
    );
  }
}

// Every Module must bring an Authoring contribution, because the Builder wraps one around the canvas
// for each active Module. Refused where the package is composed rather than at render time.
assert.throws(
  () => collectPhiSiteModuleAuthoringContributions({
    placements,
    authoring: [{ moduleId: storefront, loadAuthoring: async () => null }],
  } as unknown as Parameters<typeof collectPhiSiteModuleAuthoringContributions>[0]),
  /"@acme\/shop\/modules\/orders" has no Authoring contribution/,
);

console.log(
  "Site Module seam valid: both halves ship empty, the projection places by the packages' declared " +
  "Areas, and every Area host reads them.",
);
