import { describe, expect, it } from "vitest";

import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import { PHI_CMS_AREAS, PhiCmsVisibilityContext } from "@phis/contracts/cms";
import {
  PHI_BUILDER_AREA_OPTIONS,
  PHI_CMS_AREA_KEYS,
  PHI_CMS_SPECIAL_AREA_KEYS,
  phiCmsAreaAccessPolicy,
  resolvePhiCmsAreaAsBuilderArea,
  resolvePhiCmsAreaKey,
  resolvePhiCmsAreaMask,
  resolvePhiCmsAreaRootPath,
} from "./cms-areas";
import { resolvePhiCmsAreaKeyFromPath } from "../helpers/access";
import { canPhiViewerAccess, type PhiAccessViewer } from "../types/access";
import { listPhiAccessibleAreas } from "../components/widgets/accessible-areas";
import { PHI_ALL_RUNTIME_AREA_DEFINITIONS } from "../plugins/runtime-modules/area-definitions";
import { PHI_AREA_ICONS } from "../plugins/runtime-modules/area-base-definition";

const withRoles = (flags: number): PhiAccessViewer => ({
  access: "authenticated",
  roleClaims: flags ? [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags }] : [],
  groupClaims: [],
});

describe("the Areas, derived from the registry", () => {
  it("lists every registry row once, in its order, with the Internal Area among them", () => {
    expect(PHI_CMS_AREA_KEYS).toEqual(PHI_CMS_AREAS.map((area) => area.key));
    expect(PHI_CMS_AREA_KEYS).toContain("intra");
    expect(PHI_CMS_SPECIAL_AREA_KEYS).toEqual(PHI_CMS_AREA_KEYS.filter((area) => area !== "public"));
  });

  it("reads each Area's bit from its row and back, intra on 1 << 9", () => {
    for (const area of PHI_CMS_AREAS) {
      expect(resolvePhiCmsAreaMask(area.key)).toBe(area.bit);
      expect(resolvePhiCmsAreaKey(area.bit)).toBe(area.key);
    }
    expect(resolvePhiCmsAreaMask("intra")).toBe(PhiCmsVisibilityContext.IntraArea);
  });

  it("refuses a bit no Area holds instead of reading it as Public", () => {
    expect(() => resolvePhiCmsAreaKey(1 << 2)).toThrow();
    expect(() => resolvePhiCmsAreaKey(0)).toThrow();
  });

  it("offers the Builder every Area, labelled with the registry's words", () => {
    expect(PHI_BUILDER_AREA_OPTIONS).toEqual(PHI_CMS_AREAS.map((area) => ({ value: area.key, label: area.label })));
    expect(PHI_BUILDER_AREA_OPTIONS.find((option) => option.value === "intra")?.label).toBe("Internal");
    for (const area of PHI_CMS_AREA_KEYS) expect(resolvePhiCmsAreaAsBuilderArea(area)).toBe(area);
  });

  it("has one Area definition, one icon and one root path per Area", () => {
    expect(PHI_ALL_RUNTIME_AREA_DEFINITIONS.map((definition) => definition.area).sort())
      .toEqual([...PHI_CMS_AREA_KEYS].sort());
    expect(Object.keys(PHI_AREA_ICONS).sort()).toEqual([...PHI_CMS_AREA_KEYS].sort());
    expect(resolvePhiCmsAreaRootPath("public")).toBe("/");
    expect(resolvePhiCmsAreaRootPath("intra")).toBe("/intra");
  });
});

describe("an address's Area", () => {
  it("is the Area whose key is its first segment, for every Area of the registry", () => {
    for (const area of PHI_CMS_SPECIAL_AREA_KEYS) {
      expect(resolvePhiCmsAreaKeyFromPath(`/${area}`)).toBe(area);
      expect(resolvePhiCmsAreaKeyFromPath(`/${area}/phis/ui/customer-file`)).toBe(area);
    }
  });

  it("is never Public for a staff Area the old chain did not name: the Internal Area included", () => {
    expect(resolvePhiCmsAreaKeyFromPath("/intra/phis/ui/products")).toBe("intra");
    expect(resolvePhiCmsAreaKeyFromPath("intra")).toBe("intra");
  });

  it("is Public only where no Area claims the first segment", () => {
    expect(resolvePhiCmsAreaKeyFromPath("/")).toBe("public");
    expect(resolvePhiCmsAreaKeyFromPath("/en/imprint")).toBe("public");
    expect(resolvePhiCmsAreaKeyFromPath("/intranet")).toBe("public");
  });
});

describe("who enters an Area", () => {
  it("lets Staff, a Supporter and every other Core role into the Internal Area, and no customer", () => {
    const intra = phiCmsAreaAccessPolicy("intra");
    for (const flag of Object.values(PhiBaseRole)) {
      expect(canPhiViewerAccess(withRoles(flag), intra)).toBe(true);
    }
    expect(canPhiViewerAccess(withRoles(0), intra)).toBe(false);
    expect(canPhiViewerAccess({ access: "public" }, intra)).toBe(false);
  });

  it("lets only the Admin and the Accountant into Accounting, never a Maintainer as such", () => {
    const accounting = phiCmsAreaAccessPolicy("accounting");
    expect(canPhiViewerAccess(withRoles(PhiBaseRole.Admin), accounting)).toBe(true);
    expect(canPhiViewerAccess(withRoles(PhiBaseRole.Accountant), accounting)).toBe(true);
    expect(canPhiViewerAccess(withRoles(PhiBaseRole.Maintainer | PhiBaseRole.Accountant), accounting)).toBe(true);
    for (const flag of [PhiBaseRole.Maintainer, PhiBaseRole.Supporter, PhiBaseRole.Staff, PhiBaseRole.Builder]) {
      expect(canPhiViewerAccess(withRoles(flag), accounting)).toBe(false);
    }
  });

  it("offers a person with several Areas every one of them to switch to", () => {
    expect(listPhiAccessibleAreas(withRoles(PhiBaseRole.Accountant | PhiBaseRole.Supporter)))
      .toEqual(["public", "app", "accounting", "intra"]);
    expect(listPhiAccessibleAreas(withRoles(0))).toEqual(["public", "app"]);
  });
});
