import type { PhiBulletListEntry, PhiBulletListStyle } from "../components/widgets/shared/bullet-list-vocabulary";
import type {
  PhiMarkdownImageAspectRatio,
  PhiMarkdownImageFloatWidth,
} from "../components/widgets/shared/markdown-image-vocabulary";
import type { PhiMarkdownFoldSections, PhiMarkdownHeadingSize } from "../components/widgets/shared/markdown-sections";
import type { PhiLetterSpacingStep, PhiTextTransform } from "../components/widgets/config/text-case-vocabulary";
import type { PhiRenderableBlockBase } from "./renderable-block";
import type { PhiTextSource } from "../helpers/text-source";
import type { PhiRuntimeConditionExpression } from "./runtime-condition";
import type { PhiSignalRoute, PhiSignalValue } from "./signals";
import type { PhiCssLength } from "./length";
import type { PhiControlSize } from "./control";
import type { PhiMediaKindValue } from "./media";
import type { PhiCollectionProviderQuery } from "./collection-provider";
import type { PhiProviderResourceSource } from "./runtime-data-provider";
import type { PhiFormId } from "./form-id";
import type { PhiFormWidgetTitleFromRecord } from "../components/forms/form-record-title";
import type { PhiLinkTarget } from "./references";
import type { PhiMediaImageSourceConfig } from "./media";
import type { PhiViewerAccessPolicy } from "./access";
import type { PhiWidgetFontFamilyKey, PhiWidgetFontSizeKey } from "./site-theme";
import type {
  PhiTableQuery,
  PhiTableWidgetConfig,
  PhiTableWidgetFeatures,
  PhiTableWidgetPresentation,
} from "./table-widget";
import type { PhiRecordWidgetConfig, PhiRecordWidgetPresentation } from "./record-widget";
import type { PhiChoiceOptionsConfig, PhiChoiceValueMode } from "../components/widgets/config/choice-shared";
import type { PhiCmsTabBarWidgetConfig } from "../components/widgets/config/stack-tabs";
import type { PhiButtonVariant } from "../components/widgets/config/button-variant";
import type { PhiThemeGradientKey } from "../theme/phi-theme-gradients";
import type { PhiTextTone } from "../components/widgets/config/text-tone";
import type { PhiCommonControlActionKey } from "../components/widgets/label-types/common-controls";
import type { PhiMaskConfig } from "../components/widgets/config/mask";
import type { PhiSpacingScaleKey } from "../components/widgets/config/spacing-options";
import type {
  PhiCardBadgeStyle,
  PhiCardBillingPeriod,
  PhiCardHoverEffect,
  PhiCardVariant,
} from "../components/widgets/shared/card-vocabulary";
import type { PhiSurface } from "./surface";
import type {
  PhiControlBadgeConfig,
  PhiControlConfig,
} from "../components/widgets/config/control-signal-config";

/*
 * What a Module writes when it places a Core Widget.
 *
 * A Page is built from Widgets, and a Module that is not Core builds its Pages from Core's Widgets like
 * everybody else -- by type key, as data, never by importing Core. The type key alone told it nothing
 * about the config that goes with it, so every placement outside Core was an untyped record whose
 * mistakes surfaced as a Widget quietly ignoring a field. These types are what Core promises to read.
 *
 * They are written here and not derived from the parsers, because a parser's output is what the Widget
 * works with -- defaults filled in, runtime fields added -- and a placement is what an author states.
 * `validate-core-widget-placements` holds them to each Widget's Inspector fields, so a field one side
 * gains and the other does not is a failed check rather than drift.
 */

/**
 * The part of a placement every Widget shares, whatever it is.
 *
 * The block base is applied by the slot frame from the node's raw config, not by the Widget, which is
 * why it holds for every Widget alike -- a Widget whose own type forgot it still gets it. Render and
 * debug modes are left out: the renderer sets them, an author does not. Node flags such as
 * `NoTranslate` are not config at all and stay on the node.
 */
