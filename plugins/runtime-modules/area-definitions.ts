import { PHI_SHARED_PACKAGE_NAME } from "../../constants/package";
import { createPhiRuntimeModuleId } from "../../constants/module-identity";
import type {
  PhiCmsAreaDefinition,
  PhiCmsNavigationAnchor,
  PhiCmsNavigationAnchorPlacement,
  PhiCmsNavigationBaseItemDescriptor,
  PhiCmsNavigationSurfaceDescriptor,
} from "../../types/cms-module-descriptors";
import type { PhiCmsAreaKey } from "../../constants/cms-areas";
import { createPhiCoreRuntimeControllerAddress } from "../../components/runtime/core-runtime-controller-address";
import { PHI_DEFAULT_PUB_AREA_PRESET_KEY } from "./preset-contracts/pub-area";
import { PHI_AREA_ICONS } from "./area-base-definition";
import {
  PHI_VIEWER_ACCESS_AUTHENTICATED,
  PHI_VIEWER_ACCESS_SITE_ADMIN,
} from "../../types/access";

/*
 * The Modules named here are named by id, as data. Importing their `ids.ts` bound every file that
 * reads this one -- the Foundation among them -- to the Module folders at compile time (MODULES.md,
 * "The dependency rule").
 */
const firstPartyModuleId = (moduleKey: string) =>
  createPhiRuntimeModuleId(PHI_SHARED_PACKAGE_NAME, moduleKey);
const PHI_ADMIN_RUNTIME_MODULE_ID = firstPartyModuleId("admin");
const PHI_ACCOUNTING_RUNTIME_MODULE_ID = firstPartyModuleId("accounting");
const PHI_APP_RUNTIME_MODULE_ID = firstPartyModuleId("app");
const PHI_BUILDER_RUNTIME_MODULE_ID = firstPartyModuleId("builder");
const PHI_PUBLIC_RUNTIME_MODULE_ID = firstPartyModuleId("public");
const PHI_EDITOR_RUNTIME_MODULE_ID = firstPartyModuleId("editor");
const PHI_INTRA_RUNTIME_MODULE_ID = firstPartyModuleId("intra");

const label = (defaultMessage: string) => ({ defaultMessage });

/**
 * The account trigger's menu, as a surface every Area declares.
 *
 * It exists so a Module can contribute an entry to a menu it does not own -- the Avatar Module is the
 * first, with an entry that opens its Overlay -- and it is where the Area's own account entries are
 * declared: the App's profile hangs under the anchor here, the way its Settings child hangs in the
 * sidebar. Nothing about the menu is built into the Widget any more, so every entry in it is one an
 * operator can reorder, rename or remove.
 *
 * Every Area that draws the trigger has one, which is every Area: the same Widget stands in the Admin,
 * Builder, Editor and Accounting shells as in App and Public. While four of them declared no surface,
 * a Module's contribution was resolved to nothing there and vanished without a word -- the entry simply
 * was not in the menu, on shells where the same Module's entry was in the menu next door.
 *
 * The anchor is the place to dock, not an entry: a Module attaches under it, and what belongs in the
 * menu are its children. Operator editing is allowed here on the same terms as every other surface --
 * removing an entry is their call, and `phis-cli auth restore-preset` is the way back.
 */
/**
 * Signing out, which every Area offers and no Module owns.
 *
 * It sends rather than goes: there is no Page to reach, the act ends a session, and a session belongs
 * to the account on this Site rather than to the Area somebody happened to be in -- so the signal is
 * Site-scoped and the Site Core Runtime Controller performs it, through the auth door every Site mounts
 * whether or not an Auth Module is installed. That is why the entry is the Area's own and not Auth's:
 * the Editor and the Accounting Area have no Auth Module in their catalogs, and a person standing in
 * one of them still has a session to end.
 *
 * As an entry rather than something the Account Widget draws last, so that an operator rearranging the
 * menu is rearranging entries -- one that is not in the surface cannot be moved, renamed or removed.
 */
function accountSignOutItem(area: PhiCmsAreaKey) {
  return {
    itemKey: `@phis/ui/modules/${area}/nav/account/sign-out`,
    label: label("Sign out"),
    icon: "antd:logout",
    accessPolicy: PHI_VIEWER_ACCESS_AUTHENTICATED,
    signalRoutes: {
      emits: [{
        routeKey: `${area}-account-sign-out`,
        capabilityId: "activate",
        scope: "site",
        channel: "session",
        action: "clear",
        valueType: "none",
        receiver: createPhiCoreRuntimeControllerAddress(),
      }],
    },
  } as const;
}

