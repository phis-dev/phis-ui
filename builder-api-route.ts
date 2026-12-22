import "server-only";

import { phiCmsAreaAccessPolicy } from "./constants/cms-areas";
import { jsonResponse } from "./gateway/route-handler-helpers";
import { readPhiServerApiCredentials } from "./helpers/phis-server-credentials";
import { readPhiSiteRuntimeConfigSync } from "./helpers/site-runtime";
import { loadPhiSiteRequestContext } from "./server-helpers/runtime";
import { canPhiViewerAccess } from "./types/access";
import {
  parsePhiBuilderPreviewSnapshot,
} from "./plugins/runtime-modules/builder/preview-transport";
import {
  savePhiBuilderPreviewSnapshot,
} from "./plugins/runtime-modules/builder/preview-store";

type PhiBuilderApiRouteContext = {
  params: Promise<{
    path?: string[];
  }>;
};

/** A snapshot is the drafts of one Page and its Shell; far below this. */
const PHI_BUILDER_PREVIEW_MAX_BYTES = 2 * 1024 * 1024;

async function readBuilderViewer(request: Request) {
  const { apiBaseUrl, internalToken } = readPhiServerApiCredentials();
  const { viewer } = await loadPhiSiteRequestContext(
    readPhiSiteRuntimeConfigSync().site.key,
    "",
    request.headers.get("cookie") ?? "",
    apiBaseUrl,
    internalToken,
  );
  return canPhiViewerAccess(viewer, phiCmsAreaAccessPolicy("builder")) ? viewer : null;
}

/** The body as text, or null once it passes the limit; a stated length is not taken on trust. */
async function readBoundedBody(request: Request, maxBytes: number) {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) {
    return null;
  }
  const reader = request.body?.getReader();
  if (!reader) {
    return "";
  }
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      return text + decoder.decode();
    }
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

async function savePreviewSnapshot(request: Request) {
  const viewer = await readBuilderViewer(request);
  if (!viewer) {
    return jsonResponse({ error: "Not allowed." }, 403);
  }
  const body = await readBoundedBody(request, PHI_BUILDER_PREVIEW_MAX_BYTES);
  if (body === null) {
    return jsonResponse({ error: "Builder preview snapshot is too large." }, 413);
  }
  const snapshot = parsePhiBuilderPreviewSnapshot(body);
  if (!snapshot) {
    return Response.json(
      { error: "Invalid builder preview snapshot." },
      { status: 400 },
    );
  }

  return Response.json({
    id: savePhiBuilderPreviewSnapshot(snapshot, viewer.userEmail ?? viewer.userName ?? ""),
  });
}

export async function POST(request: Request, context: PhiBuilderApiRouteContext) {
  const { path = [] } = await context.params;

  if (path.length === 1 && path[0] === "preview") {
    return savePreviewSnapshot(request);
  }

  return Response.json(
    { error: "Unknown builder API endpoint." },
    { status: 404 },
  );
}