export type PhiWidgetPlacementBase = Omit<PhiRenderableBlockBase, "renderMode" | "debugMode"> & {
  /** Shows the Widget only while the condition holds; the renderer evaluates it for every Widget. */
  visibleWhen?: PhiRuntimeConditionExpression;
  signalRoutes?: PhiWidgetPlacementSignalRoutes | null;
  /**
   * Whose words the Widget's text is, which decides the store that translates it (`helpers/text-source.ts`):
   * a Module's Preset states it on every Widget with text (TRANSLATIONS.md, "Widget config text").
   */
  textSource?: PhiTextSource;
};

/** The routes a placement wires. Read-only lists, so a Preset can build them from shared constants. */
export type PhiWidgetPlacementSignalRoutes = {
  emits?: readonly PhiSignalRoute[] | null;
  listens?: readonly PhiSignalRoute[] | null;
};

/** A Control's own settings in a placement; its routes are the envelope's. */
type PhiControlPlacement = Omit<PhiControlConfig, "signalRoutes">;

// Markdown


/** Logical, not left and right: a Site in an RTL locale reads "start" as the right-hand edge. */
export type PhiMarkdownTextAlign = "start" | "center" | "end" | "justify";

/** Which edge the text's pictures stand at, with the words flowing past them; logical like the align. */
export type PhiMarkdownImageFloat = "start" | "end";

export type PhiMarkdownWidgetPlacement = PhiWidgetPlacementBase & {
  /** A section's label above the text, drawn as a Card's eyebrow; translated like the text. */
  eyebrow?: string;
  sourceMode?: "inline" | "url";
  markdown?: string;
  /** A Markdown or text field of the page record shown instead of the Widget's own text. */
  recordField?: string;
  sourceUrl?: string;
  sourceLocale?: string;
  /** Only translations the Site's store holds, the whole text as written where one is missing: legal texts. */
  storedTranslationsOnly?: boolean;
  revalidateSeconds?: number;
  textAlign?: PhiMarkdownTextAlign;
  imageFloat?: PhiMarkdownImageFloat;
  imageFloatWidth?: PhiMarkdownImageFloatWidth;
  imageAspectRatio?: PhiMarkdownImageAspectRatio;
  foldSections?: PhiMarkdownFoldSections;
  faqStructuredData?: boolean;
  /** A copy button on every code block; absent, on (the Widget's `defaultConfig`). */
  codeCopy?: boolean;
  /** How large the headings look: one or two steps under the scale's own; the outline stays. Absent, `normal`. */
  headingSize?: PhiMarkdownHeadingSize;
  textBlockSpacingBefore?: PhiSpacingScaleKey;
  textBlockSpacingAfter?: PhiSpacingScaleKey;
  headingBlockSpacingBefore?: PhiSpacingScaleKey;
  headingBlockSpacingAfter?: PhiSpacingScaleKey;
  tocKey?: string;
  list?: PhiBulletListStyle;
};

// Simple Text

/** The marks a Simple Text can carry, each on or off. */
export const PHI_SIMPLE_TEXT_MARKS = ["bold", "italic", "underline", "strike", "code"] as const;

export type PhiSimpleTextMark = (typeof PHI_SIMPLE_TEXT_MARKS)[number];

export type PhiSimpleTextWidgetPlacement = PhiWidgetPlacementBase & {
  text?: string;
  /** Where the text leads: a Page by identity, or an address elsewhere (`REFERENCES.md`). */
  linkTarget?: PhiLinkTarget;
  /** A link field of the page record that is where the text leads instead of `linkTarget`. */
  linkRecordField?: string;
  icon?: string;
  color?: string;
  fontFamily?: PhiWidgetFontFamilyKey;
  fontSize?: PhiWidgetFontSizeKey;
  tone?: PhiTextTone;
  marks?: PhiSimpleTextMark[];
  /** Capitals for a label; absent, as written. */
  textTransform?: PhiTextTransform;
  /** A spacing step for a label in capitals; absent, normal. */
  letterSpacing?: PhiLetterSpacingStep;
  /** `"preset"` while the words are a Preset's (`helpers/text-source.ts`). */
  textSource?: PhiTextSource;
  /** A text, number or date field of the page record shown instead of the Widget's own text. */
  recordField?: string;
};

// Description

