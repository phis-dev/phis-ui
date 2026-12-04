import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { PHI_CMS_AREA_KEYS, type PhiCmsAreaKey } from "../constants/cms-areas";
import { PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG } from "../plugins/runtime-modules/catalog";
import { createPhiDefaultAreaRuntimeModuleIds } from "../plugins/runtime-modules/area-module-defaults";
import { isPhiRuntimeModuleSelectable } from "../plugins/runtime-modules/settings";
import { repositoryRelative, repositoryRoot } from "./lib/repo-root.mjs";
import { listPhiPresetTreeFiles } from "./preset-tree-files";

/*
 * A preset may only name a Data Provider its Area can load.
 *
 * `validate-area-client-reach.mjs` walks the other direction: it catches Client code reaching an Area
 * that does not carry its Module. This catches the opposite, which nothing did -- a provider an Area
 * needs and has not registered. That failure is invisible until somebody opens the page, and then it is
 * total: `PhiRuntimeModuleDataProviderClientHost` throws, and the Widget, the page and everything under
 * it go with it.
 *
 * It was written after the generic Area Dashboard started drawing the card Collection. The Dashboard's
 * fan-in provider had been registered in `admin.tsx` alone, because Admin was the only Area that drew
 * it; four Areas gained the Widget and none of them could load what it asked for.
 *
 * Which Areas a preset renders in comes from the catalog -- route, Area shell and Area overlay
 * descriptors each carry an `area` and a `loadTree` -- and which providers an Area registers comes from
 * its Client manifest.
 *
 * Keys are compared as values, not as the expressions that name them. Comparing the text was the first
 * attempt and it was wrong here: a Module cites its own keys through an alias of its own
 * (`PHI_THREADS_RUNTIME_DATA_PROVIDER_KEYS.inbox`) while a preset cites the Foundation name for the
 * same string (`PHI_THREAD_LIBRARY_DATA_PROVIDER_KEYS.table`), which is the point of the Foundation
 * names. So each side's constant is imported and read. Anything that cannot be resolved is reported
 * rather than passed over -- a check that silently skips what it cannot read is worse than none.
 */

const manifestDirectory = path.join(repositoryRoot, "plugins/runtime-modules/client-manifests");
const runtimeModulesDirectory = path.join(repositoryRoot, "plugins/runtime-modules");

/** `providerKey: X`, where X is a constant expression or a string literal, as written. */
const PROVIDER_KEY_PATTERN = /providerKey:\s*("[^"]*"|'[^']*'|[A-Za-z0-9_$.]+)/g;

function read(file: string) {
  return readFileSync(file, "utf8");
}

function collect(source: string, pattern: RegExp) {
  const found = new Set<string>();
  for (const match of source.matchAll(pattern)) {
    if (match[1]) {
      found.add(match[1]);
    }
  }
  return found;
}

/** A module specifier as `import()` names it, reduced to the basename a preset file is found by. */
function readLoadedPresetName(loadTree: unknown) {
  if (typeof loadTree !== "function") {
    return null;
  }
  const match = /import\(\s*["']([^"']+)["']\s*\)/.exec(loadTree.toString());
  return match?.[1] ? path.basename(match[1]) : null;
}

/*
 * Every preset file, by the name an `import()` reaches it under.
 *
 * The extension is dropped because a specifier carries none, which leaves `.server` on the files that
 * have it -- as their specifiers do too. Two presets sharing a name would make the pairing ambiguous
 * and silently mis-attribute an Area, so it is refused rather than resolved.
 */
const presetFilesByName = new Map<string, string>();
for (const file of listPhiPresetTreeFiles(repositoryRoot)) {
  const name = path.basename(file).replace(/\.(ts|tsx)$/, "");
  assert.equal(
    presetFilesByName.has(name),
    false,
    `Two preset files are named "${name}"; an import() could not be attributed to one of them.`,
  );
  presetFilesByName.set(name, file);
}

/** Which Areas each preset file is drawn in, from the descriptors that load it. */
const areasByPresetName = new Map<string, Set<PhiCmsAreaKey>>();
/** And which Modules ship it, which decides whether it can outlive the data it names. */
const ownersByPresetName = new Map<string, Set<string>>();
const unreadableLoaders: string[] = [];
for (const [moduleId, entry] of PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG) {
  const descriptors = [
    ...(entry.routes ?? []),
    ...(entry.areaShells ?? []),
    ...(entry.areaOverlays ?? []),
  ];
  for (const descriptor of descriptors) {
    const name = readLoadedPresetName(descriptor.loadTree);
    if (!name) {
      unreadableLoaders.push(`${moduleId} / ${descriptor.presetKey}`);
      continue;
    }
    const areas = areasByPresetName.get(name) ?? new Set<PhiCmsAreaKey>();
    areas.add(descriptor.area);
    areasByPresetName.set(name, areas);
    const owners = ownersByPresetName.get(name) ?? new Set<string>();
    owners.add(moduleId);
    ownersByPresetName.set(name, owners);
  }
}

