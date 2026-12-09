#!/usr/bin/env python3
"""Derive the X-38 matcher's variant words from the clients' catalog titles (Worker 38.13).

A variant word is a word that turns one catalog model into another. It is found from
"minimal pairs": two catalog model names that are identical except for that one word
(for example "Ledlenser H7R headlamp" and "Ledlenser H7R Pro headlamp"). Steps, per client:

1. Model name = the Amazon title up to the first comma, " - ", "(", "with", "w/" or
   "bundle", reduced to the matcher's significant words (colours and filler dropped).
2. Keep a word if it forms at least one minimal pair AND appears in at least 2 distinct
   model names (so one-off finish names such as "Oxblood" drop out).
3. Drop words that say what kind of item it is or how it is listed, which retailers add or
   omit freely (EXCLUDE), and Fender body names (Stratocaster, Telecaster, ...), which
   retailers abbreviate ("Strat") and which the rule does not cover.
4. "Junior" is read as "jr".

Input: docs/store-data-sample-test/recheck/catalog-titles.tsv (all products with a MAP
price and a title in production on 9 Dec 2026: 632 Fender, 107 Ledlenser).
Usage: python3 scripts/x38-variant-words.py   # prints the list and checks it equals
                                              # VARIANTS in scripts/x38-matcher.py
"""
import collections
import csv
import importlib.util
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("matcher", os.path.join(HERE, "x38-matcher.py"))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

CUT = re.compile(r",| - | \(|\bwith\b|\bbundle\b|\bw/", re.I)
EXCLUDE = set("""headlamp flashlight torch lantern light pen kids bass string strings series limited edition
    stratocaster telecaster jazzmaster jaguar mustang starcaster esquire esquier meteora toronado""".split())


def model_name(title):
    return frozenset(m.norm_variant(w) for w in m.words(CUT.split(title)[0]))


def derive(path):
    rows = list(csv.DictReader(open(path), delimiter="\t"))
    out = {}
    for client in ("Fender", "Ledlenser"):
        maps = collections.defaultdict(set)  # model name -> MAP prices
        for r in rows:
            if r["client"] == client and model_name(r["title"]):
                maps[model_name(r["title"])].add(float(r["map_usd"]))
        names = set(maps)
        df = collections.Counter(w for n in names for w in n)
        pairs = collections.defaultdict(set)
        for n in names:
            for w in n:
                base = n - {w}
                # A pair counts only when the two models share no MAP price: a word that only
                # rewords the same product (same price) is a description, not a variant.
                if base in names and base and not (maps[n] & maps[base]):
                    pairs[w].add(base)
        out[client] = {w: (len(p), df[w]) for w, p in pairs.items() if df[w] >= 2 and w not in EXCLUDE and not m.codes([w])}
    return out


if __name__ == "__main__":
    got = derive(os.path.join(HERE, "..", "docs/store-data-sample-test/recheck/catalog-titles.tsv"))
    for c, ws in got.items():
        print(c, ", ".join(f"{w} ({p} pair{'s' if p > 1 else ''}, in {d} models)" for w, (p, d) in sorted(ws.items(), key=lambda x: -x[1][0])))
        assert set(ws) == m.VARIANTS[c], (c, set(ws) ^ m.VARIANTS[c])
    print("matches VARIANTS in x38-matcher.py")
