// client_pipeline_watchdog. Live in the Ledlenser assistant (2b7f7953) since 7 Dec 2026 (Claude for Brian Watson).
// Wrench and workflow ids: docs/toolbelt/pipeline-watch-protocol.md. This file is run() as saved; the
// saved wrench has docs/toolbelt-wrenches/connect-retry-guard.js in front, with
// __CR_CONFIG__ = { self: 'client_pipeline_watchdog', servers: ['114f7b2c-b33b-4eb4-b361-9b15112fc711'],
// waits: [10000, 20000], stepMs: 240000 } and this run() renamed __runMain().
//
// One code body for every client assistant. Saved as a wrench in each client's Toolbelt assistant
// (Toolbelt wrenches can only call tools in their own workspace), run hourly by a workflow with a
// wrench step and timeoutMs 240000. Nothing client-specific is in this file: the client is found by
// this assistant's id in command.pipeline_watchers, and its jobs come from command.pipeline_jobs.
//
// Checks, per run:
//   1. Registered jobs (pipeline_jobs, is_active): "Job not running" when the newest of
//      (latest workflow execution | latest scheduled-task run chat | the job's own freshness record)
//      is older than stale_after_hours; "Job failed" when the latest finished execution failed, or a
//      wrench step returned success:false (check_outputs). Rows with the same display_name are one job.
//   2. Unregistered jobs: any active scheduled workflow or active scheduled task in this assistant
//      that has no pipeline_jobs row raises an orange "Unregistered job" alert. This is what keeps the
//      registry complete for every future client: adding a job without a row is visible in Slack.
//   3. AI battery stall rules (a)-(d) from pipeline_watchers.battery_check (same rules as Fender's
//      fender_ai_battery_stall_alert a7e26aad, parameterised by table, start days and hour). One change:
//      rule (a) skips a run closed as failed, so closing an abandoned run resolves its alert.
//   4. Hub only (is_hub): every other active watcher's own watchdog has a run chat in the last 3 h
//      (list_chats with that assistant's id; works across assistants for the owner, see report).
//      Not the hub and no active hub row: one orange "No hub check" alert, so it is visible that nothing
//      alerts if this watchdog itself stops. It resolves when a hub row exists.
//   Degrading visibly: a workflow list that comes back with no scheduled workflows while workflows are
//   registered is a "Watchdog check failed", not 12 "missing" alerts (a cross-workspace read returns []).
// Alerts: first line "<dot> [<Client>] <kind>: <job>". Once per problem, then one Resolved.
// Open problems in this assistant's storage watchdog/pipeline_watchdog_state.json. SELECT-only SQL.
// dryRun returns the messages without sending or saving. Does not watch itself.

