"use client";

import { useCallback, useMemo } from "react";

import type { PhiCmsInstanceId } from "../../../../../types/cms-instance-id";
import type { PhiCollectionViewBindingModel } from "../../../../../types/collection-provider";
import type {
  PhiCmsCollectionCardPresentation,
  PhiCmsCollectionLeadingCard,
} from "../../../../../types/core-widget-placements";
import type { PhiCmsCollectionViewWidgetConfig } from "../../../../../types/collection-view-widget";
import { PhiAlertControl } from "../../../../../components/controls/phi-alert-control";
import { PhiCollectionViewControl } from "../../../../../components/controls/phi-collection-view-control";
import { usePhiCollectionReorder } from "../../../../../components/controls/phi-collection-reorder-context";
import { PhiEmptyControl } from "../../../../../components/controls/phi-empty-control";
import { PhiTextControl } from "../../../../../components/controls/phi-text-control";
import { PhiCardWidgetClient, type PhiCardWidgetClientConfig } from "../../../../../components/widgets/shared/card-body-client";
import { PHI_SURFACE_CARD } from "../../../../../helpers/surface-presets";
import { resolvePhiImagePresentation } from "../../../../../components/media/image-presentation";
import { normalizePhiCssSize } from "../../../../../components/layouts/phi-layout-contract";
import { usePhiSearchDraft } from "../../../../../components/widgets/client/shared/phi-search-draft";
import { PhiBulletListControl } from "../../../../../components/controls/phi-bullet-list-control";
import { usePhiRecordLinks } from "../../../../../components/widgets/client/shared/phi-record-links";
import { isPhiSamePageHref, type PhiRecordLink } from "../../../../../helpers/record-links";
import {
  buildPhiBulletListTree,
  readPhiBulletListEntries,
} from "../../../../../components/widgets/shared/bullet-list-vocabulary";

/**
 * A Collection drawn as Cards.
 *
 * Nothing here is new: the Collection control already lays items out and paginates them, and the Card
 * Widget already knows what a card looks like. What sat between them was the one thing neither could
 * know -- which field of a row is the title -- and that is now stated in the Widget's configuration,
 * where the rest of the presentation lives.
 *
 * So an Add-on with rows to show writes no interface at all: it registers this View for its resource
 * and says which paths mean what. A resource that outgrows the mapping ships its own View instead,
 * which is one field in its registration -- the Media library is what that looks like.
 */

/**
 * How narrow a column of cards may get before it stops being one.
 *
 * The Collection control defaults to the width a Media tile wants -- a small square with no words in it
 * -- and a card at that width wraps its text a word at a time and reads as a column of syllables. A card
 * is mostly language, so its floor is set by the shortest line worth reading rather than by a thumbnail.
 *
 * Still a floor and not a width: the grid fills the row with equal columns from here upwards, so a wide
 * page gets more cards rather than wider ones, and a narrow one gets a single column instead of a
 * squeezed pair.
 */
const CARD_MIN_COLUMN_WIDTH = 260;

/* A dot path, because a provider's rows are documents and the interesting field is often one level in. */
function readValue(item: Record<string, unknown>, path: string) {
  return path.split(".").reduce<unknown>(
    (current, key) => (current && typeof current === "object"
      ? (current as Record<string, unknown>)[key]
      : undefined),
    item,
  );
}

function readPath(item: Record<string, unknown>, path: string | undefined) {
  if (!path) {
    return undefined;
  }
  // Anything that is not a string or a number is not a label and is left alone.
  const value = readValue(item, path);
  return typeof value === "string" || typeof value === "number" ? String(value) : undefined;
}

/**
 * A row's mark as an icon name: a name stays a name, and a Site path -- a Media delivery path -- is drawn
 * as the picture it points at. A foreign address is not a mark the house draws.
 */
function readIconName(value: string | undefined) {
  if (!value) return undefined;
  if (value.startsWith("/")) return `asset:${value}`;
  return /^[a-z]+:\/\//iu.test(value) ? undefined : value;
}

