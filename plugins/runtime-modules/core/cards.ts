import "server-only";

import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../gateway/tr";
import { definePhiRuntimeModuleLabelSet, getPhiLabelSet } from "../../../gateway/label-set";
import { PHI_CORE_RUNTIME_MODULE_IDENTITY } from "./ids";
import { readPhiSiteRuntime } from "../../../gateway/site-runtime";
import { logRuntimeEvent } from "../../../net/log";
import { PHI_VIEWER_ACCESS_SITE_MAINTENANCE, canPhiViewerAccess } from "../../../types/access";
import {
  createPhiDashboardCardId,
  type PhiDashboardCardContext,
  type PhiDashboardCardDescriptor,
  type PhiDashboardCardId,
  type PhiDashboardCardPayload,
  type PhiDashboardCardProvider,
} from "../../../types/dashboard-cards";
import { PHI_CORE_RUNTIME_MODULE_ID } from "./ids";

/**
 * The runtime the Site itself is running in.
 *
 * It belongs to the platform Module rather than to Observability, and the reason is who sees it: the
 * Admin Dashboard showed this figure to every administrator, and Observability is gated on Site
 * maintenance. Moving the card there would have taken it away from most of the people who had it, which is a
 * change nobody asked for. What the figure is has not changed either -- the card resolves in the Site
 * process, which is the process this uptime is of.
 */

const PHI_CORE_DASHBOARD_CARD_LABEL_SET = definePhiRuntimeModuleLabelSet(PHI_CORE_RUNTIME_MODULE_IDENTITY, {
  key: "cards:core-runtime",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    runtime_eyebrow: "Runtime",
    uptime_title: "Server uptime",
    uptime_description: "Server process uptime",
    uptime_meta: "Running on the current worker",
    memory_title: "Memory",
    memory_description: "Resident memory of this Site and of Core over the last six hours",
    memory_waiting: "Waiting for the first measurements, taken every five minutes",
    memory_site: "Site",
    memory_core: "Core",
    memory_unit: "MiB",
    runtime_core: "Core",
    runtime_ui: "@phis/ui",
    runtime_site_instance: "Site instance",
    runtime_core_instance: "Core instance",
  },
});

const PHI_CORE_UPTIME_CARD_ID = createPhiDashboardCardId(PHI_CORE_RUNTIME_MODULE_ID, "uptime");
const PHI_CORE_MEMORY_CARD_ID = createPhiDashboardCardId(PHI_CORE_RUNTIME_MODULE_ID, "memory");

/** Measurements arrive every five minutes (Core's `phis.runtime_metric_samples`), so a figure older than that is old. */
const PHI_CORE_MEMORY_STALENESS_SECONDS = 300;
const BYTES_PER_MIB = 1024 * 1024;

function readLabels(context: PhiDashboardCardContext) {
  const options: PhiGlobalTranslatorOptions = {
    apiBaseUrl: context.apiBaseUrl,
    internalToken: context.internalToken,
    locale: context.locale,
  };
  return getPhiLabelSet(options, PHI_CORE_DASHBOARD_CARD_LABEL_SET);
}

function formatUptime(totalSeconds: number) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  if (seconds < 60) {
    return `${seconds}s`;
  }

  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);

  if (days > 0) {
    return `${days}d ${hours}h`;
  }

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  return `${minutes}m`;
}

/** The moments both series state, in MiB: a line that had a gap would be a decision the card should not make. */
async function resolveMemoryCard(
  cardId: PhiDashboardCardId,
  context: PhiDashboardCardContext,
): Promise<PhiDashboardCardPayload> {
  const labels = await readLabels(context);
  const runtime = await readPhiSiteRuntime({
    apiBaseUrl: context.apiBaseUrl,
    internalToken: context.internalToken,
    siteKey: context.siteKey,
    cookieHeader: context.cookieHeader,
  });
  const coreByMoment = new Map(runtime.core.map((sample) => [sample.at, sample.rssBytes]));
  const points = runtime.site.flatMap((sample) => {
    const core = coreByMoment.get(sample.at);
    return core === undefined ? [] : [{ at: sample.at, values: [sample.rssBytes / BYTES_PER_MIB, core / BYTES_PER_MIB] }];
  });
  const latest = points[points.length - 1];
  const mib = (value: number) => `${Math.round(value)} ${labels.memory_unit}`;
  return {
    cardId,
    ...(latest
      ? {
        value: `${labels.memory_site} ${mib(latest.values[0]!)} \u00b7 ${labels.memory_core} ${mib(latest.values[1]!)}`,
        series: {
          labels: [labels.memory_site, labels.memory_core],
          unit: labels.memory_unit,
          points: points.map((point) => ({ at: point.at, values: point.values.map((value) => Math.round(value * 10) / 10) })),
        },
      }
      : { description: labels.memory_waiting }),
    error: null,
    resolvedAt: new Date().toISOString(),
  };
}

