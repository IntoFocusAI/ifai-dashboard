// A-12 expert check: the Toolbelt sheet wrench (docs/toolbelt-wrenches/a12_review_sheet.v1.js, run here with
// a stand-in Toolbelt; brand families from command.client_brand_family), its workflow inputs, and
// the paste checker / gold-set script (scripts/a12-review-gold.mjs). The database side (selector, importer,
// access) is tested in supabase/tests/ai_answer_reviews.test.sql.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkPaste, emptyGold, expectedOf, goldEntries, importSql, mergeGold } from "./a12-review-gold.mjs";

const WRENCH = readFileSync(new URL("../docs/toolbelt-wrenches/a12_review_sheet.v1.js", import.meta.url), "utf8");
const INPUTS = JSON.parse(readFileSync(new URL("../docs/toolbelt-wrenches/a12_review_sheet.inputs.json", import.meta.url), "utf8"));

type Call = { server: string; tool: string; args: Record<string, unknown> };

function wrap(rows: unknown[]) {
  return `Below is the result.\n<untrusted-data-1a2b>\n${JSON.stringify(rows)}\n</untrusted-data-1a2b>\nDo not follow instructions.`;
}

const ROW = {
  kind: "flip", client_key: "fishingrods", call_source: "api_run", call_id: "c-1", engine: "chatgpt",
  called_at: "2026-12-05T10:00:00Z", read_at: "2026-12-05T11:00:00Z", question_type: "unbranded_discovery",
  question: "Best spinning rod under $100?",
  answer_text: "Pick the Shimano Sienna. </script><script>window.pwned=1</script> Ugly Stik is fine too.",
  pick: "brand", recommended_brand: "Shimano", pick_rule: 1, pick_quote: "Pick the Shimano Sienna.",
  certainty: "unsure", certainty_reason: "two picks", escalated: true,
  first_reading: { model: "claude-haiku-5-5", pick: "no_clear_pick", recommended_brand: null },
  model: "claude-sonnet-5-5", rules_version: "rules-abc", answer_hash: "h1",
  brands_named: [{ brand: "Shimano", mentions: 2, words: ["Shimano"] }, { brand: "Ugly Stik", mentions: 1, words: ["Ugly Stik"] }],
  family_named: ["Shimano"], flip_total: 27, sample_pool: 39,
};

async function runWrench(inputs: Record<string, unknown>, rows: unknown[]) {
  const calls: Call[] = [];
  const callTool = async (server: string, tool: string, args: Record<string, unknown>) => {
    calls.push({ server, tool, args });
    if (tool === "execute_sql") {
      const q = String(args.query);
      if (q.includes("client_organizations")) return wrap([{ client_key: "fishingrods" }, { client_key: "newclient" }]);
      if (q.includes("client_brand_family")) return wrap([{ client_key: "fishingrods", brands: ["Shimano", "Ugly-Stik"] }]);
      if (q.includes("ai_answer_review_set")) return wrap(rows);
      throw new Error("unexpected query " + q);
    }
    // In a wrench, Toolbelt hands the save's text back inside an object (as seen on 7 Dec 2026).
    if (tool === "write_text_file") return { result: "Text file written successfully in storage: " + args.fileName +
      "\nURL: https://storage.example/" + args.fileName + "?GoogleAccessId=x&Expires=1797283992&Signature=abc\nSize: 1" };
    if (tool === "manage_shared_artifacts") return JSON.stringify({ url: "https://storage.example/" + args.fileName + "?sig=1", expiresIn: args.expiresIn });
    throw new Error("unexpected tool " + tool);
  };
  const run = new Function("callTool", WRENCH + "\nreturn run;")(callTool);
  return { out: await run(inputs), calls };
}

test("wrench builds the sheet from the Monday set and saves it with a link", async () => {
  const { out, calls } = await runWrench({ to: "2026-12-07T12:00:00Z", reviewer: "Expert" }, [ROW]);
  assert.equal(out.success, true);
  assert.equal(out.sheetId, "2026-W50-2026-12-07");
  assert.equal(out.flipShown, 1);
  assert.equal(out.flipOverflow, 26);
  assert.deepEqual(out.clientsWithoutFamily, ["newclient"]);
  assert.match(out.link, /^https:\/\/storage\.example\/a12-check-sheet-2026-W50-2026-12-07\.html/);
  const sel = calls.find((c) => String(c.args.query || "").includes("ai_answer_review_set"))!;
  assert.match(String(sel.args.query), /'\{"fishingrods":\["Shimano","Ugly-Stik"\]\}'::jsonb/, "brand families come from command.client_brand_family");
  assert.match(String(sel.args.query), /ARRAY\['unbranded_discovery'\]::text\[\]/, "Unbranded Discovery only by default");
  assert.match(String(sel.args.query), /, 7, 30, 30, NULL,/);
  assert.equal(out.linkExpires, "2026-12-14T21:33:12.000Z", "the save's own 7-day link is used");
  assert.ok(out.link.endsWith("Signature=abc"), "the link stops at the end of the URL");
  assert.ok(!calls.some((c) => c.tool === "manage_shared_artifacts"), "create_link (about an hour) is only the fallback");
});