export type PhiDescriptionWidgetPlacement = PhiWidgetPlacementBase & {
  eyebrow?: string;
  title?: string;
  description?: string;
  asideTitle?: string;
  asideItems?: PhiBulletListEntry[];
  asideList?: PhiBulletListStyle;
  footer?: string;
  tone?: PhiTextTone;
  /** `"preset"` while the words are a Preset's (`helpers/text-source.ts`). */
  textSource?: PhiTextSource;
};

// Button

export type PhiButtonWidgetPlacement = PhiWidgetPlacementBase &
  PhiControlPlacement &
  PhiControlBadgeConfig & {
  action?: PhiCommonControlActionKey;
  label?: string;
  tooltip?: string;
  icon?: string;
  value?: string;
  variant?: PhiButtonVariant;
  /** The Theme gradient slot a `gradient` Button is filled with; absent, the first. */
  gradient?: PhiThemeGradientKey;
  linkTarget?: PhiLinkTarget;
  danger?: boolean;
  /** A text field of the page record sent as the signal value instead of `value`. */
  valueRecordField?: string;
  /** A link field of the page record the Button leads to instead of `linkTarget`. */
  linkRecordField?: string;
};

// Image

export type PhiImageWidgetPreviewMode = "none" | "native" | "lightbox";

export type PhiImageWidgetFit = "cover" | "contain" | "fill";

export type PhiImageWidgetSize = {
  width?: number | string;
  height?: number | string;
};

export type PhiImageWidgetPlacement = PhiWidgetPlacementBase & PhiMediaImageSourceConfig & {
  fit?: PhiImageWidgetFit;
  objectPosition?: string;
  title?: string;
  imageSize?: PhiImageWidgetSize;
  mask?: PhiMaskConfig;
  /** A picture field of the page record shown instead of the Widget's own picture. */
  recordField?: string;
};

// Icon

export type PhiIconWidgetPlacement = PhiWidgetPlacementBase & {
  icon?: string;
  color?: string;
};

// Spacer

/** Nothing of its own: a Spacer is its block, and the block is the envelope. */
export type PhiSpacerWidgetPlacement = PhiWidgetPlacementBase;

// HTML

export type PhiHtmlWidgetPlacement = PhiWidgetPlacementBase & {
  html?: string;
  sourceMode?: "inline" | "url";
  sourceUrl?: string;
  sourceLocale?: string;
  revalidateSeconds?: number;
  fontFamily?: PhiWidgetFontFamilyKey;
  fontSize?: PhiWidgetFontSizeKey;
};

// Table

export type PhiTableWidgetPlacement = PhiWidgetPlacementBase & {
  presentation?: Partial<PhiTableWidgetPresentation>;
  features?: PhiTableWidgetFeatures;
  initialQuery?: PhiTableQuery;
  fixedFilters?: PhiTableWidgetConfig["fixedFilters"];
  source?: PhiProviderResourceSource | null;
};

// Record

/** Which row it shows arrives as a signal from a row action; the placement says how to read it. */
export type PhiRecordWidgetPlacement = PhiWidgetPlacementBase & {
  source?: PhiRecordWidgetConfig["source"];
  openActionKey?: PhiRecordWidgetConfig["openActionKey"];
  presentation?: Partial<PhiRecordWidgetPresentation>;
  /** Provider row actions of the source, run on the record shown by their key on `action/activate`. */
  actions?: PhiRecordWidgetConfig["actions"];
  /** A title from the record shown, announced on `recordTitle`, for the Overlay's `title` (TABLES.md). */
  titleFromRecord?: PhiRecordWidgetConfig["titleFromRecord"];
};

// Slot upload

/**
 * Where a file goes: the Add-on, its table and the slot. What the slot takes is the Add-on's schema
 * descriptor's answer and is not placed. Written out here rather than read off the Widget's config,
 * because the Foundation does not import a Module, not even for a type.
 */
export type PhiSlotUploadWidgetPlacement = PhiWidgetPlacementBase & {
  /** What the field is called where it stands; translated like every text written into a config. */
  label?: string;
  /** The Add-on that owns the table, by package name -- `@scope/name`. */
  addon?: string;
  table?: string;
  slot?: string;
  /** Which binding parameter carries the row; `id` where none is named. */
  ownerParam?: string;
};

// Tab bar

