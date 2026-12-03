// D-12 title read (Check 2): the pure helpers of the Toolbelt wrench draft
// docs/toolbelt-wrenches/d12_title_read.js (quoted-words check, reply parsing, answer checks,
// time budget), and the shape of migration 20261203220000 (additive, client isolation).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

type Listing = { title: string; product_type?: string | null };
type Checked = {
  read_status: "read" | "discarded";
  discard_reason: string | null;
  what_it_is: string | null;
  quoted_words: string | null;
  best_type: string | null;
  fits_filed_type: string | null;
};
type Helpers = {
  PROMPT_VERSION: string;
  matchQuote(title: unknown, quoted: unknown): string | null;
  parseAnswer(text: unknown): unknown[] | null;
  checkItem(listing: Listing, item: unknown): Checked;
  checkBatch(listings: Listing[], answer: unknown): Array<Partial<Checked> & { listing: Listing; missing: boolean }> | null;
  buildPrompt(listings: Array<Listing & { amazon_category?: string | null }>, knownTypes: string[]): string;
  canStart(t0: number, now: number, budgetMs: number, callMs: number): boolean;
};

const WRENCH = read("docs/toolbelt-wrenches/d12_title_read.js");
const h = new Function(
  `${WRENCH}\nreturn { PROMPT_VERSION, matchQuote, parseAnswer, checkItem, checkBatch, buildPrompt, canStart };`,
)() as Helpers;

const NECK = "Fender Mexico Stratocaster Guitar Neck, 21 Medium Jumbo Frets, Maple";

test("quoted words: found in the title, returned as the title spells them", () => {
  assert.equal(h.matchQuote(NECK, "Neck"), "Neck");
  assert.equal(h.matchQuote(NECK, "guitar neck"), "Guitar Neck");
  assert.equal(h.matchQuote(NECK, "  “Guitar   Neck”  "), "Guitar Neck");
  assert.equal(h.matchQuote("3-Ply 16-Hole Pickguard for '72 Telecaster", "16-Hole Pickguard"), "16-Hole Pickguard");
});

test("quoted words: refused when not in the title, partial words or empty", () => {
  assert.equal(h.matchQuote(NECK, "Pickguard"), null);
  assert.equal(h.matchQuote("Fender Necklace Pendant", "neck"), null);
  assert.equal(h.matchQuote(NECK, "Nec"), null);
  assert.equal(h.matchQuote(NECK, ""), null);
  assert.equal(h.matchQuote(NECK, '""'), null);
  assert.equal(h.matchQuote(NECK, null), null);
  assert.equal(h.matchQuote(NECK, "Neck (maple)"), null);
  assert.equal(h.matchQuote("Strat.Neck", "."), null);
});

test("quoted words: regex characters in the quote are literal", () => {
  assert.equal(h.matchQuote("Ledlenser H7.2 Headlamp", "H7.2"), "H7.2");
  assert.equal(h.matchQuote("Ledlenser H7x2 Headlamp", "H7.2"), null);
});

test("reply parsing: a JSON array, with or without a fence or a sentence around it", () => {
  assert.deepEqual(h.parseAnswer('[{"n":1}]'), [{ n: 1 }]);
  assert.deepEqual(h.parseAnswer('Here you go:\n```json\n[{"n":1}]\n```'), [{ n: 1 }]);
  assert.deepEqual(h.parseAnswer('thinking...</think>[{"n":2}]'), [{ n: 2 }]);
  assert.equal(h.parseAnswer("no idea"), null);
  assert.equal(h.parseAnswer("[not json]"), null);
  assert.equal(h.parseAnswer('{"n":1}'), null);
});

test("answer check: a good answer is kept with the title's own words and a normalized type", () => {
  const r = h.checkItem({ title: NECK, product_type: "GUITARS" }, {
    what_it_is: "guitar neck", quoted_words: "neck", best_type: "instrument parts and accessories", fits_filed_type: "No",
  });
  assert.deepEqual(r, {
    read_status: "read", discard_reason: null, what_it_is: "guitar neck", quoted_words: "Neck",
    best_type: "INSTRUMENT_PARTS_AND_ACCESSORIES", fits_filed_type: "no",
  });
});

test("answer check: invented words, bad type or bad yes/no are discarded with a reason", () => {
  const base = { what_it_is: "guitar neck", quoted_words: "Neck", best_type: "GUITARS", fits_filed_type: "yes" };
  const invented = h.checkItem({ title: NECK }, { ...base, quoted_words: "bolt-on neck" });
  assert.equal(invented.read_status, "discarded");
  assert.match(String(invented.discard_reason), /not in the title/);
  assert.equal(invented.quoted_words, null);
  assert.equal(h.checkItem({ title: NECK }, { ...base, best_type: "a neck?" }).read_status, "discarded");
  assert.equal(h.checkItem({ title: NECK }, { ...base, fits_filed_type: "maybe" }).read_status, "discarded");
  assert.equal(h.checkItem({ title: NECK }, { ...base, what_it_is: "  " }).read_status, "discarded");
  assert.equal(h.checkItem({ title: NECK }, null).read_status, "discarded");
});

