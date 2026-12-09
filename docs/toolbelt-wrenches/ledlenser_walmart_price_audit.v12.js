// ---- Connect retry (added 23 Nov 2026) ----
// Toolbelt connects a wrench's MCP servers once, when the run starts. If that fails, every callTool to
// that server throws "could not be connected" and the run used to fail in under a second. Before any
// work, this checks each required server with listTools (no tool is called). If one is missing, it waits
// 10 s (then 20 s) and runs this same wrench again as a new execution, which connects again. Nothing has
// been read or written at that point, so a retry cannot repeat a write. Other errors are not retried.
// The original wrench code is unchanged below; its run() is renamed __runMain().
const __CR = {"self":"c9e882ff-26ef-46e0-94df-0f47e0c7bec1","servers":["E-Commerce","114f7b2c-b33b-4eb4-b361-9b15112fc711"],"stepMs":330000,"waits":[10000,20000]};
async function __crMissing() {
  const missing = [];
  await Promise.all(__CR.servers.map(async s => {
    try { await listTools(s); }
    catch (e) { const m = String((e && e.message) || e); if (/could not be connected/i.test(m)) missing.push(m); }
  }));
  return missing;
}
async function run(inputs) {
  const all = inputs || {};
  const clean = {};
  for (const k of Object.keys(all)) if (k !== '_connectAttempt' && k !== '_connectDeadline') clean[k] = all[k];
  const attempt = Number(all._connectAttempt || 0);
  const stepMs = typeof __CR.stepMs === 'number' ? __CR.stepMs : (__CR.stepMs[clean.action] || __CR.stepMs.default);
  const deadline = Number(all._connectDeadline || (Date.now() + stepMs - 20000));
  const missing = await __crMissing();
  if (!missing.length) return __runMain(clean);
  if (attempt >= __CR.waits.length) throw new Error(missing[0] + ` (still not connected after ${attempt} retries)`);
  const wait = __CR.waits[attempt];
  if (Date.now() + wait + 30000 > deadline) throw new Error(missing[0] + ' (no time left in this step to retry)');
  console.log(`connect retry ${attempt + 1}: ${missing.length} server(s) not connected; waiting ${wait / 1000}s, then running again`);
  await new Promise(r => setTimeout(r, wait));
  const r = await callTool('workspace', 'wrench_execute', {
    wrenchId: __CR.self,
    inputs: Object.assign({}, clean, { _connectAttempt: attempt + 1, _connectDeadline: deadline }),
    timeout: Math.max(30000, deadline - Date.now())
  });
  const text = r && typeof r.text === 'string' ? r.text : (typeof r === 'string' ? r : JSON.stringify(r));
  if (!/executed successfully/i.test(text)) throw new Error(`connect retry ${attempt + 1} failed: ` + String(text).slice(0, 1500));
  const i = text.indexOf('Outputs:');
  let out = null;
  if (i >= 0) { try { out = JSON.parse(text.slice(i + 8).split('\n\nLogs:')[0].trim()); } catch (_) { out = null; } }
  if (out && typeof out === 'object' && !Array.isArray(out)) return Object.assign({}, out, { connectRetry: attempt + 1 });
  return { connectRetry: attempt + 1, retryOutput: String(text).slice(0, 4000) };
}
// ---- end connect retry ----

