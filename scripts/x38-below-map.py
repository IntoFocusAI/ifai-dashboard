#!/usr/bin/env python3
"""Below-MAP on Google Shopping, new-condition US sellers only (decision of 9 Dec 2026).

A seller row counts when:
  - condition is new: product_condition is empty or "new", and neither the listing title
    nor the annotation says used, pre-owned, refurbished, open box, B-stock or demo;
  - the seller is US: the store domain is not on a non-US top-level domain and not in
    NON_US (stores identified by hand as shipping from outside the US), and the listing
    title does not say Japan / JP / import;
  - base price (before shipping) is below MAP by at least 1 cent.
Usage:
  python3 scripts/x38-below-map.py earlier   # the 8 Dec seller rows (tuning 50, right-model only)
  python3 scripts/x38-below-map.py unseen <asin,asin,...>   # correct unseen matches
  python3 scripts/x38-below-map.py sample <sample.tsv> <asins> <sellers.json[,...]> <out.json>
The "brand's own store also below MAP" count is reported for information only. Since the
9 Dec decision (Brian Magazu) the MAP list is treated as current and a below-MAP seller is
counted even when the brand's own site has the same price.
"""
import csv
import json
import re
import sys
from collections import Counter

USED = re.compile(r"\b(used|pre-?owned|refurb\w*|renewed|open[- ]box|b-?stock|blemish\w*|demo|second[- ]hand)\b", re.I)
NON_US_TEXT = re.compile(r"\b(japan|jp|import(ed)?|uk version|eu version)\b", re.I)
US_TLDS = {"com", "us", "net", "org", "shop", "store", "co", "io", "biz"}
# Stores on a .com/.shop domain that sell from outside the US (checked by hand, 9 Dec 2026). The
# Tradeinn group (Spain) runs many "US"-labelled storefronts with identical URLs: direct-running,
# endurance-store, sports-district, tripnbikers, sneakin, trek-expert, winter-expert, pecheur-store.
NON_US = {"www.eibabo.com", "www.eibmarkt.com", "www.italianofishingshop.com", "www.military1st.com", "trek-expert.com",
          "www.ishibashi.co.jp", "www.digimart.net", "www.tradeinn.com", "direct-running.com", "endurance-store.com",
          "sports-district.com", "tripnbikers.com", "sneakin.shop", "winter-expert.com", "pecheur-store.com",
          "www.gear4music.com", "www.tme.com", "www.eibabo.us", "www.eibabo.com",
          "pescaencastellon.com"}  # Spain; added by Worker 38.13


BRAND_STORES = {"www.fender.com", "www.ledlenserusa.com"}


def classify(s):
    text = " ".join(str(s.get(k) or "") for k in ("details", "product_annotation"))
    cond = (s.get("product_condition") or "").lower()
    dom = (s.get("domain") or "").lower()
    if cond and cond != "new" or USED.search(text):
        return "used"
    tld = dom.rsplit(".", 1)[-1] if dom else ""
    if (dom and tld not in US_TLDS) or dom in NON_US or NON_US_TEXT.search(text) or (s.get("currency") or "USD") != "USD":
        return "non-US"
    return "new-US"


def summarise(products):
    """products: list of {client, asin, title, map_usd, sellers[]}"""
    res = []
    for p in products:
        rows = []
        for s in p["sellers"]:
            price = s.get("base_price")
            if price is None:
                continue
            k = classify(s)
            rows.append({"seller": s.get("seller_name") or s.get("title") or s.get("domain"), "domain": s.get("domain"),
                         "price": price, "class": k, "below": price < p["map_usd"] - 0.005})
        any_below = any(r["below"] for r in rows)
        nus_below = [r for r in rows if r["below"] and r["class"] == "new-US"]
        res.append({**{k: p[k] for k in ("client", "asin", "title", "map_usd")}, "sellers": len(rows),
                    "any_below": any_below, "newus_below": nus_below,
                    "excluded_below": [r for r in rows if r["below"] and r["class"] != "new-US"],
                    "brand_store_below": any(r["below"] and r["domain"] in BRAND_STORES for r in rows)})
    return res


def report(res):
    for c in ("Fender", "Ledlenser"):
        sub = [r for r in res if r["client"] == c]
        withs = [r for r in sub if r["sellers"]]
        print(f"{c}: {len(sub)} products, {len(withs)} with sellers; any-seller below MAP {sum(r['any_below'] for r in withs)}; "
              f"new-US below MAP {sum(bool(r['newus_below']) for r in withs)}; of those, brand own store also below MAP {sum(bool(r['newus_below']) and r['brand_store_below'] for r in withs)}")
        cnt = Counter(x["seller"] for r in sub for x in r["newus_below"])
        print("  new-US sellers below MAP:", dict(cnt.most_common()))
        exc = Counter(x["class"] for r in sub for x in r["excluded_below"])
        print("  below-MAP rows excluded:", dict(exc))
        for r in sub:
            if r["newus_below"]:
                print("   ", r["asin"], r["title"][:60], "MAP", r["map_usd"], [(x["seller"], x["price"]) for x in r["newus_below"]])


if __name__ == "__main__":
    if sys.argv[1] == "earlier":
        base = "docs/store-data-sample-test/dataforseo/results.json"
        ps = json.load(open(base))["products"]
        right = [p for p in ps if p.get("match_verdict_by_eye") in ("exact", "variant", "right", "close") and p.get("sellers")]
        print("verdicts:", Counter(p.get("match_verdict_by_eye") for p in ps))
        res = summarise([{"client": p["client"], "asin": p["asin"], "title": p["csv_title"], "map_usd": float(p["map_usd"]),
                          "sellers": p["sellers"]} for p in right])
        report(res)
        out = sys.argv[2] if len(sys.argv) > 2 else "docs/store-data-sample-test/unseen/below-map-earlier-recomputed.json"
        json.dump(res, open(out, "w"), indent=1)
    elif sys.argv[1] == "sample":
        # sample <sample.tsv> <asin,asin,...> <sellers.json[,sellers.json...]> <out.json>
        # Later sellers files override earlier ones for the same product (a new pick's sellers).
        rows = {r["asin"]: r for r in csv.DictReader(open(sys.argv[2]), delimiter="\t")}
        keep = set(sys.argv[3].split(","))
        sel = {}
        for f in sys.argv[4].split(","):
            sel.update(json.load(open(f))["sellers"])
        res = summarise([{"client": rows[a]["client"], "asin": a, "title": rows[a]["title"], "map_usd": float(rows[a]["map_usd"]),
                          "sellers": sel.get(a) if isinstance(sel.get(a), list) else []} for a in rows if a in keep])
        report(res)
        json.dump(res, open(sys.argv[5], "w"), indent=1)
    else:
        keep = set(sys.argv[2].split(","))
        d = "docs/store-data-sample-test/unseen/"
        rows = {r["asin"]: r for r in csv.DictReader(open(d + "sample.tsv"), delimiter="\t")}
        sel = json.load(open(d + "sellers.json"))["sellers"]
        res = summarise([{"client": rows[a]["client"], "asin": a, "title": rows[a]["title"], "map_usd": float(rows[a]["map_usd"]),
                          "sellers": sel.get(a) if isinstance(sel.get(a), list) else []} for a in rows if a in keep])
        report(res)
        json.dump(res, open(d + "below-map-unseen.json", "w"), indent=1)
