import type { PhiCountLabel } from "../../../helpers/translation-format";
import type { PhiRuntimeModuleCategory } from "../../../constants/runtime-module-categories";
import { PHI_CMS_AREAS, type PhiCmsAreaKey } from "../../../constants/cms-areas";

export type PhiBuilderModulesPageLabels = {
  columns: {
    active: string;
    title: string;
    description: string;
    category: string;
    eligibleAreas: string;
  };
  actions: {
    details: string;
  };
  footer: {
    modules: PhiCountLabel;
  };
  categories: Record<PhiRuntimeModuleCategory, string>;
  /** Each Area's name, by key; the defaults are the registry's labels. */
  areas: Record<PhiCmsAreaKey, string>;
  detail: {
    title: string;
    field: string;
    value: string;
    moduleId: string;
    activeAreas: string;
    baseModule: string;
    yes: string;
    no: string;
  };
  filter: {
    area: string;
    allAreas: string;
    showFoundation: string;
  };
  /** A Module this Site activates and this build does not have. */
  missing: {
    category: string;
    hint: string;
  };
  /** An installed Module whose server half this Site does not provide; %1 names what is missing. */
  serverUnavailable: {
    category: string;
    hint: string;
  };
  /** What switching a Module off stops drawing. */
  usage: {
    title: string;
    intro: string;
    area: string;
    where: string;
    blocks: string;
    shell: string;
    /** The row said when the Module switched off is Public's last Auth UI provider. */
    signIn: string;
    confirm: string;
    cancel: string;
    /** The Table's footer; %1 the places listed. */
    footer: PhiCountLabel;
  };
  /** The one question enabling a Module can ask: a Public address it wants is taken. */
  publicRoutes: {
    title: string;
    intro: string;
    page: string;
    wanted: string;
    heldBy: string;
    /** Whether what holds the address answers on it today, which decides what moving it costs. */
    status: string;
    live: string;
    notLive: string;
    address: string;
    assign: string;
    cancel: string;
    /** The Table's footer; %1 the addresses listed. */
    footer: PhiCountLabel;
  };
};

export const PHI_BUILDER_MODULES_PAGE_DEFAULT_LABELS: PhiBuilderModulesPageLabels = {
  columns: {
    active: "Active",
    title: "Module",
    description: "Description",
    category: "Category",
    eligibleAreas: "Eligible areas",
  },
  actions: {
    details: "Details",
  },
  footer: {
    modules: { one: "%1 module", other: "%1 modules" },
  },
  categories: {
    foundation: "Foundation",
    workspace: "Workspace",
    content: "Content",
    media: "Media",
    commerce: "Commerce",
    identity: "Identity",
    communication: "Communication",
    events: "Events",
    analytics: "Analytics",
    integration: "Integration",
    operations: "Operations",
    other: "Other",
  },
  areas: Object.fromEntries(PHI_CMS_AREAS.map((area) => [area.key, area.label])) as Record<PhiCmsAreaKey, string>,
  detail: {
    title: "Module details",
    field: "Field",
    value: "Value",
    moduleId: "Module id",
    activeAreas: "Active areas",
    baseModule: "Area Base module",
    yes: "Yes",
    no: "No",
  },
  filter: {
    area: "Area",
    allAreas: "All areas",
    showFoundation: "Foundations",
  },
  missing: {
    category: "Not in this build",
    hint: "This Site activates the Module, this build does not have it. The next save drops it.",
  },
  serverUnavailable: {
    category: "Server part missing",
    hint: "The server does not provide what this Module needs (%1), so it runs in no Area. It switches on once the server does.",
  },
  usage: {
    title: "This Module draws on pages",
    intro:
      "Switching it off leaves these blocks in place and stops drawing them. They come back when the Module comes back; nothing is deleted.",
    area: "Area",
    where: "Page",
    blocks: "Blocks",
    shell: "Area shell",
    signIn:
      "Sign-in: nobody can sign in any more, and signed-in people stay signed in. " +
      "Run phis auth restore-preset --site <site key> on the server to bring it back.",
    confirm: "Switch off anyway",
    cancel: "Keep it on",
    footer: { one: "%1 place draws it", other: "%1 places draw it" },
  },
  publicRoutes: {
    title: "Public addresses are taken",
    intro:
      "This Module wants Public addresses that already answer. Give each one another address, or cancel and leave the Module switched off.",
    page: "Page",
    wanted: "Wanted",
    heldBy: "Taken by",
    status: "Status",
    live: "Live",
    notLive: "Not published yet",
    address: "Address",
    assign: "Enable with these addresses",
    cancel: "Cancel",
    footer: { one: "%1 address taken", other: "%1 addresses taken" },
  },
};
