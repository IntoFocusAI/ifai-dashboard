#!/usr/bin/env node
// A-12 expert check: turn the check sheet's pasted results into (1) the SQL that saves them as reviews
// (public.ai_answer_reviews_import, migration 20261207214400) and (2) gold entries in
// scripts/fixtures/a12-gold.json, the expert-checked part of the reader's regression set.
//
//   node scripts/a12-review-gold.mjs <pasted-results.json>           check only; prints the SQL
//   node scripts/a12-review-gold.mjs <pasted-results.json> --write   also adds the gold entries
//
// The database function is the final check (it also refuses unknown answers and changed answer text);
// this script checks the same shape first so a bad paste is caught before anything runs. Gold entries keep
// call ids and calls only: no answer text and no notes (the notes stay in command.ai_answer_reviews).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const GOLD_PATH = fileURLToPath(new URL('./fixtures/a12-gold.json', import.meta.url));
const VERDICTS = new Set(['right', 'wrong', 'unsure']);
const SOURCES = new Set(['api_run', 'history_run']);

/** Parse and check a pasted block. Returns { payload, errors }. */
export function checkPaste(text) {
  const errors = [];
  let p;
  try {
    // Tolerate a paste wrapped in a code fence or with text around the JSON.
    const s = String(text);
    const a = s.indexOf('{'), b = s.lastIndexOf('}');
    p = JSON.parse(a >= 0 && b > a ? s.slice(a, b + 1) : s);
  } catch (e) {
    return { payload: null, errors: ['Not valid JSON: ' + e.message] };
  }
  if (!p || p.sheet !== 'a12-answer-review') return { payload: null, errors: ['This is not an A-12 check sheet result (expected "sheet": "a12-answer-review").'] };
  if (!p.sheet_id || String(p.sheet_id).length > 80) errors.push('sheet_id is missing or longer than 80 characters');
  if (!p.reviewer || !String(p.reviewer).trim() || String(p.reviewer).length > 80) errors.push('reviewer is missing or longer than 80 characters');
  if (p.reviewed_at && isNaN(Date.parse(p.reviewed_at))) errors.push('reviewed_at is not a date and time');
  if (!Array.isArray(p.results) || !p.results.length) return { payload: null, errors: errors.concat('results is missing or empty') };
  if (p.results.length > 200) errors.push(`results has ${p.results.length} entries; at most 200 per import`);
  const seen = new Set();
  p.results.forEach((r, i) => {
    const n = `result ${i + 1}` + (r && r.call ? ` (${r.call})` : '');
    const parts = String((r && r.call) || '').split('/');
    if (parts.length !== 3 || !parts[0] || !SOURCES.has(parts[1]) || !parts[2]) { errors.push(`${n}: call must be client_key/call_source/call_id`); return; }
    if (seen.has(r.call)) { errors.push(`${n}: appears twice`); return; }
    seen.add(r.call);
    if (!VERDICTS.has(r.verdict)) { errors.push(`${n}: verdict must be right, wrong or unsure`); return; }
    const sh = r.shown;
    if (!sh || !sh.h || !['brand', 'no_clear_pick'].includes(sh.pick) || (sh.pick === 'brand') !== !!(sh.brand && String(sh.brand).trim())) {
      errors.push(`${n}: the sheet's copy of the reading is missing or not valid`); return;
    }
    const corr = r.correct === undefined || r.correct === null ? '' : String(r.correct).trim();
    if (r.verdict !== 'wrong' && corr) errors.push(`${n}: "${r.verdict}" takes no correction`);
    if (r.verdict === 'wrong') {
      if (!corr) errors.push(`${n}: "wrong" needs the correct brand or "no clear pick"`);
      else {
        const e = expectedOf(r);
        if (e.pick === sh.pick && (e.brand || '').toLowerCase() === String(sh.brand || '').trim().toLowerCase()) errors.push(`${n}: "wrong" but the correction is the reader's own call`);
        if (corr.length > 80) errors.push(`${n}: the correct brand is longer than 80 characters`);
      }
    }
    if (r.note && String(r.note).length > 1000) errors.push(`${n}: note is longer than 1,000 characters`);
  });
  return { payload: p, errors };
}