export type PhiTabBarWidgetPlacement = PhiWidgetPlacementBase &
  PhiControlPlacement &
  Partial<PhiChoiceOptionsConfig> & {
  value?: string;
  valueMode?: PhiChoiceValueMode;
  placement?: PhiCmsTabBarWidgetConfig["placement"];
};

// Form

/**
 * Whether this placement draws the form's own submit.
 *
 * `inline` draws the button the descriptor describes (`submit`: what it says, where on the grid it
 * stands). `external` draws none: the form is submitted by whoever holds its `submit` capability -- a
 * Button Widget, an Overlay footer, a toolbar -- or by Enter where `submitOnEnter` allows it. Either way
 * there is one path; the button is only one more sender on the same channel.
 *
 * The placement answers this and not the form, because the same form stands on a page of its own with
 * a button under its fields and in a dialog whose footer carries the button.
 */
export type PhiCmsFormWidgetSubmitPlacement = "inline" | "external";

/**
 * A way out of the form, standing where its submit stands.
 *
 * "Forgot password" and "Create account" are not fields and not commands -- they are the two other
 * things a person at a sign-in might want. They belong to the Widget for the same reason the submit
 * does: whether they are offered, and in which column they sit, is the placement's decision. Being in
 * the Widget is also the only way they can line up under the inputs, because the label column is a
 * property of the form's own grid and nothing outside it can read where that column ends.
 */
export type PhiCmsFormWidgetLinkConfig = {
  /** Names the link's label in the form's label set, as `actions.<key>Label`. */
  key: string;
  href: string;
  /** A published Module fact this link depends on, such as `auth.registration`. */
  requiresFeature?: string;
  /** Appends the address's own `next` (the page the visitor was headed for) to `href`, as the sign-in does. */
  carryNext?: boolean;
};

/**
 * An extra button in the submit's row that does not submit: it only says it was pressed.
 *
 * A press sends the Form's `command` output with the button's `key` as its text, through the routes the
 * placement wired for `command` (SIGNALS.md). It cannot submit, reset or close the form -- those stay
 * with their capabilities -- so "Back" in a checkout is one of these and not a Button Widget under the
 * form. Drawn only where the placement's `submit` is `inline`, the way the submit is.
 */
export type PhiCmsFormWidgetActionConfig = {
  /** What the press sends, and the button's identity in the list. Unique within the Widget. */
  key: string;
  /** The words, translated like the Widget's other texts. Absent, the `action`'s label. */
  label?: string;
  /** A common action's label and look (`PHI_COMMON_CONTROL_DEFAULT_LABELS`); its words answer where `label` is absent. */
  action?: PhiCommonControlActionKey;
  /** An icon name, as a Button Widget's. */
  icon?: string;
  variant?: PhiButtonVariant;
};

/**
 * Whether a submit is worth saying out loud, and how.
 *
 * A Form already shows what happened where it stands: an error above the fields, and a success panel
 * where its descriptor has one. That is enough on a Page somebody came to in order to submit it. It is
 * not enough in Settings, where a panel is one of several and a switch that saves on change has nothing
 * to show at all -- the Widget that used to own the profile name reported through the application
 * feedback, and the registered Form that replaced it said nothing.
 *
 * So the placement decides, the way it decides whether there is a submit button: a Form on a Page of
 * its own stays quiet, a Form in a Settings panel reports. `successText` is what a success says where
 * the descriptor says nothing, already translated by whoever placed it. `error: "in-place"` keeps a
 * refused submit in the Form, as the in-place error, while a success is still reported by `mode`.
 */
export type PhiCmsFormWidgetFeedbackConfig = {
  mode: "message" | "notification";
  successText?: PhiCmsFormWidgetSuccessText;
  error?: "in-place";
};

/**
 * What a success says, translated by whoever placed it: a text, or a text with values of the handler's
 * answer in it -- "Confirmed. Sales recorded at the old row since that day: 3.", `3` the
 * `recordedSince` Core answered.
 *
 * The refusal's template (`PhiFormErrorTemplateDescriptor`, FORMS.md "Refusal values") by the same rules,
 * with the words already in the reader's language as every text of this config is: `%1` to `%n` stand for
 * `params` in order, each the name of a top-level field of the answer's body, filled in one pass after the
 * text was translated; a value missing, empty, or neither a string nor a finite number makes it say
 * `otherwise`, which holds no placeholder. Read strictly (`readPhiFormWidgetSuccessText`).
 */
