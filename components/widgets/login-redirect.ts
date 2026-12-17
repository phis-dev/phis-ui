import { requestPhiJson } from "../../helpers/client-json-request";
import { readPhiInternalPath } from "../../helpers/internal-path";
import { localizeAreaPath, localizePath, stripLocaleAndAreaFromPathname, SUPPORTED_CMS_AREAS } from "../../helpers/locale";

/** Where to go after signing in, if it is an address on this Site (helpers/internal-path.ts). */
export function normalizeLoginRedirectTarget(value: string | null | undefined) {
  return readPhiInternalPath(value);
}

function resolvePostLoginTarget(pathname: string, locale: string, area: string) {
  const publicPath = stripLocaleAndAreaFromPathname(pathname) || "/";
  const isBootstrapAuthPath = publicPath === "/login" || publicPath === "/confirm" || publicPath === "/reset-password";

  if (area === "public") {
    return isBootstrapAuthPath ? localizePath(locale, "/") : localizePath(locale, publicPath);
  }

  if (publicPath === "/" || isBootstrapAuthPath) {
    return localizeAreaPath(locale, area, "/");
  }

  return localizeAreaPath(locale, area, publicPath);
}

async function pathExists(path: string, area: string) {
  try {
    const search = new URLSearchParams({ path, area });
    const { ok, payload } = await requestPhiJson<{ available?: unknown }>(
      `/api/site/navigation-target?${search.toString()}`,
    );
    return ok && payload?.available === true;
  } catch {
    return false;
  }
}

/** The Area a path names by its first segment (`/app/...`), or null for a path of Public's. */
function readPostLoginTargetArea(pathname: string) {
  const first = pathname.split("/").find(Boolean)?.toLowerCase();
  return first && first !== "public" && (SUPPORTED_CMS_AREAS as readonly string[]).includes(first) ? first : null;
}

function areaRoot(locale: string, area: string) {
  return area === "public" ? localizePath(locale, "/") : localizeAreaPath(locale, area, "/");
}

/**
 * Where a finished sign-in goes: the page asked for, in the Area it names, else the Area the sign-in answered.
 *
 * `area` is the account's own Area -- `admin` for an administrator, `app` for a customer. A target that names
 * an Area keeps it: an administrator sent to sign in from an App page (a subscription, `/app/phis/shop/...`)
 * goes back to that page, not to the same path under `/admin`, which is no page at all, and so to the Admin's
 * front page. Whether the viewer may open it is the target check's (`pathExists`, the Site's
 * `navigation-target`); where it fails, the account's own Area root stands.
 */
export async function resolveSafePostLoginTarget(pathname: string, locale: string, area: string) {
  const namedArea = readPostLoginTargetArea(pathname);
  /*
   * A path that names no Area is the page that was asked for, as it was addressed: a Public page. The
   * checkout the shop sends a guest back to (`/de/shop/checkout?step=contact`) is one, and placing it in
   * the customer's own Area (`/app/shop/checkout?...`) names a page that does not exist, so the sign-in
   * ended on the Area's front page. The Public page is taken where it is there; otherwise the path is
   * placed in the account's Area as before.
   */
  if (namedArea === null && area !== "public") {
    const publicTarget = resolvePostLoginTarget(pathname, locale, "public");
    if (publicTarget !== areaRoot(locale, "public") && (await pathExists(publicTarget, "public"))) {
      return publicTarget;
    }
  }
  const targetArea = namedArea ?? area;
  const target = resolvePostLoginTarget(pathname, locale, targetArea);

  if (target === areaRoot(locale, targetArea)) {
    return target;
  }

  return (await pathExists(target, targetArea)) ? target : areaRoot(locale, area);
}
