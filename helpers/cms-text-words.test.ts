import { describe, expect, it } from "vitest";

import { toPhiCmsTextWords } from "./cms-text-words";

describe("toPhiCmsTextWords", () => {
  it("leaves the markup out and reads the entities", () => {
    expect(toPhiCmsTextWords("<p>Walk <strong>html</strong> three &amp; more</p>", "html")).toBe("Walk html three & more");
    expect(toPhiCmsTextWords("&quot;a&quot;&nbsp;&#39;b&#x27; &#8364;", "html")).toBe("\"a\" 'b' €");
  });

  it("decodes once, after the tags are gone", () => {
    // Written as words, they stay words and are not taken for a tag.
    expect(toPhiCmsTextWords("<p>&lt;script&gt; &amp;lt;</p>", "html")).toBe("<script> &lt;");
    expect(toPhiCmsTextWords("&#1114112;", "html")).toBe("&#1114112;");
  });

  it("keeps plain words as they are written", () => {
    expect(toPhiCmsTextWords("a &amp; <b>", "text")).toBe("a &amp; <b>");
  });

  it("leaves Markdown's syntax out", () => {
    expect(toPhiCmsTextWords("Alpha **markdown** author change and [a link](/contact)", "markdown"))
      .toBe("Alpha markdown author change and a link");
    expect(toPhiCmsTextWords("## Head ##\n\n- one _two_\n2. *three* ~~four~~\n> - [x] __five__", "markdown"))
      .toBe("Head one two three four five");
    expect(toPhiCmsTextWords("![A harbour](/media/1) [![logo](/l.png)](/home) [ref][1]\n\n[1]: /x", "markdown"))
      .toBe("A harbour logo ref");
    expect(toPhiCmsTextWords("Title\n===\n\n| a | b |\n|---|:-:|\n| c | d |\n\n***", "markdown"))
      .toBe("Title a b c d");
    expect(toPhiCmsTextWords("<https://phis.dev> &amp; <em>more</em>", "markdown")).toBe("https://phis.dev & more");
  });

  it("keeps what Markdown does not read as syntax", () => {
    expect(toPhiCmsTextWords("Run `a **b** <c>` now\n```sh\n# not a heading\n```", "markdown"))
      .toBe("Run a **b** <c> now # not a heading");
    expect(toPhiCmsTextWords("\\*stars\\* snake_case_name 2 * 3 * 4", "markdown"))
      .toBe("*stars* snake_case_name 2 * 3 * 4");
  });

  it("drops the tail of an address a preview was cut in", () => {
    expect(toPhiCmsTextWords("See [the terms](https://phis.dev/te", "markdown")).toBe("See the terms…");
  });
});
