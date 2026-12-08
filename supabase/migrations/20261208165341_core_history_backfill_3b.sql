-- Core multi-tenant migration, Phase 3b-3d: AI answers, listing content and spec checks for both clients
-- (docs/core-migration.md). Uses the queue and runner from Phase 3a (20261208164607).
--
-- ADDITIVE ONLY. Adds four functions in the migration schema, queues their chunks and re-schedules the
-- temporary pg_cron job core_phase3_backfill (it unschedules itself when the queue is empty). The functions
-- only insert into core.* and migration.*; legacy tables are read, never changed.
--
-- Chunks:
--   bf_ai          one per client. Legacy audit runs become reading_runs (source 'ai_audit'); each audit run's
--                  answers are grouped by engine into llm_runs (engine_model = the model most answers name;
--                  each answer keeps its own model in detail). Simulations become llm_answers:
--                    prompt revision  the prompt's revision in force when the answer was made (legacy
--                                     prompt_revision_no is empty on every row), else its first revision
--                    winner           matched to core.competitor_brand by name ("Fender/Squier" -> Fender);
--                                     "Error" and "Unclear" stay unmatched, the raw winner is kept in detail
--                    outcome          fender_win / brand_win become client_win; the legacy value is in detail
--                    wrong spec       hallucination_flag and hallucination_evidence
--                  Every other legacy column is kept in detail. Citations and probe plans follow their
--                  answers and audit runs. Audit runs and answers are mapped in migration.crosswalk.
--   bf_content     one per client per month. The listing content hash log becomes content_snapshots, one row
--                  each time the content changed. "Content" is the row minus stock, fee, price and tracking
--                  metrics (listed in v_volatile below), so a change in out-of-stock percentage alone is not a
--                  new snapshot. attributes holds the full legacy row minus the columns stored natively.
--   bf_spec        one per client. Each spec readiness row becomes two spec_observations: surface 'amazon' and
--                  surface 'brand_site' (Fender's fender_* columns, Ledlenser's brand_site_* columns; the brand
--                  row only where a brand page URL was recorded or the page was found). fields = the spec values
--                  read, fields_found = their names, completeness = legacy percentage / 100. Counts, missing
--                  fields and the other columns are kept in detail. One reading_run per legacy batch_run_id.
--   bf_findability one per client. Each findability attempt becomes a spec_observation with surface 'web_page'.
--                  page_found = an official product or family page was matched. One reading_run per day.
--
-- Applied: production, 8 Dec 2026 16:53 UTC, by Claude for Brian Watson (version 20261208165341; the applied
-- text had a shorter header, same statements). Content snapshots are to be redone by
-- 20261208180000_core_content_snapshot_redo.sql (waits for Brian Watson). Results: docs/core-migration.md.
--
-- Watch:
--   select fn, client_key, month, status, legacy_count, core_count, note, error
--     from migration.backfill_queue where phase = '3b' order by id;
--
-- Undo:
--   select cron.unschedule('core_phase3_backfill');   -- if still scheduled
--   delete from core.llm_citation; delete from core.probe_plan; delete from core.llm_answer;
--   delete from core.llm_run; truncate core.content_snapshot, core.spec_observation;
--   delete from migration.crosswalk where new_table in ('reading_run', 'llm_answer');
--   delete from core.reading_run where detail->>'phase' = '3b';
--   delete from migration.backfill_queue where phase = '3b';
--   drop function migration.bf_ai(text, date), migration.bf_content(text, date), migration.bf_spec(text, date),
--     migration.bf_findability(text, date);