function accountNavigationSurface(
  anchorItemKey: string,
  navKey: `${PhiCmsAreaKey}:account`,
  /** The Area's own entries, under the anchor and ahead of what other Modules dock there. */
  anchorChildren?: readonly PhiCmsNavigationBaseItemDescriptor[],
): PhiCmsNavigationSurfaceDescriptor {
  const [area] = navKey.split(":") as [PhiCmsAreaKey];
  return {
    navKey,
    label: label("Account menu"),
    items: [
      {
        itemKey: anchorItemKey,
        label: label("Account"),
        icon: "antd:user",
        ...(anchorChildren?.length ? { children: anchorChildren } : {}),
      },
      accountSignOutItem(area),
    ],
    exportedItemKeys: [anchorItemKey],
  };
}

const PHI_ACCOUNTING_ACCOUNT_NAV_ITEM_KEY = "@phis/ui/modules/accounting/nav/account";
const PHI_ADMIN_ACCOUNT_NAV_ITEM_KEY = "@phis/ui/modules/admin/nav/account";
const PHI_BUILDER_ACCOUNT_NAV_ITEM_KEY = "@phis/ui/builder/nav/account";
const PHI_EDITOR_ACCOUNT_NAV_ITEM_KEY = "@phis/ui/modules/editor/nav/account";
const PHI_PUBLIC_ACCOUNT_NAV_ITEM_KEY = "@phis/ui/modules/public/nav/account";

const PHI_ADMIN_SETTINGS_NAV_ITEM_KEY = "@phis/ui/modules/admin/nav/settings";
const PHI_BUILDER_SETTINGS_NAV_ITEM_KEY = "@phis/ui/builder/nav/settings";
const PHI_ACCOUNTING_SETTINGS_NAV_ITEM_KEY = "@phis/ui/modules/accounting/nav/settings";
const PHI_INTRA_ACCOUNT_NAV_ITEM_KEY = "@phis/ui/modules/intra/nav/account";
const PHI_INTRA_SETTINGS_NAV_ITEM_KEY = "@phis/ui/modules/intra/nav/settings";

/**
 * What the four sidebar anchors mean, which is the same in every Area that has a sidebar.
 *
 * `start` is the top, ahead of the Area's own entries -- where a Dashboard goes, and so where the Area
 * root forwards to. `main` is the body, after the Area's own leading entries and ahead of the Settings
 * container, which stands last. `settings` is inside that container, after the Area's own Settings
 * pages; an Area without one offers no `settings` anchor, and a Module naming it there is refused
 * rather than put somewhere else. `end` is the very bottom, after the Settings container.
 *
 * Stated per Area even though it reads alike: it is the Area's to say, and the day one sidebar grows a
 * leading block of its own, this is the one place that changes -- no Module's entry does.
 */
function sidebarAnchors(
  settingsItemKey?: string,
): Partial<Record<PhiCmsNavigationAnchor, PhiCmsNavigationAnchorPlacement>> {
  return {
    start: { parentItemKey: null, position: "leading" },
    main: { parentItemKey: null, position: "body" },
    ...(settingsItemKey ? { settings: { parentItemKey: settingsItemKey, position: "body" } } : {}),
    end: { parentItemKey: null, position: "trailing" },
  };
}

/*
 * The Public header carries one intrinsic entry, the terms, and exports it as the one anchor. The footer
 * carries two, the privacy notice and the terms in that order, and exports both: a Site package that has
 * its own imprint places it before the privacy notice.
 *
 * The terms are Core's, so their entry is; the contact entry hangs after it, and a Site package's
 * landing places its Home entry before it. Public has no sidebar and no quick-links surface: the Public
 * Shell draws a header and a footer -- the footer's Quick Links Widget reads `public:footer` -- and a
 * surface nothing renders is a promise nobody can see kept.
 */
const publicTermsItem = {
  itemKey: "@phis/ui/modules/public/nav/terms",
  label: label("Terms & Conditions"),
  icon: "antd:file-text",
  routePresetKey: "public-terms-page",
} as const;

const publicPrivacyItem = {
  itemKey: "@phis/ui/modules/public/nav/privacy",
  label: label("Privacy"),
  icon: "antd:safety-certificate",
  routePresetKey: "public-privacy-page",
} as const;

const publicNavigationSurfaces = [
  {
    navKey: "public:header",
    label: label("Public header navigation"),
    items: [publicTermsItem],
    exportedItemKeys: [publicTermsItem.itemKey],
  },
  {
    navKey: "public:footer",
    label: label("Public footer navigation"),
    items: [publicPrivacyItem, publicTermsItem],
    exportedItemKeys: [publicPrivacyItem.itemKey, publicTermsItem.itemKey],
  },
  accountNavigationSurface(PHI_PUBLIC_ACCOUNT_NAV_ITEM_KEY, "public:account"),
] as const;

