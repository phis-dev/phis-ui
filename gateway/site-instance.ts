/**
 * Which instance of a Site this process is: the number its template unit runs it under
 * (`PHIS_SITE_INSTANCE`, the unit's `%i`), `null` for a single unit. Read by the readiness route and by the
 * runtime report, which name the process the same way.
 */
export function readPhiSiteInstanceNumber(value: string | undefined): number | null {
  if (value === undefined || value === "") return null;
  const instance = Number(value);
  if (!Number.isInteger(instance) || instance < 1 || String(instance) !== value) {
    throw new Error(`PHIS_SITE_INSTANCE must be the instance number its unit runs it under, not "${value}".`);
  }
  return instance;
}

/** The name this process reports itself under: its instance number, or `single` for a Site run as one unit. */
export function readPhiSiteInstanceId(env: Record<string, string | undefined> = process.env): string {
  const instance = readPhiSiteInstanceNumber(env.PHIS_SITE_INSTANCE?.trim());
  return instance === null ? "single" : String(instance);
}
