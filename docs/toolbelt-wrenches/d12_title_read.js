// D-12 title read (Check 2). DRAFT: not created in Toolbelt. The spend must be agreed with Marc and
// Ryan first (docs/proposals/d12-repeatable-miscategorization.md; migration
// 20261203220000_d12_listing_filing_title_reads.sql must be applied before it runs).
//
// What it does, per execution (under 250 s):
//   1. Picks listings from public.canvas_listing_filing (Fender) and ledlenser.canvas_listing_filing
//      whose current input (title, Amazon category ID, product type: input_hash) has no row yet in
//      public.listing_title_reads for this model and prompt version. Listings already read, kept or
//      discarded, are skipped, so only new or changed titles cost anything.
//   2. Sends them 25 to a request to a clean Toolbelt assistant (no tools) through create_sub_chat,
//      a few requests at a time. The model answers, per listing, what the product is, the exact words
//      of the title that say so, the Amazon product type that fits best and whether the filed type can
//      hold it (yes, no, unsure).
//   3. Checks each answer: the quoted words must be in the title (case and spacing aside, whole words
//      only) or the answer is discarded; the stored words are the title's own text, so the database
//      check (strpos) holds. A discarded answer is stored with its reason, so it is not asked again.
//   4. Upserts the rows after each request, so a run that stops early keeps what it has.
//   It stops starting requests when the time budget is nearly spent; the next scheduled run carries on.
//
// Inputs: client ('fender' | 'ledlenser' | 'all', default 'all'), maxListings (default 500),
//   batchSize (titles per request, default 25, max 40), concurrency (default 4, max 8),
//   budgetMs (default 235000), callMs (per request, default 90000), provider / model (default
//   anthropic / claude-haiku-5-5; the pilot picks the cheapest model that holds up), asins (only
//   these), dryRun (read and ask, write nothing; returns sample rows), countOnly (no model calls).
//
// Pure helpers sit above run() so scripts/d12-title-read.test.ts can load and test them.

const PROMPT_VERSION = 'd12-title-read-v1';

