import { PhiCmsRegionType } from "../../constants/phi-cms";
import type { PhiResolvedCmsRenderableTree } from "../../types/cms";
import type { PhiBlockRuntime } from "../../types";
import type { PhiResolvedRuntimeRenderRegistry } from "../../plugins/runtime-modules/contracts";
import {
  PhiCmsLayoutRenderer,
  PhiCmsOverlayRenderer,
  type PhiCmsLayoutRendererProps,
} from "./phi-cms-layout-renderer";
import { PhiPasswordChangeRequired } from "../runtime/phi-password-change-required";

export type PhiCmsPageRendererProps = {
  tree: PhiResolvedCmsRenderableTree;
  runtime: PhiBlockRuntime;
  stackGap?: PhiCmsLayoutRendererProps["stackGap"];
  registry: PhiResolvedRuntimeRenderRegistry;
  /**
   * The words of the page's `h1`, where they are not the Page's title: an error page's, whose title is
   * its code (`phi-cms-error-page.tsx`). Absent, the Page's title in the reader's language.
   */
  heading?: string | null;
};

/**
 * The page's one `h1`: its title, for a screen reader and a search engine, and seen by nobody.
 *
 * A page shows its title where its design puts it -- a Page title Widget, an entry's header, the Shell's
 * header bar -- and some pages show none; a heading a Widget draws is an `h2` or below. The outline every
 * page starts from is drawn here, the same on all of them (CMS.md, "The page's heading"). No title, no
 * `h1`: an empty heading names nothing.
 */
function PhiCmsPageHeading({ text }: { text: string | null | undefined }) {
  const heading = text?.trim();
  return heading ? <h1 className="phi-visually-hidden">{heading}</h1> : null;
}

export async function PhiCmsPageRenderer({
  tree,
  runtime,
  stackGap = 0,
  registry,
  heading,
}: PhiCmsPageRendererProps) {
  const contentRegionBlock = (
    <PhiCmsLayoutRenderer
      tree={tree}
      runtime={runtime}
      regionClassName="phi-cms-region-shell--fill"
      regionTypes={[PhiCmsRegionType.Content]}
      stackGap={stackGap}
      registry={registry}
    />
  );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100%",
        minWidth: 0,
        gap: stackGap,
      }}
    >
      <PhiCmsPageHeading text={heading ?? runtime.page?.title} />
      {contentRegionBlock}
      <PhiCmsOverlayRenderer
        tree={tree}
        runtime={runtime}
        registry={registry}
        signalScope="page"
      />
      {runtime.viewer.mustChangePassword ? (
        <PhiPasswordChangeRequired runtime={runtime} registry={registry} />
      ) : null}
    </div>
  );
}
