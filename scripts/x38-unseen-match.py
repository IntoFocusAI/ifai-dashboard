#!/usr/bin/env python3
"""Run the X-38 matcher (scripts/x38-matcher.py, unchanged) on the unseen sample.

Reads unseen/sample.tsv and unseen/searches.json; writes unseen/matcher-output.json with
each product's best candidate, score and decision, plus every distinct brand-matching
candidate title so the hand check can judge recall.
"""
import csv
import importlib.util
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("matcher", os.path.join(HERE, "x38-matcher.py"))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

DIR = os.path.join(HERE, "..", "docs/store-data-sample-test/unseen/")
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
json.dump(out, open(DIR + "matcher-output.json", "w"), indent=1)
for c in ("Fender", "Ledlenser"):
    sub = [o for o in out if o["client"] == c]
    print(c, {d: sum(1 for o in sub if o["dec"] == d) for d in ("auto", "review", "none")})
