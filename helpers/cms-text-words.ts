/*
 * Core's previews and values are the words as written. A list or a question shows them without markup.
 */

const PHI_NAMED_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };

/*
 * The entities stored markup holds, in one pass, so `&amp;lt;` stays the words `&lt;`. Only after the tags
 * are gone, and only for words that are shown as text: what is decoded must never be read as markup.
 */
function decodePhiEntities(value: string) {
  return value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos|nbsp);/g, (entity, name: string) => {
    if (name[0] !== "#") return PHI_NAMED_ENTITIES[name]!;
    const code = name[1] === "x" ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

function stripPhiHtmlTags(value: string) {
  return value.replace(/<\/?[a-zA-Z!][^>]*>/g, " ").replace(/<\/?[a-zA-Z!][^>]*$/, "…");
}

/* A link's or picture's address, which may hold one pair of round brackets of its own. */
const PHI_MARKDOWN_ADDRESS = String.raw`\((?:[^()]|\([^()]*\))*\)`;

/*
 * The words of a Markdown text, by rule rather than by parser: a preview needs no tree, and no client
 * entry should carry a parser for it. Code and escaped characters are set aside first, so that nothing
 * inside them is read as syntax.
 */
function toPhiMarkdownWords(value: string) {
  const kept: string[] = [];
  const keep = (text: string) => `\u0000${kept.push(text) - 1}\u0000`;
  const words = value
    .replace(/\u0000/g, "")
    // Fenced code: the fence lines go, what stands between them stays as written.
    .replace(/^ {0,3}(`{3,}|~{3,}).*\n?([\s\S]*?)(?:^ {0,3}\1[`~]*[ \t]*$|(?![\s\S]))/gm, (_all, _fence, code: string) => keep(code))
    .replace(/(`+)(?!`)([\s\S]*?[^`])\1(?!`)/g, (_all, _ticks, code: string) => keep(code))
    .replace(/\\([!-/:-@[-`{-~])/g, (_all, character: string) => keep(character))
    // An address between angle brackets is its own words, not a tag.
    .replace(/<((?:https?:|mailto:|tel:)[^>\s]*)>/g, (_all, address: string) => keep(address))
    // Lines that hold syntax only: reference definitions, rules, heading underlines, a table's delimiter.
    .replace(/^ {0,3}\[[^\]]+\]:[ \t]+\S.*$/gm, "")
    .replace(/^[ \t]*(?:(?:[-*_][ \t]*){3,}|=+|\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*(?::?-+:?)?[ \t]*)+)$/gm, "")
    // Markers at the start of a line: quote, then list or heading.
    .replace(/^[ \t]*(?:>[ \t]?)+/gm, "")
    .replace(/^[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?/gm, "")
    .replace(/^ {0,3}#{1,6}(?:[ \t]+|$)(.*?)(?:[ \t]+#+)?[ \t]*$/gm, "$1")
    // A table row's bars.
    .replace(/^[ \t]*\|(.*)\|[ \t]*$/gm, (_all, row: string) => row.replace(/\|/g, " "))
    // Pictures before links, since a picture may be what a link shows.
    .replace(new RegExp(String.raw`!\[([^\]]*)\]${PHI_MARKDOWN_ADDRESS}`, "g"), "$1")
    .replace(new RegExp(String.raw`\[([^\]]*)\]${PHI_MARKDOWN_ADDRESS}`, "g"), "$1")
    .replace(/!?\[([^\]]+)\]\[[^\]]*\]/g, "$1")
    // A preview cut inside an address loses that tail.
    .replace(/!?\[([^\]]*)\]\([^)]*$/, "$1…")
    // Emphasis, strong and struck through. An underscore inside a word is part of the word.
    .replace(/(\*\*|~~)(?=\S)([\s\S]*?\S)\1/g, "$2")
    .replace(/(?<![\p{L}\p{N}_])__(?=\S)([\s\S]*?\S)__(?![\p{L}\p{N}_])/gu, "$1")
    .replace(/\*(?=[^\s*])([^*]*?[^\s*])\*/g, "$1")
    .replace(/(?<![\p{L}\p{N}_])_(?=[^\s_])([\s\S]*?[^\s_])_(?![\p{L}\p{N}_])/gu, "$1");
  return decodePhiEntities(stripPhiHtmlTags(words))
    .replace(/\u0000(\d+)\u0000/g, (_all, index: string) => kept[Number(index)] ?? "");
}

/**
 * The words on one line, the markup of the text's storage left out: HTML tags, or Markdown's syntax. Any
 * other storage is kept as written. A preview Core clipped inside a tag or an address loses that tail.
 * The answer is text, to be rendered as text and never as HTML.
 */
export function toPhiCmsTextWords(value: string, storage: string) {
  const words = storage === "html"
    ? decodePhiEntities(stripPhiHtmlTags(value))
    : storage === "markdown"
      ? toPhiMarkdownWords(value)
      : value.replace(/&nbsp;/g, " ");
  return words.replace(/\s+/g, " ").trim();
}
