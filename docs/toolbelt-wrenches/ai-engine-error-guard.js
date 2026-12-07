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
