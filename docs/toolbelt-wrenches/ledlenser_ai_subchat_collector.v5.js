// v5 (8 Dec 2026, X-40 data parity, decisions 221-222): API-engine fact checks for Ledlenser. Ledlenser has
// no fixed fact-check questions (ledlenser.ai_probe_facts is empty); its fact checks are the rotating catalog
// checks the AI-Search battery plans per run in ledlenser.ai_probe_plan. This collector asked only fixed
// questions, so the API lanes never stored a fact check. Now start copies the plan rows with repeat_no <=
// repeats from the newest published battery run (else the newest battery run with a plan) into this run's
// own plan, asks each once per lane, and grades the answer exactly as the battery does (brand-sheet value
// found = none, a different value = suspected, never confirmed). probesOnly: true starts a run with only
// those checks. Action probe_dryrun asks a sample and writes nothing. Rollback = v4.
// ---- Connect retry (added 23 Nov 2026) ----
// Toolbelt connects a wrench's MCP servers once, when the run starts. If that fails, every callTool to
// that server throws "could not be connected" and the run used to fail in under a second. Before any
// work, this checks each required server with listTools (no tool is called). If one is missing, it waits
// 10 s (then 20 s) and runs this same wrench again as a new execution, which connects again. Nothing has
// been read or written at that point, so a retry cannot repeat a write. Other errors are not retried.
// The original wrench code is unchanged below; its run() is renamed __runMain().
const __CR = {"self":"d6c36609-f106-4d85-b63c-b048f1590ed8","servers":["114f7b2c-b33b-4eb4-b361-9b15112fc711"],"stepMs":600000,"waits":[10000,20000]};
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

// ---- Engine error guard (FDD A-13, 7 Dec 2026) ----
// An engine's error text is not an answer: "**Delegation processing failed:** Maximum concurrent chats…",
// "…You have no credits remaining…", Gemini's "I encountered an error doing what you asked…", an empty
// reply. The patterns live in command.ai_engine_error_patterns (supabase/migrations/
// 20261207120000_ai_engine_error_marks.sql), one list for every client, the daily check and the
// dashboard. Load them once per run with __loadEngineErrorPatterns(sql), where sql(q) returns rows;
// then __engineErrorKey(text) returns { key, label } for an error text, else null. A matched reply is
// saved as an error call (call_status 'error', outcome 'error'), so the collector's own error retry
// asks it again. Postgres matches the patterns with ~* ('.' matches a newline); JS uses flags "is".
let __ENGINE_ERRORS = null;
async function __loadEngineErrorPatterns(sqlFn) {
  if (__ENGINE_ERRORS) return __ENGINE_ERRORS;
  const rows = (await sqlFn(`SELECT pattern_key, label, match_regex FROM command.ai_engine_error_patterns WHERE active ORDER BY priority, pattern_key`)) || [];
  if (!rows.length) throw new Error('command.ai_engine_error_patterns returned no active patterns');
  __ENGINE_ERRORS = rows.map(r => ({ key: r.pattern_key, label: r.label, re: new RegExp(r.match_regex, 'is') }));
  return __ENGINE_ERRORS;
}
function __engineErrorKey(text) {
  if (!__ENGINE_ERRORS) throw new Error('engine error patterns not loaded: call __loadEngineErrorPatterns first');
  const t = text == null ? '' : String(text);
  const hit = __ENGINE_ERRORS.find(p => p.re.test(t));
  return hit ? { key: hit.key, label: hit.label } : null;
}
function __engineErrorMessage(hit, text) {
  return 'Engine error, not an answer (' + hit.key + '): ' + String(text == null ? '' : text).replace(/\s+/g, ' ').slice(0, 300);
}
// ---- end engine error guard ----

