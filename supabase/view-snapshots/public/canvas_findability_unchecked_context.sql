-- public.canvas_findability_unchecked_context (view) — live definition snapshot, do not apply
--   asin: character varying
--   catalog_added_at: timestamp with time zone
--   latest_skip_reason: text
--   latest_skip_detail: text
--   latest_skip_at: timestamp with time zone
CREATE OR REPLACE VIEW public.canvas_findability_unchecked_context AS
 SELECT cat.asin,
    cat.created_at AS catalog_added_at,
    s.reason AS latest_skip_reason,
    s.detail AS latest_skip_detail,
    s.skipped_at AS latest_skip_at
   FROM command.fmic_electric_catalog cat
     LEFT JOIN command.fmic_spec_findability_current f ON f.asin::text = cat.asin::text
     LEFT JOIN LATERAL ( SELECT k.reason,
            k.detail,
            k.skipped_at
           FROM command.fmic_spec_findability_skip k
          WHERE k.asin::text = cat.asin::text AND k.skipped_at > COALESCE(f.attempt_at, '-infinity'::timestamp with time zone)
          ORDER BY k.skipped_at DESC
         LIMIT 1) s ON true
  WHERE cat.buybox_seller IS NOT NULL;
