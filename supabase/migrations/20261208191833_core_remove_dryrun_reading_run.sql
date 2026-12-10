-- Removes one empty core.reading_run left by a manual check of core.record_keepa_days on 8 Dec 2026 (no rows
-- point to it). Deletes one row: approved by Brian Watson 8 Dec 2026 ("delete dryrun").
-- Applied: production, 8 Dec 2026 19:18 UTC, by Claude (version 20261208191833).
-- Undo: not needed (the row held no data).
delete from core.reading_run r
where r.id = '28c71d5c-d0b2-48bc-99e6-c31d614f5f00' and r.legacy_run_key like 'dryrun_check:%'
  and not exists (select 1 from core.rank_rating_observation x where x.reading_run_id = r.id)
  and not exists (select 1 from core.price_observation x where x.reading_run_id = r.id);