export const PHI_PUBLIC_RUNTIME_AREA_DEFINITIONS = [
  {
    area: "public",
    baseModuleId: PHI_PUBLIC_RUNTIME_MODULE_ID,
    shellPresetKey: PHI_DEFAULT_PUB_AREA_PRESET_KEY,
    shellProviders: "module",
    navigationSurfaces: publicNavigationSurfaces,
  },
] satisfies readonly PhiCmsAreaDefinition[];

export const PHI_APP_ACCOUNT_NAV_ITEM_KEY = "@phis/ui/modules/app/nav/account";
const PHI_APP_SETTINGS_NAV_ITEM_KEY = "@phis/ui/modules/app/nav/settings";

export const PHI_APP_RUNTIME_AREA_DEFINITIONS = [
  {
    area: "app",
    baseModuleId: PHI_APP_RUNTIME_MODULE_ID,
    shellPresetKey: "app-area-preset",
    shellProviders: "module",
    navigationSurfaces: [
      {
        navKey: "app:header",
        label: label("App header navigation"),
        items: [],
        exportedItemKeys: [],
      },
      {
        /*
         * No entry of its own for the Area: the App root forwards to the first Module entry a viewer
         * can see, and a Home page beside a root that already forwards was one door too many.
         *
         * The Settings container is not such an entry. It is an address-less container that hides
         * until something hangs under it, so a Site with no Module configuration sees exactly what it
         * saw before -- and it stands last, because it is where one goes to settle something rather
         * than to work.
         */
        navKey: "app:sidebar",
        label: label("App sidebar navigation"),
        items: [{
          itemKey: PHI_APP_SETTINGS_NAV_ITEM_KEY,
          label: label("Settings"),
          icon: "antd:setting",
          standing: "last",
          // The Area's own child stands first and is stated here; every other Module reaches the
          // container through the mount and is ordered after it (SETTINGS.md section 3).
          children: [{
            itemKey: "@phis/ui/modules/app/nav/settings/profile",
            label: label("Profile"),
            icon: "antd:user",
            routePresetKey: "app-profile-page",
          }],
        }],
        exportedItemKeys: [PHI_APP_SETTINGS_NAV_ITEM_KEY],
        anchors: sidebarAnchors(PHI_APP_SETTINGS_NAV_ITEM_KEY),
      },
      {
        navKey: "app:footer",
        label: label("App footer navigation"),
        items: [],
        exportedItemKeys: [],
      },
      {
        navKey: "app:quicklinks",
        label: label("App quick links"),
        items: [],
        exportedItemKeys: [],
      },
      /*
       * The profile, in the menu the trigger opens as well as in the sidebar.
       *
       * Two entries for one Page, because they answer two different questions -- where a person
       * configures the App, and where they get at their own account from wherever they are. The Widget
       * used to add this one itself, from an address the Auth projection carried; naming the route
       * preset says the same thing in the way every other entry says it, and it is App's to say,
       * because the Page is App's.
       */
      accountNavigationSurface(PHI_APP_ACCOUNT_NAV_ITEM_KEY, "app:account", [{
        itemKey: "@phis/ui/modules/app/nav/account/profile",
        label: label("Profile"),
        icon: "antd:user",
        routePresetKey: "app-profile-page",
      }]),
    ],
  },
] satisfies readonly PhiCmsAreaDefinition[];

export const PHI_ACCOUNTING_RUNTIME_AREA_DEFINITIONS = [
  {
    area: "accounting",
    baseModuleId: PHI_ACCOUNTING_RUNTIME_MODULE_ID,
    shellPresetKey: "accounting-area-preset",
    shellProviders: "base",
    navigationSurfaces: [{
      navKey: "accounting:sidebar",
      label: label("Accounting sidebar navigation"),
      /*
       * No entry of its own for the Area, as in the App: the root forwards to the first Module entry a
       * viewer can see -- the Dashboard's -- and the Overview that used to stand here was a placeholder.
       *
       * The Settings container, as the App, the Admin and the Builder have one (SETTINGS.md): Modules hang
       * their Accounting settings under it by the `settings` anchor -- the Billing Module's number series
       * first (owner, 2026-11-27). It has no page of its own and none of the Area's, so it hides until a
       * Module's entry a viewer can see stands under it.
       */
      items: [
        {
          itemKey: PHI_ACCOUNTING_SETTINGS_NAV_ITEM_KEY,
          label: label("Settings"),
          icon: "antd:setting",
          standing: "last",
          children: [],
        },
        // The way into the Admin, as the Builder has one; shown to whoever the Admin lets in.
        {
          itemKey: "@phis/ui/modules/accounting/nav/admin",
          label: label("Admin"),
          icon: PHI_AREA_ICONS.admin,
          standing: "last",
          target: { kind: "area", area: "admin" },
        },
      ],
      exportedItemKeys: [PHI_ACCOUNTING_SETTINGS_NAV_ITEM_KEY],
      anchors: sidebarAnchors(PHI_ACCOUNTING_SETTINGS_NAV_ITEM_KEY),
    }, accountNavigationSurface(PHI_ACCOUNTING_ACCOUNT_NAV_ITEM_KEY, "accounting:account")],
  },
] satisfies readonly PhiCmsAreaDefinition[];

