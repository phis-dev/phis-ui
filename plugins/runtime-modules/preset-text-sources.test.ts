import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
/*
 * The words stay the source's: the viewer reads English, the Modules' source language, so no Label Set
 * asks Core for a translation. Core is not there; anything that still calls it fails the build loudly.
 */
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));
/*
 * What the settings Pages and an entry's Page read from Core before they are drawn, stood in for: the
 * Preset decides whose words those are, whatever the values happen to be.
 */
vi.mock("../../gateway/site-settings", () => ({
  getResolvedSiteAdminSettings: async () => ({
    key: "example",
    name: "Example",
    hostname: "example.test",
    publicBaseUrl: "https://example.test",
    supportEmail: "support@example.test",
    mailFrom: "",
    mailFromName: "",
    contactRecipient: "",
  }),
}));
vi.mock("../../gateway/site-auth-settings", () => ({
  getResolvedSiteAuthAdminSettings: async () => ({
    policy: { registrationMode: "automatic", existingAccountLinking: "verified-email-confirm", allowPrivilegedAutoLink: false },
    passwordMethod: { enabled: true, sortOrder: 10, minLength: 10 },
    passkeyMethod: { signIn: true, secondFactor: true },
    factorPolicy: { required: false, audience: [], graceUntil: null, recoveryCodes: true },
    sessionPolicy: { lifetimeDays: 14 },
  }),
}));
vi.mock("../../gateway/site-media-settings", () => ({
  getResolvedSiteMediaSettings: async () => ({
    userSpacesEnabled: true,
    groupSpacesEnabled: true,
    defaultUserQuotaBytes: null,
    defaultGroupQuotaBytes: null,
    defaultAddonQuotaBytes: null,
    siteUsage: {
      quotaBytes: null,
      usedBytes: 0,
      reservedBytes: 0,
      spaces: {
        site: { usedBytes: 0, reservedBytes: 0 },
        user: { usedBytes: 0, reservedBytes: 0 },
        group: { usedBytes: 0, reservedBytes: 0 },
        addon: { usedBytes: 0, reservedBytes: 0 },
      },
    },
    maxGroupQuotaBytes: null,
    maxObjectBytes: 134217728,
    addonSpaces: [],
    storage: {
      profiles: [{ id: 1, key: "local", providerId: "@phis/server/storage-local", local: true, disabled: false, spaces: 1 }],
      siteSpaceProfileId: 1,
      defaultUserProfileId: null,
      defaultGroupProfileId: null,
      allowedProfileIds: [],
    },
  }),
}));
vi.mock("../../server-helpers/content-entry-page", () => ({
  loadPhiContentEntryPage: async (_runtime: unknown, { slug }: { slug: string }) =>
    ({ entry: { title: "Sample", subtitle: "", slug }, related: [] }),
}));
const noCore = async (input: unknown) => {
  throw new Error(`no Core in this test: ${String(input)}`);
};
vi.stubGlobal("fetch", noCore);

import { PHI_CORE_ROLE_PROVIDER_ID } from "@phis/contracts/access";

import { PHI_BUILDER_RUNTIME_MODULE_AREA_CONTRIBUTIONS } from "./area-contributions/builder";
import { PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG } from "./catalog";
import { resolvePhiCmsDescriptorCatalog } from "./descriptor-compiler";
import { resolvePhiCmsAreaMask, type PhiCmsAreaKey } from "../../constants/cms-areas";
import { PhiCmsPageType, PhiCmsStatus } from "../../constants/phi-cms";
import { checkPhiPagePresetFormSurfaces } from "../../helpers/page-layout-check";
import { createPhiModuleMediaResolver } from "../../helpers/module-media";
import { checkPhiPresetForms, checkPhiPresetTables, checkPhiPresetTextSources } from "../../module-page-check";
import type { PhiBlockRuntime } from "../../types";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../types/cms";
import type { PhiRuntimeModuleId } from "../../types/cms-module-descriptors";
import { PHI_EMPTY_MODULE_MEDIA_LOADER } from "../../types/module-media";
import { clearPhiTranslationCache } from "../../helpers/translation-cache";
import { translatePhiCmsTreeWidgetTexts, type PhiWidgetTextDefinition } from "../../server-helpers/cms-widget-texts";

