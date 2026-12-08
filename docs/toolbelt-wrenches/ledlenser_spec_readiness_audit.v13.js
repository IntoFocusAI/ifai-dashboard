// ---- v13 (8 Dec 2026, core migration Phase 4) ----
// After the legacy write, the rows just written (spec_readiness for this batch, spec_findability_attempt for its
// attempt keys) go to core.record_spec_checks (migration 20261208194003). A core error shows in outputs.core.error
// and never fails the run. Everything else unchanged. Rollback: re-activate v12.
// ---- v12 (8 Dec 2026, D-05, decision 221) ----
// For a listing whose Amazon product type (ledlenser.listing_content.product_type_name) has a list in
// public.amazon_required_fields, stores every listed field id (and alternate id) the product page fills under
// amazon_spec_values.d05 = {product_type, list_source, expected, found, missing[], fields{}}. Same Amazon
// scrape, no extra calls; the 13-field figures, matching, outcomes and writes are unchanged. amazonOnly
// (with dryRun only) skips ledlenserusa.com. Rollback: re-save docs/toolbelt-wrenches/ledlenser_spec_readiness_audit.v11.js.
// ---- v11 (7 Dec 2026, D-09) ----
// The matched product page opens in a fresh browser session (it was the 2nd+ load of the search's session and
// hit the bot check, so 53 of 92 accepted pages stored 'jsonld_not_read'). Same number of page loads.
// Rollback: re-save docs/toolbelt-wrenches/ledlenser_spec_readiness_audit.v10.js (ifai-dashboard).
// ---- v10 (7 Dec 2026, D-09) ----
// Rule for every client's collector: a listing whose brand-site variants could not be read is filed
// Blocked (it lands in Unchecked with its reason), never Not found. Here: variants come from the search
// page's own ShopifyAnalytics.meta.products (no extra request); /products/<h>.js only when a barcode is
// still needed; product-page JSON-LD when .js fails. A 429's Retry-After is kept in last_error.
// Rollback: re-save docs/toolbelt-wrenches/ledlenser_spec_readiness_audit.v9.js (ifai-dashboard).
// ---- Connect retry (added 23 Nov 2026) ----
// Toolbelt connects a wrench's MCP servers once, when the run starts. If that fails, every callTool to
// that server throws "could not be connected" and the run used to fail in under a second. Before any
// work, this checks each required server with listTools (no tool is called). If one is missing, it waits
// 10 s (then 20 s) and runs this same wrench again as a new execution, which connects again. Nothing has
// been read or written at that point, so a retry cannot repeat a write. Other errors are not retried.
// The original wrench code is unchanged below; its run() is renamed __runMain().
const __CR = {"self":"74cb4763-a0b2-40ff-82bd-b043e76c8af5","servers":["E-Commerce","114f7b2c-b33b-4eb4-b361-9b15112fc711"],"stepMs":330000,"waits":[10000,20000]};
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
  const COLLECTOR = 'ledlenser_spec_v1';
  const JOB = 'spec_readiness';
  const SITE = 'https://www.ledlenserusa.com';
  const started = Date.now();
  const batchSize = Math.max(1, Math.min(40, Number(inputs.batchSize || 20)));
  const concurrency = Math.max(1, Math.min(5, Number(inputs.concurrency || 3)));
  const budgetMs = Math.max(30, Number(inputs.timeBudgetSec || 240)) * 1000;
  const asinList = Array.isArray(inputs.asins) && inputs.asins.length ? inputs.asins : null;
  const skipSite = !!(inputs.dryRun && inputs.amazonOnly);
  const log = [];

  // ---- Site pacing (v7/v8, 3 Dec 2026) ----
  // From 2 Dec ledlenserusa.com showed a bot check ("Just a moment") on the second search page loaded in one
  // browser session. v8: each search after the first runs in a new session. All ledlenserusa.com page loads go
  // through siteNav: at most 2 at a time, at least 2 s apart. If a search page still shows the bot check, every
  // worker pauses (20 s, then 45 s, plus jitter), the listing gets a new session and the same search is tried
  // again, up to twice, only while the run has time left. Matching, outcomes and writes are unchanged.
  const SITE_MAX_PARALLEL = 2, SITE_GAP_MS = 2000, BLOCK_WAITS_MS = [20000, 45000];
  const hardStopMs = budgetMs + 50000;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let siteActive = 0, siteLastStart = 0, siteCoolUntil = 0;
  const pace = { blockedPages: 0, retries: 0, clearedOnRetry: 0, rateLimited: 0, retryAfter: null };
  async function siteNav(args) {
    for (;;) {
      const now = Date.now();
      if (siteActive < SITE_MAX_PARALLEL && now >= siteCoolUntil && now - siteLastStart >= SITE_GAP_MS) break;
      await sleep(250 + Math.floor(Math.random() * 250));
    }
    siteActive++; siteLastStart = Date.now();
    try { return await callTool('browser', 'browser_interact', args); } finally { siteActive--; }
  }
  // ---- end site pacing ----

  // Amazon fields a shopper or an AI answer needs for a light. Each name lists the product_details keys that satisfy it.
  const AMAZON_FIELDS = {
    light_output_maximum: ['light_output_maximum', 'white_brightness', 'brightness', 'maximum_light_output'],
    beam_distance: ['beam_distance', 'maximum_beam_distance', 'light_beam_distance', 'maximum_range', 'effective_range', 'beam_range'],
    runtime: ['runtime', 'run_time', 'battery_life', 'maximum_runtime'],
    water_resistance_level: ['water_resistance_level', 'ip_rating', 'ingress_protection_rating', 'water_resistance_depth'],
    battery_type: ['battery_type', 'battery_cell_composition'],
    power_source: ['power_source'],
    light_source_type: ['light_source_type'],
    item_weight: ['item_weight'],
    item_dimensions: ['item_dimensions', 'item_dimensions_d_x_w_x_h', 'item_dimensions_l_x_w_x_h', 'product_dimensions', 'item_package_dimensions_l_x_w_x_h'],
    material_type: ['material_type', 'material'],
    color: ['color'],
    upc: ['upc', 'global_trade_identification_number'],
    manufacturer_part_number: ['manufacturer_part_number', 'part_number'],
  };
  const AMAZON_EXPECTED = Object.keys(AMAZON_FIELDS);
  const SITE_EXPECTED = ['name', 'sku', 'brand', 'gtin12', 'description', 'image', 'offers_price', 'additionalProperty'];

  async function sbq(query) {
    const r = await callTool(SB, 'execute_sql', { query });
    const txt = typeof r === 'string' ? r : (r && typeof r.result === 'string' ? r.result : JSON.stringify(r));
    const m = txt.match(/<untrusted-data-[a-f0-9-]+>\s*(\[[\s\S]*?\])\s*<\/untrusted-data-/);
    if (!m) throw new Error('Supabase error: ' + txt.slice(0, 500));
    return JSON.parse(m[1]);
  }
  const esc = s => (s === null || s === undefined) ? 'NULL' : `'${String(s).replace(/'/g, "''")}'`;
  const num = n => (n === null || n === undefined || isNaN(Number(n))) ? 'NULL' : Number(n);
  const nbool = b => b === null || b === undefined ? 'NULL' : (b ? 'TRUE' : 'FALSE');
  const jsonb = v => v == null ? 'NULL' : `${esc(JSON.stringify(v))}::jsonb`;
  const uuid = () => (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16); });
  const norm = s => String(s || '').replace(/[^0-9A-Za-z]/g, '').replace(/^0+/, '').toLowerCase();

  // Population: genuine Ledlenser listings with a known Buy Box seller.
  const COLS = `c.asin, c.title, c.category, c.color, c.model_number, c.upc, c.brand_sku, b.upc AS sheet_upc, b.gtin AS sheet_gtin, b.label AS sheet_label`;
  const FROM = `FROM ledlenser.catalog c LEFT JOIN ledlenser.brand_catalog b ON b.sku = c.brand_sku`;
  const GENUINE = `c.buybox_seller IS NOT NULL AND (c.brand_sku IS NOT NULL OR c.title ILIKE '%led%lenser%')`;
  let offset = 0, wrapped = false, rows;
  if (asinList) {
    rows = await sbq(`SELECT ${COLS} ${FROM} WHERE c.asin IN (${asinList.map(esc).join(',')})`);
  } else {
    const st = await sbq(`SELECT cursor_offset FROM ledlenser.job_state WHERE job_key='${JOB}'`);
    offset = st.length ? Number(st[0].cursor_offset || 0) : 0;
    const q = off => `SELECT ${COLS} ${FROM} WHERE ${GENUINE} ORDER BY c.asin LIMIT ${batchSize} OFFSET ${off}`;
    rows = await sbq(q(offset));
    if (!rows.length) { offset = 0; wrapped = true; rows = await sbq(q(0)); }
  }

  // ---- D-05 (v12): required-field lists by Amazon product type, from public.amazon_required_fields only ----
  // If the table cannot be read, nothing is stored under d05 this run; it never falls back to another list.
  async function loadD05() {
    try {
      const rs = await sbq(`SELECT product_type, field_id, alt_field_ids FROM public.amazon_required_fields ORDER BY product_type, sample_filled DESC, field_id`);
      const lists = {};
      for (const r of rs) { const t = String(r.product_type || '').trim().toUpperCase(); (lists[t] = lists[t] || []).push([r.field_id, Array.isArray(r.alt_field_ids) ? r.alt_field_ids : []]); }
      return { lists, source: 'public.amazon_required_fields' };
    } catch (e) { log.push('d05: list table not read, no list fields stored this run: ' + String(e.message || e).slice(0, 160)); }
    return { lists: {}, source: null };
  }
  const d05Text = v => Array.isArray(v) ? v.map(x => String(x).trim()).filter(Boolean).join('; ') : (v && typeof v === 'object') ? JSON.stringify(v) : String(v == null ? '' : v).trim();
  function d05Capture(details, productType, d05) {
    const list = productType ? d05.lists[productType] : null;
    if (!list || !list.length) return null;
    const fields = {}, missing = [];
    for (const [id, alts] of list) {
      let any = false;
      for (const k of [id].concat(alts || [])) { const t = d05Text(details[k]); if (t) { fields[k] = t.slice(0, 200); any = true; } }
      if (!any) missing.push(id);
    }
    return { product_type: productType, list_source: d05.source, expected: list.length, found: list.length - missing.length, missing, fields };
  }
  function d05Summarize(items, d05) {
    const out = {};
    for (const it of items) {
      const cap = it.values && it.values.d05;
      const key = cap ? cap.product_type : 'no_list:' + (it.productType || 'unknown');
      const s = out[key] = out[key] || { listings: 0, fields: {} };
      s.listings++;
      if (!cap) continue;
      for (const [id] of (d05.lists[cap.product_type] || [])) s.fields[id] = (s.fields[id] || 0) + (cap.missing.includes(id) ? 0 : 1);
    }
    return out;
  }
  const d05 = await loadD05();
  const productTypes = new Map();
  if (rows.length) {
    try {
      const pr = await sbq(`SELECT asin, product_type_name FROM ledlenser.listing_content WHERE asin IN (${rows.map(r => esc(r.asin)).join(',')})`);
      for (const p of pr) if (p.product_type_name) productTypes.set(p.asin, String(p.product_type_name).trim().toUpperCase());
    } catch (e) { log.push('d05: product types not read, no list fields stored this run: ' + String(e.message || e).slice(0, 160)); }
  }
  // ---- end D-05 ----

  function evalJson(res) {
    const text = (res && res.text) || '';
    const i = text.indexOf('eval returned:\n');
    if (i === -1) return null;
    let rest = text.slice(i + 15).trim();
    const start = rest.indexOf('{');
    if (start === -1) return null;
    let depth = 0, end = -1, inStr = false, e = false;
    for (let k = start; k < rest.length; k++) {
      const ch = rest[k];
      if (inStr) { if (e) e = false; else if (ch === '\\') e = true; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') inStr = true; else if (ch === '{') depth++; else if (ch === '}') { depth--; if (depth === 0) { end = k; break; } }
    }
    if (end === -1) return null;
    try { return JSON.parse(rest.slice(start, end + 1)); } catch (_) { return null; }
  }

  // Search page: product handles in result order, each with its Shopify variants.
  // v10 (7 Dec 2026, D-09): since about 2 Dec ledlenserusa.com answers many in-page /products/<handle>.js
  // lookups with HTTP 429 (rate limit) during a run. The search page itself already carries every result's
  // handle, type and variants (id, SKU, name) in ShopifyAnalytics.meta.products, so SKU matching now needs
  // no extra request. The .js feed is fetched only when a barcode is still needed (no SKU match on that
  // product and the listing has a UPC) or the page data is missing; if .js fails, the product page's
  // JSON-LD (hasVariant sku/gtin) is read instead. p.unread marks a product whose variants could not be
  // compared; a listing with no match and any unread product is filed Blocked (variants_unread), not Not found.
  const SEARCH_EVAL = (skuIds, gtinIds) => "(async()=>{const N=s=>String(s||'').replace(/[^0-9A-Za-z]/g,'').replace(/^0+/,'').toLowerCase();const SKU=" + JSON.stringify(skuIds || []) + ",GT=" + JSON.stringify(gtinIds || []) + ";const sl=ms=>new Promise(r=>setTimeout(r,ms));const blocked=/just a moment|access denied|too many requests/i.test(document.title);const hs=[];for(const a of document.querySelectorAll('a[href*=\"/products/\"]')){const m=(a.getAttribute('href')||'').match(/\\/products\\/([^\\/?#]+)/);if(m&&!hs.includes(m[1])&&!/\\.(png|jpe?g|webp)$/i.test(m[1]))hs.push(m[1])}const meta=(window.ShopifyAnalytics&&ShopifyAnalytics.meta&&Array.isArray(ShopifyAnalytics.meta.products))?ShopifyAnalytics.meta.products:[];const byH={};for(const p of meta)if(p&&p.handle)byH[p.handle]=p;let rl=null;const out=[];for(const h of hs.slice(0,8)){const p={h,src:null};const m=byH[h];if(m&&Array.isArray(m.variants)&&m.variants.length){p.type=m.type||null;p.title=m.variants[0].name||h;p.variants=m.variants.map(v=>({id:v.id,sku:v.sku||null,barcode:null,title:v.public_title||v.name||null}));p.src='meta'}const skuHit=!!(p.variants&&p.variants.some(v=>v.sku&&SKU.includes(N(v.sku))));const needBc=!skuHit&&GT.length>0;if(!p.variants||needBc){await sl(300);try{const r=await fetch('/products/'+h+'.js');if(r.ok){const f=await r.json();p.title=f.title;p.type=f.type;p.variants=(f.variants||[]).map(v=>({id:v.id,sku:v.sku||null,barcode:v.barcode||null,title:v.title}));p.src='js';p.bc=true}else{p.jsErr=r.status;if(r.status===429&&!rl)rl={retryAfter:r.headers.get('retry-after'),cf:r.headers.get('cf-ray')}}}catch(e){p.jsErr=String(e).slice(0,40)}if(!p.bc){await sl(300);try{const r=await fetch('/products/'+h);if(r.ok){const t=await r.text();const lds=[];for(const mm of t.matchAll(/<script[^>]*application\\/ld\\+json[^>]*>([\\s\\S]*?)<\\/script>/g)){try{const j=JSON.parse(mm[1]);(Array.isArray(j)?j:(j['@graph']||[j])).forEach(o=>lds.push(o))}catch(e){}}const g=lds.find(o=>o&&(o['@type']==='ProductGroup'||o['@type']==='Product'));if(g){const vs=g['@type']==='ProductGroup'?(g.hasVariant||[]):[g];const lv=vs.map(v=>{const id=(String(v['@id']||(v.offers&&v.offers.url)||'').match(/variant=(\\d+)/)||[])[1]||null;return{id:id?Number(id):null,sku:v.sku||null,barcode:v.gtin||v.gtin12||v.gtin13||null,title:v.name||null}});if(p.variants){for(const v of p.variants){const x=lv.find(y=>(y.id&&y.id===v.id)||(y.sku&&v.sku&&N(y.sku)===N(v.sku)));if(x)v.barcode=x.barcode}}else{p.variants=lv;p.type=g.category||null;p.title=g.name||h}p.src=(p.src?p.src+'+':'')+'ld';p.bc=true}else p.ldErr='no_ld'}else p.ldErr=r.status}catch(e){p.ldErr=String(e).slice(0,40)}}}p.unread=!p.variants||(needBc&&!p.bc);if(p.unread)p.err=String(p.jsErr||'')+(p.ldErr?'/ld:'+p.ldErr:'')||'no_data';out.push(p)}return JSON.stringify({title:document.title,blocked,count:hs.length,meta:meta.length,rl,products:out})})()";

  // Product page: JSON-LD (Product or ProductGroup, this variant's offer), rating markup, spec table.
  const PAGE_EVAL = (sku, gtin) => "(()=>{const N=s=>String(s||'').replace(/[^0-9A-Za-z]/g,'').replace(/^0+/,'').toLowerCase();const SKU=N(" + JSON.stringify(sku || '') + "),GT=N(" + JSON.stringify(gtin || '') + ");const lds=[];let bad=0;for(const s of document.querySelectorAll('script[type=\"application/ld+json\"]')){try{const j=JSON.parse(s.textContent);(Array.isArray(j)?j:(j['@graph']||[j])).forEach(o=>lds.push(o))}catch(e){bad++}}const p=lds.find(o=>o&&(o['@type']==='Product'||o['@type']==='ProductGroup'))||null;let v=null;if(p&&p['@type']==='ProductGroup'){const vs=Array.isArray(p.hasVariant)?p.hasVariant:[];v=vs.find(x=>(SKU&&N(x.sku)===SKU)||(GT&&N(x.gtin||x.gtin12||x.gtin13)===GT))||null}const node=v||p;const offs=node&&node.offers?(Array.isArray(node.offers)?node.offers:[node.offers]):[];const off=offs[0]||null;const has=x=>x!==undefined&&x!==null&&x!==''&&!(Array.isArray(x)&&!x.length);const f={};if(p){f.name=has(node.name)||has(p.name);f.sku=has(node.sku)||has(p.sku);f.brand=!!(p.brand&&(p.brand.name||typeof p.brand==='string'));f.gtin12=has(node.gtin)||has(node.gtin12)||has(node.gtin13)||has(off&&(off.gtin||off.gtin12||off.gtin13));f.description=has(node.description)||has(p.description);f.image=has(node.image)||has(p.image);f.offers_price=!!(off&&has(off.price));f.additionalProperty=has(node.additionalProperty)||has(p.additionalProperty)}const lab=el=>{if(!el)return'';const c=el.cloneNode(true);const sm=c.querySelector('small');const u=sm?sm.innerText.trim():'';if(sm)sm.remove();const b=c.innerText.replace(/\\s+/g,' ').trim();return u?b+' ('+u+')':b};const specs={};const box=document.getElementById('pdp-specs-acc')||document;box.querySelectorAll('.pdp-spec__r').forEach(r=>{const k=lab(r.querySelector('.pdp-spec__k'));const val=(r.querySelector('.pdp-spec__v')||{}).innerText;if(k&&val&&!(k in specs))specs[k]=String(val).replace(/\\s+/g,' ').trim().slice(0,200)});box.querySelectorAll('table.pdp-spec__mini').forEach(t=>{const modes=[...t.querySelectorAll('thead th')].map(th=>th.innerText.trim());t.querySelectorAll('tbody tr').forEach(tr=>{const k=lab(tr.querySelector('th'));[...tr.querySelectorAll('td')].forEach((td,i)=>{const m=modes[i+1]||('mode '+(i+1));if(k)specs[k+' · '+m]=td.innerText.trim()})})});const chips=[...box.querySelectorAll('.pdp-spec__chip')].map(c=>c.innerText.trim()).filter(Boolean);if(chips.length)specs['Features']=chips.join(', ');const can=document.querySelector('link[rel=canonical]');return JSON.stringify({url:location.href,title:document.title,canonical:can?can.href:null,blocked:/just a moment|access denied|too many requests/i.test(document.title),ldType:p?p['@type']:null,ldBad:bad,variantInLd:!!v,variantGtin:node?(node.gtin||node.gtin12||node.gtin13||null):null,fields:p?f:null,rating:!!(p&&(p.aggregateRating||(v&&v.aggregateRating))),specs})})()";

  const kindOf = (type, title) => {
    const t = (String(type || '') + ' ' + String(title || '')).toLowerCase();
    if (/headlamp|head lamp|headtorch/.test(t)) return 'headlamp';
    if (/lantern/.test(t)) return 'lantern';
    if (/power ?bank|powerup|flex\d/.test(t)) return 'powerbank';
    if (/work ?light|worklight/.test(t)) return 'work_light';
    if (/area ?light|floodlight|flood light/.test(t)) return 'area_light';
    if (/flashlight|torch/.test(t)) return 'flashlight';
    return 'accessory';
  };
  const isBundle = h => /bundle|gift-box|-and-|combo|kit|set-of|pack/i.test(h);
  const modelName = t => {
    const s = String(t || '').replace(/®|™/g, '').replace(/^\s*(?:zweibr\S*\s+)?led[\s-]*lenser[\s,:\-–|]*/i, '');
    const m = s.match(/^([A-Za-z]{1,6}\d{1,3}[A-Za-z]{0,3}(?:\s+(?:Core|Pro|Work|Signature|Outdoor|R|RGB))?)/);
    return m ? m[1].trim() : null;
  };

  async function checkOne(row) {
    const asin = row.asin;
    const trail = [];
    const out = { row, amazon: { checked: false }, site: { state: 'completed_not_found' } };

    // Amazon. A page that did not parse, or parsed without a details table, is not checked (never scored as 0).
    const amazonP = (async () => {
      try {
        const res = await callTool('E-Commerce', 'scrape_product', { marketplace: 'amazon', product_id: asin, includeRawFields: true });
        const r0 = (res.results && res.results[0]) || {};
        const d = r0.product_details || {};
        const parsed = r0.parse_status_code === 12000;
        if (!parsed || Object.keys(d).length === 0) { log.push(`amazon ${asin}: page not read (parse ${r0.parse_status_code || 'none'}, details ${Object.keys(d).length})`); return; }
        const values = {}, missing = [];
        for (const f of AMAZON_EXPECTED) {
          const key = AMAZON_FIELDS[f].find(k => d[k] !== undefined && String(d[k]).trim() !== '');
          if (key) values[f] = String(d[key]).trim().slice(0, 200); else missing.push(f);
        }
        // D-05: every field on the listing's product-type list, nested so the 13 keys above stay as they are.
        const d05cap = d05Capture(d, productTypes.get(asin), d05);
        if (d05cap) values.d05 = d05cap;
        out.amazon = {
          checked: true, found: AMAZON_EXPECTED.length - missing.length, missing, values,
          gtin: d.upc || d.global_trade_identification_number || null,
          mpn: d.manufacturer_part_number || d.model_number || null,
          aplusImages: Array.isArray(r0.description_images) ? r0.description_images.filter(u => /aplus-media/.test(String(u))).length : null,
          video: typeof r0.has_videos === 'boolean' ? (r0.has_videos ? 'present' : 'absent') : null,
          bullets: typeof r0.bullet_points === 'string' ? r0.bullet_points.split('\n').filter(s => s.trim()).length : null,
          images: Array.isArray(r0.images) ? r0.images.length : null,
        };
      } catch (e) { log.push(`amazon ${asin}: ${String(e.message || e).slice(0, 160)}`); }
    })();

    // Brand site
    const ids = {
      sku: [row.brand_sku, /^\d{6}$/.test(String(row.model_number || '')) ? row.model_number : null].filter(Boolean).map(norm),
      gtin: [row.upc, row.sheet_upc, row.sheet_gtin].filter(Boolean).map(norm),
    };
    let session = 'llspec_' + asin + '_' + Date.now();
    const sitePromise = (async () => {
      if (skipSite) { out.site = { state: 'completed_not_found', code: 'skipped_amazon_only' }; return; }
      const queries = [];
      if (row.brand_sku) queries.push(['model_number_search', row.brand_sku]);
      else if (ids.sku[0]) queries.push(['model_number_search', row.model_number]);
      if (row.upc) queries.push(['model_number_search', row.upc]);
      const mn = modelName(row.title) || null;
      if (mn) queries.push(['search_meta', mn]);
      let match = null, sawCandidates = 0, blocked = false, nameOnly = null;
      const unreadAll = { n: 0, of: 0, codes: new Set(), retryAfter: null };
      const mnKey = mn ? mn.toLowerCase().replace(/[^a-z0-9]+/g, '') : null;
      let qn = 0;
      for (const [method, q] of queries) {
        // v8: each search after the first gets its own browser session (in v7 testing the bot check hit the
        // second search page of a session every time, and a fresh session cleared it).
        if (qn++ > 0) {
          try { await callTool('browser', 'browser_interact', { session, closeSession: true }); } catch (_) {}
          session = 'llspec_' + asin + '_' + Date.now() + '_q' + qn;
        }
        let sj = null;
        for (let tryNo = 0; tryNo < 2 && !sj; tryNo++) {
          try {
            const res = await siteNav({ session, url: `${SITE}/search?q=${encodeURIComponent(q)}&type=product`, steps: [{ wait: { ms: 2500 + tryNo * 3000 } }, { eval: { expression: SEARCH_EVAL(ids.sku, ids.gtin) } }] });
            sj = evalJson(res);
          } catch (e) { trail.push(`search(${q}):error ${String(e.message || e).slice(0, 80)}`); }
        }
        // Bot check: back off (all workers), new session, same search again, while time allows.
        for (let b = 0; sj && sj.blocked && b < BLOCK_WAITS_MS.length; b++) {
          pace.blockedPages++;
          const wait = BLOCK_WAITS_MS[b] + Math.floor(Math.random() * 5000);
          if (Date.now() - started + wait + 20000 > hardStopMs) { trail.push(`search(${q}):blocked_no_time_to_retry`); break; }
          siteCoolUntil = Math.max(siteCoolUntil, Date.now() + wait);
          trail.push(`search(${q}):blocked_retry_in_${Math.round(wait / 1000)}s`);
          try { await callTool('browser', 'browser_interact', { session, closeSession: true }); } catch (_) {}
          session = 'llspec_' + asin + '_' + Date.now() + '_r' + (b + 1);
          await sleep(wait);
          pace.retries++;
          try {
            const res = await siteNav({ session, url: `${SITE}/search?q=${encodeURIComponent(q)}&type=product`, steps: [{ wait: { ms: 4000 } }, { eval: { expression: SEARCH_EVAL(ids.sku, ids.gtin) } }] });
            sj = evalJson(res) || sj;
          } catch (e) { trail.push(`search(${q}):error ${String(e.message || e).slice(0, 80)}`); }
          if (sj && !sj.blocked) { pace.clearedOnRetry++; trail.push(`search(${q}):cleared_on_retry`); }
        }
        if (!sj) { trail.push(`search(${q}):no_read`); continue; }
        if (sj.blocked) { blocked = true; trail.push(`search(${q}):blocked`); continue; }
        trail.push(`search(${q}):${sj.count}`);
        // v9/v10: say when result products could not be read (their variants were never compared).
        const unread = (sj.products || []).filter(p => p.unread);
        if (unread.length) {
          trail.push(`search(${q}):variants_unread ${unread.length}/${(sj.products || []).length} (${[...new Set(unread.map(p => String(p.err)))].join('/').slice(0, 60)})`);
          unreadAll.n += unread.length; unreadAll.of += (sj.products || []).length;
          unread.forEach(p => unreadAll.codes.add(String(p.err)));
          if (sj.rl && sj.rl.retryAfter && !unreadAll.retryAfter) unreadAll.retryAfter = sj.rl.retryAfter;
        }
        if (sj.rl) { pace.rateLimited++; if (sj.rl.retryAfter) pace.retryAfter = sj.rl.retryAfter; }
        const srcs = [...new Set((sj.products || []).map(p => p.src).filter(Boolean))];
        if (srcs.length) trail.push(`search(${q}):read_via ${srcs.join(',')}`);
        sawCandidates += (sj.products || []).length;
        const prods = (sj.products || []).filter(p => p.variants);
        prods.sort((a, b) => Number(isBundle(a.h)) - Number(isBundle(b.h)));
        for (const p of prods) {
          const vBySku = p.variants.find(v => v.sku && ids.sku.includes(norm(v.sku)));
          const vByGtin = vBySku ? null : p.variants.find(v => v.barcode && ids.gtin.includes(norm(v.barcode)));
          const v = vBySku || vByGtin;
          if (v) { match = { p, v, how: vBySku ? 'sku' : 'gtin', method, query: q }; break; }
        }
        if (match) break;
        if (!nameOnly && mnKey) {
          const hit = prods.find(p => !isBundle(p.h) && (p.h.toLowerCase().replace(/[^a-z0-9]+/g, '').startsWith(mnKey) || String(p.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '').startsWith(mnKey)));
          if (hit) nameOnly = hit;
        }
        trail.push(`search(${q}):no_variant_match`);
      }
      if (!match && unreadAll.n) {
        // v10: some result products could not be read, so this listing was never fully compared. Blocked, not Not found.
        const codes = [...unreadAll.codes].join('/').slice(0, 60);
        out.site = { state: 'blocked', method: null, code: 'variants_unread', unread: { n: unreadAll.n, of: unreadAll.of, codes, retryAfter: unreadAll.retryAfter } };
        return;
      }
      if (!match) {
        const isBlocked = blocked && !sawCandidates;
        out.site = { state: isBlocked ? 'blocked' : (nameOnly ? 'ambiguous_candidate' : 'completed_not_found'), method: null, code: isBlocked ? 'site_blocked' : (nameOnly ? 'same_model_name_different_sku' : (sawCandidates ? 'search_results_lack_this_sku' : 'search_no_results')) };
        if (nameOnly) { out.site.candidate = `${SITE}/products/${nameOnly.h}`; trail.push(`name_only:${nameOnly.h}(${(nameOnly.variants || []).map(v => v.sku || v.barcode).join('/')})`); }
        return;
      }
      const url = `${SITE}/products/${match.p.h}`;
      let pe = null;
      for (let tryNo = 0; tryNo < 2 && !(pe && pe.ldType); tryNo++) {
        // v11: the product page opens in a fresh browser session, as each search does since v8. On 7 Dec all
        // 53 accepted pages whose JSON-LD was not read had stored the bot-check title "Just a moment...": the
        // page was the second or later load in the search's session.
        try { await callTool('browser', 'browser_interact', { session, closeSession: true }); } catch (_) {}
        session = 'llspec_' + asin + '_' + Date.now() + '_p' + tryNo;
        try {
          const res = await siteNav({ session, url: `${url}?variant=${match.v.id}`, steps: [{ wait: { ms: 3000 + tryNo * 3000 } }, { eval: { expression: PAGE_EVAL(match.v.sku, match.v.barcode) } }] });
          pe = evalJson(res);
        } catch (e) { trail.push(`page:error ${String(e.message || e).slice(0, 80)}`); }
      }
      const family = match.p.variants.length > 1;
      // v10: variants read from the search page carry no barcode; take it from the product page's JSON-LD.
      if (!match.v.barcode && pe && pe.variantGtin) match.v = Object.assign({}, match.v, { barcode: String(pe.variantGtin) });
      out.site = {
        state: family ? 'official_family_page' : 'exact_official_product',
        method: match.method, how: match.how, url, variantSku: match.v.sku || match.v.barcode,
        productKind: kindOf(match.p.type, match.p.title),
        explanation: (family ? `Official family page with ${match.p.variants.length} variants. Variant ` : 'Official product page. Variant ') + `${match.how === 'sku' ? 'SKU' : 'UPC'} ${match.how === 'sku' ? match.v.sku : match.v.barcode} matches${family ? ': ' + match.v.title : ''}. Found by searching "${match.query}".`,
        matched: [match.how === 'sku' ? 'brand_sku' : 'barcode'].concat(match.how === 'sku' && match.v.barcode && ids.gtin.includes(norm(match.v.barcode)) ? ['barcode'] : []),
        conflicting: match.how === 'sku' && match.v.barcode && ids.gtin.length && !ids.gtin.includes(norm(match.v.barcode)) ? ['barcode'] : [],
        page: pe,
      };
      trail.push(`accepted:${match.p.h}(${match.how})`);
      if (!pe || !pe.ldType) trail.push('page:jsonld_not_read');
    })();

    await Promise.all([amazonP, sitePromise.catch(e => { trail.push('error:' + String(e.message || e).slice(0, 100)); out.site = { state: 'completed_not_found', code: 'lookup_error' }; })]);
    try { await callTool('browser', 'browser_interact', { session, closeSession: true }); } catch (_) {}
    out.trail = trail;
    return out;
  }

  const results = [];
  let next = 0, skippedForTime = 0;
  async function worker() {
    while (next < rows.length) {
      if (Date.now() - started > budgetMs) { skippedForTime = rows.length - next; next = rows.length; break; }
      const row = rows[next++];
      try { results.push(await checkOne(row)); }
      catch (e) { log.push(`${row.asin}: ${String(e.message || e).slice(0, 160)}`); }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, rows.length) }, worker));

  const TS = `'${new Date().toISOString()}'::timestamptz`;
  const batchRunId = 'll_spec_run_' + Date.now();
  const spec = [], attempts = [];
  for (const r of results) {
    const { row, amazon: a, site: s } = r;
    const found = s.state === 'exact_official_product' || s.state === 'official_family_page';
    const pe = found ? s.page : null;
    const ldOk = !!(pe && pe.ldType && pe.fields);
    let siteFound = 0, siteMissing = [];
    if (ldOk) for (const f of SITE_EXPECTED) { if (pe.fields[f]) siteFound++; else siteMissing.push(f); }
    const specs = pe && pe.specs && Object.keys(pe.specs).length ? pe.specs : null;
    const reason = found ? null : ('not_found: ' + (s.code || 'search_no_results') + (r.trail.length ? ' (' + r.trail.join(' | ').replace(/;/g, ',') + ')' : '')).slice(0, 600);
    const missingText = found ? (ldOk ? (siteMissing.length ? siteMissing.join(';') : null) : 'jsonld_not_read') : reason;
    spec.push({
      asin: row.asin, title: row.title, category: row.category,
      a_found: a.checked ? a.found : 0, a_pct: a.checked ? Math.round(a.found / AMAZON_EXPECTED.length * 1000) / 10 : null,
      a_missing: a.checked ? a.missing.join(';') : null, a_checked: a.checked,
      url: found ? s.url : null, found, s_found: ldOk ? siteFound : 0,
      s_pct: found && ldOk ? Math.round(siteFound / SITE_EXPECTED.length * 1000) / 10 : null,
      s_missing: missingText, source: found ? (s.method === 'search_meta' ? 'search' : 'search_identifier') : null,
      identity: found ? s.how : null, vsku: found ? s.variantSku : null, specs, rating: found && pe ? !!pe.rating : null,
      a_values: a.checked ? a.values : null, a_gtin: a.gtin || null, a_mpn: a.mpn || null,
      aplus_state: a.aplusImages == null ? null : (a.aplusImages > 0 ? 'present' : 'absent'), aplus_n: a.aplusImages == null ? null : a.aplusImages,
      video: a.video || null, bullets: a.bullets == null ? null : a.bullets, images: a.images == null ? null : a.images, trail: r.trail,
    });
    const jsonldStatus = found ? (ldOk ? 'checked' : (pe && pe.blocked ? 'blocked' : 'parse_failure')) : 'not_checked';
    attempts.push({
      attempt_key: `${COLLECTOR}|${row.asin}|${new Date().toISOString()}`, asin: row.asin, state: s.state,
      canonical_url: found ? s.url : null, resolved_url: found && pe ? pe.url : null, source_method: found ? s.method : null,
      matched: found ? s.matched : [], conflicting: found ? s.conflicting : [], confidence: found ? s.how : 'none',
      explanation: found ? s.explanation : s.candidate ? `ledlenserusa.com has a page for the same model name (${s.candidate}), but none of its variants carries this listing's SKU or UPC. It may be a regional or older version.` : (s.code === 'site_blocked' ? 'ledlenserusa.com blocked the automated browser. This does not show the page is missing.' : s.code === 'variants_unread' ? `ledlenserusa.com refused the product details for ${s.unread.n} of ${s.unread.of} search results (${s.unread.codes}${String(s.unread.codes).includes('429') ? ', a rate limit' : ''}), so this listing's SKU and UPC could not be compared. Not checked; it is not shown as missing.` : 'Search finished without an official page carrying this listing\'s SKU or UPC. This does not prove the page is absent from ledlenserusa.com.'),
      page_title: pe ? pe.title : null, canonical_tag: pe ? pe.canonical : null, structured: found && pe ? { ld_type: pe.ldType, variant_in_ld: pe.variantInLd } : null,
      browser_outcome: found ? (pe ? 'read' : 'not_read') : (s.code || 'search_no_results'), last_error: s.code === 'variants_unread' ? `Product variants unread for ${s.unread.n} of ${s.unread.of} search results (HTTP ${s.unread.codes}${s.unread.retryAfter ? ', Retry-After ' + s.unread.retryAfter : ''}).`.slice(0, 300) : (r.trail.filter(t => /error/.test(t)).join(' | ').slice(0, 300) || null),
      product_kind: found ? s.productKind : null, schema_profile: jsonldStatus === 'checked' ? pe.ldType : null,
      present: jsonldStatus === 'checked' ? SITE_EXPECTED.filter(f => pe.fields[f]) : null,
      missing: jsonldStatus === 'checked' ? siteMissing : null,
      identity_hash: [row.brand_sku || '', norm(row.upc) || '', norm(row.model_number) || ''].join('|'),
      variant_sku: found ? s.variantSku : null, jsonld_status: jsonldStatus, title: row.title, category: row.category,
    });
  }

  if (inputs.dryRun) return { dryRun: true, collector: COLLECTOR, d05ListSource: d05.source, d05Summary: d05Summarize(spec.filter(r => r.a_checked).map(r => ({ values: r.a_values, productType: productTypes.get(r.asin) || null })), d05), processed: results.length, outcomes: results.reduce((o, r) => (o[r.site.state] = (o[r.site.state] || 0) + 1, o), {}), skippedForTime, sitePacing: pace, spec, attempts, log, elapsedSec: Math.round((Date.now() - started) / 1000) };

  let sql = 'BEGIN;\n';
  if (spec.length) {
    sql += `INSERT INTO ledlenser.spec_readiness (id, asin, title, category, amazon_fields_found, amazon_fields_expected, amazon_completeness_pct, amazon_missing_fields, amazon_checked, brand_site_url, brand_site_found, brand_site_fields_found, brand_site_fields_expected, brand_site_completeness_pct, brand_site_missing_fields, checked_at, batch_run_id, created_at, collector_version, brand_site_page_source, brand_site_identity_match, brand_site_variant_sku, brand_site_spec_values, brand_site_rating_markup, amazon_spec_values, amazon_gtin, amazon_mpn, amazon_aplus_state, amazon_aplus_image_count, amazon_video_state, amazon_bullet_count, amazon_image_count) VALUES\n` +
      spec.map(r => `(${esc(uuid())}, ${esc(r.asin)}, ${esc(r.title)}, ${esc(r.category)}, ${num(r.a_found)}, ${AMAZON_EXPECTED.length}, ${num(r.a_pct)}, ${esc(r.a_missing)}, ${nbool(r.a_checked)}, ${esc(r.url)}, ${nbool(r.found)}, ${num(r.s_found)}, ${SITE_EXPECTED.length}, ${num(r.s_pct)}, ${esc(r.s_missing)}, ${TS}, ${esc(batchRunId)}, ${TS}, ${esc(COLLECTOR)}, ${esc(r.source)}, ${esc(r.identity)}, ${esc(r.vsku)}, ${jsonb(r.specs)}, ${nbool(r.rating)}, ${jsonb(r.a_values)}, ${esc(r.a_gtin)}, ${esc(r.a_mpn)}, ${esc(r.aplus_state)}, ${num(r.aplus_n)}, ${esc(r.video)}, ${num(r.bullets)}, ${num(r.images)})`).join(',\n') + ';\n';
    const attCols = 'attempt_key, asin, findability_state, canonical_url, resolved_url, source_method, matched_identifiers, conflicting_identifiers, match_confidence, match_explanation, page_title, canonical_tag, structured_identifiers, http_status, browser_outcome, collector_version, last_error, attempt_at, product_kind, schema_profile, schema_fields_present, schema_fields_missing, catalog_identity_hash, variant_sku, jsonld_status';
    const attRest = a => `${esc(a.findability_state || a.state)}, ${esc(a.canonical_url)}, ${esc(a.resolved_url)}, ${esc(a.source_method)}, ${jsonb(a.matched)}, ${jsonb(a.conflicting)}, ${esc(a.confidence)}, ${esc(a.explanation)}, ${esc(a.page_title)}, ${esc(a.canonical_tag)}, ${jsonb(a.structured)}, NULL, ${esc(a.browser_outcome)}, ${esc(COLLECTOR)}, ${esc(a.last_error)}, ${TS}, ${esc(a.product_kind)}, ${esc(a.schema_profile)}, ${jsonb(a.present)}, ${jsonb(a.missing)}, ${esc(a.identity_hash)}, ${esc(a.variant_sku)}, ${esc(a.jsonld_status)}`;
    sql += `INSERT INTO ledlenser.spec_findability_attempt (${attCols}) VALUES\n` + attempts.map(a => `(${esc(a.attempt_key)}, ${esc(a.asin)}, ${attRest(a)})`).join(',\n') + ';\n';
    const curCols = 'asin, title, category, attempt_key, ' + attCols.replace('attempt_key, asin, ', '');
    for (const a of attempts) {
      const ok = a.state === 'exact_official_product' || a.state === 'official_family_page';
      sql += `INSERT INTO ledlenser.spec_findability_current (${curCols}, last_success_state, last_success_url, last_success_variant_sku, last_success_at, last_success_identity_hash, last_success_explanation, last_success_schema_profile, last_success_fields_present, last_success_fields_missing) VALUES (${esc(a.asin)}, ${esc(a.title)}, ${esc(a.category)}, ${esc(a.attempt_key)}, ${attRest(a)}, ${ok ? esc(a.state) : 'NULL'}, ${ok ? esc(a.canonical_url) : 'NULL'}, ${ok ? esc(a.variant_sku) : 'NULL'}, ${ok ? TS : 'NULL'}, ${ok ? esc(a.identity_hash) : 'NULL'}, ${ok ? esc(a.explanation) : 'NULL'}, ${ok ? esc(a.schema_profile) : 'NULL'}, ${ok ? jsonb(a.present) : 'NULL'}, ${ok ? jsonb(a.missing) : 'NULL'})
ON CONFLICT (asin) DO UPDATE SET title=EXCLUDED.title, category=EXCLUDED.category, attempt_key=EXCLUDED.attempt_key, findability_state=EXCLUDED.findability_state, canonical_url=EXCLUDED.canonical_url, resolved_url=EXCLUDED.resolved_url, source_method=EXCLUDED.source_method, matched_identifiers=EXCLUDED.matched_identifiers, conflicting_identifiers=EXCLUDED.conflicting_identifiers, match_confidence=EXCLUDED.match_confidence, match_explanation=EXCLUDED.match_explanation, page_title=EXCLUDED.page_title, canonical_tag=EXCLUDED.canonical_tag, structured_identifiers=EXCLUDED.structured_identifiers, http_status=EXCLUDED.http_status, browser_outcome=EXCLUDED.browser_outcome, collector_version=EXCLUDED.collector_version, last_error=EXCLUDED.last_error, attempt_at=EXCLUDED.attempt_at, product_kind=EXCLUDED.product_kind, schema_profile=EXCLUDED.schema_profile, schema_fields_present=EXCLUDED.schema_fields_present, schema_fields_missing=EXCLUDED.schema_fields_missing, catalog_identity_hash=EXCLUDED.catalog_identity_hash, variant_sku=EXCLUDED.variant_sku, jsonld_status=EXCLUDED.jsonld_status, last_success_state=COALESCE(EXCLUDED.last_success_state, ledlenser.spec_findability_current.last_success_state), last_success_url=COALESCE(EXCLUDED.last_success_url, ledlenser.spec_findability_current.last_success_url), last_success_variant_sku=COALESCE(EXCLUDED.last_success_variant_sku, ledlenser.spec_findability_current.last_success_variant_sku), last_success_at=COALESCE(EXCLUDED.last_success_at, ledlenser.spec_findability_current.last_success_at), last_success_identity_hash=COALESCE(EXCLUDED.last_success_identity_hash, ledlenser.spec_findability_current.last_success_identity_hash), last_success_explanation=COALESCE(EXCLUDED.last_success_explanation, ledlenser.spec_findability_current.last_success_explanation), last_success_schema_profile=CASE WHEN EXCLUDED.last_success_state IS NOT NULL THEN EXCLUDED.last_success_schema_profile ELSE ledlenser.spec_findability_current.last_success_schema_profile END, last_success_fields_present=CASE WHEN EXCLUDED.last_success_state IS NOT NULL THEN EXCLUDED.last_success_fields_present ELSE ledlenser.spec_findability_current.last_success_fields_present END, last_success_fields_missing=CASE WHEN EXCLUDED.last_success_state IS NOT NULL THEN EXCLUDED.last_success_fields_missing ELSE ledlenser.spec_findability_current.last_success_fields_missing END;\n`;
    }
  }
  // Advance only past listings checked; listings skipped for time come first next run.
  const newOffset = asinList ? offset : offset + results.length;
  if (!asinList) {
    const extra = JSON.stringify({ last_batch_run_id: batchRunId, collector: COLLECTOR, processed: results.length, skipped_for_time: skippedForTime, wrapped, amazon_checked: spec.filter(r => r.a_checked).length, site_found: spec.filter(r => r.found).length, elapsed_sec: Math.round((Date.now() - started) / 1000), site_pacing: pace, site_blocked: spec.filter(r => r.s_missing && /^not_found: (site_blocked|variants_unread)/.test(r.s_missing)).length, d05_list_source: d05.source, d05_captured: spec.filter(r => r.a_values && r.a_values.d05).length, wrench_version: 13, errors: log.slice(0, 5) });
    sql += `INSERT INTO ledlenser.job_state (job_key, cursor_offset, last_run_at, extra, updated_at) VALUES ('${JOB}', ${newOffset}, ${TS}, ${esc(extra)}::jsonb, ${TS}) ON CONFLICT (job_key) DO UPDATE SET cursor_offset=EXCLUDED.cursor_offset, last_run_at=EXCLUDED.last_run_at, extra=EXCLUDED.extra, updated_at=EXCLUDED.updated_at;\n`;
  }
  sql += 'COMMIT;\nSELECT 1 AS ok;';
  await sbq(sql);
  // v13 (core migration Phase 4, 8 Dec 2026): the rows just written go to core.record_spec_checks, read back
  // from the legacy tables so core gets exactly what they hold. A core error never fails the run.
  const core = { called: false, error: null };
  if (spec.length) {
    core.called = true;
    try {
      const keys = attempts.map(a => esc(a.attempt_key)).join(',');
      const cr = (await sbq(`SELECT * FROM core.record_spec_checks('ledlenser', ${esc(batchRunId)}, (SELECT jsonb_agg(to_jsonb(r)) FROM ledlenser.spec_readiness r WHERE r.batch_run_id = ${esc(batchRunId)}), ${keys ? `(SELECT jsonb_agg(to_jsonb(a)) FROM ledlenser.spec_findability_attempt a WHERE a.attempt_key IN (${keys}))` : "'[]'::jsonb"});`))[0] || {};
      Object.assign(core, cr);
    } catch (e) { core.error = String(e.message || e).slice(0, 300); }
  }
  return { batchRunId, collector: COLLECTOR, core, d05ListSource: d05.source, d05Captured: spec.filter(r => r.a_values && r.a_values.d05).length, processed: results.length, skippedForTime, offset, newOffset, wrapped, siteFound: spec.filter(r => r.found).length, amazonChecked: spec.filter(r => r.a_checked).length, siteBlocked: spec.filter(r => r.s_missing && /^not_found: (site_blocked|variants_unread)/.test(r.s_missing)).length, variantsUnread: spec.filter(r => r.s_missing && r.s_missing.startsWith('not_found: variants_unread')).length, sitePacing: pace, elapsedSec: Math.round((Date.now() - started) / 1000), summary: spec.map(r => ({ asin: r.asin, amazon: r.a_checked ? `${r.a_found}/${AMAZON_EXPECTED.length}` : 'not read', site: r.found ? `${r.s_found}/8 ${r.url}` : r.s_missing && r.s_missing.slice(0, 120), specKeys: r.specs ? Object.keys(r.specs).length : 0 })), log };
}