/**
 * The Internal Area: where staff work that is neither structure, content nor money -- the customer file,
 * the product directory, the daily work of the Add-ons that sell, support and license (BUILD-ORDER 0.12).
 * Every Core role enters it, plain Staff included; what each Page then shows is the Page's and the
 * Add-on's level to decide, never the Area's.
 *
 * Its sidebar reads like the Accounting one: no entry of its own, the root forwarding to the first entry a
 * viewer can see, a Settings container that hides until a Module hangs something under it.
 */
export const PHI_INTRA_RUNTIME_AREA_DEFINITIONS = [
  {
    area: "intra",
    baseModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
    shellPresetKey: "intra-area-preset",
    shellProviders: "base",
    navigationSurfaces: [{
      navKey: "intra:sidebar",
      label: label("Internal sidebar navigation"),
      items: [
        {
          itemKey: PHI_INTRA_SETTINGS_NAV_ITEM_KEY,
          label: label("Settings"),
          icon: "antd:setting",
          standing: "last",
          children: [],
        },
        // The way into the Admin, as the Accounting Area has one; shown to whoever the Admin lets in.
        {
          itemKey: "@phis/ui/modules/intra/nav/admin",
          label: label("Admin"),
          icon: PHI_AREA_ICONS.admin,
          standing: "last",
          target: { kind: "area", area: "admin" },
        },
      ],
      exportedItemKeys: [PHI_INTRA_SETTINGS_NAV_ITEM_KEY],
      anchors: sidebarAnchors(PHI_INTRA_SETTINGS_NAV_ITEM_KEY),
    }, accountNavigationSurface(PHI_INTRA_ACCOUNT_NAV_ITEM_KEY, "intra:account")],
  },
] satisfies readonly PhiCmsAreaDefinition[];

export const PHI_ADMIN_RUNTIME_AREA_DEFINITIONS = [
  {
    area: "admin",
    baseModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
    shellPresetKey: "admin-area-preset",
    shellProviders: "base",
    navigationSurfaces: [
      {
        navKey: "admin:sidebar",
        label: label("Admin sidebar navigation"),
        items: [
          {
            itemKey: PHI_ADMIN_SETTINGS_NAV_ITEM_KEY,
            label: label("Settings"),
            icon: "antd:setting",
            standing: "last",
            children: [{
              itemKey: "@phis/ui/modules/admin/nav/settings/general",
              label: label("General"),
              icon: "antd:global",
              // The entry's own statement, where it used to be the route's. The address answers for
              // everybody the Admin Area lets in; only the entry keeps to Site Admins (ACCESS.md).
              accessPolicy: PHI_VIEWER_ACCESS_SITE_ADMIN,
              routePresetKey: "admin-settings-general-page",
            }],
          },
          /*
           * The Builder, one step away: going from configuring the Site to building it is the most
           * common switch out of the Admin. Its root forwards to wherever this viewer lands there, and
           * the entry is shown to whoever the Builder lets in. Last, after Settings, because it leaves.
           */
          {
            itemKey: "@phis/ui/modules/admin/nav/builder",
            label: label("Builder"),
            icon: PHI_AREA_ICONS.builder,
            standing: "last",
            target: { kind: "area", area: "builder" },
          },
        ],
        exportedItemKeys: [PHI_ADMIN_SETTINGS_NAV_ITEM_KEY],
        anchors: sidebarAnchors(PHI_ADMIN_SETTINGS_NAV_ITEM_KEY),
      },
      accountNavigationSurface(PHI_ADMIN_ACCOUNT_NAV_ITEM_KEY, "admin:account"),
    ],
  },
] satisfies readonly PhiCmsAreaDefinition[];