/** The correct call a result stands for; null for unsure. Same rule as the database importer. */
export function expectedOf(r) {
  if (r.verdict === 'unsure') return null;
  if (r.verdict === 'right') return { pick: r.shown.pick, brand: r.shown.pick === 'brand' ? String(r.shown.brand).trim() : null };
  const c = String(r.correct || '').trim();
  return /^no[\s_]+clear[\s_]+pick$/i.test(c) ? { pick: 'no_clear_pick', brand: null } : { pick: 'brand', brand: c };
}

/** Gold entries for right and wrong results (unsure ones are not gold). */
export function goldEntries(p) {
  return p.results.filter(r => r.verdict !== 'unsure').map(r => {
    const [client_key, call_source, call_id] = r.call.split('/');
    return {
      call_id, client_key, call_source, engine: r.engine || null, question_type: r.qt || null,
      expected: expectedOf(r),
      reader: { pick: r.shown.pick, brand: r.shown.pick === 'brand' ? r.shown.brand : null, rules_version: r.shown.rv || null },
      verdict: r.verdict, from: r.kind === 'flip' ? 'could change a win' : 'weekly sample',
      source: 'expert', reviewer: String(p.reviewer).trim(), sheet_id: p.sheet_id, reviewed_at: p.reviewed_at || null
    };
  });
}

/** Add entries to a gold file object; the same sheet and answer is added once. Returns how many were added. */
export function mergeGold(gold, entries) {
  const have = new Set(gold.answers.map(a => `${a.sheet_id}|${a.client_key}/${a.call_source}/${a.call_id}`));
  let added = 0;
  for (const e of entries) {
    const k = `${e.sheet_id}|${e.client_key}/${e.call_source}/${e.call_id}`;
    if (have.has(k)) continue;
    have.add(k); gold.answers.push(e); added++;
  }
  return added;
}

/** The SQL statement that saves the results, dollar-quoted with a tag the text does not contain. */
export function importSql(p) {
  const json = JSON.stringify(p);
  let tag = 'a12';
  while (json.includes(`$${tag}$`)) tag += 'x';
  return `select * from public.ai_answer_reviews_import($${tag}$${json}$${tag}$::jsonb);`;
}

export function emptyGold() {
  return {
    about: 'A-12 gold set: answers an IntoFocus expert checked on the weekly check sheet (docs/answer-brand-reader.md, "Expert check"). expected is the correct call: the reader\'s own when the verdict was right, the expert\'s correction when wrong. Call ids and calls only; no answer text, no notes. Added by scripts/a12-review-gold.mjs. Regression dry runs score the reader against these as well as a12-regression.json.',
    answers: []
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) { console.error('Usage: node scripts/a12-review-gold.mjs <pasted-results.json> [--write]'); process.exit(2); }
  const { payload, errors } = checkPaste(readFileSync(file, 'utf8'));
  if (errors.length) { console.error('Not saved. Fix these and paste again:\n- ' + errors.join('\n- ')); process.exit(1); }
  const counts = payload.results.reduce((a, r) => (a[r.verdict] = (a[r.verdict] || 0) + 1, a), {});
  console.error(`OK: ${payload.results.length} results from ${payload.reviewer} (right ${counts.right || 0}, wrong ${counts.wrong || 0}, unsure ${counts.unsure || 0}).`);
  if (process.argv.includes('--write')) {
    const gold = existsSync(GOLD_PATH) ? JSON.parse(readFileSync(GOLD_PATH, 'utf8')) : emptyGold();
    const added = mergeGold(gold, goldEntries(payload));
    writeFileSync(GOLD_PATH, JSON.stringify(gold, null, 1) + '\n');
    console.error(`Gold set: ${added} added, ${gold.answers.length} in all (${path.relative(process.cwd(), GOLD_PATH)}).`);
  }
  console.error('Run this SQL on production (Toolbelt execute_sql, Fender workspace) to save the reviews:');
  console.log(importSql(payload));
}