export type PhiCmsFormWidgetSuccessText =
  | string
  | { template: string; params: readonly string[]; otherwise: string };

/**
 * The box the Widget draws around its Form, or none at all.
 *
 * A Form describes fields. Whether it stands in a box is the same kind of question as whether it carries
 * its own submit -- the placement's, not the Form's -- which is why it is configured here and appears in
 * no descriptor. It exists because the box was being built by hand: a client Widget with its own Card,
 * its own inset and, in one revision, its own Ant Design colour variable, standing beside a Form that
 * could not have a box at all. What draws it is `PhiCardControl`, so the Theme's surface shape reaches it
 * through the same component token every other surface reads and the ground and the frame are the
 * Theme's -- nothing here names a colour or a corner.
 *
 * `presentation` is the switch as well as the step: absent, or anything outside the three names, is no
 * box at all -- no ground and no inset -- which is what every Form placed before this one has and keeps.
 * That matters more than it sounds: the Login and its siblings stand in a Split Card half whose Layout
 * already paints a card's ground, so a box there would be a plate inside a plate, and an inset would
 * move the query container the fields are measured in for nothing.
 *
 * The three names are one ladder -- how far the box separates itself from what is behind it -- and each
 * step is stated once. `card` and `panel` deliberately share a ground: the inset already says how deep
 * the box sits, and a second ground would say it again and drift the moment one of the two gains a
 * source the other has not.
 */
export type PhiCmsFormWidgetCardConfig = {
  /**
   * `card` is a box on a Page of its own; `panel` is the same box at the inset of chrome -- a Settings
   * section; `wash` is the quietest filling the Theme has and draws no frame. It is the minimum box
   * for a bare Form Widget in a Page preset.
   */
  presentation: "card" | "panel" | "wash";
  /** A heading in a bar above the fields, already translated by whoever placed the Form. */
  title: string | null;
  /** The box's own inset, where the Theme's answer for this box is not the right one. */
  padding: number | string | null;
};

export type PhiFormWidgetPlacement = PhiWidgetPlacementBase & {
  formId?: PhiFormId | null;
  submit?: PhiCmsFormWidgetSubmitPlacement;
  submitOnEnter?: boolean;
  /** `small` draws the fields, their labels and the submit small (FORMS.md, "Size"); `medium` where unstated. */
  controlSize?: Exclude<PhiControlSize, "large">;
  card?:
    | (Pick<PhiCmsFormWidgetCardConfig, "presentation"> &
        Partial<Omit<PhiCmsFormWidgetCardConfig, "presentation">>)
    | null;
  maxFormWidth?: number | string;
  feedback?: PhiCmsFormWidgetFeedbackConfig | null;
  links?: readonly PhiCmsFormWidgetLinkConfig[];
  /** Extra buttons beside the submit that only send `command` (`PhiCmsFormWidgetActionConfig`). */
  actions?: readonly PhiCmsFormWidgetActionConfig[];
  /** Prepared for the Form Builder: the placement's own settings for the Form it shows. */
  formConfig?: Record<string, unknown>;
  execution?: {
    mode?: "handler" | "signal";
    phase?: "submit" | "confirm";
  };
  source?: PhiProviderResourceSource | null;
  /** Absent is a single-record form; the Form Widget's config says why that is an answer. */
  openActionKey?: string;
  /** A title from the record `source` reads, announced on `recordTitle`, for the Overlay's `title` (FORMS.md). */
  titleFromRecord?: PhiFormWidgetTitleFromRecord | null;
};

// Collection View

export type PhiCmsCollectionViewMode = "grid" | "masonry" | "stack";

export type PhiCmsCollectionFilterControl = "select" | "multi-select" | "cascader";

export type PhiCmsCollectionFilterPresentation = {
  key: string;
  control: PhiCmsCollectionFilterControl;
  placeholder?: string;
  width?: PhiCssLength;
  minWidth?: PhiCssLength;
  actions?: PhiCmsCollectionToolbarActionPresentation[];
};