test("batch check: answers match listings by n; a listing left out is missing, not discarded", () => {
  const listings = [{ title: NECK }, { title: "Ledlenser Silicone headband type A" }];
  const out = h.checkBatch(listings, [
    { n: 2, what_it_is: "headband", quoted_words: "headband", best_type: "FLASHLIGHT_ACCESSORY", fits_filed_type: "no" },
  ]);
  assert.ok(out);
  assert.equal(out[0].missing, true);
  assert.equal(out[1].missing, false);
  assert.equal(out[1].read_status, "read");
  assert.equal(out[1].quoted_words, "headband");
  assert.equal(h.checkBatch(listings, null), null);
});

test("prompt: numbers each listing, gives category and filed type, lists the brand's types", () => {
  const p = h.buildPrompt([{ title: NECK, amazon_category: "Solid Body", product_type: "GUITARS" }], ["GUITARS", "INSTRUMENT_PARTS_AND_ACCESSORIES"]);
  assert.match(p, /"n":1/);
  assert.match(p, /"amazon_category":"Solid Body"/);
  assert.match(p, /"filed_type":"GUITARS"/);
  assert.match(p, /GUITARS, INSTRUMENT_PARTS_AND_ACCESSORIES/);
  assert.match(p, /only a JSON array/);
});

test("time budget: no request starts that could end after the budget (runs stay under 250 s)", () => {
  assert.equal(h.canStart(0, 100_000, 235_000, 90_000), true);
  assert.equal(h.canStart(0, 145_000, 235_000, 90_000), true);
  assert.equal(h.canStart(0, 145_001, 235_000, 90_000), false);
  assert.match(WRENCH, /Math\.min\(240000, Number\(inputs\.budgetMs/);
});

test("prompt version is set and fits the table's check", () => {
  assert.match(h.PROMPT_VERSION, /^[a-z0-9._-]{1,60}$/);
});

const MIGRATION = read("supabase/migrations/20261203220000_d12_listing_filing_title_reads.sql");
const code = MIGRATION.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");

test("migration: additive only, not applied, with an undo", () => {
  assert.match(MIGRATION, /^-- NOT APPLIED\./);
  assert.match(MIGRATION, /ADDITIVE ONLY/);
  assert.match(MIGRATION, /-- Undo/);
  assert.doesNotMatch(code, /\b(drop|alter\s+view|alter\s+function|delete|update|truncate)\b/i);
  assert.equal((code.match(/\balter table\b/gi) ?? []).length, 1); // enable row level security on the new table
  assert.match(code, /alter table public\.listing_title_reads enable row level security/);
});

test("migration: staff and own client only; nothing for anon", () => {
  assert.match(code, /create policy client_read on public\.listing_title_reads\s+for select to authenticated\s+using \(private\.can_read_set_aside_client\(client_key\)\)/);
  assert.match(code, /revoke all on table public\.listing_title_reads from anon, authenticated, public;/);
  for (const view of ["public.canvas_listing_filing", "ledlenser.canvas_listing_filing"]) {
    assert.match(code, new RegExp(`create or replace view ${view.replace(".", "\\.")}\\s+with \\(security_invoker = true\\)`));
    assert.match(code, new RegExp(`revoke all on table ${view.replace(".", "\\.")} from anon, public;`));
    assert.match(code, new RegExp(`grant select on table ${view.replace(".", "\\.")} to authenticated;`));
  }
  assert.doesNotMatch(code, /grant [^;]* to [^;]*\banon\b/i);
  assert.match(code, /t\.client_key = 'fmic'/);
  assert.match(code, /t\.client_key = 'ledlenser'/);
});

test("migration: a kept read must quote words that are in its title", () => {
  assert.match(code, /strpos\(title, quoted_words\) > 0/);
  assert.match(code, /unique \(client_key, asin, input_hash, model, prompt_version\)/);
});

test("input_hash: the view's formula, for reference (sha256 of title, category ID, type)", () => {
  // The same formula in JS, so a reader can reproduce a stored hash by hand.
  const hash = (title: string | null, categoryId: number | null, type: string | null) =>
    createHash("sha256").update(`${title ?? ""}\n${categoryId ?? ""}\n${type ?? ""}`, "utf8").digest("hex");
  assert.match(hash(NECK, 3492241, "GUITARS"), /^[0-9a-f]{64}$/);
  assert.notEqual(hash(NECK, 3492241, "GUITARS"), hash(NECK, 3492241, "INSTRUMENT_PARTS_AND_ACCESSORIES"));
  assert.match(code, /coalesce\(l\.title, ''\) \|\| E'\\n' \|\| coalesce\(l\.amazon_category_id::text, ''\) \|\| E'\\n'\s+\|\| coalesce\(l\.product_type, ''\)/);
});