/*
 * A preset file no loader names may still be drawn: a body two trees share (the Dashboard's card
 * Collection, placed by Admin's tree and the generic Area's) is reached through the trees that import
 * it, and is drawn in every Area they are. It inherits their Areas and owners, so the check below asks
 * of it what it asks of them, rather than losing the question because the file moved.
 */
for (const name of presetFilesByName.keys()) {
  if (areasByPresetName.has(name)) {
    continue;
  }
  const importPattern = new RegExp(`from\\s+["'][^"']*/${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`, "u");
  for (const [importerName, importerFile] of presetFilesByName) {
    if (importerName === name || !importPattern.test(read(importerFile))) {
      continue;
    }
    for (const area of areasByPresetName.get(importerName) ?? []) {
      const areas = areasByPresetName.get(name) ?? new Set<PhiCmsAreaKey>();
      areas.add(area);
      areasByPresetName.set(name, areas);
    }
    for (const owner of ownersByPresetName.get(importerName) ?? []) {
      const owners = ownersByPresetName.get(name) ?? new Set<string>();
      owners.add(owner);
      ownersByPresetName.set(name, owners);
    }
  }
}

/**
 * Every provider key a Module's Client definitions register, by the const the manifests spread.
 *
 * The module is imported rather than read, which is safe and exact: a definitions file holds keys and
 * two lazy loaders, so importing it pulls in the ids beside it and no Client component.
 */
const keysByDefinitionsIdentifier = new Map<string, Set<string>>();
for (const moduleDirectory of readdirSync(runtimeModulesDirectory)) {
  const file = path.join(runtimeModulesDirectory, moduleDirectory, "client-data-providers.ts");
  try {
    read(file);
  } catch {
    continue;
  }
  const loaded = await import(pathToFileURL(file).href) as Record<string, unknown>;
  for (const [name, value] of Object.entries(loaded)) {
    if (!Array.isArray(value)) {
      continue;
    }
    const keys = new Set<string>();
    for (const definition of value) {
      const key = (definition as { key?: unknown }).key;
      assert.equal(
        typeof key,
        "string",
        `${repositoryRelative(file)} exports a definition in ${name} without a string key.`,
      );
      keys.add(key as string);
    }
    keysByDefinitionsIdentifier.set(name, keys);
  }
}

/**
 * The value behind `providerKey: X` in a preset, by importing whatever X was imported from.
 *
 * A preset itself cannot be imported here -- it reaches server-only code and building its tree wants a
 * request -- so the expression is resolved instead of evaluated: the root identifier is traced to its
 * import, that module is loaded, and the remaining member path is walked.
 */