/**
 * Whose words phis-ui's own Presets write (`helpers/preset-text-source-check.ts`), and whether their
 * bound Widgets hold (`checkPhiPresetTables`).
 *
 * Every route, Area shell and Area overlay a first-party Module ships is built and checked: a Widget
 * with text has to say whether its words are the Module's (`"preset"`) or the Site's (`"site"`). Left
 * unsaid, a Module's words would be translated per Site as if an author had written them. And every
 * Table, Tree and record Widget bound to a first-party Provider is read against the resource it names,
 * as a package's own tests read theirs: the browser no longer checks a binding, so this is where a
 * first-party preset's is caught. Every first-party Form is held to its money and flags fields' rules.
 */

const ALL_BASE_ROLE_FLAGS = 0b111_1111;

const englishRuntime = {
  locale: { current: "en" },
  site: {
    id: 1,
    key: "example",
    name: "Example",
    defaultLocale: "en",
    sourceLocale: "en",
    availableLocales: [{ code: "en", label: "English" }],
  },
  viewer: {
    access: "authenticated",
    roleClaims: [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags: ALL_BASE_ROLE_FLAGS }],
    groupClaims: [],
  },
} as unknown as PhiBlockRuntime;

/**
 * A reader of another language, on a Site with a published and a draft Theme revision: the record a
 * Preset may show but must never hand the translator as a message of its own.
 */
const THEME_REVISION_IDS = { publishedRevisionId: 7301, workingDraftRevisionId: 7302 } as const;
const germanRuntime = {
  ...englishRuntime,
  locale: { current: "de" },
  site: {
    ...englishRuntime.site,
    availableLocales: [{ code: "en", label: "English" }, { code: "de", label: "Deutsch" }],
    themeRevision: THEME_REVISION_IDS,
  },
} as unknown as PhiBlockRuntime;

/** What this test's translator answers: the message, marked as translated, so an answer sent back shows. */
const TRANSLATED_MARK = "\u27e6de\u27e7";

/**
 * Loaders that cannot be built in a unit test, with the reason. Keyed `<kind> <moduleId>/<presetKey>`.
 * Empty today; a new entry needs a reason, never a silent skip.
 */
const UNBUILDABLE: Readonly<Record<string, string>> = {};

const catalog = resolvePhiCmsDescriptorCatalog(PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG);

const activeModuleIds = new Set<PhiRuntimeModuleId>(
  PHI_BUILDER_RUNTIME_MODULE_AREA_CONTRIBUTIONS.map((entry) => entry.moduleId),
);

function pageAt(area: PhiCmsAreaKey, path: string): PhiCmsPageNode {
  const areaMask = resolvePhiCmsAreaMask(area);
  return {
    id: -1,
    siteId: 1,
    areaMask,
    path,
    pageType: PhiCmsPageType.Standard,
    status: PhiCmsStatus.Published,
    flags: 0,
    visibilityMask: areaMask,
    accessPolicy: { access: "anyone" },
    titleMsgId: null,
    descriptionMsgId: null,
    heroRootLayoutNodeId: null,
    headerBottomRootLayoutNodeId: null,
    siderRightRootLayoutNodeId: null,
    footerTopRootLayoutNodeId: null,
    drawerRightRootLayoutNodeId: null,
    contentRootLayoutNodeId: null,
    layoutConfig: {},
  };
}

/** A route's parameters with a stand-in value each, and the address they fill in. */
function standInParams(path: string) {
  const params: Record<string, string> = {};
  const filled = path.replace(/:([A-Za-z0-9_]+)/g, (_, name: string) => {
    params[name] = "sample";
    return "sample";
  });
  return { params, path: filled };
}

type PresetLoad = {
  key: string;
  load: () => PhiResolvedCmsPageTree | Promise<PhiResolvedCmsPageTree>;
};

