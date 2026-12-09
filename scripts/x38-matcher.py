#!/usr/bin/env python3
"""X-38 Google Shopping automatic matcher (test harness, not product code).

Rebuilt by Worker 38.4 from the rules written in docs/store-data-sample-test.md
("The matcher"), because PR 351 committed the matcher's decisions
(dataforseo/matcher-output.json) but not its code. The constants below were read off
that file's recorded scores, not retuned; `validate` replays the 50 tuning products to
show how closely this rebuild reproduces the recorded decisions.

Rules:
1. Brand must match (Fender or Squier; Ledlenser or Led Lenser), else dropped.
2. cov = share of the candidate's significant words found in our title.
3. Each candidate word missing from our title: -0.15 ("extra").
   Each model code or year in our title missing from the candidate: -0.4.
   A model code in the candidate that our title lacks ("conflict"): score 0.
4. Candidate's median listed price outside 0.45..1.3 x MAP: -0.3.
5. >= 0.6 auto-accept; 0.35..0.6 expert review; below, no match.
6. Variant rule (Worker 38.13, 9 Dec 2026): if our title and the candidate's title do not
   carry the same variant words (VARIANTS: Pro, Core, RGB, HSS, Jr and so on), score 0, as
   for a conflicting model code, so a candidate with the right variant wins instead. The
   words are derived from the catalog titles by scripts/x38-variant-words.py, not picked by
   hand. Weights and thresholds are unchanged.

Usage:
  python3 scripts/x38-matcher.py validate
  python3 scripts/x38-matcher.py run <candidates.json> <out.json>
  python3 scripts/x38-matcher.py replay   # tuning 50, unseen 60, recheck 40: variant rule off vs on
"""
import json
import re
import statistics
import sys

AUTO, REVIEW = 0.6, 0.35
EXTRA_PEN, MISSING_PEN, PRICE_PEN = 0.15, 0.4, 0.3
BAND = (0.45, 1.3)
TOP_N = 10  # the matcher only saw the first 10 results of each search

BRANDS = {
    "Fender": re.compile(r"\b(fender|squier)\b", re.I),
    "Ledlenser": re.compile(r"\b(ledlenser|led\s*lenser)\b", re.I),
}
STOP = set(
    """fender squier squire ledlenser lenser led by the and with for of in a an
    electric guitar guitars pack bundle rechargeable
    black white red blue green yellow orange purple pink gold silver grey gray brown
    natural sunburst burst metallic frost charcoal color colour tone
    maple rosewood laurel ebony fingerboard fretboard pickguard""".split()
)
CODE = re.compile(r"^[a-z]+\d+[a-z]*$")  # h7r, af12r, mh10, kidbeam4, 10g is caught below
CODE2 = re.compile(r"^\d+[a-z]$")  # 10g style amp codes
NOT_CODE = re.compile(r"^(ip\d+|\d+(lm|m|g|ft|mm|h|mah|w))$")
YEAR = re.compile(r"^(19[4-9]\d|20[0-3]\d)$")
# Variant words per client, derived from the catalog titles (scripts/x38-variant-words.py
# re-derives them and fails if this list differs).
VARIANTS = {
    "Fender": {"hss", "hh", "fmt", "sh", "jr", "classic", "modified"},
    "Ledlenser": {"pro", "core", "signature", "rgb"},
}
VARIANT_RULE = True


def norm_variant(w):
    return "jr" if w == "junior" else w


def variants(client, ws):
    return {norm_variant(w) for w in ws} & VARIANTS[client]


def words(s):
    return [w for w in re.split(r"[^a-z0-9]+", (s or "").lower()) if len(w) >= 2 and w not in STOP]


def codes(ws):
    out = set()
    for w in ws:
        if NOT_CODE.match(w):
            continue
        if CODE.match(w) or CODE2.match(w) or YEAR.match(w):
            out.add(w)
    return out


def score(client, our_title, map_usd, cand):
    if not BRANDS[client].search(cand["title"] or ""):
        return 0.0, "brand"
    ours = set(words(our_title))
    theirs = words(cand["title"])
    if not theirs:
        return 0.0, "empty"
    tset = list(dict.fromkeys(theirs))
    hit = [w for w in tset if w in ours]
    cov = len(hit) / len(tset)
    extra = len(tset) - len(hit)
    our_codes, their_codes = codes(ours), codes(tset)
    conflict = len(their_codes - our_codes)
    missing = len(our_codes - set(tset))
    prices = [p for p in cand["prices"] if p]
    med = statistics.median(prices) if prices else None
    price_ok = med is None or (BAND[0] * map_usd <= med <= BAND[1] * map_usd)
    conf = cov - EXTRA_PEN * extra - MISSING_PEN * missing - (0 if price_ok else PRICE_PEN)
    if conflict:
        conf = 0.0
    vdiff = (variants(client, ours) ^ variants(client, tset)) if VARIANT_RULE else set()
    if vdiff:
        conf = 0.0
    conf = max(0.0, min(1.0, round(conf, 2)))
    why = f"cov={cov:.2f} conflict={conflict} extra={extra} missing={missing} price_ok={price_ok}"
    if vdiff:
        why += " variant=" + "/".join(sorted(vdiff))
    return conf, why


