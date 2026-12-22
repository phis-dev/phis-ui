import { PHI_BASE_ROLE_OPTIONS } from "@phis/contracts/access";
import { isPhisLadderLevelOffered, readPhisAddonLevels, type PhiGrantOrigin } from "@phis/contracts/levels";
import { PhiGroupMembershipFlags, readPhiGroupMembershipLevel } from "@phis/contracts/site-groups";
import { isPhiRecord } from "../../helpers/is-record";
import { fetchPhiSharedRead } from "../../helpers/shared-pending-read";
import { PhiTableProviderError } from "../../types/table-widget";
import { PHI_GRANT_NO_LEVEL } from "../../constants/grant-provider-keys";

/*
 * What the grant surfaces share (0.12 role model): the User Management access dialog and its Internal
 * Area page, and the Groups Module's Team access. Core decides every grant (`/api/site/grants/*`,
 * phis-server AUTHORIZATION.md "Granting"); what lives here only reads its answers into rows and shapes
 * a change into the body its routes take. Pure, so the rules a surface shows can be tested without one.
 *
 * Words come from the Page that places the Table (`params.words`): the Provider answers in the browser,
 * where no Label Set can be read, and every word a row carries is one the Page translated.
 *
 * Split by who needs it, so an Area carries only its part: this file the vocabulary every grant surface
 * reads, `ladder-grants-person.ts` one person's access and a ladder's holders (User Management),
 * `ladder-grants-team.ts` what a Team carries (Groups administration).
 */

/** The four levels of a ladder, lowest first: Member 1 < Author 3 < Editor 7 < Manager 15. */
const PHI_LADDER_LEVEL_VALUES = [
  PhiGroupMembershipFlags.Member,
  PhiGroupMembershipFlags.Author,
  PhiGroupMembershipFlags.Editor,
  PhiGroupMembershipFlags.Manager,
] as const;

/** A level's name as a key of `PhiGrantWords.levels`. */
export type PhiLadderLevelName = "member" | "author" | "editor" | "manager";

const LEVEL_NAMES: Readonly<Record<number, PhiLadderLevelName>> = {
  [PhiGroupMembershipFlags.Member]: "member",
  [PhiGroupMembershipFlags.Author]: "author",
  [PhiGroupMembershipFlags.Editor]: "editor",
  [PhiGroupMembershipFlags.Manager]: "manager",
};


/** One duty of a ladder as Core names it, in the Add-on's source language (`label`, `description`). */
export type PhiGrantDuty = { bit: number; label: string; description: string };

/**
 * A ladder that counts on the Site, and the highest level the viewer may grant on it (0: none). `label` is what
 * a surface calls it, Core's answer: a Core ladder's label in the reader's language ("Accounting"), an Add-on's
 * package name. `levels` are the levels it offers (`PhisLadderLevels` flags, Member among them): only those are
 * granted, whoever grants.
 */
export type PhiGrantLadder = {
  ladder: string;
  label: string;
  levels: number;
  /** What each offered level lets a person do, in the reader's language (Core translates it); exactly the offered levels. */
  levelDescriptions: Readonly<Partial<Record<PhiLadderLevelName, string>>>;
  sourceLocale: string | null;
  duties: readonly PhiGrantDuty[];
  grantableLevelMax: number;
};

/**
 * The words a row carries, translated by the Page. `team` is a template: `%1` the Team's name, `%2` the
 * level the person holds in it. `errors` maps Core's refusal codes (`self`, `not_permitted`, ...) to
 * sentences; `errors.failed` answers any other.
 */
export type PhiGrantWords = {
  levels: Readonly<Record<PhiLadderLevelName, string>>;
  none: string;
  granted: string;
  notGranted: string;
  level: string;
  personal: string;
  team: string;
  roles: Readonly<Record<string, string>>;
  /** One short sentence per Core role, by the same keys as `roles`. */
  roleDescriptions: Readonly<Record<string, string>>;
  errors: Readonly<Record<string, string>>;
};

const WORD_KEYS = ["none", "granted", "notGranted", "level", "personal", "team"] as const;