function collectPresetLoads(runtime: PhiBlockRuntime = englishRuntime): PresetLoad[] {
  const loads = new Map<string, PresetLoad>();
  const seenModules = new Set<PhiRuntimeModuleId>();
  for (const { moduleId, catalogEntry } of PHI_BUILDER_RUNTIME_MODULE_AREA_CONTRIBUTIONS) {
    if (seenModules.has(moduleId)) continue;
    seenModules.add(moduleId);
    for (const descriptor of catalogEntry.routes ?? []) {
      const key = `route ${descriptor.ownerModuleId}/${descriptor.presetKey}`;
      const { params, path } = standInParams(descriptor.path);
      const runtimeInArea = { ...runtime, area: descriptor.area };
      loads.set(key, {
        key,
        load: () => descriptor.loadTree({
          page: { ...pageAt(descriptor.area, path), flags: descriptor.defaultPageFlags ?? 0 },
          runtime: runtimeInArea,
          catalog,
          renderMode: "live",
          activeModuleIds,
          params,
          media: createPhiModuleMediaResolver(descriptor.ownerModuleId, PHI_EMPTY_MODULE_MEDIA_LOADER),
        }),
      });
    }
    for (const descriptor of catalogEntry.areaShells ?? []) {
      const key = `shell ${descriptor.ownerModuleId}/${descriptor.presetKey}`;
      loads.set(key, {
        key,
        load: () => descriptor.loadTree({
          page: pageAt(descriptor.area, "/"),
          runtime: { ...runtime, area: descriptor.area },
          catalog,
          renderMode: "live",
          media: createPhiModuleMediaResolver(descriptor.ownerModuleId, PHI_EMPTY_MODULE_MEDIA_LOADER),
        }),
      });
    }
    for (const descriptor of catalogEntry.areaOverlays ?? []) {
      const key = `overlay ${descriptor.ownerModuleId}/${descriptor.presetKey}`;
      loads.set(key, {
        key,
        load: () => descriptor.loadTree({
          page: pageAt(descriptor.area, "/"),
          runtime: { ...runtime, area: descriptor.area },
          catalog,
          renderMode: "live",
          media: createPhiModuleMediaResolver(descriptor.ownerModuleId, PHI_EMPTY_MODULE_MEDIA_LOADER),
        }),
      });
    }
  }
  return [...loads.values()];
}

/** Every data Provider a first-party Module declares, Table and Tree alike. */
const firstPartyDataProviders = [...PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG.values()]
  .flatMap((entry) => entry.definition.dataProviders ?? []);

async function collectProblems(
  check: (tree: PhiResolvedCmsPageTree) => readonly { node: string; message: string }[] | Promise<readonly { node: string; message: string }[]>,
  runtime: PhiBlockRuntime = englishRuntime,
) {
  const loads = collectPresetLoads(runtime);
  expect(loads.length).toBeGreaterThan(0);
  for (const key of Object.keys(UNBUILDABLE)) {
    expect(loads.some((load) => load.key === key), `${key} is excused but no longer shipped`).toBe(true);
  }

  const problems: string[] = [];
  for (const { key, load } of loads) {
    if (UNBUILDABLE[key]) continue;
    let tree: PhiResolvedCmsPageTree;
    try {
      tree = await load();
    } catch (error) {
      problems.push(`${key}: does not build (${error instanceof Error ? error.message : String(error)})`);
      continue;
    }
    for (const finding of await check(tree)) {
      problems.push(`${key} -> ${finding.node}: ${finding.message}`);
    }
  }
  return problems;
}

