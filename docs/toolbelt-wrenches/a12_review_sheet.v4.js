async function run(inputs) {
  // A-12 / A-14 expert check sheet (IntoFocus dashboard). Spec: ifai-dashboard docs/answer-brand-reader.md,
  // "Expert check" and "Group decisions". Each Monday:
  //  - Groups (v4, Brian Magazu 8 Dec 2026): the still-unsure Unbranded Discovery answers that could change a
  //    client's win, sorted into named groups (public.ai_answer_group_set, migration 20261208211332). One row
  //    per group: what the doubt is, how many answers share it (by client: wins, rival picks, no clear pick),
  //    a representative answer in full and three more examples. One decision settles the whole group, now and
  //    later: "reader's call stands", "no clear pick", or "needs a new reader rule" (a proposal only).
  //  - One by one: could-change-a-win answers in groups too small for a group row, newest first.
  //    Groups plus one-by-one rows are capped at flipCap (default 30, a workflow input).
  //  - Random sample: a repeatable random sample of the week's Unbranded Discovery readings
  //    (public.ai_answer_review_set with no flip list, migration 20261207214400).
  // Builds one self-contained HTML page (no outside scripts, styles or fonts) and "Copy my results" (a JSON
  // block: "results" for public.ai_answer_reviews_import, "groups" for public.ai_answer_group_decisions_import;
  // scripts/a12-review-gold.mjs prints both SQL lines). Saves it to this workspace's storage and returns the
  // signed link the save gives (about 7 days; linkExpires says when).
  // Reads only; writes nothing to the database. No client names in this code: clients come from
  // command.client_organizations and brand families from command.client_brand_family (the staff-entered
  // brand family that the win figures use). A `families` input ({"<client_key>": ["Brand", ...]}) replaces
  // them, for a test run only.
  const VERSION = 'v4';
  const SB = '114f7b2c-b33b-4eb4-b361-9b15112fc711'; // production Supabase (IntoFocus AI)
  if (inputs.families !== undefined && (!inputs.families || typeof inputs.families !== 'object' || Array.isArray(inputs.families))) {
    return { success: false, error: 'families must be {"<client_key>": ["Brand", ...]}; leave it out to use command.client_brand_family' };
  }
  const to = inputs.to ? new Date(inputs.to) : new Date();
  if (isNaN(to.getTime())) return { success: false, error: 'to is not a date' };
  const sample = Math.max(0, Math.min(60, Number(inputs.sample === undefined ? 20 : inputs.sample)));
  const flipCap = Math.max(0, Math.min(60, Number(inputs.flipCap === undefined ? 30 : inputs.flipCap)));
  const minGroup = Math.max(1, Math.min(100, Number(inputs.minGroup === undefined ? 5 : inputs.minGroup)));
  const days = Math.max(1, Math.min(31, Number(inputs.days || 7)));
  const types = Array.isArray(inputs.questionTypes) && inputs.questionTypes.length ? inputs.questionTypes.map(String) : ['unbranded_discovery'];
  const reviewer = String(inputs.reviewer || '').slice(0, 80);
  const linkDays = Math.max(1, Math.min(7, Number(inputs.linkDays || 7))); // fallback link only
  const dryRun = !!inputs.dryRun;

  async function sql(query) {
    const r = await callTool(SB, 'execute_sql', { query });
    const txt = typeof r === 'string' ? r : (r && typeof r.result === 'string' ? r.result : JSON.stringify(r));
    const m = txt.match(/<untrusted-data-([a-f0-9-]+)>\s*(\[[\s\S]*\])\s*<\/untrusted-data-\1>/);
    if (!m) throw new Error('Supabase error: ' + txt.slice(0, 400));
    return JSON.parse(m[2]);
  }
  const sq = s => `'${String(s).replace(/\u0000/g, '').replace(/'/g, "''")}'`;

  const isoWeek = d => {
    const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return t.getUTCFullYear() + '-W' + String(Math.ceil(((t - y0) / 86400000 + 1) / 7)).padStart(2, '0');
  };
  const week = isoWeek(to);
  const sheetId = week + '-' + to.toISOString().slice(0, 10);

  const clients = (await sql(`SELECT client_key FROM command.client_organizations ORDER BY client_key`)).map(r => r.client_key);
  let families = inputs.families;
  if (!families) {
    families = {};
    for (const r of await sql(`SELECT client_key, array_agg(brand ORDER BY brand) AS brands FROM command.client_brand_family GROUP BY client_key`)) {
      families[r.client_key] = Array.isArray(r.brands) ? r.brands : [];
    }
  }
  const noFamily = clients.filter(k => !Array.isArray(families[k]) || !families[k].length);
  const famSql = `${sq(JSON.stringify(families))}::jsonb`, toSql = `${sq(to.toISOString())}::timestamptz`;
  const typesSql = `ARRAY[${types.map(sq).join(',')}]::text[]`;
  // Groups and one-by-one answers (capped together at flipCap), then the random sample (no flip list there).
  const grows = await sql(`SELECT * FROM public.ai_answer_group_set(${famSql}, ${toSql}, ${flipCap}, ${minGroup}, ${typesSql}, NULL)`);
  const srows = sample > 0
    ? await sql(`SELECT * FROM public.ai_answer_review_set(${famSql}, ${toSql}, ${days}, ${sample}, 0, NULL, ${typesSql})`)
    : [];
  const rows = grows.map(r => Object.assign({}, r, { kind: r.kind === 'group' ? 'group' : 'flip', question: r.question_text }))
    .concat(srows.filter(r => r.kind === 'sample'));
  const parseJson = v => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch (_) { return null; } };

  // Same spelling rule as command.client_brand_family.brand_key: lower case, anything not a letter or digit is a space.
  const key = x => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const isWin = (k, pick, brand) => pick === 'brand' && (families[k] || []).map(key).includes(key(brand));
  const items = rows.map(r => {
    const brands = [];
    let named = [];
    try { named = typeof r.brands_named === 'string' ? JSON.parse(r.brands_named) : (r.brands_named || []); } catch (_) { named = []; }
    for (const b of named) if (b && b.brand && !brands.includes(b.brand)) brands.push(b.brand);
    let first = r.first_reading;
    if (typeof first === 'string') { try { first = JSON.parse(first); } catch (_) { first = null; } }
    return {
      kind: r.kind, call: `${r.client_key}/${r.call_source}/${r.call_id}`, client: r.client_key, engine: r.engine,
      called: r.called_at ? String(r.called_at).slice(0, 10) : '', qt: r.question_type, q: r.question || '',
      a: r.answer_text || '', pick: r.pick, brand: r.recommended_brand || null, rule: r.pick_rule,
      quote: r.pick_quote || '', certainty: r.certainty, why: r.certainty_reason || '', model: r.model,
      first: first && r.escalated ? { pick: first.pick || null, brand: first.recommended_brand || null, model: first.model || null } : null,
      rv: r.rules_version, h: r.answer_hash, win: isWin(r.client_key, r.pick, r.recommended_brand),
      family: Array.isArray(r.family_named) ? r.family_named : [], brands,
      group: r.kind === 'group' ? {
        key: r.group_key, gv: r.groups_version, label: r.label || r.group_key, ask: '', n: Number(r.n_unsure) || 0, nFlip: Number(r.n_flip) || 0, byClient: parseJson(r.by_client) || {},
        pickKind: r.match_pick || null, stands: r.text_stands || '', noPick: r.text_no_pick || '',
        examples: (parseJson(r.examples) || []).map(e => ({ call: e.call, client: e.client, engine: e.engine, pick: e.pick,
          brand: e.brand || null, rule: e.rule, why: e.why || '', prompt: e.prompt_key || '' }))
      } : null
    };
  });
  // The group's question (what Brian decides) comes in r.question of the group set; the shopper's question in
  // question_text. Put each where it belongs.
  grows.forEach((r, i) => { if (r.kind === 'group' && items[i] && items[i].group) items[i].group.ask = r.question || ''; });
  const flipTotal = grows.length ? Number(grows[0].flip_total) : 0;
  const groupsTotal = grows.length ? Number(grows[0].groups_total) : 0;
  const samplePool = srows.length ? Number(srows[0].sample_pool) : 0;
  const groupItems = items.filter(i => i.kind === 'group');
  const inGroups = groupItems.reduce((a, i) => a + i.group.nFlip, 0);
  const meta = {
    sheet: 'a12-answer-review', sheet_id: sheetId, week, built_at: new Date().toISOString(), reviewer, cap: flipCap,
    flip_total: flipTotal, groups_shown: groupItems.length, groups_total: groupsTotal, in_groups: inGroups,
    flip_shown: items.filter(i => i.kind === 'flip').length,
    sample_pool: samplePool, sample_shown: items.filter(i => i.kind === 'sample').length,
    question_types: types, no_family: noFamily, families
  };

  const html = buildPage(meta, items);
  const fileName = `a12-check-sheet-${sheetId}.html`;
  let link = null, linkExpires = null;
  if (!dryRun) {
    const w = await callTool('workspace', 'write_text_file', { fileName, content: html, contentType: 'text/html', allowOverwrite: true, waitForUpload: true });
    const wt = typeof w === 'string' ? w : (w && typeof w.result === 'string' ? w.result : JSON.stringify(w));
    if (!/written successfully|"success":\s*true/i.test(wt)) throw new Error('Saving the sheet failed: ' + wt.slice(0, 300));
    // The save returns a signed link that lasts 7 days; manage_shared_artifacts create_link caps at about an
    // hour (seen 7 Dec 2026), so it is only the fallback.
    link = ((wt.match(/URL:\s*(https:\/\/[^\s"\\]+)/) || [])[1] || (typeof w === 'object' && w && w.url) || null);
    if (!link) {
      const l = await callTool('workspace', 'manage_shared_artifacts', { action: 'create_link', fileName, expiresIn: linkDays * 86400 });
      const lo = typeof l === 'string' ? (() => { try { return JSON.parse(l); } catch (_) { return { raw: l }; } })() : l;
      link = lo && (lo.url || (lo.raw && (lo.raw.match(/https:\/\/\S+/) || [])[0])) || null;
    }
    if (!link) throw new Error('No link for the sheet: ' + wt.slice(0, 300));
    const exp = Number((link.match(/[?&]Expires=(\d+)/) || [])[1]);
    linkExpires = exp ? new Date(exp * 1000).toISOString() : null;
  }
  return {
    success: true, version: VERSION, dryRun, sheetId, fileName, link, linkExpires,
    groupsShown: meta.groups_shown, groupsTotal, answersInShownGroups: inGroups,
    groups: groupItems.map(i => ({ group: i.group.key, label: i.group.label, answers: i.group.n, couldChangeAWin: i.group.nFlip })),
    flipShown: meta.flip_shown, flipTotal, flipOverflow: Math.max(0, flipTotal - inGroups - meta.flip_shown), cap: flipCap,
    sampleShown: meta.sample_shown, samplePool, clientsWithoutFamily: noFamily, bytes: html.length,
    html: dryRun && inputs.returnHtml ? html : undefined
  };

  function buildPage(meta, items) {
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    // Data travels as JSON inside a script tag; "<" is escaped so answer text can never close the tag.
    const data = JSON.stringify({ meta, items }).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, c => c === '\u2028' ? '\\u2028' : '\\u2029');
    const overflow = Math.max(0, meta.flip_total - meta.in_groups - meta.flip_shown);
    const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
    const summary = `${n(meta.flip_total, 'unsure answer', 'unsure answers')} could change a win. ` +
      `${n(meta.groups_shown, 'group covers', 'groups cover')} ${meta.in_groups} of them: one decision settles a whole group, ` +
      `now and for later answers like it. ${n(meta.flip_shown, 'more answer is', 'more answers are')} shown one by one` +
      (overflow ? ` (${overflow} more wait for next week)` : '') +
      `, and ${n(meta.sample_shown, 'answer', 'answers')} picked at random from this week's ${meta.sample_pool}.`;
    const warn = meta.no_family.length ? `<p class="warn">No brand family for ${esc(meta.no_family.join(', '))}: those clients have no "could change a win" list this week.</p>` : '';
    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI answer check sheet, ${esc(meta.week)}</title>
<style>
:root{--ink:#1a1d21;--muted:#5d6670;--line:#dfe3e8;--bg:#f6f7f9;--card:#fff;--accent:#1f5fbf;--ok:#1d7a46;--bad:#b3261e;--mid:#8a6d00;--mark:#fff1a8}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:var(--ink);background:var(--bg)}
header{position:sticky;top:0;z-index:2;background:var(--card);border-bottom:1px solid var(--line);padding:12px 20px;display:flex;gap:16px;align-items:center;flex-wrap:wrap}
header h1{font-size:17px;margin:0 auto 0 0}header .prog{color:var(--muted);font-size:14px}
main{max-width:920px;margin:0 auto;padding:16px 20px 80px}
.intro{color:var(--muted);margin:4px 0 16px}.warn{background:#fff4e5;border:1px solid #f0c27a;padding:8px 12px;border-radius:6px}
h2{font-size:15px;margin:28px 0 8px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
.card{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:16px;margin:12px 0}
.card.done{border-color:#b9c4d0}.card .top{display:flex;gap:8px;flex-wrap:wrap;font-size:13px;color:var(--muted);margin-bottom:6px}
.tag{border:1px solid var(--line);border-radius:999px;padding:0 8px}.q{font-weight:600;margin:4px 0 10px}
.call{background:var(--bg);border-radius:6px;padding:10px 12px;margin:8px 0}.call b{font-size:16px}
.call .sub{color:var(--muted);font-size:13px}.quote{border-left:3px solid var(--accent);padding:2px 10px;margin:8px 0;font-style:italic}
details{margin:8px 0}summary{cursor:pointer;color:var(--accent)}
.answer{white-space:pre-wrap;max-height:520px;overflow:auto;border:1px solid var(--line);border-radius:6px;padding:10px 12px;margin-top:6px;font-size:14px}
mark{background:var(--mark)}
.btns{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}
button{font:inherit;border:1px solid var(--line);background:var(--card);border-radius:6px;padding:6px 14px;cursor:pointer}
button.on[data-v=right]{background:var(--ok);color:#fff;border-color:var(--ok)}button.on[data-v=wrong]{background:var(--bad);color:#fff;border-color:var(--bad)}
button.on[data-v=unsure]{background:var(--mid);color:#fff;border-color:var(--mid)}
.fix{display:none;margin-top:8px}.fix.show{display:block}label{font-size:13px;color:var(--muted);display:block;margin-top:8px}
input[type=text],textarea{font:inherit;width:100%;border:1px solid var(--line);border-radius:6px;padding:6px 8px}textarea{min-height:44px}
.primary{background:var(--accent);color:#fff;border-color:var(--accent)}
#out{display:none;margin-top:10px}#out textarea{min-height:160px;font:12px/1.4 ui-monospace,Menlo,monospace}
.empty{color:var(--muted)}
.gcard{border-left:4px solid var(--accent)}.gq{font-weight:600;margin:6px 0}.count{font-size:22px;font-weight:700}
.ex{font-size:13px;border-top:1px solid var(--line);padding:6px 0}.ex .sub{color:var(--muted)}
button.on[data-d=reader_stands]{background:var(--ok);color:#fff;border-color:var(--ok)}
button.on[data-d=no_clear_pick]{background:var(--bad);color:#fff;border-color:var(--bad)}
button.on[data-d=reader_rule]{background:var(--mid);color:#fff;border-color:var(--mid)}
</style></head><body>
<header><h1>AI answer check sheet, ${esc(meta.week)}</h1><span class="prog" id="prog"></span>
<label style="margin:0">Your name <input type="text" id="reviewer" style="width:180px" value="${esc(meta.reviewer)}"></label>
<button class="primary" id="copy">Copy my results</button></header>
<main>
<p class="intro">${esc(summary)}</p>
<p class="intro"><b>Groups:</b> read the representative answer, then choose what holds for every answer in the group. The sentence under your choice becomes the rule; edit it if you like. "Needs a new rule" changes nothing yet: write the rule and we add it to the reader's instructions, then re-read. <b>One by one and sample:</b> say whether the reader's call is right; if wrong, type the brand the answer recommends, or pick "No clear pick". When you are done, press <b>Copy my results</b> and paste the block back where you got this link. Your choices stay in this browser if you close the page.</p>
${warn}
<div id="out"><p>Copied. If your browser blocked copying, select all of this and copy it:</p><textarea id="outText" readonly></textarea></div>
<h2>Groups: one decision settles many</h2><div id="group"></div>
<h2>Could change a win, one by one</h2><div id="flip"></div>
<h2>Random sample</h2><div id="sample"></div>
</main>
<script type="application/json" id="data">${data}</script>
<script>
(function(){
  var D = JSON.parse(document.getElementById('data').textContent), M = D.meta, KEY = 'a12-sheet-' + M.sheet_id;
  var S = {}; try { S = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { S = {}; }
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} prog(); }
  function el(tag, cls, text){ var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function callText(pick, brand){ return pick === 'brand' ? brand : 'No clear pick'; }
  var TYPES = {unbranded_discovery:'Unbranded discovery', branded_consideration:'Branded consideration', brand_associated_discovery:'Brand-associated discovery'};
  function answerWithQuote(box, text, quote){
    var i = quote ? text.indexOf(quote) : -1;
    if (i < 0 && quote) { i = text.toLowerCase().indexOf(quote.toLowerCase()); }
    if (i < 0) { box.textContent = text; return; }
    box.appendChild(document.createTextNode(text.slice(0, i)));
    box.appendChild(el('mark', '', text.slice(i, i + quote.length)));
    box.appendChild(document.createTextNode(text.slice(i + quote.length)));
  }
  function card(it, n){
    var s = S[it.call] || (S[it.call] = {});
    var c = el('div', 'card'); c.id = 'c' + n;
    var top = el('div', 'top');
    top.appendChild(el('span', 'tag', '#' + n)); top.appendChild(el('span', 'tag', it.client));
    top.appendChild(el('span', 'tag', it.engine || '')); top.appendChild(el('span', 'tag', TYPES[it.qt] || it.qt || ''));
    top.appendChild(el('span', 'tag', it.called));
    c.appendChild(top);
    c.appendChild(el('div', 'q', it.q || '(question text not found)'));
    var call = el('div', 'call');
    call.appendChild(el('div', 'sub', "Reader's call"));
    call.appendChild(el('b', '', callText(it.pick, it.brand)));
    call.appendChild(document.createTextNode('  (rule ' + (it.rule == null ? '-' : it.rule) + ', ' + (it.win ? 'counts as a win for ' + it.client : 'not a win for ' + it.client) + ')'));
    var subs = [];
    if (it.certainty === 'unsure') subs.push('Reader was unsure' + (it.why ? ': ' + it.why : ''));
    if (it.first && (it.first.pick !== it.pick || (it.first.brand || '') !== (it.brand || ''))) subs.push('First reader said: ' + callText(it.first.pick, it.first.brand));
    if (it.family.length) subs.push('Client brands named: ' + it.family.join(', '));
    subs.forEach(function(t){ call.appendChild(el('div', 'sub', t)); });
    c.appendChild(call);
    if (it.quote) { c.appendChild(el('div', 'sub', 'Deciding sentence')); c.appendChild(el('div', 'quote', it.quote)); }
    var det = el('details'); det.open = it.kind === 'flip';
    det.appendChild(el('summary', '', 'Full answer (' + it.a.length.toLocaleString() + ' characters; the deciding sentence is highlighted)'));
    var box = el('div', 'answer'); answerWithQuote(box, it.a || '(answer text not found)', it.quote); det.appendChild(box);
    c.appendChild(det);
    var btns = el('div', 'btns'), fix = el('div', 'fix');
    [['right','Right'],['wrong','Wrong'],['unsure','Unsure']].forEach(function(p){
      var b = el('button', '', p[1]); b.type = 'button'; b.dataset.v = p[0];
      b.onclick = function(){ s.v = s.v === p[0] ? undefined : p[0]; paint(); save(); };
      btns.appendChild(b);
    });
    c.appendChild(btns);
    fix.appendChild(el('label', '', 'What does the answer recommend? Type a brand or choose one.'));
    var inp = el('input'); inp.type = 'text'; inp.setAttribute('list', 'dl' + n); inp.value = s.fix || '';
    inp.oninput = function(){ s.fix = inp.value; save(); };
    var dl = el('datalist'); dl.id = 'dl' + n;
    ['No clear pick'].concat(it.brands).forEach(function(b){ var o = el('option'); o.value = b; dl.appendChild(o); });
    fix.appendChild(inp); fix.appendChild(dl); c.appendChild(fix);
    c.appendChild(el('label', '', 'Note (optional)'));
    var note = el('textarea'); note.value = s.note || ''; note.oninput = function(){ s.note = note.value; save(); };
    c.appendChild(note);
    function paint(){
      Array.prototype.forEach.call(btns.children, function(b){ b.classList.toggle('on', b.dataset.v === s.v); });
      fix.classList.toggle('show', s.v === 'wrong'); c.classList.toggle('done', !!s.v);
    }
    paint();
    return c;
  }
  function gkey(it){ return 'g:' + it.group.gv + '/' + it.group.key; }
  function groupCard(it, n){
    var g = it.group, s = S[gkey(it)] || (S[gkey(it)] = {});
    var c = el('div', 'card gcard'); c.id = 'c' + n;
    var top = el('div', 'top');
    top.appendChild(el('span', 'tag', '#' + n)); top.appendChild(el('span', 'tag', 'Group'));
    c.appendChild(top);
    c.appendChild(el('div', 'q', g.label));
    var cnt = el('div');
    cnt.appendChild(el('span', 'count', g.n.toLocaleString()));
    cnt.appendChild(document.createTextNode(' unsure answers share this doubt (' + g.nFlip.toLocaleString() + ' could change a win)'));
    c.appendChild(cnt);
    var noPickGroup = g.pickKind === 'no_clear_pick';
    Object.keys(g.byClient).sort().forEach(function(ck){
      var b = g.byClient[ck];
      c.appendChild(el('div', 'sub', ck + ': ' + b.unsure + ' answers; the reader says ' +
        (noPickGroup ? 'no clear pick in all of them' : b.win + ' ' + ck + ' wins, ' + b.rival + ' other brands')));
    });
    c.appendChild(el('div', 'gq', g.ask));
    var call = el('div', 'call');
    call.appendChild(el('div', 'sub', 'Representative answer: ' + it.client + ', ' + (it.engine || '') + ', ' + it.called));
    call.appendChild(el('div', 'q', it.q || '(question text not found)'));
    call.appendChild(el('b', '', callText(it.pick, it.brand)));
    call.appendChild(document.createTextNode("  (the reader's call, rule " + (it.rule == null ? '-' : it.rule) + ')'));
    if (it.why) call.appendChild(el('div', 'sub', 'Reader was unsure: ' + it.why));
    c.appendChild(call);
    if (it.quote) { c.appendChild(el('div', 'sub', 'Deciding sentence')); c.appendChild(el('div', 'quote', it.quote)); }
    var det = el('details');
    det.appendChild(el('summary', '', 'Full answer (' + it.a.length.toLocaleString() + ' characters; the deciding sentence is highlighted)'));
    var box = el('div', 'answer'); answerWithQuote(box, it.a || '(answer text not found)', it.quote); det.appendChild(box);
    c.appendChild(det);
    if (g.examples.length) {
      var exd = el('details'); exd.appendChild(el('summary', '', g.examples.length + ' more answers in this group'));
      g.examples.forEach(function(e){
        var x = el('div', 'ex');
        x.appendChild(el('div', '', e.client + ', ' + (e.engine || '') + ': reader says ' + callText(e.pick, e.brand) + ' (rule ' + (e.rule == null ? '-' : e.rule) + ')'));
        if (e.why) x.appendChild(el('div', 'sub', e.why));
        exd.appendChild(x);
      });
      c.appendChild(exd);
    }
    var opts = noPickGroup
      ? [['reader_stands', 'No clear pick is right'], ['reader_rule', 'Needs a new rule']]
      : [['reader_stands', "Reader's pick stands"], ['no_clear_pick', 'No clear pick'], ['reader_rule', 'Needs a new rule']];
    var btns = el('div', 'btns');
    var effect = el('div', 'sub');
    var ruleLabel = el('label', '', 'The rule (applies to every answer in this group, now and later)');
    var rule = el('textarea'); rule.value = s.rule || '';
    function defaultText(d){ return d === 'reader_stands' ? g.stands : d === 'no_clear_pick' ? g.noPick : ''; }
    opts.forEach(function(o){
      var b = el('button', '', o[1]); b.type = 'button'; b.dataset.d = o[0];
      b.onclick = function(){
        var was = s.d; s.d = s.d === o[0] ? undefined : o[0];
        if (!s.edited || rule.value === defaultText(was)) { s.rule = s.d ? defaultText(s.d) : ''; rule.value = s.rule; s.edited = false; }
        paint(); save();
      };
      btns.appendChild(b);
    });
    rule.oninput = function(){ s.rule = rule.value; s.edited = true; save(); };
    c.appendChild(btns); c.appendChild(effect); c.appendChild(ruleLabel); c.appendChild(rule);
    c.appendChild(el('label', '', 'Note (optional)'));
    var note = el('textarea'); note.value = s.note || ''; note.oninput = function(){ s.note = note.value; save(); };
    c.appendChild(note);
    function sum(f){ return Object.keys(g.byClient).map(function(ck){ return f(g.byClient[ck], ck); }).filter(Boolean).join('; '); }
    function paint(){
      Array.prototype.forEach.call(btns.children, function(b){ b.classList.toggle('on', b.dataset.d === s.d); });
      c.classList.toggle('done', !!s.d);
      effect.textContent = !s.d ? '' :
        s.d === 'reader_rule' ? 'Changes nothing yet. Write the rule; it is added to the reader only after you approve its wording, then these answers are re-read.' :
        s.d === 'no_clear_pick' ? 'Settles ' + g.n.toLocaleString() + ' answers as no clear pick: ' + sum(function(b, ck){ return b.win + ' ' + ck + ' wins and ' + b.rival + ' other-brand picks'; }) + '.' :
        'Settles ' + g.n.toLocaleString() + " answers: the reader's call stands" + (noPickGroup ? ' (no clear pick).' : ' (' + sum(function(b, ck){ return b.win + ' ' + ck + ' wins'; }) + ' stay).');
    }
    paint();
    return c;
  }
  var n = 0;
  ['group','flip','sample'].forEach(function(kind){
    var box = document.getElementById(kind), list = D.items.filter(function(i){ return i.kind === kind; });
    if (!list.length) box.appendChild(el('p', 'empty', 'None this week.'));
    list.forEach(function(it){ box.appendChild(kind === 'group' ? groupCard(it, ++n) : card(it, ++n)); });
  });
  var rv = document.getElementById('reviewer');
  rv.value = S._reviewer || rv.value; rv.oninput = function(){ S._reviewer = rv.value; save(); };
  function prog(){
    var done = D.items.filter(function(i){ return i.kind === 'group' ? (S[gkey(i)] && S[gkey(i)].d) : (S[i.call] && S[i.call].v); }).length;
    document.getElementById('prog').textContent = done + ' of ' + D.items.length + ' checked';
  }
  prog();
  function results(){
    var out = [], missing = [], groups = [];
    D.items.forEach(function(it, i){
      if (it.kind === 'group') {
        var gs = S[gkey(it)]; if (!gs || !gs.d) return;
        var rt = (gs.rule || '').trim(); if (rt.length < 3) missing.push(i + 1);
        var gr = { group: it.group.key, gv: it.group.gv, label: it.group.label, decision: gs.d, rule: rt.slice(0, 1000),
                   types: M.question_types, n: it.group.n,
                   example: { call: it.call, shown: { pick: it.pick, brand: it.brand, rv: it.rv, h: it.h }, qt: it.qt, engine: it.engine } };
        if (gs.note && gs.note.trim()) gr.note = gs.note.trim().slice(0, 1000);
        groups.push(gr);
        return;
      }
      var s = S[it.call]; if (!s || !s.v) return;
      var r = { call: it.call, verdict: s.v };
      if (s.v === 'wrong') { var f = (s.fix || '').trim(); if (!f) missing.push(i + 1); r.correct = f; }
      if (s.note && s.note.trim()) r.note = s.note.trim().slice(0, 1000);
      r.shown = { pick: it.pick, brand: it.brand, rv: it.rv, h: it.h };
      r.kind = it.kind; r.qt = it.qt; r.engine = it.engine;
      out.push(r);
    });
    return { out: out, missing: missing, groups: groups };
  }
  document.getElementById('copy').onclick = function(){
    var r = results();
    if (!rv.value.trim()) { alert('Type your name at the top first.'); rv.focus(); return; }
    if (!r.out.length && !r.groups.length) { alert('Nothing checked yet.'); return; }
    if (r.missing.length) { alert('#' + r.missing.join(', #') + ': type the correct call (marked wrong) or the rule (group).'); return; }
    var text = '{"sheet":"a12-answer-review","sheet_id":' + JSON.stringify(M.sheet_id) + ',"reviewer":' + JSON.stringify(rv.value.trim()) +
      ',"reviewed_at":' + JSON.stringify(new Date().toISOString()) + ',"results":[\\n' + r.out.map(function(x){ return JSON.stringify(x); }).join(',\\n') + '\\n]' +
      ',"groups":[\\n' + r.groups.map(function(x){ return JSON.stringify(x); }).join(',\\n') + '\\n]}';
    var out = document.getElementById('out'), ta = document.getElementById('outText');
    ta.value = text; out.style.display = 'block';
    function shown(){ ta.focus(); ta.select(); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(shown, shown); else shown();
  };
})();
</script></body></html>`;
  }
}
