#!/usr/bin/env python3
"""X-38 unseen-products test: fetch Google Shopping candidates from DataForSEO (test harness).

Reads docs/store-data-sample-test/unseen/sample.tsv. Runs the same searches as the 9 Dec
matcher test: full title, short title (first 7 words) when the full-title top result is
another brand or empty, "Ledlenser <code>" for Ledlenser titles with a model code, and three
barcode forms (EAN-13, GTIN-14, brand + UPC-12) where a GTIN is stored. US, English,
standard queue, depth 40. Auth is added by the session proxy; no credentials are sent here.

Usage:
  python3 scripts/x38-unseen-fetch.py search  [dir] [cap_usd]  # writes <dir>/searches.json
  python3 scripts/x38-unseen-fetch.py sellers [dir] [cap_usd]  # sellers for auto-accepted matches -> <dir>/sellers.json
dir defaults to docs/store-data-sample-test/unseen/ and cap to $3.00 (Worker 38.13 ran the
recheck with dir docs/store-data-sample-test/recheck/ and caps $0.35 + $0.15). A post that
could take spend past the cap is not sent; spend is also checked after every call.
"""
import csv
import json
import os
import re
import sys
import time
import urllib.request

API = "https://api.dataforseo.com/v3/"
DIR = (sys.argv[2].rstrip("/") + "/") if len(sys.argv) > 2 else "docs/store-data-sample-test/unseen/"
CAP_USD = float(sys.argv[3]) if len(sys.argv) > 3 else 3.00
EST_PER_TASK = 0.0015  # upper estimate of one standard-queue task, for the pre-post check
spent = 0.0


def call(method, path, body=None):
    global spent
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body else None,
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as r:
        j = json.load(r)
    spent += j.get("cost") or 0
    if spent > CAP_USD:
        raise SystemExit(f"spend cap reached: {spent}")
    return j


def post(kind, payloads):
    ids = []
    for i in range(0, len(payloads), 100):
        chunk = [{**p["payload"], "location_code": 2840, "language_code": "en", "priority": 1, "tag": p["tag"]} for p in payloads[i:i + 100]]
        if spent + EST_PER_TASK * len(chunk) > CAP_USD:
            raise SystemExit(f"not posting {len(chunk)} tasks: spent {spent:.4f} would pass cap {CAP_USD}")
        j = call("POST", f"merchant/google/{kind}/task_post", chunk)
        for t in j["tasks"]:
            if t["status_code"] != 20100:
                print("post error", t["status_code"], t["status_message"], t.get("data", {}).get("tag"))
                continue
            ids.append((t["id"], t["data"]["tag"]))
    return ids


def collect(kind, ids):
    out, pending = {}, dict(ids)
    for attempt in range(120):
        if not pending:
            break
        time.sleep(20)
        for tid, tag in list(pending.items()):
            j = call("GET", f"merchant/google/{kind}/task_get/advanced/{tid}")
            t = j["tasks"][0]
            if t["status_code"] == 20000:
                out[tag] = t.get("result") or []
                del pending[tid]
            elif t["status_code"] not in (40601, 40602):
                out[tag] = {"error": t["status_code"], "message": t["status_message"]}
                del pending[tid]
        print(f"{kind}: {len(out)} done, {len(pending)} pending, spent ${spent:.4f}", flush=True)
    return out


def trim_items(result, n=15):
    items = []
    for r in result or []:
        for it in r.get("items") or []:
            if it.get("type") != "google_shopping_serp":
                continue
            items.append({k: it.get(k) for k in ("title", "seller", "price", "product_id", "data_docid", "gid")})
    return items[:n]


def clean(title):
    return re.sub(r"\s+", " ", re.sub(r"[()\[\],]", " ", title)).strip()[:200]


CODE = re.compile(r"\b([A-Z]{1,3}\d{1,2}R?)\b")