export type PhiCmsCollectionToolbarActionPresentation = {
  key: string;
  label?: string;
  description?: string;
  icon?: string;
  display?: "icon" | "label" | "icon-label";
  mode?: "normal" | "primary" | "danger";
};

/**
 * Where a card takes each of its parts from, as paths into one item.
 *
 * The Card Widget already knows what a card is -- eyebrow, title, description, meta, a cover, a link --
 * and a Collection already knows how to lay items out. What was missing between them is only this: which
 * field of a row is the title. Stating it here rather than in the provider keeps it where the rest of
 * the presentation lives, so a Site can point the title at another field without anybody writing code,
 * exactly as a Table's columns are chosen from the fields a provider offers.
 *
 * A resource that outgrows this ships its own View instead; that is one field in its registration, and
 * the Media library is the example of a domain that needed one.
 */
export type PhiCmsCollectionCardPresentation = {
  eyebrow?: string;
  title?: string;
  /** A line under the title, smaller: data of the row, as a card placed by hand has none. */
  subtitle?: string;
  description?: string;
  meta?: string;
  /** A path to something already servable: a Media delivery path or a URL. */
  imageUrl?: string;
  /**
   * The mark beside the title or at the top: a field holding an icon name, or a Site path to a picture
   * (a Media delivery path), which the card draws as an `asset:` icon. A cover and a mark are different
   * pictures.
   */
  icon?: string;
  /** The figure of a `stat` card. */
  value?: string;
  /**
   * Where the whole card leads: a path to an address, or to a `PhiLinkTarget` the Site resolves for the page
   * (COLLECTIONS.md, "Links in rows"). A card whose row has none, or whose Page does not resolve, is no link.
   */
  href?: string;
  /**
   * The button's words and where it leads, an address or a `PhiLinkTarget` as `href`; a row without words for
   * it draws no button, and neither does one whose button would lead to the page it is drawn on.
   */
  actionLabel?: string;
  actionHref?: string;
  variant?: PhiCardVariant;
  /** Every card in the View draws this body; `stat` needs `value`, `plan` a `price`. */
  body?: "text" | "stat" | "plan";
  /** A field whose truth marks the card as highlighted. */
  highlight?: string;
  /** The words on the card's band. */
  badge?: string;
  /*
   * How every card of the View is set, in the Card Widget's words (`PhiCmsCardWidgetConfig`) -- not paths: the
   * View's own choice, as `variant` and `billingPeriod` are.
   */
  /** Every card's Surface; absent, the Card Widget's (`PHI_SURFACE_CARD`). */
  surface?: PhiSurface;
  /** How a card that is a link answers the pointer; a card whose row names no `href` does not. */
  hoverEffect?: PhiCardHoverEffect;
  /** How the band is drawn; absent, `none` -- the band's words are then not shown. */
  badgeStyle?: PhiCardBadgeStyle;
  /** A Theme gradient slot the band is filled with; absent, the Theme's primary. */
  badgeGradient?: PhiThemeGradientKey;
  /** How the button stands out; absent, primary on a highlighted card and normal otherwise. */
  actionVariant?: PhiButtonVariant;
  /** The Theme gradient slot a `gradient` button is filled with. */
  actionGradient?: PhiThemeGradientKey;
  /** A `plan`'s prices and their periods, as a provider answers them -- per country, if it knows one. */
  price?: string;
  pricePeriod?: string;
  priceYearly?: string;
  pricePeriodYearly?: string;
  /** The price `price` is reduced from, struck beside it. */
  priceReference?: string;
  /** The small line under the price, monthly and yearly; the yearly one falls back to the monthly one. */
  priceDescription?: string;
  priceDescriptionYearly?: string;
  /** A field holding the plan's features, each `{ text, state? }` (`PhiBulletListEntry`). */
  features?: string;
  /** Which price every plan card of the View shows. Not a path: the View's own choice. */
  billingPeriod?: PhiCardBillingPeriod;
};

/**
 * A card the Site writes into a card View itself, drawn in the same grid before the provider's rows --
 * a free plan in front of the paid ones a provider answers (COLLECTIONS.md, "Leading cards").
 *
 * Written in the card's own words, not in the provider's: `presentation.card` maps a row's fields by
 * path, a leading card names them as the Card Widget does, whatever paths the View maps. So its words are
 * translated by their names, as every Widget text is (TRANSLATIONS.md, "Widget config text"), and the
 * View sets it as it sets every card -- its Surface, body, band and button look.
 */
