import type * as NodeFs from "node:fs";
import type * as NodePath from "node:path";

export type PhiServerApiCredentials = {
  apiBaseUrl: string;
  /** The Site's own transport key (its systemd credential), sent as `Authorization: Bearer`. */
  internalToken: string;
};

let serverApiCredentials: { configPath: string; value: PhiServerApiCredentials } | null = null;

/**
 * Node's own modules, fetched when asked for rather than imported. Presets, label sets and form
 * descriptors that call phis-server are also loaded by contract scripts, tests and client bundles, which
 * must be able to import them; only calling this outside a Node server is an error.
 */
function nodeBuiltin<TModule>(id: string): TModule {
  const getBuiltinModule = typeof window === "undefined" && typeof process !== "undefined"
    ? (process as { getBuiltinModule?: (moduleId: string) => unknown }).getBuiltinModule
    : undefined;
  if (!getBuiltinModule) {
    throw new Error("phis-server credentials are available to server code only.");
  }
  return getBuiltinModule(id) as TModule;
}

/** The credential name the Site's unit loads its key under (`LoadCredential=phis-site-credential:<file>`). */
export const PHI_SITE_CREDENTIAL_NAME = "phis-site-credential";

/**
 * How this Site reaches phis-server: the API base and the Site's own transport key.
 *
 * The API base is the Site's own configuration, `config/site-runtime.json` -- the file
 * `readPhiSiteRuntimeConfigSync` reads. The key is the Site's alone (`phis site credential`): it opens this
 * Site's routes in Core and no other's, and it has exactly one source, the systemd credential the Site's
 * unit loads -- `$CREDENTIALS_DIRECTORY/phis-site-credential` (`LoadCredential=phis-site-credential:<file>`).
 * systemd hands the process a copy only it can read; the file it came from may stay root's, and no release,
 * configuration file or environment variable holds the key. A process started without the credential
 * cannot call Core, and says so rather than sending an empty key. `config/site-runtime.json` that still
 * carries `phis.internalToken` -- the operator's token, which Core no longer takes from a Site -- is refused,
 * so a leftover copy is removed rather than kept beside the key.
 *
 * Both stay on the server. They used to travel inside the Widget runtime, and a runtime handed to a client
 * component was serialised into the browser's payload together with the token. Nothing that renders
 * carries them any more; server code asks here. Read once per process: a new key or API base takes effect
 * when the Site restarts, which a rotation does anyway (the previous key stays valid until it is revoked).
 *
 * The field keeps its name, `internalToken`: it is what the Site sends in `Authorization: Bearer`, and every
 * caller in the Site and its Modules reads it by that name.
 */
export function readPhiServerApiCredentials(): PhiServerApiCredentials {
  const path = nodeBuiltin<typeof NodePath>("node:path");
  const configPath = path.join(path.resolve(/* turbopackIgnore: true */ process.cwd()), "config", "site-runtime.json");
  if (serverApiCredentials?.configPath === configPath) {
    return serverApiCredentials.value;
  }
  const fs = nodeBuiltin<typeof NodeFs>("node:fs");
  if (!fs.existsSync(configPath)) {
    throw new Error(`Missing config/site-runtime.json at ${configPath}.`);
  }
  const parsed = JSON.parse(fs.readFileSync(configPath, "utf-8")) as { phis?: { apiBaseUrl?: unknown; internalToken?: unknown } };
  if (parsed.phis?.internalToken !== undefined) {
    throw new Error(
      `${configPath} still holds phis.internalToken. The Site's key is its systemd credential ` +
      `(${PHI_SITE_CREDENTIAL_NAME}); remove the field.`,
    );
  }
  const credentialsDirectory = process.env.CREDENTIALS_DIRECTORY?.trim() ?? "";
  if (!credentialsDirectory) {
    throw new Error(
      `No systemd credentials: the Site's key is loaded by its unit (LoadCredential=${PHI_SITE_CREDENTIAL_NAME}:<file>, ` +
      "see phis site config systemd), and $CREDENTIALS_DIRECTORY is not set.",
    );
  }
  const credentialPath = path.join(credentialsDirectory, PHI_SITE_CREDENTIAL_NAME);
  if (!fs.existsSync(credentialPath)) {
    throw new Error(`Missing the Site's key ${credentialPath}; its unit loads none named ${PHI_SITE_CREDENTIAL_NAME}.`);
  }
  const internalToken = fs.readFileSync(credentialPath, "utf-8").trim();
  if (!internalToken) {
    throw new Error(`The Site's key ${credentialPath} is empty.`);
  }
  const value = {
    apiBaseUrl: typeof parsed.phis?.apiBaseUrl === "string" ? parsed.phis.apiBaseUrl.trim().replace(/\/$/, "") : "",
    internalToken,
  };
  serverApiCredentials = { configPath, value };
  return value;
}
