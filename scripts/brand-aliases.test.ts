// FDD A-12: true aliases and obvious typos merge automatically (Brian Magazu, 9 Dec 2026); staff rules fix misses.
import assert from "node:assert/strict";
import { test } from "node:test";
import { aliasName, brandAliasBook, brandCore, editDistance, mergeReview, rulesFor, type AliasRule } from "../lib/ai-search/brand-aliases.ts";
import { savedSpelling, spellingBook } from "../lib/a12/brand-spellings.ts";

// Rival brand counts shaped like Fender's (picks and brands named, December 2026).
const RIVALS: Array<[string, number]> = [
  ["Yamaha", 8499], ["Ibanez", 5113], ["PRS", 4311], ["Gibson", 3283], ["Epiphone", 3104], ["Taylor", 2575],
  ["Boss", 2275], ["Martin", 1595], ["Music Man", 754], ["ESP", 723], ["Sterling by Music Man", 638],
  ["Line 6", 540], ["Ernie Ball Music Man", 373], ["ESP LTD", 204], ["Sterling", 155], ["LTD", 145],
  ["Ernie Ball", 63], ["Mesa", 26], ["Mesa/Boogie", 324], ["James Tyler", 19], ["Tyler", 3], ["Line", 4],
  ["Paul Reed Smith", 7], ["C.F. Martin", 4], ["Ibaneb", 2], ["Music Man (Ernie Ball)", 9], ["D'Angelico", 162],
  ["Epigone", 3], ["Squire", 1], ["Black+Decker", 48], ["BLACKDEER", 1],
];

const merged = (book: ReturnType<typeof brandAliasBook>) => Object.fromEntries(book.merges.map((m) => [m.from, m.to]));

test("Magazu's examples merge into the more common name", () => {
  const book = brandAliasBook(RIVALS);
  const m = merged(book);
  assert.equal(m["Paul Reed Smith"], "PRS");
  assert.equal(m["Ernie Ball Music Man"], "Music Man");
  assert.equal(m["Music Man (Ernie Ball)"], "Music Man");
  assert.equal(m["C.F. Martin"], "Martin");
  assert.equal(m["Ibaneb"], "Ibanez");
  assert.equal(m["ESP LTD"], "ESP", "a brand written with another listed brand behind it");
  assert.equal(aliasName(book, "paul reed smith"), "PRS", "any spelling of the alias");
  assert.equal(aliasName(book, "Yamaha"), null, "a brand that does not move");
});

test("distinct brands never merge", () => {
  const m = merged(brandAliasBook(RIVALS));
  for (const name of ["Line", "Line 6", "Tyler", "Taylor", "Epiphone", "Gibson", "Sterling", "Sterling by Music Man",
    "Ernie Ball", "Mesa", "Epigone", "Squire", "BLACKDEER", "D'Angelico", "LTD"]) {
    assert.equal(m[name], undefined, `${name} stays its own brand`);
  }
});

test("the client's brand family is never merged with a rival", () => {
  const book = brandAliasBook([["Squier", 5589], ["Squire", 1], ["V.C. Squier", 12]], [], { keepOut: new Set(["squier"]) });
  assert.deepEqual(book.merges, []);
});

test("staff rules: same merges, different blocks, family counts only when asked", () => {
  const rules: AliasRule[] = [
    { client_key: "fender", rule: "same", brand: "Mesa/Boogie", alias: "Mesa" },
    { client_key: null, rule: "different", brand: "Ibanez", alias: "Ibaneb" },
    { client_key: null, rule: "family", brand: "ESP", alias: "ESP LTD" },
    { client_key: null, rule: "family", brand: "ESP", alias: "LTD" },
    { client_key: "ledlenser", rule: "same", brand: "Yamaha", alias: "Gibson" },
  ];
  const mine = rulesFor(rules, "fender");
  assert.equal(mine.length, 4, "another client's rule does not apply");
  const counting = merged(brandAliasBook(RIVALS, mine, { families: true }));
  assert.equal(counting["Mesa"], "Mesa/Boogie");
  assert.equal(counting["Ibaneb"], undefined);
  assert.equal(counting["ESP LTD"], "ESP");
  assert.equal(counting["LTD"], "ESP");
  const saving = merged(brandAliasBook(RIVALS, mine, { families: false }));
  assert.equal(saving["LTD"], undefined, "a family rule's sub-brand is saved as the answer wrote it");
});

test("the batch reader saves an alias under its brand, and never crosses the brand family", () => {
  const rows = [
    ...RIVALS.map(([spelling, n]) => ({ client_key: "fender", spelling, n, in_family: false })),
    { client_key: "fender", spelling: "Fender", n: 14196, in_family: true },
    { client_key: "fender", spelling: "Squier", n: 5589, in_family: true },
  ];
  const book = spellingBook(rows, [{ client_key: null, rule: "family", brand: "ESP", alias: "LTD" }]);
  assert.equal(savedSpelling(book, "fender", "Paul Reed Smith"), "PRS");
  assert.equal(savedSpelling(book, "fender", "Ibaneb"), "Ibanez");
  assert.equal(savedSpelling(book, "fender", "LTD"), "LTD");
  assert.equal(savedSpelling(book, "fender", "Squire"), "Squire", "a rival typo of the family stays a rival");
  assert.equal(savedSpelling(book, "fender", "Squier"), "Squier");
});

test("helpers", () => {
  assert.equal(brandCore("C.F. Martin"), "martin");
  assert.equal(brandCore("Klein Tools"), "klein");
  assert.equal(brandCore("D'Angelico"), "dangelico");
  assert.equal(editDistance("ibaneb", "ibanez"), 1);
  assert.equal(editDistance("squire", "squier"), 1);
});

test("the staff page offers a rival spelling of the client's own name for the brand family, never merges it", () => {
  const names = [
    { spelling: "Ledlenser", n: 6751, in_family: true },
    { spelling: "LED Lenser", n: 20, in_family: true },
    { spelling: "LEDLens", n: 2, in_family: false },
    { spelling: "Fenix", n: 2292, in_family: false },
    { spelling: "Fenix Lighting", n: 2, in_family: false },
  ];
  const review = mergeReview(names, []);
  assert.deepEqual(review.ownNames.map((m) => [m.from, m.to]), [["LEDLens", "Ledlenser"]]);
  assert.deepEqual(review.merges.map((m) => [m.from, m.to]), [["Fenix Lighting", "Fenix"]]);
});