function readTruth(item: Record<string, unknown>, path: string | undefined) {
  if (!path) return false;
  const value = readValue(item, path);
  return value === true || value === "true" || value === 1;
}

/*
 * The field a card reads: the configured path, or -- only where none is configured -- the conventional
 * fields. A configured path that finds nothing shows nothing; falling back to `name` would hide that the
 * path is wrong behind a card that looks right.
 */
function readConfiguredOr(item: Record<string, unknown>, path: string | undefined, ...conventional: string[]) {
  if (path) return readPath(item, path);
  for (const candidate of conventional) {
    const value = readPath(item, candidate);
    if (value !== undefined) return value;
  }
  return undefined;
}

/**
 * Where a row's links lead, and the page they are drawn on (`usePhiRecordLinks`): a field holds an address,
 * or a `PhiLinkTarget` the Site resolves for this page. `null` is no link -- nothing named, a Page that does
 * not resolve, or one not answered yet.
 */
type PhiCardRowLinks = {
  resolve: (value: unknown) => PhiRecordLink | null;
  pathname: string;
};

/* The link fields of a View's rows as they stand, for the Pages among them to be asked about at once. */
function readLinkValues(items: readonly Record<string, unknown>[], card: PhiCmsCollectionCardPresentation | undefined) {
  const paths = [card?.href, card?.actionHref].filter((path): path is string => Boolean(path));
  return items.flatMap((item) => paths.map((path) => readValue(item, path)));
}

function buildCard(item: Record<string, unknown>, card: PhiCmsCollectionCardPresentation | undefined, links: PhiCardRowLinks) {
  const labels = {
    eyebrow: readPath(item, card?.eyebrow),
    title: readConfiguredOr(item, card?.title, "name", "title"),
    subtitle: readPath(item, card?.subtitle),
    description: readConfiguredOr(item, card?.description, "description"),
    meta: readPath(item, card?.meta),
    actionLabel: readPath(item, card?.actionLabel),
    value: readPath(item, card?.value),
    badge: readPath(item, card?.badge),
    price: readPath(item, card?.price),
    pricePeriod: readPath(item, card?.pricePeriod),
    priceYearly: readPath(item, card?.priceYearly),
    pricePeriodYearly: readPath(item, card?.pricePeriodYearly),
    priceReference: readPath(item, card?.priceReference),
    priceDescription: readPath(item, card?.priceDescription),
    priceDescriptionYearly: readPath(item, card?.priceDescriptionYearly),
  };
  /*
   * Two pictures with two jobs, and the fallbacks say which is which. A cover opens the card and takes
   * the width it is given; a mark sits beside the title and is read at one size. Falling the cover back
   * to the icon turned every icon into a poster.
   */
  const imageUrl = readConfiguredOr(item, card?.imageUrl, "coverUrl", "imageUrl");
  const link = card?.href ? links.resolve(readValue(item, card.href)) : null;
  const href = link?.href;
  /*
   * The button leads on, never back: one whose address is the page it is drawn on -- the same path, query
   * and fragment aside -- would only reload it, so a row whose details are this page draws none.
   */
  const actionLink = card?.actionHref ? links.resolve(readValue(item, card.actionHref)) : null;
  const origin = typeof window === "undefined" ? null : window.location.origin;
  const action = actionLink && !isPhiSamePageHref(actionLink.href, links.pathname, origin) ? actionLink : null;
  const config: PhiCardWidgetClientConfig = {
    /* How the cards are set is the View's, one look for all of them; what each says and where it leads is its row's. */
    surface: card?.surface ?? PHI_SURFACE_CARD,
    image: imageUrl
      ? {
          presentation: resolvePhiImagePresentation({ sourceKind: "url", sourceUrl: imageUrl }),
          source: "url",
          alt: labels.title ?? "",
        }
      : null,
    iconName: readIconName(readConfiguredOr(item, card?.icon, "icon")),
    ...(link ? { href: link.href, newTab: link.newTab, external: link.external } : {}),
    /*
     * The button stands above the card's link, a link of its own and never one inside it (`card-body-client.tsx`); a
     * row without words for it draws none.
     */
    action: action
      ? {
          href: action.href,
          newTab: action.newTab,
          external: action.external,
          ...(card?.actionVariant ? { variant: card.actionVariant } : {}),
          ...(card?.actionGradient ? { gradient: card.actionGradient } : {}),
        }
      : null,
    ...(card?.variant ? { variant: card.variant } : {}),
    ...(card?.body ? { body: card.body } : {}),
    highlight: readTruth(item, card?.highlight),
    ...(card?.billingPeriod ? { billingPeriod: card.billingPeriod } : {}),
    ...(card?.badgeStyle ? { badgeStyle: card.badgeStyle } : {}),
    ...(card?.badgeGradient ? { badgeGradient: card.badgeGradient } : {}),
    // Only a card that leads somewhere answers the pointer, as a placed Card does (`card/server.tsx`).
    ...(href && card?.hoverEffect ? { hoverEffect: card.hoverEffect } : {}),
  };
  /* A plan's features are a list in the row, drawn as a plan card's list is drawn on a page. */
  const features = card?.body === "plan" && card.features
    ? readPhiBulletListEntries(readValue(item, card.features)).filter((entry) => Boolean(entry.text))
    : [];
  const listContent = features.length > 0 ? (
    <PhiBulletListControl items={buildPhiBulletListTree(features, (entry) => entry.text)} />
  ) : null;
  return { labels, config, listContent };
}