async function run(inputs) {
  inputs = inputs || {};
  const DRY = inputs.dryRun === true;
  const SB = '114f7b2c-b33b-4eb4-b361-9b15112fc711';
  const STATE_FILE = 'watchdog/pipeline_watchdog_state.json';
  const SELF = 'client_pipeline_watchdog';
  const now = Date.now();
  const HOUR = 3600e3;

  // ---------- helpers (same as ba72bbdd) ----------
  const text = r => r == null ? '' : typeof r === 'string' ? r : typeof r.result === 'string' ? r.result
    : Array.isArray(r.content) ? r.content.map(c => (c && c.text) || '').join('\n') : typeof r.text === 'string' ? r.text : JSON.stringify(r);
  const jsonOf = r => {
    if (r && typeof r === 'object' && r.content === undefined && r.result === undefined && r.text === undefined) return r;
    const t = text(r);
    try { return JSON.parse(t); } catch (_) { const i = t.search(/[\[{]/); return JSON.parse(t.slice(i)); }
  };
  const tb = async (action, params) => jsonOf(await callTool('workspace', 'toolbelt', { action, params: JSON.stringify(params || {}) }));
  async function sql(q) {
    const t = text(await callTool(SB, 'execute_sql', { query: q }));
    const m = t.match(/<untrusted-data-[a-f0-9-]+>\s*(\[[\s\S]*?\])\s*<\/untrusted-data-/);
    if (m) return JSON.parse(m[1]);
    throw new Error('Supabase: ' + t.slice(0, 300));
  }
  const lit = s => "'" + String(s).replace(/'/g, "''") + "'";
  // Registry values are used as identifiers: allow only schema.table / column names.
  const ident = s => { if (!/^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*)?$/.test(String(s))) throw new Error('bad identifier in registry: ' + s); return s; };
  function et(ms) {
    try {
      const p = {}; for (const x of new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms))) p[x.type] = x.value;
      return `${p.day} ${p.month}, ${p.hour}:${p.minute} ET`;
    } catch (_) { return new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'; }
  }
  function dur(ms) { const m = Math.max(0, Math.round(ms / 60000)); return m >= 2880 ? `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h` : `${Math.floor(m / 60)}h ${m % 60}m`; }
  const short = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 240);
  const id8 = s => String(s || '').slice(0, 8);
  const DOT = { red: '🔴', orange: '🟠' };
  const FAILED = ['failed', 'error', 'timeout', 'timed_out', 'cancelled', 'canceled'];

  const problems = {}, checkErrors = [], summary = [];
  let client = '?';
  const add = (key, sev, kind, subject, lines) => {
    problems[key] = { title: `[${client}] ${kind}: ${subject}`, body: [`${DOT[sev]} [${client}] ${kind}: ${subject}`, ...lines.filter(Boolean)].join('\n') };
  };

  // ---------- who am I: this assistant's registry row ----------
  // Fixed inputs in each client's workflow step: assistantId (this assistant) and selfWrenchId (this wrench).
  const assistantId = inputs.assistantId || null;
  if (!assistantId) throw new Error('assistantId input is required (this assistant\'s Toolbelt id)');
  const watchers = await sql(`SELECT w.*, o.name AS org_name FROM command.pipeline_watchers w
      JOIN command.client_organizations c USING (client_key) JOIN command.organizations o ON o.id = c.organization_id
      WHERE w.is_active`);
  const W = watchers.find(w => w.assistant_id === assistantId);
  if (!W) throw new Error('No active command.pipeline_watchers row for assistant ' + assistantId + '. Onboarding step 3 not done.');
  client = W.org_name || W.client_key;
  const CHANNEL = inputs.channel || W.slack_channel;
  const jobs = await sql(`SELECT * FROM command.pipeline_jobs WHERE client_key = ${lit(W.client_key)} AND is_active`);

  // ---------- state ----------
  let state = { open: {}, lastSeen: {} };
  try {
    const t = text(await callTool('workspace', 'read_storage_file', { fileName: STATE_FILE, raw: true, force: true }));
    const s = JSON.parse(t.slice(t.indexOf('{'))); if (s && s.open) state = Object.assign({ lastSeen: {} }, s);
  } catch (_) { /* first run */ }

  // ---------- 0. what is scheduled in this assistant ----------
  let workflows = [], tasks = [];
  try {
    const wl = jsonOf(await callTool('workspace', 'manage_workflows', { action: 'list' }));
    workflows = (Array.isArray(wl) ? wl : []).filter(w => w.isActive && ((w.definition || {}).triggers || []).some(t => t.type === 'scheduled'));
  } catch (e) { checkErrors.push('workflow list: ' + String(e.message || e).slice(0, 300)); }
  try {
    const lt = await tb('list_scheduled_tasks', { isActive: true, limit: 100 });
    tasks = (lt.tasks || []).filter(t => t.isActive && t.assistantId === assistantId);
  } catch (e) { checkErrors.push('scheduled tasks: ' + String(e.message || e).slice(0, 300)); }
  const selfIds = [SELF, String(inputs.selfWrenchId || SELF)];
  const isSelf = x => String(x.name || '').includes(SELF) || selfIds.includes(String(x.wrenchId || ''))
    || ((x.definition || {}).steps || []).some(s => selfIds.includes(String(s.wrenchId || '')));
  // A cross-workspace or failed read returns [] instead of an error. Say so once instead of
  // reporting every registered workflow as missing.
  let workflowListOk = true;
  if (!workflows.length && jobs.some(j => j.source_kind === 'workflow')) {
    workflowListOk = false;
    checkErrors.push('workflow list: returned no active scheduled workflows, but ' + jobs.filter(j => j.source_kind === 'workflow').length + ' are registered. Is this wrench running in the assistant named in pipeline_watchers?');
  }

  // ---------- 2. unregistered jobs ----------
  const registered = new Set(jobs.map(j => j.toolbelt_id));
  for (const w of workflows) if (!registered.has(w.id) && !isSelf(w) && !/^zz_/.test(w.name))
    add('unreg:' + w.id, 'orange', 'Unregistered job', w.name, [
      `Workflow ${id8(w.id)} is scheduled in this assistant but has no row in command.pipeline_jobs, so it is not watched.`,
      'To fix: add a pipeline_jobs row (client onboarding checklist, step 4).']);
  for (const t of tasks) if (!registered.has(t.id) && !isSelf(t))
    add('unreg:' + t.id, 'orange', 'Unregistered job', t.name || short(t.descriptionPreview).slice(0, 60), [
      `Scheduled task ${id8(t.id)} has no row in command.pipeline_jobs, so it is not watched.`,
      'To fix: add a pipeline_jobs row, or move the job to a workflow (protocol rule 2).']);
  for (const j of jobs) {
    if (j.source_kind === 'workflow' && !workflowListOk) continue;
    const live = j.source_kind === 'workflow' ? workflows.some(w => w.id === j.toolbelt_id) : tasks.some(t => t.id === j.toolbelt_id);
    if (!live) add('gone:' + j.job_key, 'orange', 'Registered job missing or paused', j.display_name, [
      `${j.source_kind} ${id8(j.toolbelt_id)} is in command.pipeline_jobs but is not active and scheduled in this assistant.`,
      'If it was retired on purpose, set is_active = false on its row.']);
  }

  // ---------- freshness records the jobs write themselves ----------
  const fresh = {};
  await Promise.all(jobs.filter(j => j.freshness).map(async j => {
    const f = typeof j.freshness === 'string' ? JSON.parse(j.freshness) : j.freshness;
    try {
      if (f.kind === 'job_state') {
        const r = await sql(`SELECT last_run_at, extra FROM ${ident(f.table)} WHERE job_key = ${lit(f.key)}`);
        if (r[0]) fresh[j.job_key] = { at: Date.parse(r[0].last_run_at), source: `job_state ${f.key}`, extra: r[0].extra, abortFlag: f.abort_flag };
      } else if (f.kind === 'max_column') {
        if (f.where && !/^[a-z_]+ = '[a-z_]+'$/.test(f.where)) throw new Error('unsupported where: ' + f.where);
        const r = await sql(`SELECT max(${ident(f.column)}) AS at FROM ${ident(f.table)}${f.where ? ' WHERE ' + f.where : ''}`);
        if (r[0] && r[0].at) fresh[j.job_key] = { at: Date.parse(r[0].at), source: `newest ${f.column} in ${f.table}` };
      } else if (f.kind === 'storage_file') {
        const m = jsonOf(await callTool('workspace', 'get_storage_file_metadata', { fileName: f.file }));
        const at = Date.parse(m.updatedAt || (m.metadata && m.metadata.uploadedAt));
        if (Number.isFinite(at)) fresh[j.job_key] = { at, source: `last write of ${f.file}` };
      }
    } catch (e) { checkErrors.push(`freshness ${j.job_key}: ` + String(e.message || e).slice(0, 200)); }
  }));

  // ---------- 1. registered jobs, grouped by display_name ----------
  const groups = new Map();
  for (const j of jobs) { if (!groups.has(j.display_name)) groups.set(j.display_name, []); groups.get(j.display_name).push(j); }
  let recentChats = null; // lazily loaded, for scheduled tasks only
  for (const [name, gj] of groups) {
    try {
      const j0 = gj[0];
      const cands = [];
      let failMsg = null, failAt = null;
      for (const j of gj) {
        if (fresh[j.job_key] && Number.isFinite(fresh[j.job_key].at)) cands.push(fresh[j.job_key]);
        if (j.source_kind === 'workflow') {
          const ex = jsonOf(await callTool('workspace', 'manage_workflows', { action: 'list_executions', workflowId: j.toolbelt_id, limit: 5 }));
          const list = (Array.isArray(ex) ? ex : (ex.executions || [])).filter(x => x.status !== 'running' && x.status !== 'pending');
          const last = list[0];
          if (last) {
            cands.push({ at: Date.parse(last.startedAt), source: 'Toolbelt workflow history' });
            const re = j.ignore_error_regex ? new RegExp(j.ignore_error_regex) : null;
            const badStep = (last.steps || []).find(s => FAILED.includes(String(s.status).toLowerCase()) && !(re && re.test(s.errorMessage || '')));
            if (badStep || (FAILED.includes(String(last.status).toLowerCase()) && !(re && (last.steps || []).every(s => re.test(s.errorMessage || ''))))) {
              failMsg = `Error: "${short((badStep && badStep.errorMessage) || 'workflow execution ' + last.status)}"`; failAt = Date.parse(last.startedAt);
            } else if (j.check_outputs) {
              const d = jsonOf(await callTool('workspace', 'manage_workflows', { action: 'get_status', executionId: last.id }));
              for (const s of (d.steps || [])) {
                const o = s.outputs || {}; const inner = o.outputs && typeof o.outputs === 'object' ? o.outputs : null;
                if (o.success === false || (inner && inner.success === false)) {
                  const why = o.error || (inner && (inner.error || inner.message || inner.reason || inner.stopReason));
                  failMsg = `Error: "${short(`${s.name || s.stepId} returned success: false${why ? ': ' + why : ''}`)}"`; failAt = Date.parse(last.startedAt); break;
                }
              }
            }
          }
        } else {
          // Scheduled task: newest run chat ("Scheduled: <name prefix> - <time>") from the newest 100 event chats,
          // remembered in state.lastSeen because list_chats only reaches back ~11 h (ba72bbdd v12 lesson).
          if (!recentChats) {
            const lc = await tb('list_chats', { assistantId, type: 'events', limit: 100 });
            recentChats = (lc.chats || []).filter(c => String(c.title || '').startsWith('Scheduled: '));
          }
          const t = tasks.find(x => x.id === j.toolbelt_id);
          const prefix = t && t.name ? 'Scheduled: ' + String(t.name).slice(0, 45) : null;
          const hit = prefix && recentChats.find(c => String(c.title).startsWith(prefix));
          if (hit) { const at = Date.parse(hit.createdAt); const s = state.lastSeen[j.job_key]; if (!s || s.at < at) state.lastSeen[j.job_key] = { at, chatId: hit.id }; }
          if (state.lastSeen[j.job_key]) cands.push({ at: state.lastSeen[j.job_key].at, source: 'Toolbelt run history' });
          // Wrench failures inside prompt-task chats: keep ba72bbdd's get_chat parsing for Fender (not repeated here).
        }
        // Findability-style abort flag written to job_state
        const fr = fresh[j.job_key];
        if (fr && fr.abortFlag) {
          const x = typeof fr.extra === 'string' ? JSON.parse(fr.extra) : fr.extra;
          if (x && x.aborted === true && fr.at > now - 2 * HOUR) { failMsg = `Result: aborted, wrote nothing (${x.errored} of ${x.checked} blocked or timed out)`; failAt = fr.at; }
        }
      }
      cands.sort((a, b) => b.at - a.at);
      const last = cands[0];
      const threshold = Math.max(...gj.map(j => Number(j.stale_after_hours))) * HOUR;
      const sev = gj.some(j => j.severity === 'red') ? 'red' : 'orange';
      const ref = gj.map(j => `${j.source_kind} ${id8(j.toolbelt_id)}`).join(', ');
      if (!last || now - last.at > threshold)
        add('stale:' + name, sev, 'Job not running', name, [
          `Last run: ${last ? `${et(last.at)} (${dur(now - last.at)} ago, from ${last.source})` : 'none found'}`,
          `Alert after: ${dur(threshold)} with no run`, `What this affects: ${j0.affects}`, ref]);
      if (failMsg)
        add('fail:' + name, sev, 'Job failed', name, [`Run: ${et(failAt)}`, failMsg, `What this affects: ${j0.affects}`, ref]);
      summary.push({ name, lastRun: last ? et(last.at) : null, source: last && last.source, staleAfterH: threshold / HOUR, failed: !!failMsg });
    } catch (e) { checkErrors.push(`${name}: ` + String(e.message || e).slice(0, 300)); }
  }

  // ---------- 3. AI battery stall rules ----------
  const B = W.battery_check ? (typeof W.battery_check === 'string' ? JSON.parse(W.battery_check) : W.battery_check) : null;
  if (B) {
    try {
      const RT = ident(B.runs_table), AT = ident(B.answers_table);
      const dows = (B.start_dows || []).map(Number).filter(n => n >= 0 && n <= 6);
      const h0 = Number(B.start_hour_utc) + 2, win = Number(B.publish_window_h || 72), quiet = Number(B.quiet_h || 3);
      const rows = await sql(`WITH runs AS (
          SELECT r.id, r.run_kind, r.run_state, r.started_at, r.is_published AS published,
                 r.completed_at IS NOT NULL OR r.run_state = 'failed' AS finished, r.run_state = 'failed' AS failed,
                 coalesce(r.expected_calls,0) AS expected_calls, s.answered, s.errors, s.last_write,
                 extract(epoch FROM now() - r.started_at)/3600.0 AS age_h,
                 extract(epoch FROM now() - coalesce(s.last_write, r.started_at))/3600.0 AS quiet_h
          FROM ${RT} r LEFT JOIN LATERAL (SELECT count(*) FILTER (WHERE x.call_status='answered')::int answered,
                 count(*) FILTER (WHERE x.call_status='error')::int errors,
                 max(greatest(x.created_at, coalesce(x.updated_at, x.created_at))) last_write
               FROM ${AT} x WHERE x.audit_run_id = r.id) s ON true
          WHERE r.run_kind IN ('ai_simulation','ai_subchat') AND r.started_at > now() - interval '14 days'),
        battery AS (SELECT * FROM runs WHERE run_kind = 'ai_simulation'),
        days AS (SELECT d::date d FROM generate_series((now() AT TIME ZONE 'UTC')::date - 3, (now() AT TIME ZONE 'UTC')::date, interval '1 day') d
                 WHERE extract(dow FROM d) IN (${dows.join(',') || -1})
                   AND (d::date < (now() AT TIME ZONE 'UTC')::date OR extract(hour FROM now() AT TIME ZONE 'UTC') >= ${h0}))
        SELECT 'a' rule, id::text run_id, started_at, run_state, answered, errors, expected_calls, last_write, NULL::text run_day, NULL::text sub_state FROM battery WHERE NOT published AND NOT failed AND age_h > ${win}
        UNION ALL SELECT 'b', id::text, started_at, run_state, answered, errors, expected_calls, last_write, NULL, NULL FROM battery WHERE NOT finished AND NOT published AND age_h >= 1 AND age_h <= ${win} AND quiet_h >= ${quiet}
        UNION ALL SELECT 'c', NULL, NULL, NULL, NULL, NULL, NULL, NULL, dy.d::text, NULL FROM days dy WHERE NOT EXISTS (SELECT 1 FROM battery b WHERE (b.started_at AT TIME ZONE 'UTC')::date = dy.d)
        ${B.subchat ? `UNION ALL SELECT 'd', b.id::text, b.started_at, b.run_state, NULL, NULL, NULL, NULL, NULL,
             CASE WHEN sc.id IS NULL THEN 'missing' WHEN sc.failed THEN 'failed' ELSE 'unfinished' END
           FROM battery b LEFT JOIN LATERAL (SELECT * FROM runs s WHERE s.run_kind='ai_subchat' AND s.started_at BETWEEN b.started_at - interval '6 hours' AND b.started_at + interval '6 hours' ORDER BY s.started_at LIMIT 1) sc ON true
           WHERE b.age_h BETWEEN 2 AND ${win} AND (sc.id IS NULL OR sc.failed OR (NOT sc.finished AND sc.age_h > 20))` : ''}`);
      const AFF = 'What this affects: the dashboard keeps showing the last published AI Search run until a new run publishes.';
      const calls = r => `Calls: ${r.answered} answered, ${r.errors} errors, of ${r.expected_calls} expected`;
      for (const r of rows) {
        const st = r.started_at ? Date.parse(r.started_at) : null;
        if (r.rule === 'a') add('a:' + r.run_id, 'red', 'AI battery stall', `run ${id8(r.run_id)} not published within ${win}h`, [`Started ${et(st)} (${dur(now - st)} ago), state ${r.run_state}`, calls(r), AFF, B.ref]);
        if (r.rule === 'b') add('b:' + r.run_id, 'red', 'AI battery stall', `run ${id8(r.run_id)} saved no answers for ${quiet}h+`, [`Started ${et(st)}, last answer ${r.last_write ? et(Date.parse(r.last_write)) : 'none'}`, calls(r), AFF, B.ref]);
        if (r.rule === 'c') add('c:' + r.run_day, 'red', 'AI battery stall', `no run started on ${r.run_day}`, [`Runs start at ${String(B.start_hour_utc).padStart(2, '0')}:00 UTC on start days. None started that UTC day.`, AFF, B.ref]);
        if (r.rule === 'd') add('d:' + r.run_id, 'orange', 'AI sub-chat lane', `${r.sub_state} for battery run ${id8(r.run_id)}`, ['The sub-chat comparison run does not publish to the dashboard.', B.ref]);
      }
      summary.push({ name: 'AI battery stall rules', open: rows.length });
    } catch (e) { checkErrors.push('battery rules: ' + String(e.message || e).slice(0, 300)); }
  }

  // ---------- 4. hub: are the other watchdogs running? ----------
  if (W.is_hub) {
    for (const o of watchers.filter(w => w.assistant_id !== assistantId)) {
      try {
        if (!o.watchdog_workflow_id) { add('dog:' + o.client_key, 'orange', 'Watchdog not set up', o.org_name, ['pipeline_watchers.watchdog_workflow_id is empty, so this client\'s pipeline is not watched.']); continue; }
        const lc = await tb('list_chats', { assistantId: o.assistant_id, type: 'events', limit: 100 });
        const wfName = inputs.watchdogWorkflowName || 'Pipeline watchdog';
        const hit = (lc.chats || []).find(c => String(c.title || '').startsWith('Workflow: ' + wfName));
        const at = hit ? Date.parse(hit.createdAt) : null;
        if (!at || now - at > 3 * HOUR) add('dog:' + o.client_key, 'orange', 'Watchdog not running', o.org_name, [
          `Last watchdog run: ${at ? et(at) : 'none in the newest 100 run chats'}`, 'What this affects: this client\'s pipeline problems are not being reported.']);
      } catch (e) { checkErrors.push(`watchdog of ${o.client_key}: ` + String(e.message || e).slice(0, 200)); }
    }
  }

  let hubCheck = W.is_hub ? 'this watchdog is the hub' : null;
  if (!W.is_hub) {
    const hub = watchers.find(w => w.is_hub);
    hubCheck = hub ? `checked by the ${hub.org_name || hub.client_key} hub watchdog` : 'none';
    if (!hub) add('nohub', 'orange', 'No hub check', 'this watchdog', [
      'No active hub row in command.pipeline_watchers, so nothing alerts if this watchdog itself stops running.',
      'Clears when the Fender watchdog becomes the hub (protocol rule 4).']);
  }

  for (const ce of checkErrors) {
    const part = ce.split(':')[0];
    add('watchdog:' + part, 'orange', 'Watchdog check failed', part, [`Error: "${short(ce.split(':').slice(1).join(':'))}"`, 'What this affects: this part of the pipeline is not being watched until the check works again.', `Wrench: ${SELF}`]);
  }

  // ---------- Slack (once per problem, then Resolved) ----------
  const toSend = [];
  for (const [k, p] of Object.entries(problems)) if (!state.open[k] || state.open[k].slackPending) toSend.push({ k, kind: 'new', msg: p.body, title: p.title });
  for (const [k, o] of Object.entries(state.open)) if (!problems[k]) toSend.push({ k, kind: 'resolved', title: o.title, msg: `✅ Resolved: ${o.title}\nCleared as of ${et(now)}. Was open ${dur(now - (o.since || now))}.` });
  const sent = [], sendErrors = [];
  if (!DRY) {
    for (const s of toSend) {
      if (s.kind === 'new' && !state.open[s.k]) state.open[s.k] = { title: s.title, since: now, slackPending: true };
      try {
        const t = text(await callTool('workspace', 'send_external_message', { provider: 'slack', channel: CHANNEL, message: s.msg }));
        if (/error|not found|failed/i.test(t) && !/sent/i.test(t)) throw new Error(t.slice(0, 200));
        if (s.kind === 'resolved') delete state.open[s.k]; else state.open[s.k].slackPending = false;
        sent.push(s.k);
      } catch (e) { sendErrors.push(s.k + ': ' + String(e.message || e).slice(0, 200)); }
    }
    state.updatedAt = new Date(now).toISOString();
    await callTool('workspace', 'write_text_file', { fileName: STATE_FILE, content: JSON.stringify(state, null, 1), allowOverwrite: true, waitForUpload: true });
  }
  return { success: sendErrors.length === 0, dryRun: DRY, client: W.client_key, openProblems: Object.keys(problems),
    newOrResolved: toSend.map(s => ({ key: s.k, kind: s.kind })), messages: DRY ? toSend.map(s => s.msg) : undefined,
    sent, sendErrors, checkErrors, hubCheck, summary };
}
