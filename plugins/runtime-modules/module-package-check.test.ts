import { describe, expect, it } from "vitest";

import type { PhiModuleServerContribution } from "../../module";
import type { PhiResolvedCmsPageTree } from "../../types/cms";
import type {
  PhiCmsAreaShellPresetDescriptor,
  PhiCmsRoutePresetDescriptor,
} from "../../types/cms-module-descriptors";
import { checkPhiModulePackage } from "../../module-package-check";

/*
 * A package's own test of what a Site build would refuse of it (THIRD_PARTY_MODULES.md, "Checking a
 * Module package"). The rules are the descriptor compiler's and the projection's; what is proved here is
 * that the check reaches them with the package placed as a Site places it, and says so instead of
 * throwing.
 */

const MODULE_ID = "@acme/status/modules/status" as const;
const NAV_ITEM_KEY = `${MODULE_ID}/nav/status`;

const loadTree = () => Promise.resolve({} as PhiResolvedCmsPageTree);

function route(overrides: Partial<PhiCmsRoutePresetDescriptor> = {}): PhiCmsRoutePresetDescriptor {
  return {
    ownerModuleId: MODULE_ID,
    presetKey: "status-page",
    presetVersion: 1,
    area: "app",
    title: "Status",
    path: "/status",
    navigation: [{
      navKey: "app:sidebar",
      parentItemKey: null,
      item: { itemKey: NAV_ITEM_KEY, label: { defaultMessage: "Status" }, routePresetKey: "status-page" },
    }],
    loadTree,
    ...overrides,
  };
}

function contribution(
  entry: Partial<PhiModuleServerContribution["catalogEntry"]> = {},
): PhiModuleServerContribution {
  return {
    moduleId: MODULE_ID,
    catalogEntry: {
      definition: {
        moduleId: MODULE_ID,
        kind: "module",
        title: "Status",
        description: "What is running and what is not.",
        sourceLocale: "en",
        category: "operations",
        icon: "antd:dashboard",
        serverBinding: { providerId: "@acme/status", requiredCapabilities: [] },
      },
      widgets: [],
      layouts: [],
      routes: [route()],
      load: () => Promise.resolve({ moduleId: MODULE_ID } as never),
      ...entry,
    },
  };
}

function packageJson(eligibleAreas: readonly string[] = ["app"]) {
  return {
    name: "@acme/status",
    phis: { modules: [{ moduleId: MODULE_ID, category: "operations", eligibleAreas }] },
  };
}

describe("checkPhiModulePackage", () => {
  it("finds nothing in a package a Site build accepts", () => {
    expect(checkPhiModulePackage({ packageJson: packageJson(), contributions: [contribution()] })).toEqual([]);
  });

  it("reports a navigation item key without a namespace, in every catalog that holds it", () => {
    const findings = checkPhiModulePackage({
      packageJson: packageJson(),
      contributions: [contribution({
        routes: [route({
          navigation: [{
            navKey: "app:sidebar",
            parentItemKey: null,
            item: { itemKey: "status.account", label: { defaultMessage: "Status" }, routePresetKey: "status-page" },
          }],
        })],
      })],
    });

    expect(findings).toEqual([{
      areas: ["app", "builder"],
      message: `${MODULE_ID}/status-page/app:sidebar item key "status.account" must be namespaced.`,
    }]);
  });

  it("reports a route path that is not normalized", () => {
    const findings = checkPhiModulePackage({
      packageJson: packageJson(),
      contributions: [contribution({ routes: [route({ path: "/status/" })] })],
    });

    expect(findings.map((finding) => finding.message)).toEqual([
      `${MODULE_ID}/status-page: route path "/status/" must be normalized.`,
    ]);
  });

  it("reports a preset key used twice", () => {
    const findings = checkPhiModulePackage({
      packageJson: packageJson(["app", "intra"]),
      contributions: [contribution({
        routes: [route(), route({ area: "intra", path: "/status", navigation: [] })],
      })],
    });

    expect(findings.map((finding) => finding.message)).toContain(`${MODULE_ID}: duplicate preset key "status-page".`);
  });

  it("reports a Page in an Area package.json#phis does not admit the Module to", () => {
    const findings = checkPhiModulePackage({
      packageJson: packageJson(["intra"]),
      contributions: [contribution()],
    });

    expect(findings).toEqual([{
      areas: [],
      message: `${MODULE_ID}: route "status-page" addresses Area "app", which the Module is not eligible for.`,
    }]);
  });

  it("reports a shell for a staff Area, which takes its shell from its base Module only", () => {
    const shell: PhiCmsAreaShellPresetDescriptor = {
      ownerModuleId: MODULE_ID,
      presetKey: "intra-shell",
      shellPresetVersion: 1,
      area: "intra",
      loadTree,
    };
    const findings = checkPhiModulePackage({
      packageJson: packageJson(["app", "intra"]),
      contributions: [contribution({ areaShells: [shell] })],
    });

    expect(findings).toEqual([{
      areas: ["intra", "builder"],
      message: `${MODULE_ID}/intra-shell: Area "intra" takes its shell from its base Module only.`,
    }]);
  });

  it("reports Dashboard cards in an Area the Module does not serve", () => {
    const findings = checkPhiModulePackage({
      packageJson: packageJson(),
      contributions: [contribution({
        dashboardCards: { areas: ["admin"], load: () => Promise.resolve([]) } as never,
      })],
    });

    expect(findings.map((finding) => finding.message)).toEqual([
      `${MODULE_ID}: dashboardCards.areas must name unique Areas the Module is eligible for.`,
    ]);
  });

  it("reports a Module the package declares and does not contribute, and one it contributes undeclared", () => {
    expect(checkPhiModulePackage({ packageJson: packageJson(), contributions: [] })).toEqual([{
      areas: [],
      message: expect.stringContaining(`Module "${MODULE_ID}" is placed but its package contributes nothing for it.`),
    }]);
    expect(checkPhiModulePackage({
      packageJson: { phis: { modules: [] } },
      contributions: [contribution()],
    })).toEqual([{
      areas: [],
      message: expect.stringContaining(`Module "${MODULE_ID}" is installed but not placed.`),
    }]);
  });

  it("reports a package.json without a phis declaration, or with a malformed one", () => {
    expect(checkPhiModulePackage({ packageJson: { name: "@acme/status" }, contributions: [] })).toEqual([{
      areas: [],
      message: expect.stringContaining("package.json has no `phis` key"),
    }]);
    expect(checkPhiModulePackage({ packageJson: packageJson(["storefront"]), contributions: [contribution()] }))
      .toEqual([{
        areas: [],
        message: `"phis.modules[0].eligibleAreas" names "storefront", which is not an Area.`,
      }]);
  });
});
