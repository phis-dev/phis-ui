import { resolvePhiCmsAreaKeyFromPath } from "../../helpers/access";
import { PHIS_AREA_HEADER } from "../../constants/http-headers";

export { PHIS_AREA_HEADER };

export function buildPhiMediaRequestHeaders(init?: HeadersInit) {
  const headers = new Headers(init);
  if (typeof window !== "undefined") {
    headers.set(PHIS_AREA_HEADER, resolvePhiCmsAreaKeyFromPath(window.location.pathname));
  }

  return headers;
}