/**
 * How a leading card is drawn: through the View's own mapping, each part read from the field the Card
 * Widget names it by. A leading card is written in the card's words (`PhiCmsCollectionLeadingCard`), so the
 * paths are fixed while everything else -- body, Surface, band, button look, billing period -- is the
 * View's, as for every row. One way of drawing a card, whether its words come from a row or from the config.
 */
function readLeadingCardPresentation(card: PhiCmsCollectionCardPresentation | undefined): PhiCmsCollectionCardPresentation {
  return {
    ...card,
    eyebrow: "eyebrow",
    title: "title",
    subtitle: "subtitle",
    description: "description",
    meta: "meta",
    imageUrl: "imageUrl",
    icon: "icon",
    value: "value",
    href: "linkTarget",
    actionLabel: "actionLabel",
    actionHref: "actionLinkTarget",
    highlight: "highlight",
    badge: "badge",
    price: "price",
    pricePeriod: "pricePeriod",
    priceYearly: "priceYearly",
    pricePeriodYearly: "pricePeriodYearly",
    priceReference: "priceReference",
    priceDescription: "priceDescription",
    priceDescriptionYearly: "priceDescriptionYearly",
    features: "features",
  };
}

/* One empty list, so the links asked about do not change while no leading card is shown. */
const NO_LEADING_CARDS: readonly PhiCmsCollectionLeadingCard[] = [];

/**
 * The leading cards drawn now (COLLECTIONS.md, "Leading cards"): with the rows once the provider has
 * answered, on the first page, while no search text narrows the rows and no drag reordering is offered.
 * They stand outside every tool -- a search does not find them, the pager does not count them, a drag
 * does not move them -- so where a tool is at work they are not shown rather than shown out of place.
 */
function selectLeadingCards({
  cards,
  answered,
  page,
  search,
  reordering,
}: {
  cards: readonly PhiCmsCollectionLeadingCard[] | undefined;
  answered: boolean;
  page: number;
  search: string | undefined;
  reordering: boolean;
}): readonly PhiCmsCollectionLeadingCard[] {
  if (!cards || cards.length === 0 || !answered || reordering) return NO_LEADING_CARDS;
  if (page !== 1 || (search ?? "").trim()) return NO_LEADING_CARDS;
  return cards;
}