def decide(conf):
    return "auto" if conf >= AUTO else "review" if conf >= REVIEW else "none"


def match(product, candidates):
    """candidates: list of {title, prices[], product_id, source}. Returns best decision."""
    best = None
    for c in candidates:
        conf, why = score(product["client"], product["title"], float(product["map_usd"]), c)
        if best is None or conf > best["conf"]:
            best = {"conf": conf, "why": why, "cand": c["title"], "product_id": c.get("product_id"), "data_docid": c.get("data_docid"), "gid": c.get("gid"), "median_price": (sorted(p for p in c["prices"] if p) or [None])[len([p for p in c["prices"] if p]) // 2], "source": c.get("source")}
    if best is None:
        best = {"conf": 0.0, "why": "no candidates", "cand": None, "product_id": None, "source": None}
    best["dec"] = decide(best["conf"])
    return best


def pool(items_by_source):
    """Group search items by product_id (or title) so price is the median across listings."""
    groups = {}
    for source, items in items_by_source:
        for it in (items or [])[:TOP_N]:
            key = it.get("product_id") or ("t:" + (it.get("title") or ""))
            g = groups.setdefault(key, {"title": it.get("title"), "prices": [], "product_id": it.get("product_id"), "data_docid": it.get("data_docid"), "gid": it.get("gid"), "source": source})
            g["prices"].append(it.get("price"))
    return list(groups.values())


def tuning_inputs():
    """The 50 tuning products with their stored searches: [(asin, product, sources)]."""
    base = "docs/store-data-sample-test/dataforseo/"
    res = json.load(open(base + "results.json"))["products"]
    bar = json.load(open(base + "barcode-retest.json"))["jobs"]
    out = []
    for p in res:
        srcs = [
            ("gtin", p.get("gtin_search_first_titles")),
            ("title", p.get("title_search_first_titles")),
            ("short_title", p.get("short_title_search_first_titles")),
        ]
        srcs += [(j["kind"], j["items"]) for j in bar if j["asin"] == p["asin"]]
        out.append((p["asin"], {"client": p["client"], "title": p["csv_title"], "map_usd": p["map_usd"]}, srcs))
    return out


def searched_inputs(d):
    """A sample run by x38-unseen-fetch.py: d holds sample.tsv and searches.json."""
    import csv
    rows = list(csv.DictReader(open(d + "sample.tsv"), delimiter="\t"))
    jobs = json.load(open(d + "searches.json"))["jobs"]
    return [(r["asin"], {"client": r["client"], "title": r["title"], "map_usd": float(r["map_usd"])},
             [(j["kind"], j["items"]) for j in jobs if j["asin"] == r["asin"]]) for r in rows]


def replay():
    """Decisions with the variant rule off and on; prints every product whose decision or pick changes."""
    global VARIANT_RULE
    sets = [("tuning 50", tuning_inputs()), ("unseen 60", searched_inputs("docs/store-data-sample-test/unseen/")),
            ("recheck 40", searched_inputs("docs/store-data-sample-test/recheck/"))]
    for name, inputs in sets:
        print(f"== {name}")
        for asin, prod, srcs in inputs:
            VARIANT_RULE = False
            off = match(prod, pool(srcs))
            VARIANT_RULE = True
            on = match(prod, pool(srcs))
            if (off["dec"], off["cand"]) != (on["dec"], on["cand"]):
                print(f"{prod['client']}\t{asin}\t{prod['title'][:70]}\n   off: {off['dec']} {off['conf']} {off['cand']}\n   on:  {on['dec']} {on['conf']} {on['cand']} [{on['why']}]")


def validate():
    global VARIANT_RULE
    VARIANT_RULE = False  # validates the rebuild of the original matcher
    base = "docs/store-data-sample-test/dataforseo/"
    rec = {r["asin"]: r for r in json.load(open(base + "matcher-output.json"))}
    same = 0
    rows = []
    for asin, prod, srcs in tuning_inputs():
        p = {"asin": asin}
        m = match(prod, pool(srcs))
        r = rec[p["asin"]]
        ok = m["dec"] == r["dec"]
        same += ok
        rows.append((ok, p["asin"], r["dec"], r["conf"], m["dec"], m["conf"], r["cand"], m["cand"]))
    for row in rows:
        if not row[0]:
            print("DIFF", row[1:])
    print(f"decisions reproduced: {same} of {len(rows)}")


if __name__ == "__main__":
    if sys.argv[1] == "validate":
        validate()
    elif sys.argv[1] == "replay":
        replay()
    elif sys.argv[1] == "run":
        data = json.load(open(sys.argv[2]))
        out = []
        for p in data:
            m = match(p, pool([(s["source"], s["items"]) for s in p["searches"]]))
            out.append({"client": p["client"], "asin": p["asin"], "title": p["title"], **m})
        json.dump(out, open(sys.argv[3], "w"), indent=1)
        print(json.dumps({d: sum(1 for o in out if o["dec"] == d) for d in ("auto", "review", "none")}))