export type PhiCmsCollectionLeadingCard = {
  /** The card's own name among the View's leading cards; unique, never shown. */
  key: string;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  description?: string;
  meta?: string;
  /** A servable Media delivery path or URL, the cover. */
  imageUrl?: string;
  /** An icon name, or a Site path drawn as an `asset:` icon. */
  icon?: string;
  /** The figure of a `stat` card; never translated. */
  value?: string;
  /**
   * Where the whole card leads, and the button's words and target, as the Card Widget names them: a link
   * stored in a config stands under a `linkTarget` key, which is how the Site finds what points at a Page
   * (REFERENCES.md). Absent `linkTarget`, the card leads nowhere; absent words or target, no button.
   */
  linkTarget?: PhiLinkTarget;
  actionLabel?: string;
  actionLinkTarget?: PhiLinkTarget;
  highlight?: boolean;
  badge?: string;
  price?: string;
  pricePeriod?: string;
  priceYearly?: string;
  pricePeriodYearly?: string;
  priceReference?: string;
  priceDescription?: string;
  priceDescriptionYearly?: string;
  /** What a `plan` includes; each entry's `text` translated, `values` are not taken here. */
  features?: PhiCmsCollectionLeadingCardFeature[];
};

export type PhiCmsCollectionLeadingCardFeature = Pick<PhiBulletListEntry, "text" | "level" | "state">;

export type PhiCollectionViewWidgetPlacement = PhiWidgetPlacementBase & {
  presentation?: {
    title?: string;
    description?: string;
    card?: PhiCmsCollectionCardPresentation;
    /**
     * At most four, drawn by the card View only, before the first page's rows while no search narrows
     * them (`PhiCmsCollectionLeadingCard`).
     */
    leadingCards?: PhiCmsCollectionLeadingCard[];
    mode?: PhiCmsCollectionViewMode;
    gap?: PhiCssLength;
    minColumnWidth?: PhiCssLength;
    emptyDescription?: string;
    controlSize?: PhiControlSize;
    labels?: Record<string, unknown>;
  };
  features?: {
    tools?: {
      mode?: "self-contained" | "external";
      reload?: boolean;
      reset?: boolean;
    };
    search?: {
      enabled: boolean;
      placeholder?: string;
      minWidth?: PhiCssLength;
    };
    filters?: PhiCmsCollectionFilterPresentation[];
    actions?: {
      toolbar?: PhiCmsCollectionToolbarActionPresentation[];
    };
    /** Drag reordering through the bound Provider's action (`PhiCmsCollectionViewWidgetConfig`). */
    reorder?: {
      enabled: boolean;
      actionKey?: string;
    };
    /**
     * The Media renderer's upload Folder (`{param}` from the binding params) and the kind it takes and its
     * picker lists (`PhiCmsCollectionViewWidgetConfig`).
     */
    media?: {
      folderPath?: string;
      mediaType?: PhiMediaKindValue;
    };
    /** Choosing an item, as `PhiCmsCollectionViewWidgetConfig` states it: `single`, read by the address renderer only. */
    selection?: {
      mode: "single";
    };
    pagination?: {
      enabled: boolean;
      pageSize?: number;
      pageSizes?: readonly number[];
      compact?: boolean;
    };
  };
  initialQuery?: PhiCollectionProviderQuery;
  source?: PhiProviderResourceSource | null;
  /** A Render Client other than the one the bound provider ships, registered by any Module. */
  itemRendererKey?: string | null;
};

// Command buttons: the Command Toolbar's, and the Float Button's

export type PhiCommandButtonEmitConfig = {
  capabilityId: string;
  value?: PhiSignalValue;
};

/**
 * One button of a Widget that holds several, each its own signal subcontrol.
 *
 * The badge is the Button Widget's badge, per button: what a Preset states here is drawn until a
 * `badge/change` addressed to the button says otherwise.
 */