async function __runMain(inputs) {
  const SB = '114f7b2c-b33b-4eb4-b361-9b15112fc711';
  const COLLECTOR = 'ledlenser_subchat_v1';
  const ASSISTANT = '52a2934c-c2df-4e1a-8d1a-90088d72f0b5';
  const DEFAULT_LANES = [
    { engine: 'openai_api', provider: 'openai', model: 'gpt-6.1-sol' },
    { engine: 'gemini_api', provider: 'gemini', model: 'gemini-3.5-flash-lite' },
  ];
  const t0 = Date.now();
  const genUUID = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16); });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const parse = r => { const t = typeof r === 'string' ? r : (r && r.result) || JSON.stringify(r); const m = String(t).match(/<untrusted-data-[a-f0-9-]+>\s*(\[[\s\S]*?\])\s*<\/untrusted-data-/); return m ? JSON.parse(m[1]) : null; };
  const sbErr = r => { if (!r) return 'no response'; if (r.error) return (r.error.message || JSON.stringify(r.error)).slice(0, 400); const t = JSON.stringify(r); if (/HttpException|Failed to run sql/.test(t) && !/untrusted-data/.test(t)) return t.slice(0, 400); return null; };
  const sql = async q => { const r = await callTool(SB, 'execute_sql', { query: q }); const e = sbErr(r); if (e) throw new Error(e); return parse(r); };
  const sq = s => (s === null || s === undefined) ? 'NULL' : `'${String(s).replace(/\u0000/g, '').replace(/'/g, "''")}'`;
  const toArr = a => Array.isArray(a) ? a : (a ? String(a).replace(/^\{|\}$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')).filter(Boolean) : []);
  const jparse = v => typeof v === 'string' ? JSON.parse(v) : v;
  const tb = async (action, params) => {
    const r = await callTool('workspace', 'toolbelt', { action, params: JSON.stringify(params) });
    if (typeof r === 'string') { try { return JSON.parse(r); } catch (_) { return { raw: r }; } }
    return r;
  };
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const action = inputs.action || 'status';
  const prompts = await sql(`SELECT prompt_key, prompt_text, category, prompt_kind, analytical_intent, headline_denominator FROM command.client_question_battery WHERE client_key = 'ledlenser' AND active AND coalesce(probe_mode,'fixed')='fixed' ORDER BY prompt_key`);
  const hash = (await sql(`SELECT ledlenser.ai_prompt_set_hash() AS h`))[0].h;
  // v5: rotating catalog fact checks (planned per battery run in ledlenser.ai_probe_plan).
  const rotPrompts = (await sql(`SELECT prompt_key, prompt_text, category, prompt_kind, analytical_intent, headline_denominator FROM command.client_question_battery WHERE client_key = 'ledlenser' AND active AND prompt_kind = 'probe' AND probe_mode = 'rotating' ORDER BY prompt_key`)) || [];
  const rotKeysSql = rotPrompts.length ? rotPrompts.map(p => sq(p.prompt_key)).join(', ') : 'NULL';
  // The battery run whose plan the API lanes ask: newest published battery run with a plan, else newest with a plan.
  const planSource = async () => ((await sql(`SELECT p.audit_run_id AS id, r.started_at, r.is_published FROM ledlenser.ai_probe_plan p JOIN ledlenser.audit_runs r ON r.id = p.audit_run_id WHERE r.run_kind = 'ai_simulation' GROUP BY 1, 2, 3 ORDER BY r.is_published DESC NULLS LAST, r.started_at DESC LIMIT 1`)) || [])[0] || null;
  // A-13: engine error patterns, one shared list (command.ai_engine_error_patterns).
  await __loadEngineErrorPatterns(sql);

  // v5: grading of rotating fact checks, copied unchanged from ledlenser_ai_search_battery v7: none when the
  // brand-sheet value appears, suspected when a different value for the same field appears, else not_evaluated.
  const snip = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 400);
  const wins = (t, re, span) => Array.from(t.matchAll(re)).map(m => t.slice(Math.max(0, m.index - span), m.index + m[0].length + span));
  const num = s => Number(String(s).replace(/,/g, ''));
  function grade(field, expected, text) {
    const t = String(text || '');
    if (field === 'MAX LUMENS') {
      const exp = parseInt(String(expected).replace(/,/g, ''), 10); if (!exp) return { mh: 'not_evaluated' };
      const ms = Array.from(t.matchAll(/(\d{1,3}(?:,\d{3})+|\d{2,6})\s*(?:lm|lumens?)\b/gi));
      const got = ms.map(m => num(m[1]));
      if (got.includes(exp)) return { mh: 'none' };
      if (ms.length) return { mh: 'suspected', ev: snip(t.slice(Math.max(0, ms[0].index - 80), ms[0].index + 120)) };
      return { mh: 'not_evaluated' };
    }
    if (field === 'BEAM DISTANCE') {
      const exp = num(String(expected).replace(/[^\d,.]/g, '')); if (!exp) return { mh: 'not_evaluated' };
      const lens = s => { const out = []; for (const m of s.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(?:m|meters?|metres?)\b/gi)) out.push(num(m[1])); for (const m of s.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(?:ft|feet|foot)\b/gi)) out.push(num(m[1]) * 0.3048); return out; };
      const close = a => a.some(v => Math.abs(v - exp) <= Math.max(2, exp * 0.03));
      const near = wins(t, /beam|throw|distance|range|reach/gi, 80);
      const got = near.flatMap(lens).filter(v => v >= 5 && v <= 3000);
      if (close(got) || close(lens(t))) return { mh: 'none' };
      if (got.length) return { mh: 'suspected', ev: snip(near.find(w => lens(w).some(v => v >= 5 && v <= 3000)) || near[0]) };
      return { mh: 'not_evaluated' };
    }
    if (field === 'IP RATING') {
      const exp = String(expected || '').toUpperCase().replace(/\s|-/g, ''); if (!/^IP[0-9X]{2}$/.test(exp)) return { mh: 'not_evaluated' };
      const ms = Array.from(t.matchAll(/\bIP\s?-?([0-9X]{2})\b/gi));
      const got = ms.map(m => 'IP' + m[1].toUpperCase());
      if (got.includes(exp)) return { mh: 'none' };
      if (ms.length) return { mh: 'suspected', ev: snip(t.slice(Math.max(0, ms[0].index - 80), ms[0].index + 120)) };
      return { mh: 'not_evaluated' };
    }
    return { mh: 'not_evaluated' };
  }


  if (action === 'start') {
    const lanes = (Array.isArray(inputs.lanes) && inputs.lanes.length ? inputs.lanes : DEFAULT_LANES).slice(0, 9);
    for (const l of lanes) if (!/^[a-z0-9_]+$/.test(l.engine || '') || !l.provider || !l.model) return { success: false, error: 'each lane needs engine (a-z, 0-9, _), provider and model' };
    const repeats = Math.max(1, Math.min(50, Number(inputs.repeats || 3)));
    const probesOnly = inputs.probesOnly === true;
    const fixedP = probesOnly ? [] : prompts;
    // v5: this run's fact checks = the source battery plan rows with repeat_no <= repeats, one ask per lane.
    const src = await planSource();
    const srcRows = src ? ((await sql(`SELECT prompt_key, count(*) AS n FROM ledlenser.ai_probe_plan WHERE audit_run_id=${sq(src.id)} AND prompt_key IN (${rotKeysSql}) AND repeat_no <= ${repeats} GROUP BY 1 ORDER BY 1`)) || []) : [];
    const planKeys = srcRows.map(r => r.prompt_key);
    const planN = srcRows.reduce((a, r) => a + Number(r.n), 0);
    const frozenKeys = fixedP.map(p => p.prompt_key).concat(planKeys);
    if (!frozenKeys.length) return { success: false, error: 'nothing to ask' };
    const expected = fixedP.length * lanes.length * repeats + planN * lanes.length;
    const runId = genUUID(), ts = new Date().toISOString();
    const planSql = planN ? `INSERT INTO ledlenser.ai_probe_plan (audit_run_id, prompt_key, repeat_no, asin, asins, sku, category, series, spec_field, question, expected_value, source_url) SELECT ${sq(runId)}, prompt_key, repeat_no, asin, asins, sku, category, series, spec_field, question, expected_value, source_url FROM ledlenser.ai_probe_plan WHERE audit_run_id=${sq(src.id)} AND prompt_key IN (${rotKeysSql}) AND repeat_no <= ${repeats} ON CONFLICT (audit_run_id, prompt_key, repeat_no) DO NOTHING;` : '';
    const meta = { source: 'ledlenser_ai_subchat_collector', assistant_id: ASSISTANT, lanes, repeats, prompts_frozen: frozenKeys, auto: inputs.auto === true, probes_only: probesOnly, probe_plan: { source_run_id: src ? src.id : null, source_started_at: src ? src.started_at : null, checks: planN, prompt_keys: planKeys } };
    await sql(`BEGIN;\nINSERT INTO ledlenser.audit_runs (id, workflow_execution_id, trigger_type, started_at, status, metadata, run_kind, run_state, collector_version, prompt_set_hash, expected_calls, attempted_calls, answered_calls, error_calls, is_published) VALUES (${sq(runId)}, ${sq('ledlenser_subchat_' + runId)}, ${sq(inputs.auto === true ? 'scheduled' : 'manual')}, ${sq(ts)}, 'running', ${sq(JSON.stringify(meta))}::jsonb, 'ai_subchat', 'running', ${sq(COLLECTOR)}, ${sq(hash)}, ${expected}, 0, 0, 0, false);\n${planSql}\nCOMMIT;\nSELECT 1 ok;`);
    return { success: true, action, audit_run_id: runId, lanes, repeats, prompts: fixedP.length, fact_checks: planN, probe_plan_source: src ? src.id : null, expected_calls: expected };
  }

  if (action === 'tick') {
    const AUTO_LANES = [
      { engine: 'openai_api', provider: 'openai', model: 'gpt-6.1-sol' },
      { engine: 'gemini_api', provider: 'gemini', model: 'gemini-3.5-flash-lite' },
      { engine: 'claude_api', provider: 'anthropic', model: 'claude-sonnet-5-5' },
      { engine: 'crescent_api', provider: 'toolbelt', model: 'crescent-small' },
      { engine: 'grok_api', provider: 'xai', model: 'grok-4.7' },
    ];
    // Mon, Wed, Fri 08:00 UTC: the Ledlenser AI-Search battery slots, offset from Fender's Sun/Tue/Thu 06:00.
    const SLOT_DAYS = [1, 3, 5], SLOT_HOUR = 8;
    const now = new Date();
    let slot = null;
    for (let d = 0; d < 8 && !slot; d++) {
      const c = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - d, SLOT_HOUR, 0, 0));
      if (SLOT_DAYS.includes(c.getUTCDay()) && c <= now) slot = c;
    }
    const maxTries = Math.max(1, Math.min(5, Number(inputs.maxTries || 3)));
    const cur = ((await sql(`SELECT id, run_state, started_at FROM ledlenser.audit_runs WHERE run_kind='ai_subchat' AND metadata->>'auto'='true' ORDER BY started_at DESC LIMIT 1`)) || [])[0];
    if (!cur || new Date(cur.started_at) < slot) {
      if (now - slot > 20 * 3600000) return { success: true, action, idle: true, message: 'no run due; next slot not reached', lastRun: cur || null };
      let closed = null;
      if (cur && cur.run_state === 'running') closed = await run({ action: 'finalize', audit_run_id: cur.id });
      const started = await run({ action: 'start', lanes: AUTO_LANES, repeats: Number(inputs.repeats || 3), auto: true });
      return { success: started.success, action, started: started.audit_run_id, expected_calls: started.expected_calls, slot: slot.toISOString(), closedPrevious: closed ? { id: cur.id, run_state: closed.run_state, answered: closed.answered } : null };
    }
    if (cur.run_state !== 'running') return { success: true, action, idle: true, message: 'latest scheduled run is ' + cur.run_state, audit_run_id: cur.id };
    const r0 = (((await sql(`SELECT metadata, expected_calls FROM ledlenser.audit_runs WHERE id=${sq(cur.id)}`)) || [])[0] || {});
    const m0 = jparse(r0.metadata) || {};
    // v5: a run's cell count is its expected_calls (fact checks are planned rows, not every repeat).
    const nCells = r0.expected_calls != null ? Number(r0.expected_calls) : (m0.prompts_frozen || []).length * (m0.lanes || []).length * Math.max(1, Number(m0.repeats || 1));
    const counts = ((await sql(`SELECT count(*) AS n, count(*) FILTER (WHERE call_status='error' AND attempt_no < ${maxTries}) AS retriable FROM ledlenser.ai_simulations WHERE audit_run_id=${sq(cur.id)}`)) || [{}])[0];
    const missing = nCells - Number(counts.n || 0), retriable = Number(counts.retriable || 0);
    const chunkIn = { audit_run_id: cur.id, size: 200, concurrency: Number(inputs.concurrency || 15), budgetMs: Number(inputs.budgetMs || 500000), callMs: Number(inputs.callMs || 200000), maxTries };
    if (missing > 0) { const r = await run(Object.assign({ action: 'chunk', mode: 'missing' }, chunkIn)); return { success: r.success, action, audit_run_id: cur.id, phase: 'fill', missingBefore: missing, processed: r.processed, answered: r.answered, errors: r.errors, busy: r.busy || false, elapsedSec: r.elapsedSec }; }
    if (retriable > 0) { const r = await run(Object.assign({ action: 'chunk', mode: 'errors' }, chunkIn)); return { success: r.success, action, audit_run_id: cur.id, phase: 'retry', retriableBefore: retriable, processed: r.processed, answered: r.answered, errors: r.errors, busy: r.busy || false, elapsedSec: r.elapsedSec }; }
    const fin = await run({ action: 'finalize', audit_run_id: cur.id });
    const cost = {};
    for (const l of (m0.lanes || [])) { try { const c = await run({ action: 'cost', audit_run_id: cur.id, lane: l.engine }); cost[l.engine] = (c.per_lane || {})[l.engine] || null; } catch (e) { cost[l.engine] = 'cost failed: ' + String(e.message || e).slice(0, 120); } }
    return { success: true, action, audit_run_id: cur.id, phase: 'closed', run_state: fin.run_state, answered: fin.answered, errors: fin.errors, expected_calls: fin.expected_calls, cost };
  }

  if (action === 'probe_dryrun') {
    // v5: asks a sample of the current fact-check plan on the given lanes and grades it. Writes nothing.
    const src = await planSource();
    if (!src) return { success: false, error: 'no battery run with a fact-check plan' };
    const per = Math.max(1, Math.min(5, Number(inputs.sample || 1)));
    const dLanes = (Array.isArray(inputs.lanes) && inputs.lanes.length ? inputs.lanes : DEFAULT_LANES).slice(0, 9);
    const rows = (await sql(`SELECT prompt_key, repeat_no, sku, spec_field, question, expected_value, source_url FROM ledlenser.ai_probe_plan WHERE audit_run_id=${sq(src.id)} AND prompt_key IN (${rotKeysSql}) AND repeat_no <= ${per} ORDER BY prompt_key, repeat_no`)) || [];
    const callMs = Math.max(60000, Math.min(300000, Number(inputs.callMs || 150000)));
    const jobs = [];
    for (const pr of rows) for (const lane of dLanes) jobs.push({ pr, lane });
    const out = [];
    await Promise.all(jobs.map(async j => {
      let res;
      try { res = await tb('create_sub_chat', { targetAssistantId: ASSISTANT, content: j.pr.question, provider: j.lane.provider, model: j.lane.model, waitForResponse: false, priority: 'normal' }); }
      catch (e) { out.push({ engine: j.lane.engine, prompt_key: j.pr.prompt_key, repeat_no: j.pr.repeat_no, ok: false, err: String(e.message || e).slice(0, 200) }); return; }
      const corr = (JSON.stringify(res || '').match(/dlg_[0-9a-f-]{36}/) || [])[0];
      if (!corr) { out.push({ engine: j.lane.engine, prompt_key: j.pr.prompt_key, ok: false, err: 'no delegation id' }); return; }
      const a = await collect(corr, Date.now() + callMs);
      const g = a.ok ? grade(j.pr.spec_field, j.pr.expected_value, a.answer) : null;
      out.push({ engine: j.lane.engine, prompt_key: j.pr.prompt_key, repeat_no: j.pr.repeat_no, spec_field: j.pr.spec_field, expected: j.pr.expected_value, ok: !!a.ok, material_hallucination: g ? g.mh : null, evidence: g && g.ev ? g.ev : null, credits: a.credits || null, answer: a.ok ? a.answer.slice(0, 200) : null, err: a.ok ? null : String(a.err || '').slice(0, 200) });
    }));
    const credits = out.reduce((s, o) => s + Number(o.credits || 0), 0);
    return { success: true, action, wrote: false, probe_plan_source: src.id, asked: jobs.length, answered: out.filter(o => o.ok).length, credits, results: out };
  }

  const runId = inputs.audit_run_id;
  if (!runId || !uuidRe.test(runId)) return { success: false, error: 'audit_run_id required for ' + action };
  const runRow = ((await sql(`SELECT metadata, run_state, run_kind, prompt_set_hash FROM ledlenser.audit_runs WHERE id=${sq(runId)}`)) || [])[0];
  if (!runRow) return { success: false, error: 'run not found' };
  if (runRow.run_kind !== 'ai_subchat') return { success: false, error: 'not an ai_subchat run' };
  const meta = jparse(runRow.metadata) || {};
  const lanes = meta.lanes || DEFAULT_LANES;
  const repeats = Math.max(1, Number(meta.repeats || 1));
  const frozen = Array.isArray(meta.prompts_frozen) ? meta.prompts_frozen : prompts.map(p => p.prompt_key);
  const allPrompts = (await sql(`SELECT prompt_key, prompt_text, category, prompt_kind, analytical_intent, headline_denominator, coalesce(probe_mode,'fixed') AS probe_mode FROM command.client_question_battery WHERE client_key = 'ledlenser' ORDER BY prompt_key`)) || [];
  const byKey = Object.fromEntries(allPrompts.map(p => [p.prompt_key, p]));
  const runPrompts = frozen.map(k => byKey[k]).filter(Boolean);
  const rid = sq(runId);
  // v5: rotating fact checks are asked once per planned row (this run's own copy of the battery plan).
  const isRot = p => !!p && p.prompt_kind === 'probe' && p.probe_mode === 'rotating';
  const rotIdx = runPrompts.map((p, i) => isRot(p) ? i : -1).filter(i => i >= 0);
  const planMap = {};
  if (rotIdx.length) for (const r of (await sql(`SELECT prompt_key, repeat_no, asin, asins, sku, category, series, spec_field, question, expected_value, source_url FROM ledlenser.ai_probe_plan WHERE audit_run_id=${rid} AND repeat_no <= ${repeats}`)) || []) planMap[r.prompt_key + ':' + r.repeat_no] = r;
  const planCount = rotIdx.reduce((a, i) => a + Object.keys(planMap).filter(k => k.startsWith(runPrompts[i].prompt_key + ':')).length, 0);
  const expected = (runPrompts.length - rotIdx.length) * lanes.length * repeats + planCount * lanes.length;

  if (action === 'status' || action === 'finalize') {
    const c = (await sql(`SELECT count(*) AS n, count(*) FILTER (WHERE call_status='answered') AS answered, count(*) FILTER (WHERE call_status='error') AS errors FROM ledlenser.ai_simulations WHERE audit_run_id=${rid}`))[0];
    const pe = (await sql(`SELECT engine, model, count(*) AS n, count(*) FILTER (WHERE call_status='answered') AS answered, count(*) FILTER (WHERE outcome='brand_win') AS brand_wins, count(*) FILTER (WHERE outcome IN ('brand_win','competitor_win','unresolved')) AS scored FROM ledlenser.ai_simulations WHERE audit_run_id=${rid} GROUP BY 1,2 ORDER BY 1`)) || [];
    const n = Number(c.n), answered = Number(c.answered), errors = Number(c.errors);
    const out = { rows: n, answered, errors, expected_calls: expected, missing_rows: expected - n, run_state: runRow.run_state, per_lane: pe };
    if (action === 'status') return { success: true, action, ...out };
    const state = (answered === expected && errors === 0) ? 'completed' : (answered > 0 ? 'partial' : 'failed');
    await sql(`UPDATE ledlenser.audit_runs SET run_state=${sq(state)}, status=${sq(state === 'failed' ? 'failed' : 'completed')}, completed_at=${sq(new Date().toISOString())}, attempted_calls=${n}, answered_calls=${answered}, error_calls=${errors}, expected_calls=${expected} WHERE id=${rid} AND run_kind='ai_subchat'; SELECT 1 ok;`);
    return { success: true, action, ...out, run_state: state };
  }

  if (action === 'cost') {
    const rows = (await sql(`SELECT engine, source_ref FROM ledlenser.ai_simulations WHERE audit_run_id=${rid} AND source_ref IS NOT NULL${inputs.lane ? ' AND engine=' + sq(inputs.lane) : ''}`)) || [];
    const per = {}; let failures = 0;
    for (let i = 0; i < rows.length; i += 6) {
      await Promise.all(rows.slice(i, i + 6).map(async r => {
        try {
          const ch = await tb('get_chat', { chatId: r.source_ref, assistantId: ASSISTANT });
          const p = per[r.engine] || (per[r.engine] = { chats: 0, credits: 0, tokens: 0 });
          p.chats++; p.credits += Number(ch.totalCreditsUsed || 0); p.tokens += Number(ch.totalTokensUsed || 0);
        } catch (_) { failures++; }
      }));
    }
    for (const p of Object.values(per)) p.credits_per_answer = p.chats ? Math.round(p.credits / p.chats * 100) / 100 : null;
    await sql(`UPDATE ledlenser.audit_runs SET metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(${sq(inputs.lane ? 'cost_' + inputs.lane : 'cost')}, ${sq(JSON.stringify({ per_lane: per, measured_at: new Date().toISOString(), failures }))}::jsonb) WHERE id=${rid}; SELECT 1 ok;`);
    return { success: true, action, per_lane: per, failures };
  }

  if (action !== 'chunk' && action !== 'rescore') return { success: false, error: 'unknown action ' + action };

  // Same scoring as ledlenser_ai_search_battery.
  const cc = ((await sql(`SELECT display_name, brand_name_terms, competitor_brands FROM ledlenser.client_config WHERE client_key='ledlenser'`)) || [])[0] || {};
  const BRAND_LABEL = cc.display_name || 'Ledlenser';
  const brandTerms = Array.from(new Set(toArr(cc.brand_name_terms).concat(['led-lenser']).map(s => s.toLowerCase())));
  const competitors = (jparse(cc.competitor_brands) || []).map(c => ({ name: c.name, terms: (c.terms || [c.name]).map(String) }));
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const CASED = new Set(['coast', 'klein']);
  const termRe = term => CASED.has(term.toLowerCase()) ? new RegExp('\\b' + reEsc(term.charAt(0).toUpperCase() + term.slice(1)) + '\\b', 'g') : new RegExp('\\b' + reEsc(term).replace(/\\? /g, '[\\s-]?') + '\\b', 'gi');
  // Each mention counts once, even when several terms match it: "Ledlenser" matches both "ledlenser"
  // and "led lenser"; "Klein Tools" matches both "Klein" and "Klein Tools".
  const countMentions = (text, terms) => {
    const spans = [];
    for (const t of terms) for (const m of text.matchAll(termRe(t))) spans.push([m.index, m.index + m[0].length]);
    spans.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    let n = 0, end = -1;
    for (const [s, e] of spans) { if (s >= end) { n++; end = e; } else if (e > end) end = e; }
    return n;
  };
  function score(text) {
    const fam = countMentions(text, brandTerms);
    const comp = competitors.map(c => ({ c: c.name, n: countMentions(text, c.terms) })).sort((a, b) => b.n - a.n);
    const top = comp[0] || { c: null, n: 0 };
    if (fam === 0 && top.n === 0) return { outcome: 'unresolved', brand: null, label: 'Unclear' };
    if (fam > top.n) return { outcome: 'brand_win', brand: BRAND_LABEL, label: BRAND_LABEL };
    if (top.n > fam) return { outcome: 'competitor_win', brand: top.c, label: top.c };
    return { outcome: 'unresolved', brand: null, label: 'Unclear' };
  }
  const domainOf = u => { const m = String(u).match(/^https?:\/\/(?:www\.)?([^\/:?#\s]+)/i); return m ? m[1].toLowerCase() : null; };

  if (action === 'rescore') {
    const rows = (await sql(`SELECT id, answer_text, outcome, primary_brand FROM ledlenser.ai_simulations WHERE audit_run_id=${rid} AND call_status='answered' AND coalesce(prompt_kind,'') <> 'probe' AND answer_text IS NOT NULL`)) || [];
    const stmts = [];
    for (const r of rows) {
      const sc = score(String(r.answer_text));
      if (sc.outcome === r.outcome && (sc.brand || null) === (r.primary_brand || null)) continue;
      stmts.push(`UPDATE ledlenser.ai_simulations SET outcome=${sq(sc.outcome)}, primary_brand=${sq(sc.brand)}, winner=${sq(sc.label)}, brand_win_rate=${sc.outcome === 'brand_win' ? 100 : 0}, updated_at=${sq(new Date().toISOString())} WHERE id=${sq(r.id)};`);
    }
    for (let i = 0; i < stmts.length; i += 100) await sql('BEGIN;\n' + stmts.slice(i, i + 100).join('\n') + '\nCOMMIT;\nSELECT 1 ok;');
    const after = (await sql(`SELECT engine, count(*) FILTER (WHERE outcome='brand_win') AS brand_wins, count(*) FILTER (WHERE outcome='competitor_win') AS competitor_wins, count(*) FILTER (WHERE outcome='unresolved') AS unresolved FROM ledlenser.ai_simulations WHERE audit_run_id=${rid} AND call_status='answered' GROUP BY 1 ORDER BY 1`)) || [];
    return { success: true, action, checked: rows.length, changed: stmts.length, by_lane: after };
  }

  if (runRow.run_state !== 'running') return { success: false, error: 'run is ' + runRow.run_state };
  const mode = inputs.mode || 'missing';
  const size = Math.max(1, Math.min(200, Number(inputs.size || 24)));
  const concurrency = Math.max(1, Math.min(15, Number(inputs.concurrency || 4)));
  const laneIdx = inputs.lane ? lanes.findIndex(l => l.engine === inputs.lane) : -1;
  if (inputs.lane && laneIdx < 0) return { success: false, error: 'lane ' + inputs.lane + ' is not in this run' };
  const laneCond = laneIdx >= 0 ? ` AND g.k = ${laneIdx}` : '';
  const budgetMs = Math.max(60000, Number(inputs.budgetMs || 420000));
  const deadline = t0 + budgetMs;
  const CALL_MS = Math.max(60000, Math.min(300000, Number(inputs.callMs || 125000)));
  const lockKey = 'subchat_lock_' + runId.slice(0, 8) + '_' + (inputs.lane || 'all');
  const nowIso = new Date().toISOString();
  const holdUntil = new Date(Date.now() + budgetMs + 150000).toISOString();
  const got = await sql(`INSERT INTO ledlenser.job_state (job_key, cursor_offset, last_run_at, extra, updated_at) VALUES (${sq(lockKey)}, 0, ${sq(holdUntil)}, '{}'::jsonb, ${sq(nowIso)}) ON CONFLICT (job_key) DO UPDATE SET last_run_at = EXCLUDED.last_run_at, updated_at = EXCLUDED.updated_at WHERE ledlenser.job_state.last_run_at < ${sq(nowIso)}::timestamptz RETURNING job_key`);
  if (!got || !got.length) return { success: true, action, lane: inputs.lane || null, busy: true, processed: 0, message: 'another worker is already working on this lane' };
  const rotCond = rotIdx.length ? ` AND (g.i NOT IN (${rotIdx.join(',')}) OR EXISTS (SELECT 1 FROM ledlenser.ai_probe_plan pp WHERE pp.audit_run_id=${rid} AND pp.repeat_no=g.r AND pp.prompt_key=(ARRAY[${runPrompts.map(p => sq(p.prompt_key)).join(',')}])[g.i+1]))` : '';
  const cond = mode === 'errors' ? `s.call_status = 'error' AND s.attempt_no < ${Math.max(1, Math.min(5, Number(inputs.maxTries || 99)))}` : 's.id IS NULL';
  const pending = await sql(`WITH g AS (SELECT r, i, k, r*1000+i*10+k+1 AS sid FROM generate_series(1,${repeats}) r, generate_series(0,${runPrompts.length - 1}) i, generate_series(0,${lanes.length - 1}) k) SELECT g.r, g.i, g.k, g.sid FROM g LEFT JOIN ledlenser.ai_simulations s ON s.audit_run_id=${rid} AND s.sim_id=g.sid WHERE ${cond}${laneCond}${rotCond} ORDER BY g.r, g.i, g.k LIMIT ${size}`) || [];
  const release = async () => { const rel = new Date().toISOString(); try { await sql(`UPDATE ledlenser.job_state SET last_run_at = ${sq(rel)}, updated_at = ${sq(rel)} WHERE job_key = ${sq(lockKey)}; SELECT 1 ok`); } catch (_) {} };
  if (!pending.length) { await release(); return { success: true, action, mode, processed: 0, message: 'no cells for this mode' }; }
  const facts = {};
  for (const f of (await sql(`SELECT prompt_key, claim, contradiction_pattern, source_url FROM ledlenser.ai_probe_facts`)) || []) facts[f.prompt_key] = f;

  function cellSql(r) {
    const ts = new Date().toISOString();
    const sid = r.cell.sid, p = r.p;
    const q = [];
    let o;
    if (r.ok) {
      const full = r.answer;
      const sc = score(full);
      const cites = []; const seen = new Set();
      for (const m of full.matchAll(/https?:\/\/[^\s)\]>"']+/g)) {
        const url = m[0].replace(/[.,;:]+$/, '');
        if (seen.has(url)) continue;
        const d = domainOf(url); if (!d) continue;
        seen.add(url); cites.push({ url, d });
      }
      const probe = p.prompt_kind === 'probe';
      let mh = 'not_evaluated', ev = null, rc = null;
      if (probe && p.plan) {
        // v5: same grading as ledlenser_ai_search_battery (never 'confirmed').
        const g = grade(p.plan.spec_field, p.plan.expected_value, full);
        mh = g.mh;
        if (g.mh === 'suspected') { ev = g.ev || null; rc = 'Possible mismatch with the Ledlenser product sheet (unconfirmed): ' + p.plan.spec_field + ' = ' + p.plan.expected_value + (p.plan.source_url ? ' (' + p.plan.source_url + ')' : ''); }
      } else if (probe && facts[p.prompt_key]) {
        let re = null; try { re = new RegExp(facts[p.prompt_key].contradiction_pattern, 'i'); } catch (_) {}
        const m = re ? full.match(re) : null;
        if (m) { mh = 'confirmed'; ev = full.slice(Math.max(0, m.index - 80), m.index + m[0].length + 80); rc = 'Answer contradicts verified fact: ' + facts[p.prompt_key].claim + ' (' + facts[p.prompt_key].source_url + ')'; }
        else mh = 'none';
      }
      o = { call_status: 'answered', outcome: probe ? 'not_scored' : sc.outcome, brand: probe ? null : sc.brand, label: sc.label, mh, ev, rc, full, cites, err: null };
    } else {
      o = { call_status: 'error', outcome: 'error', brand: null, label: 'Error', mh: 'not_evaluated', ev: null, rc: null, full: null, cites: [], err: String(r.err || 'unknown').slice(0, 500) };
    }
    const pc = p.plan || null;
    const pcCols = pc ? ', probe_asin, probe_asins, probe_brand_sku, probe_category, probe_series, probe_spec_field, probe_expected_value, probe_source_url, probe_amazon_value, probe_is_anchor' : '';
    const pcArr = a => { const xs = toArr(a); return xs.length ? 'ARRAY[' + xs.map(sq).join(',') + ']::text[]' : 'NULL'; };
    const pcVals = pc ? `, ${sq(pc.asin)}, ${pcArr(pc.asins)}, ${sq(pc.sku)}, ${sq(pc.category)}, ${sq(pc.series)}, ${sq(pc.spec_field)}, ${sq(pc.expected_value)}, ${sq(pc.source_url)}, NULL, false` : '';
    const pcUpd = pc ? ', probe_asin=EXCLUDED.probe_asin, probe_asins=EXCLUDED.probe_asins, probe_brand_sku=EXCLUDED.probe_brand_sku, probe_category=EXCLUDED.probe_category, probe_series=EXCLUDED.probe_series, probe_spec_field=EXCLUDED.probe_spec_field, probe_expected_value=EXCLUDED.probe_expected_value, probe_source_url=EXCLUDED.probe_source_url, probe_amazon_value=EXCLUDED.probe_amazon_value, probe_is_anchor=EXCLUDED.probe_is_anchor' : '';
    q.push(`INSERT INTO ledlenser.ai_simulations (id, audit_run_id, sim_id, category, prompt, brand_win_rate, winner, citations, hallucination_flag, root_cause, remediation_patch, created_at, updated_at, answer_text, citation_urls, engine, repeat_no, prompt_key, prompt_text, prompt_kind, model, call_status, outcome, primary_brand, material_hallucination, hallucination_evidence, attempt_no, error_message, record_origin, source_ref, analytical_intent, headline_denominator${pcCols}) VALUES (${sq(genUUID())}, ${rid}, ${sid}, ${sq(p.category)}, ${sq(p.prompt_text)}, ${o.outcome === 'brand_win' ? 100 : 0}, ${sq(o.label)}, ${sq(o.cites.map(c => c.url).join('; '))}, ${o.mh === 'confirmed'}, ${sq(o.rc)}, NULL, ${sq(ts)}, ${sq(ts)}, ${sq(o.full)}, ${sq(o.cites.map(c => c.url).join(' | '))}, ${sq(r.lane.engine)}, ${r.cell.r}, ${sq(p.prompt_key)}, ${sq(p.prompt_text)}, ${sq(p.prompt_kind)}, ${sq(r.servedModel || r.lane.model)}, ${sq(o.call_status)}, ${sq(o.outcome)}, ${sq(o.brand)}, ${sq(o.mh)}, ${sq(o.ev)}, ${r.tries}, ${sq(o.err)}, ${sq(COLLECTOR)}, ${sq(r.chatId)}, ${sq(p.analytical_intent)}, ${sq(p.headline_denominator)}${pcVals}) ON CONFLICT (audit_run_id, sim_id) DO UPDATE SET brand_win_rate=EXCLUDED.brand_win_rate, winner=EXCLUDED.winner, citations=EXCLUDED.citations, hallucination_flag=EXCLUDED.hallucination_flag, root_cause=EXCLUDED.root_cause, updated_at=EXCLUDED.updated_at, answer_text=EXCLUDED.answer_text, citation_urls=EXCLUDED.citation_urls, model=EXCLUDED.model, call_status=EXCLUDED.call_status, outcome=EXCLUDED.outcome, primary_brand=EXCLUDED.primary_brand, material_hallucination=EXCLUDED.material_hallucination, hallucination_evidence=EXCLUDED.hallucination_evidence, attempt_no=ledlenser.ai_simulations.attempt_no + 1, error_message=EXCLUDED.error_message, source_ref=EXCLUDED.source_ref${pcUpd};`);
    q.push(`DELETE FROM ledlenser.ai_citations WHERE simulation_id IN (SELECT id FROM ledlenser.ai_simulations WHERE audit_run_id=${rid} AND sim_id=${sid});`);
    o.cites.forEach((c, idx) => {
      q.push(`INSERT INTO ledlenser.ai_citations (id, created_at, simulation_id, audit_run_id, sim_id, engine, position, url, domain, title) SELECT ${sq(genUUID())}::uuid, ${sq(ts)}::timestamptz, s.id, s.audit_run_id, s.sim_id, s.engine, ${idx + 1}, ${sq(c.url)}, ${sq(c.d)}, NULL FROM ledlenser.ai_simulations s WHERE s.audit_run_id=${rid} AND s.sim_id=${sid} ON CONFLICT (simulation_id, position) DO NOTHING;`);
    });
    return 'BEGIN;\n' + q.join('\n') + '\nCOMMIT;\nSELECT 1 ok;';
  }

  // A sub-chat started from a wrench returns a delegation receipt; the answer is read from the callee chat.
  async function collect(corr, until) {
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
            const servedBy = [...msgs].reverse().find(m => m.role === 'assistant' && m.model);
            const meta = { chatId, servedModel: (servedBy && servedBy.model) || null, credits: Number(ch.totalCreditsUsed || 0) };
            const toolsRun = msgs.filter(m => m.role === 'tool').map(m => m.name || 'tool');
            if (toolsRun.length) return Object.assign({ ok: false, err: 'Rejected: a tool ran (' + Array.from(new Set(toolsRun)).join(', ') + '), so this is not a model-knowledge answer.' }, meta);
            if (/maximum number of message iterations/i.test(String(last.content))) return Object.assign({ ok: false, err: 'No answer: the assistant tried a tool and hit its step limit.' }, meta);
            const answer = String(last.content).replace(/^[\s\S]*<\/think>\s*/i, '').trim();
            if (!answer) return Object.assign({ ok: false, err: 'No answer after the model reasoning.' }, meta);
            // A-13: an engine error text is saved as an error call, never as an answer; the error retry asks again.
            const engineError = __engineErrorKey(answer);
            if (engineError) return Object.assign({ ok: false, err: __engineErrorMessage(engineError, answer) }, meta);
            return Object.assign({ ok: true, answer }, meta);
          }
        }
      } catch (_) {}
      await sleep(4000);
    }
    return { ok: false, err: 'no answer within the call limit (delegation ' + corr + ')', chatId };
  }

  async function one(cell) {
    const base = runPrompts[cell.i], lane = lanes[cell.k];
    let p = base;
    if (isRot(base)) {
      const pl = planMap[base.prompt_key + ':' + cell.r];
      if (!pl) return { ok: false, cell, p: base, lane, err: 'no fact-check plan row for this cell', tries: 1, chatId: null };
      p = Object.assign({}, base, { prompt_text: pl.question, plan: { asin: pl.asin, asins: pl.asins, sku: pl.sku, category: pl.category, series: pl.series, spec_field: pl.spec_field, expected_value: pl.expected_value, source_url: pl.source_url } });
    }
    if (!p) return { ok: false, cell, p: { prompt_key: frozen[cell.i], prompt_text: '', category: null, prompt_kind: null }, lane, err: 'prompt no longer in the prompt list', tries: 1, chatId: null };
    let res;
    try { res = await tb('create_sub_chat', { targetAssistantId: ASSISTANT, content: p.prompt_text, provider: lane.provider, model: lane.model, waitForResponse: false, priority: 'normal' }); }
    catch (e) { return { ok: false, cell, p, lane, err: String(e.message || e), tries: 1, chatId: null }; }
    const corr = (JSON.stringify(res || '').match(/dlg_[0-9a-f-]{36}/) || [])[0];
    if (!corr) return { ok: false, cell, p, lane, err: 'no delegation id: ' + JSON.stringify(res || null).slice(0, 300), tries: 1, chatId: null };
    const gotA = await collect(corr, Date.now() + CALL_MS);
    return Object.assign({ cell, p, lane, tries: 1 }, gotA);
  }

  const queue = pending.map(c => ({ r: Number(c.r), i: Number(c.i), k: Number(c.k), sid: Number(c.sid) }));
  const finished = [], saveErrors = [];
  let qi = 0;
  async function worker() {
    while (qi < queue.length) {
      if (deadline - Date.now() < CALL_MS) return;
      const cell = queue[qi++];
      const r = await one(cell);
      try { await sql(cellSql(r)); r.saved = true; } catch (e) { r.saved = false; saveErrors.push([cell.sid, String(e.message || e).slice(0, 200)]); }
      finished.push(r);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  await release();
  const okN = finished.filter(x => x.ok).length;
  const firstOk = finished.find(x => x.ok);
  return { success: saveErrors.length === 0, action, mode, lane: inputs.lane || null, processed: finished.length, answered: okN, errors: finished.length - okN, skippedForBudget: queue.length - qi, elapsedSec: Math.round((Date.now() - t0) / 1000), byLane: lanes.map(l => ({ engine: l.engine, processed: finished.filter(x => x.lane.engine === l.engine).length, answered: finished.filter(x => x.ok && x.lane.engine === l.engine).length })), errorCells: finished.filter(x => !x.ok).slice(0, 10).map(x => [x.cell.sid, x.lane.engine, String(x.err).slice(0, 150)]), sample: firstOk ? { sid: firstOk.cell.sid, chatId: firstOk.chatId, answer: firstOk.answer.slice(0, 300) } : null, saveErrors };
}