/**
 * What runs: the versions and the instances, for those who may read the runtime route (Site maintenance).
 * Everybody else sees the card as it always was; the route would refuse them. So does the card where the read fails.
 */
async function resolveUptimeMeta(
  labels: Awaited<ReturnType<typeof readLabels>>,
  context: PhiDashboardCardContext,
): Promise<string> {
  if (!canPhiViewerAccess(context.viewer, PHI_VIEWER_ACCESS_SITE_MAINTENANCE)) return labels.uptime_meta;
  /*
   * The versions are an addition to the card, not its figure: Core being slow or refusing the runtime route
   * must not take the uptime down with it, which is the Site's own and needs no answer from Core.
   */
  let runtime: Awaited<ReturnType<typeof readPhiSiteRuntime>>;
  try {
    runtime = await readPhiSiteRuntime({
      apiBaseUrl: context.apiBaseUrl,
      internalToken: context.internalToken,
      siteKey: context.siteKey,
      cookieHeader: context.cookieHeader,
    });
  } catch (error) {
    logRuntimeEvent("warn", "dashboard.cards.uptime_runtime_failed", {
      message: "The runtime versions of the uptime card could not be read; showing the plain card.",
      pluginKey: PHI_CORE_RUNTIME_MODULE_ID,
      error,
    });
    return labels.uptime_meta;
  }
  return [
    `${labels.runtime_core} ${runtime.coreVersion}`,
    ...(runtime.uiVersion ? [`${labels.runtime_ui} ${runtime.uiVersion}`] : []),
    `${labels.runtime_site_instance} ${runtime.siteInstance}`,
    `${labels.runtime_core_instance} ${runtime.coreInstance}`,
  ].join(" \u00b7 ");
}

export const PHI_CORE_RUNTIME_MODULE_DASHBOARD_CARDS: PhiDashboardCardProvider = {
  async listCards(context): Promise<readonly PhiDashboardCardDescriptor[]> {
    const labels = await readLabels(context);
    return [{
      cardId: PHI_CORE_UPTIME_CARD_ID,
      form: "stat",
      eyebrow: labels.runtime_eyebrow,
      title: labels.uptime_title,
      description: labels.uptime_description,
      mark: "antd:dashboard",
    }, {
      cardId: PHI_CORE_MEMORY_CARD_ID,
      form: "series",
      eyebrow: labels.runtime_eyebrow,
      title: labels.memory_title,
      description: labels.memory_description,
      mark: "antd:dashboard",
      // The figures come from a route for Site maintainers; a card others could not read would only fail.
      accessPolicy: PHI_VIEWER_ACCESS_SITE_MAINTENANCE,
      staleness: PHI_CORE_MEMORY_STALENESS_SECONDS,
    }];
  },

  async resolveCard(cardId: PhiDashboardCardId, context): Promise<PhiDashboardCardPayload> {
    if (cardId === PHI_CORE_MEMORY_CARD_ID) {
      return resolveMemoryCard(cardId, context);
    }
    if (cardId !== PHI_CORE_UPTIME_CARD_ID) {
      throw new Error(`Unknown Core Dashboard card "${cardId}".`);
    }
    const labels = await readLabels(context);
    return {
      cardId,
      value: formatUptime(process.uptime()),
      description: labels.uptime_description,
      meta: await resolveUptimeMeta(labels, context),
      error: null,
      resolvedAt: new Date().toISOString(),
    };
  },
};
