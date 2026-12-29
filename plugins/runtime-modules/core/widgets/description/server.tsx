import { trWidgetTexts } from "../../../../../server-helpers/translate";
import type { PhiTextTranslation } from "../../../../../helpers/text-translation";
import type { PhiServerBlockBaseProps } from "../../../../../types";
import { maskPhiTextPlaceholders, resolvePhiTextPlaceholders } from "../../../../../helpers/text-placeholders";
import type { PhiCmsDescriptionWidgetConfig } from "./config";
import type { PhiBulletListEntry } from "../../../../../components/widgets/shared/bullet-list-vocabulary";
import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import { PhiRuntimeModuleRenderClientHost } from "../../../../../components/runtime/runtime-module-render-client-manifest";

export type PhiDescriptionWidgetLabels = {
  eyebrow?: string;
  title?: string;
  description?: string;
  asideTitle?: string;
  asideItems?: PhiBulletListEntry[];
  footer?: string;
};

export type PhiDescriptionWidgetProps = PhiServerBlockBaseProps<
  PhiDescriptionWidgetLabels,
  PhiCmsDescriptionWidgetConfig
>;

/**
 * Translates and fills the sentences, then hands the drawing to the Client (`client.tsx`), which is the one
 * rendering of this Widget -- the Builder's canvas draws the same component, so a look is changed once.
 *
 * Masked, translated, filled -- the order `helpers/text-placeholders.ts` sets out. Every field here takes a
 * sentence a Preset wrote, and a Preset writes `{site.name}` rather than any one Site's name. Translating
 * first and never filling left the braces standing; masking first keeps `{year}` out of the translator's
 * hands, which would otherwise hand back `{Jahr}`. The sentences go together, in one request: a Widget read
 * only in stored translations stands whole in one language or the other.
 */
export async function PhiDescriptionWidget({
  labels,
  config,
  runtime,
  translate,
}: PhiDescriptionWidgetProps & { translate: PhiTextTranslation }) {
  const entries = labels.asideItems ?? config?.asideItems ?? [];
  const sources: Array<{ text: string | undefined; values?: readonly string[] }> = [
    { text: labels.eyebrow ?? config?.eyebrow },
    { text: labels.title ?? config?.title },
    { text: labels.description ?? config?.description },
    { text: labels.asideTitle ?? config?.asideTitle },
    { text: labels.footer ?? config?.footer },
    // An entry's own values stand in it as `%1` onwards and are never translated.
    ...entries.map((entry) => ({ text: entry.text, values: entry.values })),
  ];
  const masked = sources.map(({ text, values }) => maskPhiTextPlaceholders(text ?? "", values?.length ?? 0));
  const translated = await trWidgetTexts(
    runtime?.locale.current, masked.map((entry) => entry.text), config?.textSource, translate, runtime,
  );
  const [eyebrow, title, description, asideTitle, footer, ...entryTexts] = sources.map(({ text, values }, index) => text
    ? resolvePhiTextPlaceholders(translated[index] ?? masked[index]!.text, masked[index]!.names, runtime, values ?? [])
    : undefined);
  // The values are filled in already; the Client must not substitute `%1` a second time.
  const asideItems = entries.flatMap((entry, index): PhiBulletListEntry[] => {
    const text = entryTexts[index];
    return text ? [{ ...entry, values: undefined, text }] : [];
  });

  return (
    <PhiRuntimeModuleRenderClientHost
      type={PhiCmsWidgetType.Description}
      componentProps={{
        labels: { eyebrow, title, description, asideTitle, asideItems, footer },
        config: { tone: config?.tone, asideList: config?.asideList },
      }}
    />
  );
}