export const PHI_EDITOR_RUNTIME_AREA_DEFINITIONS = [
  {
    area: "editor",
    baseModuleId: PHI_EDITOR_RUNTIME_MODULE_ID,
    shellPresetKey: "editor-area-preset",
    shellProviders: "base",
    /*
     * The surface, and nothing in it: every Page in this Area is contributed by the Module that owns its
     * data, and each brings its own entry by anchor. An item stated here would outlive the Module it leads
     * to -- which is what happened while Translations was named here and localization could be switched off.
     */
    navigationSurfaces: [{
      navKey: "editor:sidebar",
      label: label("Editor sidebar navigation"),
      items: [],
      exportedItemKeys: [],
      anchors: sidebarAnchors(),
    }, accountNavigationSurface(PHI_EDITOR_ACCOUNT_NAV_ITEM_KEY, "editor:account")],
  },
] satisfies readonly PhiCmsAreaDefinition[];

const PHI_BUILDER_RUNTIME_AREA_DEFINITIONS = [
  {
    area: "builder",
    baseModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    shellPresetKey: "builder-area-preset",
    shellProviders: "base",
    navigationSurfaces: [{
      navKey: "builder:sidebar",
      label: label("Builder sidebar navigation"),
      items: [
        { itemKey: "@phis/ui/builder/nav/modules", label: label("Modules"), icon: "antd:appstore-add", routePresetKey: "builder-modules-page" },
        { itemKey: "@phis/ui/builder/nav/shells", label: label("Shells"), icon: "antd:branches", routePresetKey: "builder-shells-page" },
        { itemKey: "@phis/ui/builder/nav/pages", label: label("Pages"), icon: "antd:profile", routePresetKey: "builder-pages-page" },
        { itemKey: "@phis/ui/builder/nav/navigation", label: label("Navigation"), icon: "antd:menu", routePresetKey: "builder-navigation-page" },
        {
          itemKey: PHI_BUILDER_SETTINGS_NAV_ITEM_KEY,
          label: label("Settings"),
          icon: "antd:setting",
          standing: "last",
          children: [{
            itemKey: "@phis/ui/builder/nav/settings/general",
            label: label("General"),
            icon: "antd:global",
            routePresetKey: "builder-settings-general-page",
          }],
        },
        // The way back into the Admin; see the Admin's Builder entry.
        {
          itemKey: "@phis/ui/builder/nav/admin",
          label: label("Admin"),
          icon: PHI_AREA_ICONS.admin,
          standing: "last",
          target: { kind: "area", area: "admin" },
        },
      ],
      exportedItemKeys: [
        "@phis/ui/builder/nav/modules",
        "@phis/ui/builder/nav/shells",
        "@phis/ui/builder/nav/navigation",
        PHI_BUILDER_SETTINGS_NAV_ITEM_KEY,
      ],
      anchors: sidebarAnchors(PHI_BUILDER_SETTINGS_NAV_ITEM_KEY),
    }, accountNavigationSurface(PHI_BUILDER_ACCOUNT_NAV_ITEM_KEY, "builder:account")],
  },
] satisfies readonly PhiCmsAreaDefinition[];

export const PHI_ALL_RUNTIME_AREA_DEFINITIONS = [
  ...PHI_PUBLIC_RUNTIME_AREA_DEFINITIONS,
  ...PHI_APP_RUNTIME_AREA_DEFINITIONS,
  ...PHI_ACCOUNTING_RUNTIME_AREA_DEFINITIONS,
  ...PHI_ADMIN_RUNTIME_AREA_DEFINITIONS,
  ...PHI_EDITOR_RUNTIME_AREA_DEFINITIONS,
  ...PHI_BUILDER_RUNTIME_AREA_DEFINITIONS,
  ...PHI_INTRA_RUNTIME_AREA_DEFINITIONS,
] satisfies readonly PhiCmsAreaDefinition[];

const PHI_RUNTIME_AREA_BASE_MODULE_IDS = new Set<string>(
  PHI_ALL_RUNTIME_AREA_DEFINITIONS.map(({ baseModuleId }) => baseModuleId),
);

export function isPhiRuntimeAreaBaseModuleId(moduleId: string) {
  return PHI_RUNTIME_AREA_BASE_MODULE_IDS.has(moduleId);
}

const PHI_RUNTIME_AREA_DEFINITION_BY_AREA = new Map(
  PHI_ALL_RUNTIME_AREA_DEFINITIONS.map((definition) => [definition.area, definition] as const),
);

export function resolvePhiRuntimeAreaDefinition(area: PhiCmsAreaDefinition["area"]) {
  const definition = PHI_RUNTIME_AREA_DEFINITION_BY_AREA.get(area);
  if (!definition) {
    throw new Error(`Area "${area}" has no runtime definition.`);
  }
  return definition;
}
