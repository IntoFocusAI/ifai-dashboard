"""Usage: python3 -I scripts/check-view-contract.py <export.json|export.csv> [supabase/view-snapshots/columns.json]

Core migration contract check (docs/core-migration.md, Phase 0 and Phase 5). Takes a fresh export of the
snapshot query in scripts/snapshot-canvas-views.sh (taken from production, or from a database where the
core-backed read layer has replaced the views) and compares every view's column names, order and types
with the snapshot contract. Exits 1 on any difference. Views that exist only in the export are listed but
do not fail the check; a view missing from the export, or with different columns, does.
"""
import csv, json, sys

src = sys.argv[1]
contract_path = sys.argv[2] if len(sys.argv) > 2 else 'supabase/view-snapshots/columns.json'
if src.endswith('.csv'):
    rows = list(csv.DictReader(open(src, newline='', encoding='utf-8')))
else:
    raw = open(src).read()
    data = json.loads(raw[raw.index('['):raw.rindex(']') + 1])
    rows = data if isinstance(data, list) else data.get('rows', [])
live = {}
for r in rows:
    cols = r['columns'] if isinstance(r['columns'], list) else json.loads(r['columns'] or '[]')
    live[f"{r['schema']}.{r['name']}"] = [(c['column'], c['type']) for c in cols]
contract = {k: [(c['column'], c['type']) for c in v] for k, v in json.load(open(contract_path)).items()}

failures = []
for view, cols in sorted(contract.items()):
    got = live.get(view)
    if got is None:
        failures.append(f"MISSING  {view}")
        continue
    if got != cols:
        want_names, got_names = [c for c, _ in cols], [c for c, _ in got]
        lost = [c for c in want_names if c not in got_names]
        added = [c for c in got_names if c not in want_names]
        retyped = [f"{c}: {t} -> {dict(got)[c]}" for c, t in cols if c in dict(got) and dict(got)[c] != t]
        detail = '; '.join(x for x in [
            f"missing {lost}" if lost else '', f"extra {added}" if added else '',
            f"type {retyped}" if retyped else '',
            'column order differs' if not (lost or added or retyped) else ''] if x)
        failures.append(f"CHANGED  {view}: {detail}")
extra = sorted(set(live) - set(contract))
for v in extra:
    print(f"new (not in contract, not a failure): {v}")
for f in failures:
    print(f)
print(f"{len(contract) - len(failures)} of {len(contract)} views match the contract")
sys.exit(1 if failures else 0)
