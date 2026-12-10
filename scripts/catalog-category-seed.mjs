// Fender catalog stage 2: builds the seed rows for command.listing_catalog_category from the reviewed
// proposal CSV (docs/catalog/fender-category-proposal-2026-12.csv) with the corrections in
// docs/catalog/fender-category-corrections-2026-12.csv applied. The additive migration holds the
// output between the "seed:begin" and "seed:end" markers; scripts/catalog-category-seed.test.ts checks
// that the migration still equals what this file builds from the CSV.
//
//   node scripts/catalog-category-seed.mjs > /tmp/seed.sql   (prints the VALUES rows)
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const CSV_PATH = new URL("../docs/catalog/fender-category-proposal-2026-12.csv", import.meta.url);
/** Label corrections after stage 1 (Brian Magazu's PM review and worker checks, 10 Dec 2026). */
export const CORRECTIONS_PATH = new URL("../docs/catalog/fender-category-corrections-2026-12.csv", import.meta.url);
export const TYPES = ["guitars", "basses", "amps", "other"];
export const CONFIDENCE = ["matched", "inferred", "review"];

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

/**
 * Beginner kit or pack: the title says pack, kit, starter or beginner (whole words). Inferred from the
 * Amazon title only; the beginner question category maps to this flag.
 */
export function isKitOrPack(title) {
  return /\b(pack|kit|starter|beginner)\b/i.test(String(title || ""));
}


// ---- Title rules (fixed 10 Dec 2026 after the PM review of stage 1) ----
// Used to label a listing from its Amazon title when no catalog row matches: stage 1 title rows and,
// next, the new acoustic, bass and amp listings. Fixes: a Fender-only series (Vintera, Player, ...)
// wins over the Squier-series rule; a title with no known brand is "review", never Fender; Esquire is
// an electric guitar; an accessory "for Electric Guitar" is other; Bass VI is a bass.
const OTHER_FMIC = [["Gretsch", /\bgretsch\b/i], ["Jackson", /\bjackson\b/i], ["Charvel", /\bcharvel\b/i], ["EVH", /\bevh\b/i]];
const FENDER_SERIES = /\b(vintera|player( ii| plus)?|american (professional|ultra|vintage|performer|standard|original|acoustasonic)|professional ii|ultra luxe|road worn|custom shop|artist series|acoustasonic|tone master|limited edition player)\b/i;
const SQUIER_SERIES = /\b(affinity|bullet|sonic|classic vibe|contemporary|paranormal|debut|mini strat|mini stratocaster)\b/i;
const ELECTRIC_MODELS = /\b(stratocaster|strat|telecaster|tele|jazzmaster|jaguar|mustang|esquire|esquier|starcaster|electric vi|toronado|meteora|duo-sonic|cyclone|coronado|bronco|electric guitar)\b/i;
const BASS_NAMES = /\b(bass vi|precision bass|jazz bass|p bass|j bass|mustang bass|bronco bass|bass guitar)\b/i;
const ACOUSTIC_WORDS = /\b(acoustic|acoustasonic|newporter|malibu|redondo|paramount|highway series|cd-60|cc-60|fa-\d+|villager|sonoran|kingman)\b/i;
const AMP_WORDS = /\b(amp|amps|amplifier|amplifiers|cabinet)\b/i;
const ACCESSORY_HEAD = /\b(strings|string set|picks|strap|cable|capo|capacitor|pickups|pickup set|tuners|tuning machines|knobs|polish|footswitch)\b/i;
const COMPOUND_ACCESSORY = /\b(guitar|bass)\s+(strings|stings|picks|strap|straps|cable|capo|pickups|tuners|knobs|polish|case|bridge|neck|body|pickguard|upper slide switch|slide switch)\b/i;
const FOR_AN_INSTRUMENT = /\bfor (an? |the |your )?(electric |acoustic |bass )?(guitars?|bass(es)?)\b/i;
const BUNDLE_WORDS = /\b(pack|bundle|kit)\b|\+/i;

/** The last position of a regex match in t, or -1. */
function lastAt(t, re) {
  const g = new RegExp(re.source, "gi");
  let at = -1;
  for (let m = g.exec(t); m; m = g.exec(t)) at = m.index;
  return at;
}

