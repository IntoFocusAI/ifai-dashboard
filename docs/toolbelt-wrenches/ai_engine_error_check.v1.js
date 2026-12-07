// ai_engine_error_check (FDD A-13), Fender workspace. Live copy: keep this file equal to the active version.
// Daily: finds stored AI answers that are engine error text, for every client listed in
// command.ai_engine_error_sources (no client names here), marks them in command.ai_engine_error_marks
// so every dashboard count leaves them out, removes marks whose row now holds a real answer, and
// alerts #data-alerts only when something slipped through. Silent when clean.
// Inputs: dryRun (true = read only, no marks, no Slack), days (look-back, default 3), channel.
async function run(inputs) {
  const SB = '114f7b2c-b33b-4eb4-b361-9b15112fc711';
  const CHANNEL = inputs.channel || 'C0CGQ6EBL5V';
  const DRY = inputs.dryRun === true;
  const DAYS = Math.max(1, Math.min(90, Number(inputs.days || 3)));
  const REF = 'Check: ai_engine_error_check (FDD A-13). Patterns: command.ai_engine_error_patterns';

  const text = r => {
    if (r == null) return '';
    if (typeof r === 'string') return r;
    if (typeof r.result === 'string') return r.result;
    if (Array.isArray(r.content)) return r.content.map(c => (c && c.text) || '').join('\n');
    if (typeof r.text === 'string') return r.text;
    return JSON.stringify(r);
  };
  async function sql(q) {
    const t = text(await callTool(SB, 'execute_sql', { query: q }));
    const m = t.match(/<untrusted-data-[a-f0-9-]+>\s*(\[[\s\S]*?\])\s*<\/untrusted-data-/);
    if (m) return JSON.parse(m[1]);
    throw new Error('Supabase: ' + t.slice(0, 300));
  }

  const since = `now() - interval '${DAYS} days'`;
  const mark = DRY ? 'false' : 'true';
  // Grouped so a bad day stays one short message. already_marked is read before this run marks.
  const found = await sql(`SELECT client_key, engine, (stored_at AT TIME ZONE 'UTC')::date::text AS day, pattern_key, count(*)::int AS n, (array_agg(audit_run_id::text ORDER BY stored_at))[1] AS run_id FROM command.ai_engine_error_scan(${since}, ${mark}, 'ai_engine_error_check') WHERE NOT already_marked GROUP BY 1, 2, 3, 4 ORDER BY 1, 3, 2, 4`);
  const stale = await sql(`SELECT client_key, reason, count(*)::int AS n FROM command.ai_engine_error_prune(${DRY ? 'false' : 'true'}) GROUP BY 1, 2 ORDER BY 1, 2`);
  const total = found.reduce((a, r) => a + r.n, 0);

  let sent = false, sendError = null, message = null;
  if (total > 0) {
    const lines = found.map(r => `• ${r.client_key} · ${r.engine} · ${r.day}: ${r.n} × ${r.pattern_key} (run ${String(r.run_id || '').slice(0, 8)})`);
    message = [
      `🟠 AI engine errors stored as answers: ${total} in the last ${DAYS} days`,
      ...lines.slice(0, 25),
      lines.length > 25 ? `…and ${lines.length - 25} more groups` : null,
      DRY ? 'Dry run: nothing marked.' : 'Marked as error calls, so the dashboard already leaves them out. A collector guard is missing or a new error text appeared: check the collector for that engine, and add a pattern if the text is new.',
      REF,
    ].filter(Boolean).join('\n');
    if (!DRY) {
      try {
        const t = text(await callTool('workspace', 'send_external_message', { provider: 'slack', channel: CHANNEL, message }));
        if (/error|not found|failed/i.test(t) && !/sent/i.test(t)) throw new Error(t.slice(0, 200));
        sent = true;
      } catch (e) { sendError = String(e.message || e).slice(0, 300); }
    }
  }

  return {
    success: sendError == null,
    dryRun: DRY,
    days: DAYS,
    summary: total ? `${total} engine error answer(s) found and ${DRY ? 'not marked (dry run)' : 'marked'}` : 'Engine error check OK: no new error answers.',
    found,
    staleMarks: stale,
    message: DRY ? message : undefined,
    sent,
    sendError
  };
}