def search():
    rows = list(csv.DictReader(open(DIR + "sample.tsv"), delimiter="\t"))
    jobs = []
    for r in rows:
        jobs.append({"asin": r["asin"], "kind": "title", "payload": {"keyword": clean(r["title"])}})
        if r["client"] == "Ledlenser":
            codes = [c for c in CODE.findall(r["title"]) if not c.startswith("IP")]
            m = re.search(r"Kid(beam|led)\s?\d+R?", r["title"], re.I)
            code = codes[0] if codes else (m.group(0).replace(" ", "") if m else None)
            if code:
                jobs.append({"asin": r["asin"], "kind": "model_code", "payload": {"keyword": f"Ledlenser {code}"}})
        g = (r["gtin"] or "").strip()
        if g:
            g14 = g.zfill(14)
            jobs.append({"asin": r["asin"], "kind": "ean13", "payload": {"keyword": g14[-13:]}})
            jobs.append({"asin": r["asin"], "kind": "gtin14", "payload": {"keyword": g14}})
            jobs.append({"asin": r["asin"], "kind": "brand+upc12", "payload": {"keyword": f"{r['client']} {g14[-12:]}"}})
    for i, j in enumerate(jobs):
        j["tag"] = f"{i}"
        j["payload"]["depth"] = 40
    t0 = time.time()
    res = collect("products", post("products", jobs))
    # Short title when the full-title top result is another brand or empty.
    brand = {"Fender": re.compile(r"fender|squier", re.I), "Ledlenser": re.compile(r"led\s*lenser", re.I)}
    by_asin = {r["asin"]: r for r in rows}
    short = []
    for j in jobs:
        if j["kind"] != "title":
            continue
        items = trim_items(res.get(j["tag"]))
        top = items[0]["title"] if items else ""
        r = by_asin[j["asin"]]
        if not items or not brand[r["client"]].search(top or ""):
            short.append({"asin": j["asin"], "kind": "short_title", "tag": f"s{len(short)}",
                          "payload": {"keyword": " ".join(clean(r["title"]).split()[:7]), "depth": 40}})
    res.update(collect("products", post("products", short)))
    out = []
    for j in jobs + short:
        r = res.get(j["tag"])
        out.append({"asin": j["asin"], "kind": j["kind"], "keyword": j["payload"]["keyword"],
                    "error": r if isinstance(r, dict) else None,
                    "items": trim_items(r) if isinstance(r, list) else []})
    json.dump({"spent_usd": round(spent, 4), "seconds": round(time.time() - t0), "searches": len(out),
               "note": "DataForSEO Merchant Google Shopping products, US/English, depth 40, items trimmed to first 15. No credentials.",
               "jobs": out}, open(DIR + "searches.json", "w"), indent=1)
    print("spent", spent)


def sellers():
    m = json.load(open(DIR + "matcher-output.json"))
    jobs = [{"tag": o["asin"], "payload": {k: o[k] for k in ("product_id", "data_docid", "gid") if o.get(k)}}
            for o in m if o["dec"] == "auto"]
    only = os.environ.get("X38_ASINS")  # optional comma list: fetch sellers for these products only
    if only:
        jobs = [j for j in jobs if j["tag"] in only.split(",")]
    t0 = time.time()
    res = collect("sellers", post("sellers", jobs))
    out = {}
    for asin, r in res.items():
        if isinstance(r, dict):
            out[asin] = r
            continue
        rows = []
        for blk in r:
            for s in blk.get("items") or []:
                rows.append({k: s.get(k) for k in ("seller_name", "domain", "url", "details", "base_price", "shipping_price",
                                                     "total_price", "currency", "product_condition", "product_availability", "product_annotation")})
        out[asin] = rows
    json.dump({"spent_usd": round(spent, 4), "seconds": round(time.time() - t0), "sellers": out}, open(DIR + "sellers.json", "w"), indent=1)
    print("spent", spent)


if __name__ == "__main__":
    {"search": search, "sellers": sellers}[sys.argv[1]]()
