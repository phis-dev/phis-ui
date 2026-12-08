import { describe, expect, it } from "vitest";

import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import { PHI_VIEWER_ACCESS_ANYONE, PHI_VIEWER_ACCESS_SITE_ADMIN, type PhiAccessViewer } from "../types/access";
import type { PhiResolvedCmsRenderableTree } from "../types/cms";
import { filterPhiCmsRenderableTreeForViewer } from "./cms-access-policy";
import { mergeRenderableBlockDefaults, stripRenderableBlockDefaults } from "./renderable-block-serialization";

/*
 * A stored access policy this reader cannot read must never read as `anyone`: only an absent one does.
 */

const unreadable: Record<string, unknown>[] = [
  { access: "no-such-kind" },
  { access: "roles", providerId: PHI_CORE_ROLE_PROVIDER_ID, allowedRoleFlags: 0 },
  { access: "roles", providerId: PHI_CORE_ROLE_PROVIDER_ID, allowedRoles: ["no-such-role"] },
  { access: "addon-roles", providerId: "@acme/market", allowedRoles: ["Not Valid!"] },
  "garbage" as unknown as Record<string, unknown>,
  null as unknown as Record<string, unknown>,
];

const asPartial = (accessPolicy: unknown) => ({ accessPolicy }) as never;

describe("renderable block access policy normalization", () => {
  it("reads an absent policy as anyone and keeps nothing of it when stripped", () => {
    expect(mergeRenderableBlockDefaults({}).accessPolicy).toEqual(PHI_VIEWER_ACCESS_ANYONE);
    expect(stripRenderableBlockDefaults({}).accessPolicy).toBeUndefined();
  });

  it.each(unreadable)("does not turn the unreadable policy %j into anyone", (policy) => {
    expect(mergeRenderableBlockDefaults(asPartial(policy)).accessPolicy).toEqual(PHI_VIEWER_ACCESS_SITE_ADMIN);
    expect(stripRenderableBlockDefaults(asPartial(policy)).accessPolicy).toEqual(PHI_VIEWER_ACCESS_SITE_ADMIN);
  });

  it("keeps a readable policy as stored", () => {
    const roles = { access: "roles", providerId: PHI_CORE_ROLE_PROVIDER_ID, allowedRoleFlags: PhiBaseRole.Accountant } as const;
    expect(stripRenderableBlockDefaults({ accessPolicy: roles }).accessPolicy).toEqual(roles);
  });
});

describe("filtering a tree whose widget holds an unreadable policy", () => {
  const registry = {
    widgetAccessPoliciesByType: new Map(),
    layoutAccessPoliciesByType: new Map(),
    roleProviderIdByWidgetType: new Map(),
    roleProviderIdByLayoutType: new Map(),
  };
  const publicViewer: PhiAccessViewer = { access: "public" };

  function treeWith(config: Record<string, unknown>) {
    return {
      regions: [{ id: 1, rootLayoutNodeId: "layout", config: {} }],
      overlays: [],
      layoutNodes: [{ id: "layout", parentLayoutNodeId: null, widgetType: "phis/stack", config: {} }],
      contentWidgets: [{ id: "widget", parentLayoutNodeId: "layout", widgetType: "simple-text", config }],
    } as unknown as PhiResolvedCmsRenderableTree;
  }

  it.each(unreadable)("keeps the widget hidden from a public viewer for %j", (policy) => {
    const tree = filterPhiCmsRenderableTreeForViewer({ tree: treeWith({ accessPolicy: policy }), viewer: publicViewer, registry });
    expect(tree.contentWidgets).toEqual([]);
  });

  it("shows a widget with no policy", () => {
    const tree = filterPhiCmsRenderableTreeForViewer({ tree: treeWith({}), viewer: publicViewer, registry });
    expect(tree.contentWidgets).toHaveLength(1);
  });
});
