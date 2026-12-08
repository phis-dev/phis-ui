import { describe, expect, it } from "vitest";

import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import { PhiGroupMembershipFlags } from "@phis/contracts/site-groups";
import {
  canPhiViewerAccess,
  canPhiViewerAccessOwnedPolicy,
  readPhiViewerAccessPolicy,
  type PhiAccessViewer,
  type PhiViewerAccessPolicy,
} from "./access";

/**
 * Gating a surface on a level or a duty an Add-on's ladder gives (`levels`, contracts 0.12).
 *
 * The claims travel with the viewer so a navigation entry can be left out for somebody who would be
 * refused anyway. That is presentation, not protection: the request behind the link is decided again on
 * the server, and leaving the link out only spares a person a refusal they could not have acted on.
 *
 * The evaluator is the contract's, which phi-server reads too; these cases pin how the UI's viewer is
 * projected onto it, so a viewer shape that dropped the claims would fail here.
 */

const SHOP = "@acme/shop" as const;
const editorOrInvoicing: PhiViewerAccessPolicy = {
  access: "levels",
  ladder: SHOP,
  minLevel: PhiGroupMembershipFlags.Editor,
  duties: 1 << 0,
};

function viewer(claim: { level: number; duties: number } | null, roleFlags = 0): PhiAccessViewer {
  return {
    access: "authenticated",
    roleClaims: roleFlags ? [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags: roleFlags }] : [],
    groupClaims: [],
    ...(claim === null ? {} : { levelClaims: [{ ladder: SHOP, ...claim }] }),
  };
}

describe("a levels access policy", () => {
  it("admits a level at least the minimum, or a duty it names", () => {
    expect(canPhiViewerAccess(viewer({ level: PhiGroupMembershipFlags.Editor, duties: 0 }), editorOrInvoicing)).toBe(true);
    expect(canPhiViewerAccess(viewer({ level: PhiGroupMembershipFlags.Manager, duties: 0 }), editorOrInvoicing)).toBe(true);
    expect(canPhiViewerAccess(viewer({ level: PhiGroupMembershipFlags.Member, duties: 1 << 0 }), editorOrInvoicing)).toBe(true);
  });

  it("refuses a lower level without the duty", () => {
    expect(canPhiViewerAccess(viewer({ level: PhiGroupMembershipFlags.Author, duties: 1 << 1 }), editorOrInvoicing)).toBe(false);
  });

  it("refuses a viewer that never carried the claims", () => {
    // Absent is not empty-and-known: a surface that never asked must deny rather than assume.
    expect(canPhiViewerAccess(viewer(null), editorOrInvoicing)).toBe(false);
  });

  it("admits the Admin, who holds every level of every ladder, and not the Maintainer", () => {
    expect(canPhiViewerAccess(viewer(null, PhiBaseRole.Admin), editorOrInvoicing)).toBe(true);
    expect(canPhiViewerAccess(viewer(null, PhiBaseRole.Maintainer), editorOrInvoicing)).toBe(false);
  });

  it("refuses an anonymous viewer whatever the policy names", () => {
    expect(canPhiViewerAccess({ access: "public", roleClaims: [], groupClaims: [] }, editorOrInvoicing)).toBe(false);
  });

  it("does not match the same level on another ladder", () => {
    expect(canPhiViewerAccess({
      access: "authenticated",
      roleClaims: [],
      groupClaims: [],
      levelClaims: [{ ladder: "@acme/other", level: PhiGroupMembershipFlags.Manager, duties: 0b11111 }],
    }, editorOrInvoicing)).toBe(false);
  });

  it("is owner-checked: a Module gates on its own ladder, never a stranger's", () => {
    const editor = viewer({ level: PhiGroupMembershipFlags.Editor, duties: 0 });
    expect(canPhiViewerAccessOwnedPolicy(editor, editorOrInvoicing, SHOP)).toBe(true);
    expect(canPhiViewerAccessOwnedPolicy(editor, editorOrInvoicing, "@acme/other")).toBe(false);
  });

  it("reads back from a stored descriptor, and refuses a malformed one", () => {
    expect(readPhiViewerAccessPolicy(editorOrInvoicing)).toEqual(editorOrInvoicing);
    expect(readPhiViewerAccessPolicy({ access: "levels", ladder: SHOP })).toBeNull();
    expect(readPhiViewerAccessPolicy({ ...editorOrInvoicing, minLevel: 2 })).toBeNull();
    expect(readPhiViewerAccessPolicy({ ...editorOrInvoicing, duties: 1 << 5 })).toBeNull();
    expect(readPhiViewerAccessPolicy({ ...editorOrInvoicing, ladder: "shop" })).toBeNull();
  });
});

describe("the addon-roles policy 0.12 removed", () => {
  it("reads as no policy at all, which callers keep closed, never as anyone", () => {
    const stored = { access: "addon-roles", providerId: SHOP, allowedRoles: ["clerk"] };
    expect(readPhiViewerAccessPolicy(stored)).toBeNull();
  });
});
