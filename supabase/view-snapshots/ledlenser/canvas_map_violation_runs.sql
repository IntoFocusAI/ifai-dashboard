-- ledlenser.canvas_map_violation_runs (view) — live definition snapshot, do not apply
--   asin: text
--   channel: text
--   below_since: timestamp with time zone
--   history_from: timestamp with time zone
--   started_before_history: boolean
--   below_days_30d: numeric
--   tracked_days_30d: numeric
--   computed_at: timestamp with time zone
CREATE OR REPLACE VIEW ledlenser.canvas_map_violation_runs AS
 SELECT asin,
    channel,
    below_since,
    history_from,
    started_before_history,
    below_days_30d,
    tracked_days_30d,
    computed_at
   FROM private.mv__ledlenser__mv_map_violation_runs() mv__ledlenser__mv_map_violation_runs(asin, channel, below_since, history_from, started_before_history, below_days_30d, tracked_days_30d, computed_at);
