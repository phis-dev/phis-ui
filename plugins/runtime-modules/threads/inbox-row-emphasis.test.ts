import { describe, expect, it, vi } from "vitest";

vi.mock("../../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://core.test", internalToken: "token" }),
}));
vi.mock("server-only", () => ({}));

import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";

import { PhisThreadReaderFlag, PhisThreadStatus } from "../../../constants/threads";
import { readPhiThreadInboxRow } from "../../../helpers/thread-inbox-row";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../../types/access";
import { PhiCmsWidgetType } from "../../../constants/cms-widget-types";
import { PhiCmsPageType, PhiCmsStatus } from "../../../constants/phi-cms";
import type { PhiCmsPageNode } from "../../../types/cms";
import { evaluatePhiRuntimeConditionExpression, type PhiRuntimeConditionExpression } from "../../../types/runtime-condition";
import { PHI_THREADS_RUNTIME_MODULE_ROUTES } from "./presets";

const PAGE = {
  id: 41, siteId: 1, areaMask: 2, path: "/conversations", pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published, flags: 0, visibilityMask: 2, accessPolicy: PHI_VIEWER_ACCESS_ANYONE,
  titleMsgId: null, descriptionMsgId: null, heroRootLayoutNodeId: null, headerBottomRootLayoutNodeId: null,
  siderRightRootLayoutNodeId: null, footerTopRootLayoutNodeId: null, drawerRightRootLayoutNodeId: null,
  contentRootLayoutNodeId: null, layoutConfig: {},
} satisfies PhiCmsPageNode;

describe("the inbox's bold row", () => {
  it("is an unread conversation, an archived one included", async () => {
    const viewer = { access: "authenticated", roleClaims: [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags: PhiBaseRole.Admin }], groupClaims: [] };
    const tree = await PHI_THREADS_RUNTIME_MODULE_ROUTES[0]!.loadTree({
      page: PAGE,
      runtime: { locale: { current: "en", available: ["en"] }, site: { availableLocales: ["en"] }, viewer },
    } as never);
    const table = tree!.contentWidgets.find((widget) => widget.widgetType === PhiCmsWidgetType.Table)!;
    const { strongWhen } = (table.config as { presentation: { row: { strongWhen: PhiRuntimeConditionExpression } } }).presentation.row;
    const answer = (readerFlags: number) => evaluatePhiRuntimeConditionExpression(strongWhen, {
      row: readPhiThreadInboxRow({ id: 7, kind: 1, flags: 0, status: PhisThreadStatus.Archived, readerFlags }),
    });

    expect(answer(PhisThreadReaderFlag.Unread)).toBe("matched");
    expect(answer(0)).toBe("not-matched");
  });
});
