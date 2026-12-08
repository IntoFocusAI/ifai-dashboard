-- ledlenser.canvas_ai_error_calls (view) — live definition snapshot, do not apply
--   id: uuid
--   audit_run_id: uuid
--   sim_id: integer
--   engine: text
--   pattern_key: text
--   label: text
--   stored_at: timestamp with time zone
--   marked_at: timestamp with time zone
CREATE OR REPLACE VIEW ledlenser.canvas_ai_error_calls AS
 SELECT m.simulation_id AS id,
    m.audit_run_id,
    m.sim_id,
    m.engine,
    m.pattern_key,
    p.label,
    m.stored_at,
    m.marked_at
   FROM command.ai_engine_error_marks m
     JOIN command.ai_engine_error_patterns p ON p.pattern_key = m.pattern_key
  WHERE m.client_key = 'ledlenser'::text;