async function __runMain(inputs) {
  const SB = '114f7b2c-b33b-4eb4-b361-9b15112fc711';
  const JOB = 'map_leakage_walmart';
  const COLLECTOR = 'ledlenser_walmart_v5';
  const VERSION = 12;
  // v12 (core migration Phase 4, 8 Dec 2026): after the observation rows are written to
  // ledlenser_private.retail_price_observations, the same rows go to core.record_retail_checks. A core
  // error is reported in outputs.core.error and never fails the run. Checking and legacy writes unchanged.
  // v11 (R-21 + R-10 parity, 7 Dec 2026): (1) when no model code is found, the listing is searched by
  // its Amazon title ('Ledlenser' + the first words of the title) and a result must still be a
  // Ledlenser product (brand guard), carry every digit-bearing word of that title (part numbers such
  // as 7953 or H7R.2), share most of its other words, agree on accessory, bundle and color, and fall
  // in the price band; (2) a check that reached no result (empty or off-topic search, nothing to
  // search for) no longer stamps wmt_checked_at, the same rule the retailer rows follow.
  // v10 (R-21, 3 Dec 2026): every observation row stores the page the check read. A no_match row
  // stores the Walmart search page for its query; a check_failed row stores the search page it tried
  // (none when no model code was found to search for) and its reason in `title`, written as
  // "check failed: <reason>" (the table has no reason column; title is otherwise empty on these rows).
  // Collector ledlenser_walmart_v4. Everything else is unchanged from v8.
  // v8 (R-10 step 2): every check also appends one row to ledlenser_private.retail_price_observations
  // (priced / no_match / check_failed, source retailer_checker), written after and apart from the
  // column update so neither can block the other. The wmt_* and PR 244 streak columns are written as in v7.
  // v8 false-miss fix (23 Nov 2026, P6 B076CS82MV): a search whose results hold no Ledlenser title is
  // treated like an empty search (stamp only, check_failed, streak unchanged); and before a 2nd miss
  // drops a stored price, the stored Walmart URL is re-scraped: if it still shows a price for the same
  // product, the price is kept from that page (priced, streak reset).
  const RETAILER = 'walmart', DOMAIN = 'walmart.com', OBS = 'ledlenser_private.retail_price_observations';
  const RUN_ID = `ledlenser_walmart_price_audit:v${VERSION}:${new Date().toISOString()}`;
  // v7: a stored Walmart price is dropped after this many passes in a row whose search returned
  // results but no match (Brian Magazu, 18 Nov 2026). Empty and failed searches don't count.
  const DROP_AFTER_MISSES = 2;
  const started = Date.now();
  const batchSize = Math.max(1, Math.min(60, Number(inputs.batchSize || 30)));
  const concurrency = Math.max(1, Math.min(6, Number(inputs.concurrency || 4)));
  const budgetMs = Math.max(30, Number(inputs.timeBudgetSec || 200)) * 1000;
  const asinList = Array.isArray(inputs.asins) && inputs.asins.length ? inputs.asins : null;
  const log = [];

  async function sbq(query) {
    const r = await callTool(SB, 'execute_sql', { query });
    const txt = typeof r === 'string' ? r : (r && typeof r.result === 'string' ? r.result : JSON.stringify(r));
    const m = txt.match(/<untrusted-data-[a-f0-9-]+>\s*(\[[\s\S]*?\])\s*<\/untrusted-data-/);
    if (!m) throw new Error('Supabase error: ' + txt.slice(0, 500));
    return JSON.parse(m[1]);
  }
  const esc = s => (s === null || s === undefined) ? 'NULL' : `'${String(s).replace(/'/g, "''")}'`;

  const COLS = `r.asin, r.wmt_title AS stored_wmt_title, r.wmt_price AS stored_wmt, r.wmt_url AS stored_wmt_url, r.wmt_miss_streak AS miss_streak, c.title, c.color, c.brand_sku, c.model_number, b.label AS sheet_label, r.offer_price, r.map_price, COALESCE(c.is_bundle, false) AS is_bundle`;
  const FROM = `FROM ledlenser.retail_buybox_map r JOIN ledlenser.catalog c ON c.asin = r.asin LEFT JOIN ledlenser.brand_catalog b ON b.sku = c.brand_sku`;
  const GENUINE = `(c.brand_sku IS NOT NULL OR c.title ILIKE '%led%lenser%')`;
  let offset = 0, wrapped = false, rows;
  if (asinList) {
    rows = await sbq(`SELECT ${COLS} ${FROM} WHERE r.asin IN (${asinList.map(esc).join(',')})`);
  } else {
    const st = await sbq(`SELECT cursor_offset FROM ledlenser.job_state WHERE job_key='${JOB}'`);
    offset = st.length ? Number(st[0].cursor_offset || 0) : 0;
    const q = off => `SELECT ${COLS} ${FROM} WHERE ${GENUINE} ORDER BY r.asin LIMIT ${batchSize} OFFSET ${off}`;
    rows = await sbq(q(offset));
    if (!rows.length) { offset = 0; wrapped = true; rows = await sbq(q(0)); }
  }

  const EDITIONS = ['core', 'pro', 'signature', 'work', 'rgb', 'qc', 'lep', 'warm', 'tac', 'kids', 'mini', 'plus', 'x'];
  const COLORS = ['black', 'white', 'red', 'blue', 'green', 'yellow', 'orange', 'pink', 'purple', 'gray', 'grey', 'silver', 'gold', 'camo', 'sand'];
  const NOT_THE_LIGHT = /\b(used|refurb\w*|pre-?owned|replacement|headband only|battery pack|spare battery|charging cable|charger|mount(ing)? kit|holster|pouch|case only|filter|lens cap)\b/i;
  const BUNDLE = /\b(bundle|gift ?box|combo|kit|set|pack of|\d+[- ]pack|and flex\d+|\+ ?flex)\b/i;
  const toks = s => String(s || '').toLowerCase().replace(/®|™/g, '').replace(/[^a-z0-9.]+/g, ' ').split(' ').filter(Boolean);
  // Model code: letters then digits, optional letters (H7R, HF8R, MH10, P7R, ML6, K4R, iH5, Kidbeam4, EX7R, H3.2).
  const isModel = t => /^[a-z]{1,8}\d{1,2}(\.\d)?[a-z]{0,3}$/.test(t) && !/^(ip\d+|usb|aaa?|\d)/.test(t) && !/^(c\d|lm|mah)$/.test(t);
  function modelOf(text) {
    const t = toks(String(text || '').replace(/^\s*(zweibr\S*\s+)?led[\s-]*lenser[\s,:\-|]*/i, ''));
    for (let i = 0; i < Math.min(t.length, 6); i++) if (isModel(t[i])) return { code: t[i], editions: t.slice(i + 1, i + 4).filter(w => EDITIONS.includes(w)) };
    return null;
  }
  const editionsIn = (title, code) => { const t = toks(title); const i = t.indexOf(code); return i < 0 ? [] : [...new Set(t.slice(i + 1, i + 4).filter(w => EDITIONS.includes(w)))]; };
  const colorsIn = s => { const t = new Set(toks(s)); return COLORS.filter(c => t.has(c)).map(c => c === 'grey' ? 'gray' : c).sort(); };
  const overlap = (a, b) => { const A = new Set(toks(a).filter(w => w.length > 2)), B = new Set(toks(b)); if (!A.size) return 0; let h = 0; for (const w of A) if (B.has(w)) h++; return h / A.size; };

  const isBranded = it => /led\s*-?\s*lenser/i.test(String(it.title || '')) || /river city tools/i.test(String(it.seller || ''));
  // v8: re-read one stored Walmart product page. { item } when it loads, { err } otherwise.
  async function rescrape(url) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const w = await callTool('E-Commerce', 'scrape_product', { marketplace: 'walmart', url, auto_database_threshold: 0 });
        const obj = typeof w === 'string' ? JSON.parse(w) : w;
        const it = obj && Array.isArray(obj.results) ? obj.results[0] : null;
        if (it) return { item: it };
        if (attempt) return { err: 'no_product: ' + JSON.stringify(obj || '').slice(0, 160) };
      } catch (e) { if (attempt) return { err: String(e.message || e).slice(0, 160) }; }
    }
    return { err: 'unreachable' };
  }

  // v11: title search for listings with no model code. The query is 'Ledlenser' plus the first seven
  // words of the Amazon title after the brand words. Words with a digit (part numbers, H7R.2) must all
  // appear in a result; of the other words (3+ letters), at least 60% must.
  const BRAND_WORDS = /^(led|lenser|ledlenser|zweibr\S*|led-lenser)$/i;
  const TITLE_STOP = new Set(['with', 'for', 'and', 'the', 'compatible']);
  function titleQuery(title) {
    const words = String(title || '').replace(/zweibr\S*/gi, ' ').replace(/®|™|²/g, '').replace(/[^A-Za-z0-9.' -]+/g, ' ').split(/[\s-]+/)
      .map(w => w.replace(/^[.']+|[.']+$/g, '')).filter(w => w && !BRAND_WORDS.test(w));
    return words.length ? ['Ledlenser', ...words.slice(0, 7)].join(' ') : null;
  }
  async function checkOne(row) {
    // Prefer the sheet label for the model; fall back to the Amazon title.
    const fromSheet = modelOf(row.sheet_label);
    const m = fromSheet || modelOf(row.title);
    const byTitle = !m;
    const tq = byTitle ? titleQuery(row.title) : null;
    if (byTitle && !tq) return { asin: row.asin, status: 'no_model_code', title: row.title };
    const editions = byTitle ? [] : [...new Set(fromSheet ? m.editions : (m.editions.length ? m.editions : editionsIn(row.title, m.code)))].sort();
    const amzBundle = BUNDLE.test(String(row.title || '')) || !!row.is_bundle;
    const amzAccessory = NOT_THE_LIGHT.test(String(row.title || ''));
    const ref = row.map_price != null ? Number(row.map_price) : (row.offer_price != null ? Number(row.offer_price) : null);
    const myColors = colorsIn(`${row.color || ''} ${row.sheet_label || ''}`);
    const query = byTitle ? tq : ['Ledlenser', m.code.toUpperCase(), ...editions.map(e => e[0].toUpperCase() + e.slice(1))].join(' ');
    const qWords = byTitle ? toks(tq).filter(w => !BRAND_WORDS.test(w)) : [];
    const digitWords = qWords.filter(w => /\d/.test(w));
    const plainWords = qWords.filter(w => !/\d/.test(w) && w.length > 2 && !TITLE_STOP.has(w));
    let items = [];
    try {
      const w = await callTool('E-Commerce', 'search_products', { marketplace: 'walmart', query, maxItems: 20 });
      const pages = w && Array.isArray(w.pages) ? w.pages : [w];
      for (const p of pages) items.push(...((p && (p.results || p.items || p.products)) || []));
    } catch (e) { return { asin: row.asin, status: 'search_error', err: String(e.message || e).slice(0, 160), query }; }
    // v7: an empty result is not evidence the listing is gone (Walmart search hiccup); stamp only.
    if (!items.length) return { asin: row.asin, status: 'no_results', query };
    // v8: one rule for a search result and for the re-scraped stored page. Returns a reject reason or null.
    const judge = it => {
      const t = String(it.title || ''); const price = Number(it.price); const seller = String(it.seller || '');
      if (!price || isNaN(price)) return 'no_price';
      if (!isBranded(it)) return 'not_ledlenser';
      if (/\bcoast\b/i.test(t)) return 'coast_era';
      if (byTitle) {
        // v11 title match: part numbers exact, most words shared, accessory/bundle/color/price agree.
        const tt = new Set(toks(t));
        if (!digitWords.every(w => tt.has(w))) return 'title_number';
        if (plainWords.length && plainWords.filter(w => tt.has(w)).length / plainWords.length < 0.6) return 'title_words';
        if (NOT_THE_LIGHT.test(t) !== amzAccessory) return 'accessory_or_used';
        if (/\b(used|refurb\w*|pre-?owned)\b/i.test(t)) return 'accessory_or_used';
        if (amzBundle !== BUNDLE.test(t)) return 'bundle';
        const wc = colorsIn(t);
        if (myColors.length && wc.length && wc.join('|') !== myColors.join('|')) return 'color';
        if (ref) { const ratio = price / ref; if (ratio < 0.5 || ratio > 1.6) return 'price_band'; }
        return null;
      }
      if (!toks(t).includes(m.code)) return 'model';
      if (editionsIn(t, m.code).sort().join('|') !== editions.join('|')) return 'edition';
      if (NOT_THE_LIGHT.test(t)) return 'accessory_or_used';
      if (!amzBundle && BUNDLE.test(t)) return 'bundle';
      const wc = colorsIn(t);
      if (myColors.length && wc.length && wc.join('|') !== myColors.join('|')) return 'color';
      if (ref) { const ratio = price / ref; if (ratio < 0.5 || ratio > 1.6) return 'price_band'; }
      return null;
    };
    // v8: Walmart search sometimes returns ~20 unrelated products (23 Nov: "Ledlenser P6" twice). If
    // no result is a Ledlenser title, the search said nothing about this listing: stamp only.
    const brandHits = items.filter(isBranded).length;
    if (!brandHits) return { asin: row.asin, status: 'off_topic', query, seen: items.length, sample: items.slice(0, 3).map(i => String(i.title || '').slice(0, 60)) };
    const rej = {}; const r = k => { rej[k] = (rej[k] || 0) + 1; };
    let best = null, bestScore = -1;
    for (const it of items) {
      const t = String(it.title || ''); const seller = String(it.seller || '');
      const why = judge(it);
      if (why) { r(why); continue; }
      // Prefer the brand seller, then title overlap with the Amazon title.
      const score = (/river city tools/i.test(seller) ? 1 : 0) + overlap(t, row.title);
      if (score > bestScore) { bestScore = score; best = it; }
    }
    if (!best) {
      const st = String(row.stored_wmt_title || '');
      const staleStored = !byTitle && !!st && (/\bcoast\b/i.test(st) || !toks(st).includes(m.code) || editionsIn(st, m.code).sort().join('|') !== editions.join('|'));
      const streak = Number(row.miss_streak || 0) + 1;
      let dropped = !staleStored && streak >= DROP_AFTER_MISSES && row.stored_wmt != null;
      // v8: before dropping, re-read the stored Walmart page. Still the same product with a price: keep it.
      let rescue = null;
      if (dropped && row.stored_wmt_url) {
        rescue = await rescrape(row.stored_wmt_url);
        if (rescue.item) {
          const why = judge(rescue.item);
          if (!why) {
            const it = rescue.item, price = Number(it.price);
            const map = row.map_price != null ? Number(row.map_price) : null;
            return {
              asin: row.asin, status: 'matched', rescued: true, query, seen: items.length, rejected: rej, wmt: price, map,
              amz: row.offer_price != null ? Number(row.offer_price) : null,
              leak: map != null ? +(price - map).toFixed(2) : null, conf: +Math.min(1, overlap(it.title, row.title) + 0.5).toFixed(2),
              seller: it.seller || null, title: String(it.title || '').slice(0, 300), url: row.stored_wmt_url,
            };
          }
          rescue = { rejected: why, title: String(rescue.item.title || '').slice(0, 120), price: Number(rescue.item.price) || null };
        }
      }
      return { rescue: rescue || undefined, asin: row.asin, status: 'no_match', query, seen: items.length, rejected: rej, clearStored: staleStored, miss_streak: streak, dropped_price: dropped ? Number(row.stored_wmt) : undefined };
    }
    const price = Number(best.price);
    const map = row.map_price != null ? Number(row.map_price) : null;
    return {
      asin: row.asin, status: 'matched', query, byTitle: byTitle || undefined, wmt: price, map, amz: row.offer_price != null ? Number(row.offer_price) : null,
      leak: map != null ? +(price - map).toFixed(2) : null, conf: +Math.min(1, overlap(best.title, row.title) + 0.5).toFixed(2),
      seller: best.seller || null, title: String(best.title || '').slice(0, 300), url: best.url || null,
    };
  }

  const results = []; let next = 0, skippedForTime = 0;
  async function worker() {
    while (next < rows.length) {
      if (Date.now() - started > budgetMs) { skippedForTime = rows.length - next; next = rows.length; break; }
      const row = rows[next++];
      try { results.push(await checkOne(row)); } catch (e) { log.push(`${row.asin}: ${String(e.message || e).slice(0, 160)}`); }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, rows.length) }, worker));

  const summary = { version: VERSION, processed: results.length, matched: results.filter(x => x.status === 'matched').length, below_map: results.filter(x => x.leak != null && x.leak < 0).length, no_match: results.filter(x => x.status === 'no_match').length, no_results: results.filter(x => x.status === 'no_results').length, off_topic: results.filter(x => x.status === 'off_topic').length, rescued: results.filter(x => x.rescued).length, dropped: results.filter(x => x.dropped_price != null).length, errors: results.filter(x => x.status === 'search_error').length };
  const TS_ISO = new Date().toISOString();
  const TS = `'${TS_ISO}'::timestamptz`;
  // v8 (R-10 step 2): one observation per check. matched -> priced; a search with Ledlenser results
  // but no match -> no_match; anything that did not complete (search error, empty or off-topic
  // search, no model code to search for) -> check_failed.
  const cents = v => (v == null || isNaN(Number(v)) || Number(v) <= 0) ? 'NULL' : Math.round(Number(v) * 100);
  // v10 (R-21): the page each check read, and why a failed check failed.
  const obsStatus = x => x.status === 'matched' ? 'priced' : x.status === 'no_match' ? 'no_match' : 'check_failed';
  const searchUrl = q => q ? 'https://www.walmart.com/search?q=' + encodeURIComponent(q) : null;
  const failReason = x => x.status === 'search_error' ? 'search error: ' + String(x.err || 'unknown')
    : x.status === 'no_results' ? 'search returned no results'
    : x.status === 'off_topic' ? 'search returned no Ledlenser product'
    : x.status === 'no_model_code' ? 'no model code or title to search for' : String(x.status || 'unknown');
  const obsPage = x => obsStatus(x) === 'priced' ? (x.url || null) : searchUrl(x.query);
  const obsTitle = x => { const st = obsStatus(x); return st === 'priced' ? x.title : st === 'check_failed' ? ('check failed: ' + failReason(x)).slice(0, 300) : null; };
  const obsWithoutPage = results.filter(x => !obsPage(x)).length;
  const obsRows = results.map(x => {
    const st = obsStatus(x);
    const p = st === 'priced';
    return `(${esc(x.asin)}, '${RETAILER}', '${DOMAIN}', ${TS}, ${esc(RUN_ID)}, ${esc(COLLECTOR)}, '${st}', ${p ? cents(x.wmt) : 'NULL'}, ${esc(obsPage(x))}, ${esc(obsTitle(x))}, ${p ? esc(x.seller) : 'NULL'}, ${p && x.conf != null ? Math.max(0, Math.min(1, Number(x.conf))) : 'NULL'}, 'retailer_checker')`;
  });
  // v12: the same rows as objects, for core.record_retail_checks.
  const coreRows = results.map(x => {
    const st = obsStatus(x);
    const p = st === 'priced';
    const c = p ? cents(x.wmt) : 'NULL';
    return { asin: x.asin, retailer: RETAILER, domain: DOMAIN, observed_at: TS_ISO, status: st, item_cents: c === 'NULL' ? null : c,
      url: obsPage(x), title: obsTitle(x), seller: p ? (x.seller || null) : null,
      match_confidence: p && x.conf != null ? Math.max(0, Math.min(1, Number(x.conf))) : null, collector: COLLECTOR, source: 'retailer_checker' };
  });
  const obsSql = obsRows.length ? `WITH ins AS (INSERT INTO ${OBS} (asin, retailer, domain, observed_at, run_id, collector, status, item_cents, url, title, seller, match_confidence, source) VALUES\n${obsRows.join(',\n')}\nRETURNING 1) SELECT count(*)::int AS n FROM ins;` : null;
  const obsCounts = results.reduce((a, x) => { const k = x.status === 'matched' ? 'priced' : x.status === 'no_match' ? 'no_match' : 'check_failed'; a[k] = (a[k] || 0) + 1; return a; }, {});
  if (inputs.dryRun) return { dryRun: true, collector: COLLECTOR, ...summary, observations_planned: obsCounts, observations_without_page: obsWithoutPage, observations_preview: results.slice(0, 12).map(x => ({ asin: x.asin, status: obsStatus(x), url: obsPage(x), title: obsTitle(x) })), skippedForTime, results, log };

  const DROP = `wmt_miss_streak + 1 >= ${DROP_AFTER_MISSES}`;
  const sql = ['BEGIN;'];
  for (const x of results) {
    if (x.status === 'search_error') continue; // not checked; try again next pass (observation: check_failed)
    if (x.status === 'matched') {
      sql.push(`UPDATE ledlenser.retail_buybox_map SET wmt_price=${x.wmt}, wmt_title=${esc(x.title)}, wmt_url=${esc(x.url)}, wmt_seller=${esc(x.seller)}, wmt_leakage=${x.leak == null ? 'NULL' : x.leak}, wmt_match_conf=${x.conf}, wmt_checked_at=${TS}, wmt_last_matched_at=${TS}, wmt_miss_streak=0, channels = CASE WHEN channels IS NULL OR channels = '' THEN 'WMT' WHEN channels NOT LIKE '%WMT%' THEN channels || ',WMT' ELSE channels END, updated_at=${TS} WHERE asin=${esc(x.asin)};`);
    } else if (x.status === 'no_match' && x.clearStored) {
      // The stored match is for a different model or the Coast era: wrong data, cleared at once.
      sql.push(`UPDATE ledlenser.retail_buybox_map SET wmt_price=NULL, wmt_title=NULL, wmt_url=NULL, wmt_seller=NULL, wmt_leakage=NULL, wmt_match_conf=NULL, wmt_miss_streak=0, channels = NULLIF(array_to_string(array_remove(string_to_array(channels, ','), 'WMT'), ','), ''), wmt_checked_at=${TS}, updated_at=${TS} WHERE asin=${esc(x.asin)};`);
    } else if (x.status === 'no_match') {
      // v7: results but no match. Count the miss; on the 2nd in a row, drop the stored price.
      sql.push(`UPDATE ledlenser.retail_buybox_map SET wmt_checked_at=${TS}, wmt_miss_streak = wmt_miss_streak + 1,
        wmt_price = CASE WHEN ${DROP} THEN NULL ELSE wmt_price END, wmt_title = CASE WHEN ${DROP} THEN NULL ELSE wmt_title END,
        wmt_url = CASE WHEN ${DROP} THEN NULL ELSE wmt_url END, wmt_seller = CASE WHEN ${DROP} THEN NULL ELSE wmt_seller END,
        wmt_match_conf = CASE WHEN ${DROP} THEN NULL ELSE wmt_match_conf END,
        channels = CASE WHEN ${DROP} THEN NULLIF(array_to_string(array_remove(string_to_array(channels, ','), 'WMT'), ','), '') ELSE channels END,
        updated_at = CASE WHEN ${DROP} AND wmt_price IS NOT NULL THEN ${TS} ELSE updated_at END
        WHERE asin=${esc(x.asin)};`);
    }
    // v11: no_results, off_topic and no_model_code write nothing to the columns (no wmt_checked_at
    // stamp); the observation row records the failed check and its reason.
  }
  const newOffset = asinList ? offset : offset + results.length;
  if (!asinList) {
    const extra = JSON.stringify({ collector: COLLECTOR, ...summary, skipped_for_time: skippedForTime, wrapped, elapsed_sec: Math.round((Date.now() - started) / 1000), errors_sample: log.slice(0, 5) });
    sql.push(`INSERT INTO ledlenser.job_state (job_key, cursor_offset, last_run_at, extra, updated_at) VALUES ('${JOB}', ${newOffset}, ${TS}, ${esc(extra)}::jsonb, ${TS}) ON CONFLICT (job_key) DO UPDATE SET cursor_offset=EXCLUDED.cursor_offset, last_run_at=EXCLUDED.last_run_at, extra=EXCLUDED.extra, updated_at=EXCLUDED.updated_at;`);
  }
  sql.push('COMMIT;', 'SELECT 1 AS ok;');
  // v8: the column write and the observation insert are separate calls; a failure of either is
  // reported and does not stop the other.
  let colErr = null, obs = { written: 0, error: null };
  try { await sbq(sql.join('\n')); } catch (e) { colErr = e; }
  if (obsSql) { try { obs.written = Number(((await sbq(obsSql))[0] || {}).n || 0); } catch (e) { obs.error = String(e.message || e).slice(0, 300); } }
  // v12 (core migration Phase 4): once the legacy observations are in, the same rows go to core. Never fails the run.
  const core = { called: false, error: null };
  if (obsSql && !obs.error && coreRows.length) {
    core.called = true;
    try {
      const cr = (await sbq(`SELECT * FROM core.record_retail_checks('ledlenser', ${esc(RUN_ID)}, ${esc(JSON.stringify(coreRows))}::jsonb);`))[0] || {};
      Object.assign(core, { received: cr.received, written: cr.written, already: cr.already, unlisted: cr.unlisted });
    } catch (e) { core.error = String(e.message || e).slice(0, 300); }
  }
  if (colErr) throw new Error(String(colErr.message || colErr) + ` (observations written: ${obs.written}${obs.error ? ', error: ' + obs.error : ''}; core: ${JSON.stringify(core)})`);
  return { collector: COLLECTOR, ...summary, observations: { ...obs, planned: obsCounts, without_page: obsWithoutPage }, core, skippedForTime, offset, newOffset, wrapped, elapsedSec: Math.round((Date.now() - started) / 1000), results: results.map(x => ({ asin: x.asin, status: x.status, rescued: x.rescued || undefined, rescue: x.rescue, cleared: x.clearStored || undefined, miss_streak: x.miss_streak, dropped_price: x.dropped_price, q: x.query, by_title: x.byTitle || undefined, wmt: x.wmt, map: x.map, leak: x.leak, seller: x.seller, t: x.title && x.title.slice(0, 80), rejected: x.rejected })), log };
}
