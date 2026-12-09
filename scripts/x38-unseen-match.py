#!/usr/bin/env python3
"""Run the X-38 matcher (scripts/x38-matcher.py) on a searched sample.

Usage: python3 scripts/x38-unseen-match.py [dir] [out]
  dir defaults to docs/store-data-sample-test/unseen/ and must hold sample.tsv and
  searches.json; out defaults to <dir>/matcher-output.json.
Writes each product's best candidate, score and decision, plus every distinct brand-matching
candidate title so the hand check can judge recall.

PR 453 (Worker 38.4) ran this on the unseen 60 before the variant rule existed. Since
Worker 38.13 the matcher applies the variant rule; the unseen 60 rerun with the rule is in
docs/store-data-sample-test/recheck/unseen-replay/matcher-output.json.
"""
import csv
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("matcher", os.path.join(HERE, "x38-matcher.py"))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

DIR = (sys.argv[1].rstrip("/") + "/") if len(sys.argv) > 1 else os.path.join(HERE, "..", "docs/store-data-sample-test/unseen/")
OUT = sys.argv[2] if len(sys.argv) > 2 else DIR + "matcher-output.json"
rows = list(csv.DictReader(open(DIR + "sample.tsv"), delimiter="\t"))
jobs = json.load(open(DIR + "searches.json"))["jobs"]
out = []
for r in rows:
    srcs = [(j["kind"], j["items"]) for j in jobs if j["asin"] == r["asin"]]
    cands = m.pool(srcs)
    best = m.match({"client": r["client"], "title": r["title"], "map_usd": r["map_usd"]}, cands)
    branded = sorted({c["title"] for c in cands if m.BRANDS[r["client"]].search(c["title"] or "")})
    out.append({"client": r["client"], "asin": r["asin"], "title": r["title"], "map_usd": float(r["map_usd"]),
                **best, "brand_candidates": branded})
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
json.dump(out, open(OUT, "w"), indent=1)
for c in ("Fender", "Ledlenser"):
    sub = [o for o in out if o["client"] == c]
    print(c, {d: sum(1 for o in sub if o["dec"] == d) for d in ("auto", "review", "none")})