async function resolveProviderKeyExpression(presetFile: string, expression: string) {
  if (/^["']/.test(expression)) {
    return expression.slice(1, -1);
  }
  const [root, ...members] = expression.split(".");
  if (!root) {
    return null;
  }
  const source = read(presetFile);
  const importMatch = new RegExp(
    `import\\s*(?:type\\s*)?\\{[^}]*\\b${root}\\b[^}]*\\}\\s*from\\s*["']([^"']+)["']`,
  ).exec(source);
  if (!importMatch?.[1]) {
    return null;
  }
  const specifier = importMatch[1];
  const resolved = specifier.startsWith(".")
    ? pathToFileURL(path.resolve(path.dirname(presetFile), specifier)).href
    : specifier;
  let loaded: Record<string, unknown>;
  try {
    loaded = await import(resolved) as Record<string, unknown>;
  } catch {
    return null;
  }
  let value: unknown = loaded[root];
  for (const member of members) {
    value = value == null ? undefined : (value as Record<string, unknown>)[member];
  }
  return typeof value === "string" ? value : null;
}

/*
 * What each Area can load.
 *
 * An identifier mentioned anywhere in an Area's manifest counts as registered. That is wider than
 * reading the spread itself, and safe in this package: an imported name that is never spread is an
 * unused binding, which lint refuses before this runs.
 */
const commonSource = read(path.join(manifestDirectory, "common-data-providers.ts"));
function readRegisteredKeys(area: PhiCmsAreaKey) {
  const source = `${commonSource}\n${read(path.join(manifestDirectory, `${area}.tsx`))}`;
  const keys = new Set<string>();
  for (const identifier of collect(source, /(PHI_[A-Z0-9_]*RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS)/g)) {
    for (const key of keysByDefinitionsIdentifier.get(identifier) ?? []) {
      keys.add(key);
    }
  }
  return keys;
}
const registeredByArea = new Map<PhiCmsAreaKey, Set<string>>(
  PHI_CMS_AREA_KEYS.map((area) => [area, readRegisteredKeys(area)] as const),
);

/**
 * Which Module answers each provider key, and which Modules an Area has on before anybody chooses.
 *
 * The check above asks whether an Area *can* load a provider. This one asks whether a Page can outlive it.
 *
 * A Page that its own Module ships needs nothing here: switch the Module off and the Page goes with it,
 * because both are computed from the compiled catalog. That is the case for the groups and threads Pages,
 * and it is what a Module is.
 *
 * A Page naming *another* Module's provider is the case that breaks. It exists whether or not that Module
 * is on, so on a Site that has never configured the Area -- where `createPhiDefaultAreaRuntimeModuleIds`
 * decides -- it renders and reports "provider not available from the active runtime modules". That is how a
 * News Table shipped with a sidebar entry and no rows, and it is why the Editor's defaults name
 * localization: the Translations Page is the Editor's, the data is not.
 *
 * Locked Modules count as on: a platform Module, an Area's own base Module and a Module declared
 * `activation: "always"` are not somebody's choice.
 */
const ownerByProviderKey = new Map<string, string>();
const lockedModuleIds = new Set<string>();
for (const [moduleId, entry] of PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG) {
  for (const provider of entry.definition.dataProviders ?? []) {
    ownerByProviderKey.set(provider.key, moduleId);
  }
  if (!isPhiRuntimeModuleSelectable(entry.definition)) {
    lockedModuleIds.add(moduleId);
  }
}
const activeByDefaultByArea = new Map<PhiCmsAreaKey, Set<string>>(
  PHI_CMS_AREA_KEYS.map((area) => [
    area,
    new Set<string>([...createPhiDefaultAreaRuntimeModuleIds(area), ...lockedModuleIds]),
  ] as const),
);

const problems: string[] = [];
for (const [name, file] of presetFilesByName) {
  const expressions = collect(read(file), PROVIDER_KEY_PATTERN);
  if (expressions.size === 0) {
    continue;
  }
  const relative = repositoryRelative(file);
  const areas = areasByPresetName.get(name);
  if (!areas || areas.size === 0) {
    problems.push(
      `${relative} names a Data Provider, but no catalog descriptor was seen to load it -- ` +
      `the Areas it is drawn in cannot be determined${
        unreadableLoaders.length > 0 ? `; unread loaders: ${unreadableLoaders.join(", ")}` : ""
      }.`,
    );
    continue;
  }
  for (const expression of expressions) {
    const key = await resolveProviderKeyExpression(file, expression);
    if (key === null) {
      problems.push(`${relative} names ${expression}, which could not be resolved to a provider key.`);
      continue;
    }
    for (const area of areas) {
      if (!registeredByArea.get(area)?.has(key)) {
        problems.push(
          `${relative} names "${key}" and is drawn in "${area}", ` +
          `but ${area}.tsx registers no Data Provider Client for it.`,
        );
      }
      const owner = ownerByProviderKey.get(key);
      const shipsItsOwnData = owner != null && (ownersByPresetName.get(name)?.has(owner) ?? false);
      if (owner && !shipsItsOwnData && !activeByDefaultByArea.get(area)?.has(owner)) {
        problems.push(
          `${relative} names "${key}", which belongs to "${owner}", and is drawn in "${area}" by ` +
          `${[...(ownersByPresetName.get(name) ?? [])].join(", ")}. "${area}" does not activate ` +
          "that Module by default, so the Page would report the provider missing on a Site that has " +
          "not configured the Area. Either the Page belongs to that Module, or the Area's defaults name it.",
        );
      }
    }
  }
}

assert.deepEqual(problems, [], `\n${problems.join("\n")}\n`);

console.log(
  `Data Provider reach validated: ${presetFilesByName.size} presets against ${PHI_CMS_AREA_KEYS.length} Areas.`,
);
