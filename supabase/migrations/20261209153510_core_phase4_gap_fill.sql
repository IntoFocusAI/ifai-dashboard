-- Core migration Phase 4 gap fill (docs/core-migration.md).
--
-- The 8 Dec catch-up copy copies only rows newer than the newest one already in core. Once the collectors wrote
-- to core (Phase 4), a re-run would have skipped what legacy gained between the catch-up (8 Dec ~18:00 UTC) and
-- each collector's switch (9 Dec ~14:40 UTC for Fender). This function passes every legacy row since p_from
-- through the same core.record_* functions the collectors use; they skip rows core already has, so it is safe to
-- re-run. It also re-runs the Keepa catch-up (which looks back a week).
--
-- ADDITIVE: adds one function (service_role / owner only). Running it inserts into core.* only; legacy tables
-- are read, never changed.
--
-- Applied to prod 9 Dec 2026 15:35 UTC by Claude for Brian Watson (version 20261209153510), then run once with
-- p_from = '2026-12-08 17:00+00':
--   Fender: spec 758 Amazon + 517 brand-site rows (67 already there), findability 120 (12 already), retailer
--   price checks 796 (44 already), Keepa 12 days, audit runs 20 (hourly audit runs with no AI answers, copied
--   as the Phase 3 copy copied 1,777 such runs).
--   Ledlenser: spec 14 + 12 brand-site, findability 14, price checks 0 new (171 already), audit runs 5.
--
-- Undo: drop function migration.gap_fill_phase4(timestamptz);  (rows it copied are ordinary core rows)

create or replace function migration.gap_fill_phase4(p_from timestamptz)
returns table (client_key text, source text, calls integer, result jsonb)
language plpgsql set search_path = '' as $$
declare
  c text; r record; acc jsonb; n integer; v_ids uuid[];
  v_spec text; v_fa text; v_retail text; v_runs text;
begin
  foreach c in array array['fender', 'ledlenser'] loop
    v_spec   := case c when 'fender' then 'command.fmic_spec_readiness' else 'ledlenser.spec_readiness' end;
    v_fa     := case c when 'fender' then 'command.fmic_spec_findability_attempt' else 'ledlenser.spec_findability_attempt' end;
    v_retail := case c when 'fender' then 'command.retail_price_observations' else 'ledlenser_private.retail_price_observations' end;
    v_runs   := case c when 'fender' then 'command.fmic_audit_runs' else 'ledlenser.audit_runs' end;

    -- Spec readiness: one call per legacy batch (the run key the collector and the Phase 3 copy use).
    acc := '[]'; n := 0;
    for r in execute format($q$
      select coalesce(nullif(x.batch_run_id, ''), 'day:' || (coalesce(x.checked_at, x.created_at) at time zone 'UTC')::date) as k,
             jsonb_agg(to_jsonb(x)) as rows
      from %s x where coalesce(x.checked_at, x.created_at) >= $1 group by 1 order by 1 $q$, v_spec) using p_from loop
      acc := acc || jsonb_build_array(to_jsonb(core.record_spec_checks(c, r.k, r.rows, '[]'::jsonb))); n := n + 1;
    end loop;
    client_key := c; source := 'spec_readiness'; calls := n; result := acc; return next;

    -- Findability attempts: one call with every attempt in the window.
    acc := '[]'; n := 0;
    for r in execute format($q$ select jsonb_agg(to_jsonb(a)) as rows from %s a where a.attempt_at >= $1 $q$, v_fa) using p_from loop
      if r.rows is not null then
        acc := acc || jsonb_build_array(to_jsonb(core.record_spec_checks(c, 'gap_fill:' || to_char(p_from, 'YYYY-MM-DD"T"HH24:MI'), '[]'::jsonb, r.rows)));
        n := n + 1;
      end if;
    end loop;
    client_key := c; source := 'spec_findability'; calls := n; result := acc; return next;

    -- Retailer price checks: one call per legacy run id.
    acc := '[]'; n := 0;
    for r in execute format($q$
      select coalesce(nullif(x.run_id, ''), 'day:' || (x.observed_at at time zone 'UTC')::date) as k, jsonb_agg(to_jsonb(x)) as rows
      from %s x where x.observed_at >= $1 group by 1 order by 1 $q$, v_retail) using p_from loop
      acc := acc || jsonb_build_array(to_jsonb(core.record_retail_checks(c, r.k, r.rows))); n := n + 1;
    end loop;
    client_key := c; source := 'retail_price_check'; calls := n; result := acc; return next;

    -- AI runs started in the window (record_ai_runs copies only closed runs and skips what is already there).
    execute format($q$ select array_agg(x.id) from %s x where x.started_at >= $1 $q$, v_runs) into v_ids using p_from;
    if v_ids is not null then
      client_key := c; source := 'ai_audit'; calls := 1;
      result := to_jsonb(core.record_ai_runs(c, v_ids)); return next;
    end if;

    -- Keepa: the catch-up copy re-reads the last week before the newest copied day.
    client_key := c; source := 'keepa'; calls := 1;
    result := to_jsonb(migration.bf_cu_keepa(c, current_date)); return next;
  end loop;
end $$;

revoke all on function migration.gap_fill_phase4(timestamptz) from public, anon, authenticated;
comment on function migration.gap_fill_phase4(timestamptz) is
  'Core Phase 4 gap fill (9 Dec 2026): passes legacy rows written since p_from through the core.record_* functions (which skip rows core already has) and re-runs the Keepa catch-up. Run by hand; safe to re-run.';
