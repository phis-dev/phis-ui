import { trWidgetText } from "../../../../../server-helpers/translate";
import type { PhiTextSource } from "../../../../../helpers/text-source";
import type { PhiBlockRuntime, PhiServerBlockBaseProps } from "../../../../../types";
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
 * Masked, translated, filled -- the order `helpers/text-placeholders.ts` sets out.
 *
 * Seven fields here take a sentence a Preset wrote, and a Preset writes `{site.name}` rather than any
 * one Site's name. Translating first and never filling left the braces standing; masking first keeps
 * `{year}` out of the translator's hands, which would otherwise hand back `{Jahr}`.
 */
async function translateLabel(
  locale: string | undefined,
  value: string | undefined,
  runtime: PhiBlockRuntime | undefined,
  translate: boolean,
  /** Whose words these are, which decides the store (`helpers/text-source.ts`). */
  textSource: PhiTextSource | undefined,
  /** The text's own values, which stand in it as `%1` onwards and are never translated. */
  values: readonly string[] = [],
) {
  if (!value) {
    return undefined;
  }

  const masked = maskPhiTextPlaceholders(value, values.length);
  const translated = translate ? await trWidgetText(locale, masked.text, textSource) : masked.text;
  return resolvePhiTextPlaceholders(translated, masked.names, runtime, values);
}

/**
 * Translates and fills the sentences, then hands the drawing to the Client (`client.tsx`), which is the one
 * rendering of this Widget -- the Builder's canvas draws the same component, so a look is changed once.
 */
export async function PhiDescriptionWidget({
  labels,
  config,
  runtime,
  translate,
}: PhiDescriptionWidgetProps & { translate: boolean }) {
  const locale = runtime?.locale.current;
  // Six translations of one Widget, asked together rather than one after another.
  const [eyebrow, title, description, asideTitle, footer, asideEntries] = await Promise.all([
    translateLabel(locale, labels.eyebrow ?? config?.eyebrow, runtime, translate, config?.textSource),
    translateLabel(locale, labels.title ?? config?.title, runtime, translate, config?.textSource),
    translateLabel(locale, labels.description ?? config?.description, runtime, translate, config?.textSource),
    translateLabel(locale, labels.asideTitle ?? config?.asideTitle, runtime, translate, config?.textSource),
    translateLabel(locale, labels.footer ?? config?.footer, runtime, translate, config?.textSource),
    Promise.all(
      (labels.asideItems ?? config?.asideItems ?? []).map(async (entry) => ({
        ...entry,
        // The values are filled in already; the Client must not substitute `%1` a second time.
        values: undefined,
        text: await translateLabel(locale, entry.text, runtime, translate, config?.textSource, entry.values),
      })),
    ),
  ]);
  const asideItems = asideEntries.flatMap((entry): PhiBulletListEntry[] => (entry.text ? [{ ...entry, text: entry.text }] : []));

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