function readStringRecord(value: unknown, where: string, keys?: readonly string[]): Record<string, string> {
  if (!isPhiRecord(value)) throw new Error(`The grant words have no ${where}.`);
  const record: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== "string") throw new Error(`The grant word ${where}.${key} is no text.`);
    record[key] = entry;
  }
  for (const key of keys ?? []) {
    if (record[key] === undefined) throw new Error(`The grant words miss ${where}.${key}.`);
  }
  return record;
}

/** The words a Page handed its grant Table, read strictly: a Page that forgot one is a mistake, said as one. */
export function readPhiGrantWords(value: unknown): PhiGrantWords {
  const words = readStringRecord(
    isPhiRecord(value) ? Object.fromEntries(WORD_KEYS.map((key) => [key, value[key]])) : null,
    "words",
    WORD_KEYS,
  );
  const record = value as Record<string, unknown>;
  return {
    none: words.none!,
    granted: words.granted!,
    notGranted: words.notGranted!,
    level: words.level!,
    personal: words.personal!,
    team: words.team!,
    levels: readStringRecord(record.levels, "levels", ["member", "author", "editor", "manager"]) as Record<PhiLadderLevelName, string>,
    roles: readStringRecord(record.roles, "roles", PHI_BASE_ROLE_OPTIONS.map((option) => option.value)),
    roleDescriptions: readStringRecord(record.roleDescriptions, "roleDescriptions", PHI_BASE_ROLE_OPTIONS.map((option) => option.value)),
    errors: readStringRecord(record.errors, "errors", ["failed"]),
  };
}

/** The words a Page handed its Table as `params.words`, failing in the Table's own vocabulary. */
export function readPhiGrantWordsParam(params: Record<string, unknown> | undefined): PhiGrantWords {
  try {
    return readPhiGrantWords(params?.words);
  } catch (cause) {
    throw new PhiTableProviderError("invalid-query", cause instanceof Error ? cause.message : "The grant words are missing.");
  }
}

/** A level's word, or the word for none where it is no level. */
export function describePhiLadderLevel(level: unknown, words: PhiGrantWords): string {
  const read = readPhiGroupMembershipLevel(level);
  return read === null ? words.none : words.levels[LEVEL_NAMES[read]!];
}

/** `%1`, `%2` ... of a template filled in order. */
function fill(template: string, ...values: string[]) {
  return template.replace(/%(\d+)/gu, (match, index: string) => values[Number(index) - 1] ?? match);
}

/** Where a part of a standing comes from, as the reader is told: "Personal", "Team Support (Editor)". */
export function describePhiGrantOrigin(origin: PhiGrantOrigin, words: PhiGrantWords): string {
  return origin.kind === "personal"
    ? words.personal
    : fill(words.team, origin.groupName, describePhiLadderLevel(origin.teamLevel, words));
}

/**
 * A ladder's `levelDescriptions` as Core answers them: a text for every level the ladder offers and for no
 * other, or null where it is not so (the ladder is then not one). Length is not asked again here -- Core
 * checked the manifest's source texts, and a translation may run longer.
 */
function readLevelDescriptions(value: unknown, offered: number): Partial<Record<PhiLadderLevelName, string>> | null {
  if (!isPhiRecord(value)) return null;
  const descriptions: Partial<Record<PhiLadderLevelName, string>> = {};
  for (const level of PHI_LADDER_LEVEL_VALUES) {
    const name = LEVEL_NAMES[level]!;
    const text = value[name];
    if (!isPhisLadderLevelOffered(offered, level)) {
      if (text !== undefined) return null;
      continue;
    }
    if (typeof text !== "string" || !text.trim()) return null;
    descriptions[name] = text.trim();
  }
  return descriptions;
}

/**
 * The text of a ladder's level row: the description of each offered level after its name, lowest first
 * ("Member: Can read. Manager: Can change."). A person is granted one of them, so the row says what each means.
 */
export function describePhiLadderLevels(
  ladder: Pick<PhiGrantLadder, "levels" | "levelDescriptions">,
  words: PhiGrantWords,
  /** The highest level the row can hold: a Team carries Editor at most. */
  levelMax: number = PhiGroupMembershipFlags.Manager,
): string {
  return PHI_LADDER_LEVEL_VALUES
    .filter((level) => level <= levelMax && isPhisLadderLevelOffered(ladder.levels, level))
    .map((level) => `${words.levels[LEVEL_NAMES[level]!]}: ${ladder.levelDescriptions[LEVEL_NAMES[level]!] ?? ""}`)
    .join(" ");
}