const CLIENTS = {
  fender: { clientKey: 'fmic', view: 'public.canvas_listing_filing' },
  ledlenser: { clientKey: 'ledlenser', view: 'ledlenser.canvas_listing_filing' },
};

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// The title's own text for the quoted words, or null when they are not in the title.
// Case and runs of spaces are ignored; the words must start and end on a word boundary
// ("neck" does not match "Necklace"); straight and curly quotes around the words are dropped.
function matchQuote(title, quoted) {
  if (typeof title !== 'string' || typeof quoted !== 'string') return null;
  const words = quoted.replace(/^[\s"'“”‘’]+|[\s"'“”‘’]+$/g, '').split(/\s+/).filter(Boolean);
  if (!words.length || !/[\p{L}\p{N}]/u.test(words.join(''))) return null;
  const re = new RegExp('(?<![\\p{L}\\p{N}])' + words.map(escapeRegExp).join('\\s+') + '(?![\\p{L}\\p{N}])', 'iu');
  const m = title.match(re);
  return m ? m[0] : null;
}

// The JSON array in a model reply (it may wrap it in a code fence or a sentence).
function parseAnswer(text) {
  const s = String(text || '').replace(/^[\s\S]*<\/think>\s*/i, '');
  const start = s.indexOf('[');
  const end = s.lastIndexOf(']');
  if (start < 0 || end <= start) return null;
  try {
    const v = JSON.parse(s.slice(start, end + 1));
    return Array.isArray(v) ? v : null;
  } catch (_) {
    return null;
  }
}

// One listing's answer checked against the listing. Returns the row fields to store.
function checkItem(listing, item) {
  const discard = reason => ({ read_status: 'discarded', discard_reason: reason, what_it_is: null, quoted_words: null, best_type: null, fits_filed_type: null });
  if (!item || typeof item !== 'object') return discard('no answer for this listing');
  const what = typeof item.what_it_is === 'string' ? item.what_it_is.trim().slice(0, 200) : '';
  if (!what) return discard('no what_it_is');
  const quoted = matchQuote(listing.title, item.quoted_words);
  if (!quoted) return discard('quoted words not in the title: ' + String(item.quoted_words == null ? '' : item.quoted_words).slice(0, 200));
  if (quoted.length > 200) return discard('quoted words longer than 200 characters');
  const best = typeof item.best_type === 'string' ? item.best_type.trim().toUpperCase().replace(/[\s-]+/g, '_') : '';
  if (!/^[A-Z0-9_]{2,80}$/.test(best)) return discard('best_type is not an Amazon product type name: ' + String(item.best_type).slice(0, 100));
  const fits = typeof item.fits_filed_type === 'string' ? item.fits_filed_type.trim().toLowerCase() : '';
  if (!['yes', 'no', 'unsure'].includes(fits)) return discard('fits_filed_type is not yes, no or unsure');
  return { read_status: 'read', discard_reason: null, what_it_is: what, quoted_words: quoted, best_type: best, fits_filed_type: fits };
}

// Answers matched to listings by the number each listing was given in the request (n, 1-based).
// A listing the reply leaves out is not stored (missing: true), so the next run asks again;
// a reply that is not a JSON array returns null and the whole request is retried next run.
function checkBatch(listings, answer) {
  if (!Array.isArray(answer)) return null;
  const byN = new Map();
  for (const a of answer) if (a && Number.isInteger(Number(a.n))) byN.set(Number(a.n), a);
  return listings.map((l, i) => byN.has(i + 1)
    ? Object.assign({ listing: l, missing: false }, checkItem(l, byN.get(i + 1)))
    : { listing: l, missing: true });
}

function buildPrompt(listings, knownTypes) {
  const lines = listings.map((l, i) => JSON.stringify({ n: i + 1, title: l.title, amazon_category: l.amazon_category || null, filed_type: l.product_type || null }));
  return [
    'You classify Amazon listings. Use only the title given; do not search or use tools.',
    'For each listing, answer:',
    '- what_it_is: what the product is, in at most 6 words (for example "guitar neck", "headlamp", "charging station").',
    '- quoted_words: the exact words copied from the title that say what it is (for example "Neck"). They must appear in the title as written.',
    '- best_type: the Amazon product type that fits best, in Amazon\'s upper-case form. Prefer one of these types this brand already uses: ' + (knownTypes.length ? knownTypes.join(', ') : '(none known)') + '. Use another Amazon product type only if none of these fits.',
    '- fits_filed_type: can the filed type hold this product? "yes", "no" or "unsure".',
    'Reply with only a JSON array, one object per listing, with keys n, what_it_is, quoted_words, best_type, fits_filed_type.',
    'Listings:',
    ...lines,
  ].join('\n');
}

// Whether there is time to start another request.
function canStart(t0, now, budgetMs, callMs) {
  return now - t0 + callMs <= budgetMs;
}

async function run(inputs) {
  inputs = inputs || {};
  const SB = '114f7b2c-b33b-4eb4-b361-9b15112fc711'; // production Supabase (Fender workspace)
  const ASSISTANT = '52a2934c-c2df-4e1a-8d1a-90088d72f0b5'; // clean assistant, no tools (as the sub-chat collector)
  const WRENCH = 'd12_title_read';
  const t0 = Date.now();
  const DRY = inputs.dryRun === true;
  const provider = String(inputs.provider || 'anthropic');
  const model = String(inputs.model || 'claude-haiku-5-5');
  const batchSize = Math.max(1, Math.min(40, Number(inputs.batchSize || 25)));
  const concurrency = Math.max(1, Math.min(8, Number(inputs.concurrency || 4)));
  const budgetMs = Math.max(30000, Math.min(240000, Number(inputs.budgetMs || 235000)));
  const callMs = Math.max(20000, Math.min(150000, Number(inputs.callMs || 90000)));
  const maxListings = Math.max(1, Math.min(5000, Number(inputs.maxListings || 500)));
  const which = inputs.client && inputs.client !== 'all' ? [inputs.client] : Object.keys(CLIENTS);
  for (const c of which) if (!CLIENTS[c]) return { success: false, error: 'unknown client ' + c };
  if (!/^[a-z0-9._-]{1,120}$/i.test(model) || !/^[a-z0-9_-]{1,40}$/i.test(provider)) return { success: false, error: 'bad provider or model' };

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const sq = s => (s === null || s === undefined) ? 'NULL' : `'${String(s).replace(/\u0000/g, '').replace(/'/g, "''")}'`;
  const parse = r => { const t = typeof r === 'string' ? r : (r && r.result) || JSON.stringify(r); const m = String(t).match(/<untrusted-data-[a-f0-9-]+>\s*(\[[\s\S]*?\])\s*<\/untrusted-data-/); return m ? JSON.parse(m[1]) : null; };
  const sbErr = r => { if (!r) return 'no response'; if (r.error) return (r.error.message || JSON.stringify(r.error)).slice(0, 400); const t = JSON.stringify(r); if (/HttpException|Failed to run sql/.test(t) && !/untrusted-data/.test(t)) return t.slice(0, 400); return null; };
  const sql = async q => { const r = await callTool(SB, 'execute_sql', { query: q }); const e = sbErr(r); if (e) throw new Error(e); return parse(r) || []; };
  const tb = async (action, params) => {
    const r = await callTool('workspace', 'toolbelt', { action, params: JSON.stringify(params) });
    if (typeof r === 'string') { try { return JSON.parse(r); } catch (_) { return { raw: r }; } }
    return r;
  };

  // 1. Queue: listings whose current input has no stored read for this model and prompt version.
  const asinFilter = Array.isArray(inputs.asins) && inputs.asins.length
    ? ` AND f.asin IN (${inputs.asins.filter(a => /^[A-Z0-9]{10}$/.test(a)).map(sq).join(',') || "''"})` : '';
  const queue = [];
  const pending = {};
  const knownTypes = {};
  for (const c of which) {
    const { clientKey, view } = CLIENTS[c];
    const from = `FROM ${view} f WHERE f.title IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.listing_title_reads t WHERE t.client_key = ${sq(clientKey)} AND t.asin = f.asin AND t.input_hash = f.input_hash AND t.model = ${sq(model)} AND t.prompt_version = ${sq(PROMPT_VERSION)})${asinFilter}`;
    pending[c] = Number(((await sql(`SELECT count(*) AS n ${from}`))[0] || {}).n || 0);
    if (inputs.countOnly === true) continue;
    const room = maxListings - queue.length;
    if (room <= 0) continue;
    const rows = await sql(`SELECT f.asin, f.title, f.product_type, f.amazon_category, f.amazon_category_id, f.input_hash ${from} ORDER BY f.asin LIMIT ${room}`);
    knownTypes[c] = (await sql(`SELECT product_type FROM ${view} WHERE product_type IS NOT NULL GROUP BY product_type ORDER BY count(*) DESC LIMIT 60`)).map(r => r.product_type);
    for (const r of rows) queue.push(Object.assign({ client: c, clientKey }, r));
  }
  if (inputs.countOnly === true || !queue.length) {
    return { success: true, wrench: WRENCH, prompt_version: PROMPT_VERSION, model, pending, queued: 0, elapsedSec: Math.round((Date.now() - t0) / 1000) };
  }

  // Requests never mix clients, so each prompt lists only that client's own product types.
  const batches = [];
  for (const c of which) {
    const mine = queue.filter(q => q.client === c);
    for (let i = 0; i < mine.length; i += batchSize) batches.push({ client: c, listings: mine.slice(i, i + batchSize) });
  }

  // 2. Ask: one sub-chat per batch, read back from the callee chat (as fender_ai_subchat_collector).
  async function ask(batch) {
    const content = buildPrompt(batch.listings, knownTypes[batch.client] || []);
    let res;
    try {
      res = await tb('create_sub_chat', { targetAssistantId: ASSISTANT, content, provider, model, waitForResponse: false, priority: 'normal' });
    } catch (e) { return { ok: false, err: String(e.message || e).slice(0, 300) }; }
    const corr = (JSON.stringify(res || '').match(/dlg_[0-9a-f-]{36}/) || [])[0];
    if (!corr) return { ok: false, err: 'no delegation id: ' + JSON.stringify(res || null).slice(0, 300) };
    const until = Date.now() + callMs;
    let chatId = null;
    while (Date.now() < until) {
      try {
        if (!chatId) {
          const st = await callTool('workspace', 'manage_delegations', { action: 'status', correlationId: corr });
          const s = typeof st === 'string' ? JSON.parse(st) : st;
          chatId = (s && s.calleeChatId) || null;
        }
        if (chatId) {
          const ch = await tb('get_chat', { chatId, assistantId: ASSISTANT });
          const msgs = (ch && ch.messages) || [];
          const last = [...msgs].reverse().find(m => m.role === 'assistant' && String(m.content || '').trim());
          if (last && !ch.isProcessing) {
            const credits = Number(ch.totalCreditsUsed || 0);
            if (msgs.some(m => m.role === 'tool')) return { ok: false, err: 'a tool ran; answer not used', chatId, credits };
            const servedBy = [...msgs].reverse().find(m => m.role === 'assistant' && m.model);
            return { ok: true, text: String(last.content), chatId, credits, servedModel: (servedBy && servedBy.model) || model };
          }
        }
      } catch (_) {}
      await sleep(3000);
    }
    return { ok: false, err: 'no answer within ' + Math.round(callMs / 1000) + ' s', chatId };
  }

  // 3 and 4. Check and upsert. A request that failed outright (timeout, no delegation) writes nothing,
  // and neither does a reply that is not a JSON array, so those listings stay in the queue for the next
// run. In a reply that came back, a checked answer is stored kept or discarded; a listing it left out is not.
  const totals = { requests: 0, failedRequests: 0, read: 0, discarded: 0, missing: 0, credits: 0, written: 0 };
  const errors = [];
  const sample = [];
  async function store(batch, got) {
    const all = checkBatch(batch.listings, parseAnswer(got.text));
    if (!all) throw new Error('reply was not a JSON array');
    const checked = all.filter(r => !r.missing);
    totals.missing += all.length - checked.length;
    const ts = new Date().toISOString();
    const values = checked.map(r => {
      const l = r.listing;
      if (r.read_status === 'read') totals.read++; else totals.discarded++;
      if (sample.length < 10) sample.push({ asin: l.asin, title: l.title, filed: l.product_type, status: r.read_status, what_it_is: r.what_it_is, quoted_words: r.quoted_words, best_type: r.best_type, fits: r.fits_filed_type, reason: r.discard_reason });
      return `(${sq(l.clientKey)}, ${sq(l.asin)}, ${sq(l.input_hash)}, ${sq(String(l.title).slice(0, 2000))}, ${sq(l.product_type)}, ${l.amazon_category_id == null ? 'NULL' : Number(l.amazon_category_id)}, ${sq(l.amazon_category)}, ${sq(r.read_status)}, ${sq(r.discard_reason)}, ${sq(r.what_it_is)}, ${sq(r.quoted_words)}, ${sq(r.best_type)}, ${sq(r.fits_filed_type)}, ${sq(model)}, ${sq(PROMPT_VERSION)}, ${sq(got.chatId)}, ${sq(ts)})`;
    });
    if (DRY || !values.length) return;
    await sql(`INSERT INTO public.listing_title_reads (client_key, asin, input_hash, title, product_type, amazon_category_id, amazon_category, read_status, discard_reason, what_it_is, quoted_words, best_type, fits_filed_type, model, prompt_version, source_ref, read_at) VALUES
${values.join(',\n')}
ON CONFLICT (client_key, asin, input_hash, model, prompt_version) DO UPDATE SET title = EXCLUDED.title, product_type = EXCLUDED.product_type, amazon_category_id = EXCLUDED.amazon_category_id, amazon_category = EXCLUDED.amazon_category, read_status = EXCLUDED.read_status, discard_reason = EXCLUDED.discard_reason, what_it_is = EXCLUDED.what_it_is, quoted_words = EXCLUDED.quoted_words, best_type = EXCLUDED.best_type, fits_filed_type = EXCLUDED.fits_filed_type, source_ref = EXCLUDED.source_ref, read_at = EXCLUDED.read_at;
SELECT 1 ok;`);
    totals.written += values.length;
  }

  let next = 0;
  let stoppedForTime = false;
  async function worker() {
    while (next < batches.length) {
      if (!canStart(t0, Date.now(), budgetMs, callMs)) { stoppedForTime = true; return; }
      const batch = batches[next++];
      totals.requests++;
      const got = await ask(batch);
      totals.credits += Number(got.credits || 0);
      if (!got.ok) { totals.failedRequests++; if (errors.length < 5) errors.push(got.err); continue; }
      try { await store(batch, got); } catch (e) { totals.failedRequests++; if (errors.length < 5) errors.push(String(e.message || e).slice(0, 300)); }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, batches.length) }, worker));

  return {
    success: errors.length === 0 || totals.written > 0 || DRY,
    wrench: WRENCH, prompt_version: PROMPT_VERSION, provider, model, dryRun: DRY,
    pendingBefore: pending, queued: queue.length, batches: batches.length,
    batchesLeft: batches.length - next, stoppedForTime,
    ...totals,
    creditsPer1000: totals.read + totals.discarded ? Math.round(totals.credits / (totals.read + totals.discarded) * 1000 * 100) / 100 : null,
    errors, sample: DRY ? sample : sample.slice(0, 3),
    elapsedSec: Math.round((Date.now() - t0) / 1000),
  };
}