/** Brand, type and subtype from the title alone. brand null and confidence "review" when no brand is named. */
export function inferFromTitle(title) {
  const t = String(title || "");
  let brand = null;
  const other = OTHER_FMIC.find(([, re]) => re.test(t));
  if (other) brand = other[0];
  else if (/\bsquier\b|\bsquire\b/i.test(t)) brand = "Squier";
  else if (FENDER_SERIES.test(t)) brand = "Fender";
  else if (SQUIER_SERIES.test(t)) brand = "Squier";
  else if (/\bfender\b/i.test(t)) brand = "Fender";

  // The instrument named in the title (a pack or bundle counts as its instrument).
  const instrumentAt = Math.max(lastAt(t, ELECTRIC_MODELS), lastAt(t, BASS_NAMES), lastAt(t, ACOUSTIC_WORDS));
  const bundle = BUNDLE_WORDS.test(t);
  // An accessory (never a pack or bundle): "... for Electric Guitar", an accessory word with no instrument
  // named, or an instrument word used as a modifier ("Electric Guitar Strings").
  const accessory = !bundle && (FOR_AN_INSTRUMENT.test(t) || (ACCESSORY_HEAD.test(t) && instrumentAt < 0) || COMPOUND_ACCESSORY.test(t));
  let type = "other";
  let subtype = null;
  if (accessory) {
    type = "other";
  } else if (/\bbass vi\b/i.test(t) || BASS_NAMES.test(t) || (/\bbass\b/i.test(t) && !AMP_WORDS.test(t))) {
    type = "basses"; subtype = /\bacoustic\b/i.test(t) ? "acoustic" : "electric";
  } else if (AMP_WORDS.test(t) && instrumentAt < 0) {
    type = "amps";
  } else if (ACOUSTIC_WORDS.test(t)) {
    type = "guitars"; subtype = "acoustic";
  } else if (instrumentAt >= 0 || bundle || /\bguitar\b/i.test(t) || (brand && SQUIER_SERIES.test(t))) {
    type = "guitars"; subtype = "electric";
  }
  return { brand, type, subtype, confidence: brand ? "inferred" : "review" };
}

/** The corrections file, by ASIN. */
export function corrections(text) {
  const out = new Map();
  for (const c of parseCsv(text)) {
    if (!/^[A-Z0-9]{10}$/.test(c.asin)) throw new Error(`correction ${c.asin}: bad ASIN`);
    if (out.has(c.asin)) throw new Error(`correction ${c.asin}: duplicate`);
    if (!c.brand || !TYPES.includes(c.type) || !CONFIDENCE.includes(c.confidence)) throw new Error(`correction ${c.asin}: bad label`);
    if (!c.decided_by || !c.reason) throw new Error(`correction ${c.asin}: no decided_by or reason`);
    out.set(c.asin, c);
  }
  return out;
}

const lit = v => (v == null || v === "") ? "null" : `'${String(v).replace(/'/g, "''")}'`;

/** One row per ASIN, checked. Throws on a malformed row so a bad CSV cannot be seeded. */
export function seedRows(text, correctionsText = "") {
  const rows = parseCsv(text);
  const fix = corrections(correctionsText);
  const asins = new Set(rows.map(r => r.asin));
  for (const a of fix.keys()) if (!asins.has(a)) throw new Error(`correction ${a}: not in the proposal`);
  const seen = new Set();
  return rows.map((r, i) => {
    const where = `row ${i + 2} (${r.asin})`;
    if (!/^[A-Z0-9]{10}$/.test(r.asin)) throw new Error(`${where}: bad ASIN`);
    if (seen.has(r.asin)) throw new Error(`${where}: duplicate ASIN`);
    seen.add(r.asin);
    if (!r.proposed_brand) throw new Error(`${where}: no brand`);
    if (!TYPES.includes(r.proposed_type)) throw new Error(`${where}: type ${r.proposed_type}`);
    if (!CONFIDENCE.includes(r.confidence)) throw new Error(`${where}: confidence ${r.confidence}`);
    if (!r.match_method) throw new Error(`${where}: no match method`);
    const c = fix.get(r.asin);
    return {
      asin: r.asin,
      brand: c ? c.brand : r.proposed_brand,
      type: c ? c.type : r.proposed_type,
      subtype: (c ? c.subtype : r.proposed_subtype) || null,
      kitOrPack: isKitOrPack(r.title),
      matchMethod: r.match_method,
      confidence: c ? c.confidence : r.confidence,
      note: c ? [r.note, `corrected: ${c.reason} (${c.decided_by})`].filter(Boolean).join("; ") : (r.note || null),
      corrected: Boolean(c),
    };
  });
}

/** The VALUES lines, sorted by ASIN, exactly as they sit in the migration. */
export function seedSql(text, correctionsText = "") {
  return seedRows(text, correctionsText)
    .sort((a, b) => (a.asin < b.asin ? -1 : a.asin > b.asin ? 1 : 0))
    .map(r => `  (${lit(r.asin)}, ${lit(r.brand)}, ${lit(r.type)}, ${lit(r.subtype)}, ${r.kitOrPack}, ${lit(r.matchMethod)}, ${lit(r.confidence)}, ${lit(r.note)})`)
    .join(",\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(seedSql(readFileSync(CSV_PATH, "utf8"), readFileSync(CORRECTIONS_PATH, "utf8")) + "\n");
}