/**
 * The answer of `GET /api/site/grants`, read strictly: a ladder that is not shaped as one is left out, and so is
 * one without the levels it offers -- without them there is no ladder.
 */
export function readPhiGrantLadders(payload: unknown): PhiGrantLadder[] {
  const ladders = isPhiRecord(payload) && Array.isArray(payload.ladders) ? payload.ladders : [];
  return ladders.flatMap((entry): PhiGrantLadder[] => {
    if (!isPhiRecord(entry) || typeof entry.ladder !== "string" || !entry.ladder
      || typeof entry.label !== "string" || !entry.label.trim()) return [];
    const read = readPhisAddonLevels(entry.levels);
    if (read.levels === 0) return [];
    const levelDescriptions = readLevelDescriptions(entry.levelDescriptions, read.levels);
    if (!levelDescriptions) return [];
    const duties = Array.isArray(entry.duties)
      ? entry.duties.flatMap((duty): PhiGrantDuty[] => isPhiRecord(duty) && Number.isInteger(duty.bit)
        && (duty.bit as number) >= 0 && (duty.bit as number) <= 4 && typeof duty.label === "string"
        ? [{ bit: duty.bit as number, label: duty.label, description: typeof duty.description === "string" ? duty.description : "" }]
        : [])
      : [];
    const max = readPhiGroupMembershipLevel(entry.grantableLevelMax) ?? 0;
    return [{
      ladder: entry.ladder,
      label: entry.label.trim(),
      levels: read.levels,
      levelDescriptions,
      sourceLocale: typeof entry.sourceLocale === "string" ? entry.sourceLocale : null,
      duties: [...duties].sort((left, right) => left.bit - right.bit),
      grantableLevelMax: max,
    }];
  });
}

/** Whether the viewer is the Site's Admin, read off the ladders: only the Admin may grant Manager. */
export function isPhiGrantViewerAdmin(ladders: readonly PhiGrantLadder[]): boolean {
  return ladders.some((ladder) => ladder.grantableLevelMax === PhiGroupMembershipFlags.Manager);
}

/**
 * The levels a viewer may hand out on a ladder, as cell or Form options, `none` first where `withNone`: up to
 * `grantableLevelMax` and among `offered` (the ladder's `levels`, `PhisLadderLevels` flags).
 */
export function listPhiGrantableLevelOptions(
  grantableLevelMax: number,
  offered: number,
  words: PhiGrantWords,
  withNone: boolean,
): { value: string; label: string }[] {
  return [
    ...(withNone ? [{ value: PHI_GRANT_NO_LEVEL, label: words.none }] : []),
    ...PHI_LADDER_LEVEL_VALUES
      .filter((level) => level <= grantableLevelMax && isPhisLadderLevelOffered(offered, level))
      .map((level) => ({ value: String(level), label: words.levels[LEVEL_NAMES[level]!] })),
  ];
}


const LADDERS_PATH = "/api/site/grants";

/**
 * The ladders that count on the Site and what the viewer may grant on each. `locale` names the reader's
 * language, in which Core is asked to answer Core's ladder labels and the duty labels (phis-server: the Add-on's source text
 * translated through the Site's catalogue; NEW-SHAPES-phis-ui.md, "Welle 3").
 */
export async function fetchPhiGrantLadders(signal: AbortSignal | undefined, locale: string) {
  // Three option lists and the grant Tables ask at once; while one request is under way they share it.
  const response = await fetchPhiSharedRead(`${LADDERS_PATH}?${new URLSearchParams({ locale })}`, signal);
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`Grant ladders request failed with status ${response.status}.`);
  return readPhiGrantLadders(payload);
}

/** A grant route's refusal in the reader's words: Core's code where the Page named it, else the general one. */
export function readPhiGrantRefusal(payload: unknown, words: PhiGrantWords): string {
  const code = isPhiRecord(payload) && typeof payload.error === "string" ? payload.error : "";
  return words.errors[code] ?? words.errors.failed!;
}