-- ===== AI answers =====
create or replace function migration.bf_ai(p_client text, p_month date,
  out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_schema text := case p_client when 'fender' then 'command' when 'ledlenser' then 'ledlenser' end;
  v_sims text := case p_client when 'fender' then 'command.fmic_ai_simulations' when 'ledlenser' then 'ledlenser.ai_simulations' end;
  v_runs text := case p_client when 'fender' then 'command.fmic_audit_runs' when 'ledlenser' then 'ledlenser.audit_runs' end;
  v_cits text := case p_client when 'fender' then 'command.fmic_ai_citations' when 'ledlenser' then 'ledlenser.ai_citations' end;
  v_probe text := case p_client when 'fender' then 'command.fmic_ai_probe_plan' when 'ledlenser' then 'ledlenser.ai_probe_plan' end;
  v_n_runs bigint; v_n_llm bigint; v_cit_leg bigint; v_cit_core bigint; v_probe_leg bigint; v_probe_core bigint;
  v_no_rev bigint; v_winner bigint; v_winner_raw bigint;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if v_sims is null then raise exception 'no AI tables for client %', p_client; end if;

  drop table if exists pg_temp._bf_ar, pg_temp._bf_lr, pg_temp._bf_s;

  -- Audit runs not yet copied.
  execute format($q$
    create temp table _bf_ar on commit drop as
    select a.id as legacy_id, gen_random_uuid() as new_id, to_jsonb(a) as j
    from %s a
    where not exists (select 1 from migration.crosswalk x where x.legacy_schema = %L and x.legacy_table = %L
                        and x.legacy_pk = a.id::text and x.new_table = 'reading_run')
  $q$, v_runs, v_schema, split_part(v_runs, '.', 2));

  insert into core.reading_run (id, tenant_id, source, workflow_name, workflow_execution_id, trigger_type, started_at,
                                finished_at, status, expected_count, rows_read, legacy_run_key, detail)
  select a.new_id, v_tenant, 'ai_audit', coalesce(a.j->>'run_kind', 'ai audit'), a.j->>'workflow_execution_id',
         a.j->>'trigger_type', (a.j->>'started_at')::timestamptz, (a.j->>'completed_at')::timestamptz,
         a.j->>'status', (a.j->>'expected_calls')::integer, (a.j->>'answered_calls')::integer,
         v_runs || ':' || a.legacy_id,
         jsonb_strip_nulls(a.j - array['id', 'workflow_execution_id', 'trigger_type', 'started_at', 'completed_at', 'status'])
           || jsonb_build_object('phase', '3b', 'legacy_table', v_runs)
  from _bf_ar a;
  get diagnostics v_n_runs = row_count;

  insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
  select v_schema, split_part(v_runs, '.', 2), a.legacy_id::text, 'reading_run', a.new_id, v_tenant from _bf_ar a;

  -- Simulations not yet copied, with their audit run's reading_run.
  execute format($q$
    create temp table _bf_s on commit drop as
    select s.id as legacy_id, gen_random_uuid() as new_id, s.audit_run_id, coalesce(s.engine, 'unknown') as engine,
           s.model, s.created_at, s.prompt_key, s.winner, s.outcome, to_jsonb(s) as j, x.new_id as reading_run_id
    from %s s
    left join migration.crosswalk x on x.legacy_schema = %L and x.legacy_table = %L
      and x.legacy_pk = s.audit_run_id::text and x.new_table = 'reading_run'
    where not exists (select 1 from migration.crosswalk y where y.legacy_schema = %L and y.legacy_table = %L
                        and y.legacy_pk = s.id::text and y.new_table = 'llm_answer')
  $q$, v_sims, v_schema, split_part(v_runs, '.', 2), v_schema, split_part(v_sims, '.', 2));
  select count(*) into legacy_count from _bf_s;

  create temp table _bf_lr on commit drop as
  select s.audit_run_id, s.engine, max(s.reading_run_id::text)::uuid as reading_run_id,
         mode() within group (order by s.model) as model, min(s.created_at) as started_at,
         max(s.created_at) as finished_at, count(*) as answers, gen_random_uuid() as new_id
  from _bf_s s group by s.audit_run_id, s.engine;

  insert into core.llm_run (id, tenant_id, reading_run_id, engine, engine_model, started_at, finished_at, detail)
  select lr.new_id, v_tenant, lr.reading_run_id, lr.engine, lr.model, lr.started_at, lr.finished_at,
         jsonb_strip_nulls(jsonb_build_object('phase', '3b', 'legacy_audit_run_id', lr.audit_run_id, 'answers', lr.answers))
  from _bf_lr lr;
  get diagnostics v_n_llm = row_count;

  insert into core.llm_answer (id, tenant_id, llm_run_id, prompt_revision_id, repeat_no, answered_at, answer_text,
                               outcome, winner_brand_id, wrong_spec_flag, wrong_spec_reason, detail)
  select s.new_id, v_tenant, lr.new_id, pr.id, coalesce((s.j->>'repeat_no')::integer, 1), s.created_at,
         s.j->>'answer_text',
         case when s.outcome in ('fender_win', 'brand_win') then 'client_win' else s.outcome end,
         b.id, (s.j->>'hallucination_flag')::boolean, s.j->>'hallucination_evidence',
         jsonb_strip_nulls(s.j - array['answer_text', 'repeat_no', 'hallucination_flag', 'hallucination_evidence'])
           || jsonb_build_object('legacy_table', v_sims)
  from _bf_s s
  join _bf_lr lr on lr.audit_run_id is not distinct from s.audit_run_id and lr.engine = s.engine
  left join lateral (
    select r.id from core.prompt p join core.prompt_revision r on r.prompt_id = p.id
    where p.tenant_id = v_tenant and p.prompt_key = s.prompt_key
    order by (r.edited_at <= s.created_at) is true desc,
             case when r.edited_at <= s.created_at then -r.rev else r.rev end
    limit 1) pr on true
  left join lateral (
    select cb.id from core.competitor_brand cb
    where cb.tenant_id = v_tenant
      and lower(cb.name) in (lower(s.winner), lower(split_part(s.winner, '/', 1)))
    order by lower(cb.name) = lower(s.winner) desc limit 1) b on true;
  get diagnostics core_count = row_count;

  insert into migration.crosswalk (legacy_schema, legacy_table, legacy_pk, new_table, new_id, tenant_id)
  select v_schema, split_part(v_sims, '.', 2), s.legacy_id::text, 'llm_answer', s.new_id, v_tenant from _bf_s s;

  select count(*) filter (where a.prompt_revision_id is null), count(*) filter (where a.winner_brand_id is not null)
    into v_no_rev, v_winner
  from core.llm_answer a join _bf_s s on s.new_id = a.id;
  select count(*) into v_winner_raw from _bf_s s
  where s.winner is not null and s.winner not in ('Error', 'Unclear') and s.winner <> '';

  -- Citations of the answers copied in this chunk.
  execute format($q$
    with ins as (
      insert into core.llm_citation (tenant_id, answer_id, position, url, domain, title)
      select $1, s.new_id, c.position, c.url, c.domain, c.title
      from %s c join _bf_s s on s.legacy_id = c.simulation_id
      returning 1
    )
    select (select count(*) from %s c where exists (select 1 from _bf_s s where s.legacy_id = c.simulation_id)),
           (select count(*) from ins)
  $q$, v_cits, v_cits) into v_cit_leg, v_cit_core using v_tenant;

  -- Probe plans of the audit runs copied in this chunk.
  execute format($q$
    with ins as (
      insert into core.probe_plan (tenant_id, llm_run_id, prompt_revision_id, listing_id, product_id, repeat_no,
                                   probe_kind, detail)
      select $1, null, pr.id, l.id, pd.id, p.repeat_no, 'spec',
             jsonb_strip_nulls(to_jsonb(p) - array['repeat_no']) || jsonb_build_object('reading_run_id', a.new_id)
      from %s p
      join _bf_ar a on a.legacy_id = p.audit_run_id
      left join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = p.asin
      left join lateral (select x.id from core.product x where x.tenant_id = $1 and x.sku = p.sku
                         order by x.created_at limit 1) pd on true
      left join lateral (
        select r.id from core.prompt q join core.prompt_revision r on r.prompt_id = q.id
        where q.tenant_id = $1 and q.prompt_key = p.prompt_key
        order by (r.edited_at <= p.created_at) is true desc,
                 case when r.edited_at <= p.created_at then -r.rev else r.rev end
        limit 1) pr on true
      returning 1
    )
    select (select count(*) from %s p where exists (select 1 from _bf_ar a where a.legacy_id = p.audit_run_id)),
           (select count(*) from ins)
  $q$, v_probe, v_probe) into v_probe_leg, v_probe_core using v_tenant;

  note := format('audit runs %s; engine runs %s; answers without a prompt revision %s; winners matched to a brand %s of %s named; citations legacy %s, core %s; probe plans legacy %s, core %s',
                 v_n_runs, v_n_llm, v_no_rev, v_winner, v_winner_raw, v_cit_leg, v_cit_core, v_probe_leg, v_probe_core);
  if core_count <> legacy_count or v_cit_leg <> v_cit_core or v_probe_leg <> v_probe_core then
    raise exception 'AI % check failed: %', p_client, note;
  end if;
end $$;

-- ===== Listing content =====
create or replace function migration.bf_content(p_client text, p_month date,
  out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_run uuid;
  v_src text := case p_client when 'fender' then 'command.fmic_listing_content_history'
                              when 'ledlenser' then 'ledlenser.listing_content_history' end;
  v_from date := date_trunc('month', p_month)::date;
  v_to date := (date_trunc('month', p_month) + interval '1 month')::date;
  -- Stock, fee, price and tracking metrics: a change in these alone is not a content change.
  v_volatile text[] := array['new_oos_pct_90', 'amazon_oos_pct_90', 'amazon_oos_count_30', 'amazon_oos_count_90',
    'last_price_change_at', 'last_rating_update_at', 'suggested_lower_price', 'competitive_price_threshold',
    'referral_fee_pct', 'fba_pick_pack_fee', 'sales_rank_reference', 'availability_amazon_delay', 'has_reviews',
    'rating_state', 'tracking_since', 'source'];
  v_changes bigint; v_unlisted bigint;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if v_src is null then raise exception 'no content history table for client %', p_client; end if;

  insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                legacy_run_key, detail)
  values (v_tenant, 'listing_content', 'core phase 3b backfill', 'backfill',
          v_from::timestamp at time zone 'UTC', v_to::timestamp at time zone 'UTC', 'completed',
          format('%s:%s', v_src, to_char(v_from, 'YYYY-MM')),
          jsonb_build_object('phase', '3b', 'legacy_table', v_src, 'month', v_from))
  returning id into v_run;

  execute format($q$
    with h as (
      select h.entity_key as asin, h.updated_at, h.op, h.row_hash, h.row_data as d,
             md5((h.row_data - $4)::text) as ch
      from %s h
      where h.updated_at < $3 and h.updated_at >= '2025-11-01'
    ), c as (
      select h.*, lag(h.ch) over (partition by h.asin order by h.updated_at, h.row_hash) as prev_ch from h
    ), m as (
      select * from c where c.updated_at >= $2 and c.prev_ch is distinct from c.ch
    ), ins as (
      insert into core.content_snapshot (tenant_id, listing_id, reading_run_id, observed_at, content_hash, title,
        bullets, description, image_count, video_count, aplus_state, attributes)
      select $1, l.id, $5, m.updated_at, m.ch, m.d->>'title',
             case when jsonb_typeof(m.d->'bullets') = 'array'
                  then array(select jsonb_array_elements_text(m.d->'bullets')) end,
             m.d->>'description',
             (nullif(m.d->>'image_count', ''))::numeric::integer,
             (nullif(m.d->>'video_count', ''))::numeric::integer,
             m.d->>'aplus_state',
             jsonb_strip_nulls(m.d - array['title', 'bullets', 'description', 'image_count', 'video_count', 'aplus_state'])
               || jsonb_build_object('legacy_op', m.op, 'legacy_row_hash', m.row_hash)
      from m
      join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = m.asin
      returning 1
    )
    select (select count(*) from h where h.updated_at >= $2), (select count(*) from m), (select count(*) from ins),
           (select count(*) from m where not exists (select 1 from core.listing l where l.tenant_id = $1
              and l.retailer = 'amazon' and l.external_id = m.asin))
  $q$, v_src)
  into legacy_count, v_changes, core_count, v_unlisted
  using v_tenant, v_from, v_to, v_volatile, v_run;

  update core.reading_run set rows_read = legacy_count, expected_count = v_changes where id = v_run;
  note := format('legacy hash-log rows %s, of which content changes %s; copied %s; changes whose ASIN is not a core listing: %s',
                 legacy_count, v_changes, core_count, v_unlisted);
  if core_count + v_unlisted <> v_changes then
    raise exception 'content % % check failed: %', p_client, v_from, note;
  end if;
end $$;

-- ===== Spec readiness (Amazon and brand site) =====
create or replace function migration.bf_spec(p_client text, p_month date,
  out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_src text := case p_client when 'fender' then 'command.fmic_spec_readiness'
                              when 'ledlenser' then 'ledlenser.spec_readiness' end;
  v_bp text := case p_client when 'fender' then 'fender_' else 'brand_site_' end;   -- brand-site column prefix
  v_runs bigint; v_amazon bigint; v_brand bigint; v_brand_leg bigint; v_unlisted bigint;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if v_src is null then raise exception 'no spec readiness table for client %', p_client; end if;

  execute format($q$
    insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                  legacy_run_key, rows_read, detail)
    select $1, 'spec_readiness', 'spec readiness', 'backfill', min(x.t), max(x.t), 'completed',
           %L || ':' || x.k, count(*), jsonb_build_object('phase', '3b', 'legacy_table', %L, 'collector_version', min(x.collector_version))
    from (select r.collector_version, coalesce(r.checked_at, r.created_at) as t,
                 coalesce(nullif(r.batch_run_id, ''), 'day:' || (coalesce(r.checked_at, r.created_at) at time zone 'UTC')::date) as k
          from %s r where coalesce(r.checked_at, r.created_at) >= '2025-11-01') x
    group by x.k
  $q$, v_src, v_src, v_src) using v_tenant;
  get diagnostics v_runs = row_count;

  execute format($q$
    with r as (
      select to_jsonb(r) as j, r.asin, coalesce(r.checked_at, r.created_at) as t,
             %L || ':' || coalesce(nullif(r.batch_run_id, ''), 'day:' || (coalesce(r.checked_at, r.created_at) at time zone 'UTC')::date) as k
      from %s r where coalesce(r.checked_at, r.created_at) >= '2025-11-01'
    ), s as (
      select r.*, l.id as listing_id, rr.id as run_id, v.surface, v.prefix
      from r
      join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = r.asin
      join core.reading_run rr on rr.tenant_id = $1 and rr.legacy_run_key = r.k
      cross join lateral (values ('amazon', 'amazon_'), ('brand_site', $2)) v(surface, prefix)
      where v.surface = 'amazon' or r.j->>($2 || 'url') is not null or (r.j->>($2 || 'found'))::boolean
    ), ins as (
      insert into core.spec_observation (tenant_id, listing_id, reading_run_id, observed_at, surface, page_url,
        page_found, fields_found, fields, completeness, detail)
      select $1, s.listing_id, s.run_id, s.t, s.surface,
             case when s.surface = 'brand_site' then s.j->>($2 || 'url') end,
             case when s.surface = 'brand_site' then (s.j->>($2 || 'found'))::boolean else (s.j->>'amazon_checked')::boolean end,
             case when jsonb_typeof(s.j->(s.prefix || 'spec_values')) = 'object'
                  then array(select jsonb_object_keys(s.j->(s.prefix || 'spec_values'))) end,
             case when jsonb_typeof(s.j->(s.prefix || 'spec_values')) = 'object' then s.j->(s.prefix || 'spec_values') else '{}'::jsonb end,
             round((s.j->>(s.prefix || 'completeness_pct'))::numeric / 100, 4),
             jsonb_strip_nulls(
               -- the columns of this surface, without their prefix, plus the shared ones
               (select coalesce(jsonb_object_agg(substr(e.key, length(s.prefix) + 1), e.value), '{}'::jsonb)
                from jsonb_each(s.j) e
                where e.key like s.prefix || '%%'
                  and e.key not in (s.prefix || 'spec_values', s.prefix || 'completeness_pct', s.prefix || 'url',
                                    s.prefix || 'found', 'amazon_checked'))
               || jsonb_build_object('legacy_id', s.j->>'id', 'title', s.j->>'title', 'category', s.j->>'category',
                    'batch_run_id', s.j->>'batch_run_id', 'collector_version', s.j->>'collector_version',
                    'created_at', s.j->>'created_at', 'legacy_table', %L))
      from s
      returning surface
    )
    select (select count(*) from r), (select count(*) filter (where surface = 'amazon') from ins),
           (select count(*) filter (where surface = 'brand_site') from ins),
           (select count(*) from r where r.j->>($2 || 'url') is not null or (r.j->>($2 || 'found'))::boolean),
           (select count(*) from r where not exists (select 1 from core.listing l where l.tenant_id = $1
              and l.retailer = 'amazon' and l.external_id = r.asin))
  $q$, v_src, v_src, v_src)
  into legacy_count, v_amazon, v_brand, v_brand_leg, v_unlisted
  using v_tenant, v_bp;

  core_count := v_amazon + v_brand;
  note := format('reading runs %s; amazon rows %s; brand-site rows %s of %s with a brand page; legacy rows whose ASIN is not a core listing: %s',
                 v_runs, v_amazon, v_brand, v_brand_leg, v_unlisted);
  if v_amazon + v_unlisted <> legacy_count then
    raise exception 'spec readiness % check failed: %', p_client, note;
  end if;
end $$;

-- ===== Spec findability (web pages) =====
create or replace function migration.bf_findability(p_client text, p_month date,
  out legacy_count bigint, out core_count bigint, out note text)
language plpgsql set search_path = '' as $$
declare
  v_tenant uuid;
  v_src text := case p_client when 'fender' then 'command.fmic_spec_findability_attempt'
                              when 'ledlenser' then 'ledlenser.spec_findability_attempt' end;
  v_runs bigint; v_unlisted bigint;
begin
  select id into strict v_tenant from core.tenant where client_key = p_client;
  if v_src is null then raise exception 'no findability table for client %', p_client; end if;

  execute format($q$
    insert into core.reading_run (tenant_id, source, workflow_name, trigger_type, started_at, finished_at, status,
                                  legacy_run_key, rows_read, detail)
    select $1, 'spec_findability', 'spec findability', 'backfill', min(r.attempt_at), max(r.attempt_at), 'completed',
           %L || ':day:' || (r.attempt_at at time zone 'UTC')::date, count(*),
           jsonb_build_object('phase', '3b', 'legacy_table', %L)
    from %s r where r.attempt_at >= '2025-11-01'
    group by (r.attempt_at at time zone 'UTC')::date
  $q$, v_src, v_src, v_src) using v_tenant;
  get diagnostics v_runs = row_count;

  execute format($q$
    with ins as (
      insert into core.spec_observation (tenant_id, listing_id, reading_run_id, observed_at, surface, page_url,
        page_found, fields_found, fields, completeness, detail)
      select $1, l.id, rr.id, r.attempt_at, 'web_page', coalesce(r.resolved_url, r.canonical_url),
             r.findability_state in ('exact_official_product', 'official_family_page'),
             case jsonb_typeof(r.schema_fields_present)
               when 'array' then array(select jsonb_array_elements_text(r.schema_fields_present))
               when 'object' then array(select jsonb_object_keys(r.schema_fields_present)) end,
             coalesce(case when jsonb_typeof(r.structured_identifiers) = 'object' then r.structured_identifiers end, '{}'::jsonb),
             null,
             jsonb_strip_nulls(to_jsonb(r) - array['asin', 'attempt_at', 'resolved_url'])
               || jsonb_build_object('legacy_table', %L)
      from %s r
      join core.listing l on l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = r.asin
      join core.reading_run rr on rr.tenant_id = $1 and rr.legacy_run_key = %L || ':day:' || (r.attempt_at at time zone 'UTC')::date
      where r.attempt_at >= '2025-11-01'
      returning 1
    )
    select (select count(*) from %s r where r.attempt_at >= '2025-11-01'), (select count(*) from ins),
           (select count(*) from %s r where r.attempt_at >= '2025-11-01' and not exists (select 1 from core.listing l
              where l.tenant_id = $1 and l.retailer = 'amazon' and l.external_id = r.asin))
  $q$, v_src, v_src, v_src, v_src, v_src)
  into legacy_count, core_count, v_unlisted
  using v_tenant;

  note := format('reading runs %s; legacy rows whose ASIN is not a core listing: %s', v_runs, v_unlisted);
  if core_count + v_unlisted <> legacy_count then
    raise exception 'findability % check failed: %', p_client, note;
  end if;
end $$;

revoke all on function migration.bf_ai(text, date), migration.bf_content(text, date), migration.bf_spec(text, date),
  migration.bf_findability(text, date) from public, anon, authenticated, service_role;

-- ===== Queue =====
insert into migration.backfill_queue (phase, fn, client_key, month)
values ('3b', 'bf_ai', 'fender', null), ('3b', 'bf_ai', 'ledlenser', null),
       ('3b', 'bf_spec', 'fender', null), ('3b', 'bf_spec', 'ledlenser', null),
       ('3b', 'bf_findability', 'fender', null), ('3b', 'bf_findability', 'ledlenser', null)
on conflict do nothing;

insert into migration.backfill_queue (phase, fn, client_key, month)
select '3b', 'bf_content', c.client_key, m::date
from (values ('fender'), ('ledlenser')) c(client_key)
cross join generate_series(date '2026-10-01', date_trunc('month', current_date)::date, interval '1 month') m
on conflict do nothing;

-- Content history starts 20 Oct 2026; nothing earlier to copy.
insert into migration.backfill_check (phase, step, client_key, legacy_count, core_count, note)
select '3b', 'listing_content_history before 2026-10-01', 'fender',
       (select count(*) from command.fmic_listing_content_history where updated_at < '2026-10-01'), 0,
       'the content hash log starts 20 Oct 2026';

-- Re-schedule the job if Phase 3a has already finished and removed it.
do $do$
begin
  if to_regclass('cron.job') is not null then
    execute $s$
      select cron.schedule('core_phase3_backfill', '* * * * *',
        'set statement_timeout = ''25min''; select migration.run_backfill_chunk()')
      where not exists (select 1 from cron.job where jobname = 'core_phase3_backfill')$s$;
  end if;
end $do$;