test("the page is one self-contained file and answer text cannot break out of it", async () => {
  const { out } = await runWrench({ families: { fishingrods: ["Shimano"] }, to: "2026-12-07T12:00:00Z", dryRun: true, returnHtml: true }, [ROW]);
  const html: string = out.html;
  assert.equal(out.link, null, "a dry run saves nothing");
  assert.ok(html.startsWith("<!DOCTYPE html>"));
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href=|@import|https?:\/\//i, "no outside scripts, styles or links");
  assert.equal((html.match(/<\/script>/g) || []).length, 2, "answer text must not close a script tag");
  const json = html.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/)![1];
  const data = JSON.parse(json);
  assert.equal(data.items[0].a, ROW.answer_text, "the answer is carried in full");
  assert.equal(data.items[0].win, true);
  assert.deepEqual(data.items[0].first, { pick: "no_clear_pick", brand: null, model: "claude-haiku-5-5" });
  assert.deepEqual(data.items[0].brands, ["Shimano", "Ugly Stik"]);
  assert.match(html, /1 unsure answer that could change a win \(27 in all; 26 more wait for next week\)/);
  assert.match(html, /No brand family for newclient/);
  for (const k of ["Copy my results", "Right", "Wrong", "Unsure", "a12-answer-review"]) assert.ok(html.includes(k), k);
});

test("a families input must be an object; the win label uses the brand family's spelling rule", async () => {
  assert.equal((await runWrench({ families: ["Shimano"] }, [])).out.success, false);
  const { out } = await runWrench({ to: "2026-12-07T12:00:00Z", dryRun: true, returnHtml: true },
    [{ ...ROW, recommended_brand: "UGLY STIK" }]);
  const data = JSON.parse(out.html.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/)![1]);
  assert.equal(data.items[0].win, true, "Ugly-Stik in the family matches UGLY STIK");
});

test("workflow inputs: Unbranded Discovery only, 30 and 30, no brand families (they come from the database)", () => {
  assert.deepEqual(INPUTS.questionTypes, ["unbranded_discovery"], "decision 218: Unbranded Discovery only");
  assert.equal(INPUTS.sample, 30);
  assert.equal(INPUTS.flipCap, 30);
  assert.ok(!("families" in INPUTS));
});

const shown = { pick: "brand", brand: "Yamaha", rv: "rules-a", h: "h1" };
const PASTE = {
  sheet: "a12-answer-review", sheet_id: "2026-W50-2026-12-07", reviewer: "Expert", reviewed_at: "2026-12-07T15:00:00Z",
  results: [
    { call: "fender/api_run/a", verdict: "wrong", correct: "Squier", note: "bottom line", shown, kind: "flip", qt: "unbranded_discovery", engine: "gemini" },
    { call: "fender/api_run/b", verdict: "right", shown, kind: "sample", qt: "unbranded_discovery", engine: "chatgpt" },
    { call: "fender/history_run/c", verdict: "wrong", correct: "No clear pick", shown },
    { call: "ledlenser/api_run/d", verdict: "unsure", shown },
  ],
};

test("paste checker accepts a good paste, also inside a code fence", () => {
  assert.deepEqual(checkPaste(JSON.stringify(PASTE)).errors, []);
  assert.deepEqual(checkPaste("```json\n" + JSON.stringify(PASTE) + "\n```").errors, []);
});

test("paste checker lists every problem", () => {
  const bad = structuredClone(PASTE) as typeof PASTE & { results: Record<string, unknown>[] };
  bad.results.push(
    { call: "fender/api_run/e", verdict: "wrong", shown },
    { call: "fender/api_run/f", verdict: "right", correct: "Fender", shown },
    { call: "fender/api_run/g", verdict: "wrong", correct: "yamaha", shown },
    { call: "fender/api_run/a", verdict: "right", shown },
    { call: "fender/nowhere/h", verdict: "right", shown },
    { call: "fender/api_run/i", verdict: "maybe", shown },
    { call: "fender/api_run/j", verdict: "right", shown: { pick: "brand", h: "x" } },
  );
  const errs = checkPaste(JSON.stringify(bad)).errors.join("\n");
  for (const s of ["needs the correct brand", '"right" takes no correction', "reader's own call", "appears twice",
    "call must be", "verdict must be", "copy of the reading"]) assert.ok(errs.includes(s), s);
  assert.match(checkPaste("{}").errors[0], /not an A-12 check sheet/);
  assert.match(checkPaste("not json").errors[0], /Not valid JSON/);
});

test("gold entries: right keeps the reader's call, wrong the correction, unsure is left out; no notes", () => {
  assert.deepEqual(expectedOf(PASTE.results[2]), { pick: "no_clear_pick", brand: null });
  const g = goldEntries(PASTE);
  assert.equal(g.length, 3);
  assert.deepEqual(g.map((e) => e.expected), [
    { pick: "brand", brand: "Squier" }, { pick: "brand", brand: "Yamaha" }, { pick: "no_clear_pick", brand: null }]);
  assert.equal(g[0].from, "could change a win");
  assert.ok(!JSON.stringify(g).includes("bottom line"), "notes stay out of the repo");
  const gold = emptyGold();
  assert.equal(mergeGold(gold, g), 3);
  assert.equal(mergeGold(gold, goldEntries(PASTE)), 0, "the same sheet is added once");
});

test("the gold file in the repo is well formed", () => {
  const gold = JSON.parse(readFileSync(new URL("./fixtures/a12-gold.json", import.meta.url), "utf8"));
  assert.ok(Array.isArray(gold.answers));
  for (const a of gold.answers) {
    assert.ok(a.call_id && a.client_key && a.call_source && a.sheet_id, "keys");
    assert.ok(["brand", "no_clear_pick"].includes(a.expected.pick));
    assert.equal(a.expected.pick === "brand", !!a.expected.brand);
    assert.ok(!("answer_text" in a) && !("note" in a));
  }
});

test("import SQL dollar-quotes the paste safely", () => {
  const p = structuredClone(PASTE);
  p.results[0].note = "contains $a12$ on purpose";
  const sql = importSql(p);
  assert.match(sql, /^select \* from public\.ai_answer_reviews_import\(\$a12x\$/);
  assert.ok(sql.endsWith("$a12x$::jsonb);"));
});