export function PhiCardCollectionViewBinding({
  config,
  binding,
  widgetId,
}: {
  config: PhiCmsCollectionViewWidgetConfig;
  binding: PhiCollectionViewBindingModel;
  labels?: unknown;
  widgetId?: PhiCmsInstanceId | null;
}) {
  void widgetId;
  const { presentation, features } = config;
  const items = useMemo(
    () => (binding.data?.items ?? []) as Record<string, unknown>[],
    [binding.data?.items],
  );
  const { setQuery } = binding;
  const onSearchChange = useCallback(
    (search: string) => setQuery((current) => ({ ...current, page: 1, search })),
    [setQuery],
  );
  const { draft: searchDraft, setDraft: setSearchDraft } = usePhiSearchDraft({
    query: binding.query.search ?? "",
    onQueryChange: onSearchChange,
    debounceMs: 250,
  });

  const reorder = usePhiCollectionReorder();
  const leadingCards = selectLeadingCards({
    cards: presentation.leadingCards,
    answered: binding.data != null,
    page: binding.query.page ?? 1,
    search: binding.query.search,
    reordering: reorder != null,
  });
  const leadingPresentation = useMemo(() => readLeadingCardPresentation(presentation.card), [presentation.card]);
  const linkValues = useMemo(() => [
    ...readLinkValues(leadingCards as readonly Record<string, unknown>[], leadingPresentation),
    ...readLinkValues(items, presentation.card),
  ], [items, leadingCards, leadingPresentation, presentation.card]);
  const links = usePhiRecordLinks(linkValues);
  const leading = leadingCards.map((leadingCard) => {
    const card = buildCard(leadingCard as Record<string, unknown>, leadingPresentation, links);
    return (
      <PhiCardWidgetClient
        key={`leading:${leadingCard.key}`}
        labels={card.labels}
        config={card.config}
        listContent={card.listContent}
      />
    );
  });
  const rows = items.map((item, index) => {
    const card = buildCard(item, presentation.card, links);
    return (
      <PhiCardWidgetClient
        key={readPath(item, "id") ?? readPath(item, "slug") ?? String(index)}
        labels={card.labels}
        config={card.config}
        listContent={card.listContent}
      />
    );
  });

  return (
    <PhiCollectionViewControl
      title={presentation.title}
      description={presentation.description}
      mode={presentation.mode}
      {...(presentation.gap ? { gap: presentation.gap } : {})}
      minColumnWidth={presentation.minColumnWidth ?? CARD_MIN_COLUMN_WIDTH}
      filters={features.search?.enabled && features.tools?.mode !== "external" ? (
        <PhiTextControl
          inputType="search"
          value={searchDraft}
          placeholder={features.search.placeholder}
          ariaLabel={features.search.placeholder ?? "Search"}
          onChange={(value) => setSearchDraft(value ?? "")}
          style={{
            flex: "1 1 12rem",
            minWidth: normalizePhiCssSize(features.search.minWidth) ?? "10rem",
          }}
          size={presentation.controlSize}
        />
      ) : null}
      diagnostics={binding.error ? (
        <PhiAlertControl level="error" title={binding.error} />
      ) : null}
      body={items.length === 0 && leading.length === 0 && !binding.loading ? (
        <PhiEmptyControl description={presentation.emptyDescription ?? "Nothing here yet."} />
      ) : undefined}
      items={[...leading, ...rows]}
      pagination={features.pagination?.enabled === false ? null : {
        page: binding.query.page ?? 1,
        pageSize: binding.query.pageSize ?? features.pagination?.pageSize ?? 20,
        total: binding.data?.total ?? 0,
        ...(features.pagination?.compact === undefined
          ? {}
          : { simple: features.pagination.compact }),
        showSizeChanger: (features.pagination?.pageSizes?.length ?? 0) > 0,
        ...(features.pagination?.pageSizes === undefined
          ? {}
          : { pageSizeOptions: features.pagination.pageSizes }),
        onChange: (page: number, pageSize: number) =>
          binding.setQuery((current) => ({ ...current, page, pageSize })),
      }}
    />
  );
}