export type PhiCommandButtonConfig = PhiControlBadgeConfig & {
  key: string;
  emits: PhiCommandButtonEmitConfig[];
  accessPolicy?: PhiViewerAccessPolicy;
  action?: PhiCommonControlActionKey;
  label?: string;
  tooltip?: string;
  icon?: string;
  /**
   * The icon's colour, as the colour field stores it -- a Theme role (primary, success, warning, error,
   * info, the text colours) or a colour of the Site's. Absent, the button's own. The button around it
   * keeps its look: Danger and the variant still answer for the frame and the words.
   */
  iconColor?: string;
  display?: "icon" | "label" | "icon-label";
  danger?: boolean;
  disabled?: boolean;
  /** Shown as it is, not greyed out, and sends nothing when pressed. */
  readOnly?: boolean;
  /**
   * Not drawn until `visibility/change` says it is: a button a Controller shows when it applies starts
   * out of sight instead of flashing before the Controller hides it.
   */
  hidden?: boolean;
  variant?: PhiButtonVariant;
};

/**
 * The Control's own Read only and Disabled hold for every button, beside each button's own; the whole
 * toolbar is also switched by `enabled/change`, which every renderable block receives.
 */
export type PhiCommandToolbarWidgetPlacement = PhiWidgetPlacementBase & PhiControlPlacement & {
  compact?: boolean;
  wrap?: boolean;
  showLabels?: boolean;
  buttons?: PhiCommandButtonConfig[];
};

// Conversation

/**
 * One conversation, read: Core's, for every Module that runs conversations of its own kind. Which one it
 * shows arrives on the `thread` channel (`signals/thread-selection`) or as `?thread=`. With `reply` it
 * offers a Reply in its heading, said as a row action with the thread as the row -- route it to a dialog
 * holding Core's Reply Form (`PHI_SHARED_FORM_IDS.threadReply`) with the thread inbox as its `source`.
 */
export type PhiThreadConversationWidgetPlacement = PhiWidgetPlacementBase & {
  reply?: boolean;
  /** The heading in place of the conversation's subject, for a placement that shows one kind and names it. */
  title?: string;
  /** What the Reply says where the placement offers it as something else ("Add note"). */
  replyLabel?: string;
  /** The sentence while no conversation is chosen, in place of the Widget's own. */
  emptyDescription?: string;
  padding?: number | string;
};

// Theme Mode Switch

export type PhiThemeModeSwitchSize = "small" | "medium";

export type PhiThemeModeSwitchWidgetPlacement = PhiWidgetPlacementBase & {
  controlSize?: PhiThemeModeSwitchSize;
};

// Draft Status

/**
 * Wired, not configured: the placement's routes name the Controller whose draft it shows -- `request`
 * where it asks on mount, `status` what it hears back.
 */
export type PhiDraftStatusWidgetPlacement = PhiWidgetPlacementBase;

/**
 * The placement contract of each Core Widget, by type key.
 *
 * A Core Widget missing here is placed untyped until it is added -- Card among them, whose config is
 * still changing. The node factories read this map: a Core type key listed here takes its placement
 * type, anything else a plain record.
 */
export type PhiCoreWidgetPlacements = {
  markdown: PhiMarkdownWidgetPlacement;
  "simple-text": PhiSimpleTextWidgetPlacement;
  description: PhiDescriptionWidgetPlacement;
  button: PhiButtonWidgetPlacement;
  image: PhiImageWidgetPlacement;
  icon: PhiIconWidgetPlacement;
  spacer: PhiSpacerWidgetPlacement;
  html: PhiHtmlWidgetPlacement;
  table: PhiTableWidgetPlacement;
  record: PhiRecordWidgetPlacement;
  "slot-upload": PhiSlotUploadWidgetPlacement;
  "tab-bar": PhiTabBarWidgetPlacement;
  form: PhiFormWidgetPlacement;
  "collection-view": PhiCollectionViewWidgetPlacement;
  "command-toolbar": PhiCommandToolbarWidgetPlacement;
  "thread-conversation": PhiThreadConversationWidgetPlacement;
  "theme-mode-switch": PhiThemeModeSwitchWidgetPlacement;
  "draft-status": PhiDraftStatusWidgetPlacement;
};

export type PhiCoreWidgetTypeKey = keyof PhiCoreWidgetPlacements;