describe("phis-ui's Presets", () => {
  it("give every bare Page Form its own Surface", async () => {
    const problems = await collectProblems(checkPhiPagePresetFormSurfaces);
    expect(problems, problems.join("\n")).toEqual([]);
  });

  it("declare Overlays on every route whose tree holds one", async () => {
    const declared = new Set<string>();
    for (const entry of PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG.values()) {
      for (const route of entry.routes ?? []) {
        if (route.overlays) declared.add(`route ${route.ownerModuleId}/${route.presetKey}`);
      }
    }
    const undeclared: string[] = [];
    for (const { key, load } of collectPresetLoads()) {
      if (!key.startsWith("route ")) continue;
      const tree = await load();
      if (tree.overlays.length > 0 && !declared.has(key)) undeclared.push(key);
    }
    expect(undeclared, undeclared.join("\n")).toEqual([]);
  });

  it("tell the conversations inbox when a conversation has been read", async () => {
    const tree = await collectPresetLoads().find(({ key }) => key === "route @phis/ui/modules/threads/app-threads-page")!.load();
    const widget = (typeKey: string) => tree.contentWidgets.find((node) => node.widgetType.endsWith(typeKey))!;
    const emits = (widget("thread-conversation").config as { signalRoutes: { emits: { capabilityId: string; channel: string; receiver: string }[] } }).signalRoutes.emits;
    expect(emits.find((route) => route.capabilityId === "read"))
      .toMatchObject({ channel: "reload", receiver: `cms:${widget("table").id}` });
  });

  it("say of every Widget with text whose words it holds", async () => {
    const problems = await collectProblems(checkPhiPresetTextSources);
    expect(problems, problems.join("\n")).toEqual([]);
  });

  /*
   * A Label Set answers in the reader's language, so a Widget holding its words is `NoTranslate`
   * (`server-helpers/cms-widget-texts.ts`). One that is not sends them to the translator again, and Core
   * keeps "Hell" -- German for "Light" -- as a new English message and answers it "Hölle" (2026-12-07).
   * Every Preset is built for a German reader and its Widgets' words go through the renderer's pass; no
   * message reaching Core may be an answer it gave, nor carry the Site's record (a revision's number).
   */
  it("never send words a Label Set already translated, or the Site's record, as messages", async () => {
    const sent: { ctx: string; msg: string }[] = [];
    vi.stubGlobal("fetch", async (_input: unknown, init?: { body?: string }) => {
      const body = JSON.parse(init?.body ?? "{}") as { msg?: string; msgs?: string[]; ctx?: string };
      const msgs = body.msgs ?? [body.msg ?? ""];
      sent.push(...msgs.map((msg) => ({ ctx: body.ctx ?? "", msg })));
      const answer = (msg: string) => `${TRANSLATED_MARK}${msg}`;
      return new Response(
        JSON.stringify(body.msgs ? { translations: msgs.map(answer) } : { translation: answer(body.msg ?? "") }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    try {
      const definitions = new Map<string, PhiWidgetTextDefinition>(
        [...PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG.values()].flatMap((entry) =>
          entry.widgets.map(({ definition }) => [`${definition.pluginKey}/${definition.typeKey}`, definition] as const)),
      );
      const registry = { runtimeWidgetPluginsByType: definitions, previewWidgetPluginsByType: new Map() } as never;
      const problems = await collectProblems(async (tree) => {
        const unknown = tree.contentWidgets.filter((widget) => !definitions.has(widget.widgetType));
        // Asked afresh per tree: an answer kept from the last one would hide what this one sends.
        clearPhiTranslationCache();
        sent.length = 0;
        await translatePhiCmsTreeWidgetTexts(tree, registry, germanRuntime);
        return [
          ...unknown.map((widget) => ({ node: widget.label ?? String(widget.id), message: `no definition for ${widget.widgetType}` })),
          ...sent
            .filter(({ msg }) => msg.includes(TRANSLATED_MARK))
            .map(({ ctx, msg }) => ({ node: msg, message: `sent to the translator again (${ctx}); flag its node NoTranslate` })),
          ...sent
            .filter(({ msg }) => Object.values(THEME_REVISION_IDS).some((id) => msg.includes(String(id))))
            .map(({ ctx, msg }) => ({ node: msg, message: `the Site's record sent as a message (${ctx})` })),
        ];
      }, germanRuntime);
      expect(problems, problems.join("\n")).toEqual([]);
    } finally {
      vi.stubGlobal("fetch", noCore);
    }
  });

  it("bind every Table, Tree and record Widget to what its Provider declares", async () => {
    expect(firstPartyDataProviders.length).toBeGreaterThan(0);
    const problems = await collectProblems((tree) => checkPhiPresetTables(tree, { dataProviders: firstPartyDataProviders }));
    expect(problems, problems.join("\n")).toEqual([]);
  });

  it("ship Forms whose money and flags fields keep their Controls' rules", () => {
    const forms = [...PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG.values()].flatMap((entry) => entry.forms ?? []);
    expect(forms.length).toBeGreaterThan(0);
    const problems = checkPhiPresetForms(forms).map((finding) => `${finding.node}: ${finding.message}`);
    expect(problems, problems.join("\n")).toEqual([]);
  });
});
