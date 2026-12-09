-- A-12 brand family additions and one never-merge rule (Brian Magazu / PM38, 9 Dec 2026, after PR 470).
-- https://intofocusai.slack.com/archives/D0BTDQQDVJB/p1796849363200669?thread_ts=1796670985.409909&cid=D0BTDQQDVJB
--
-- What it changes (data only, rows added; no table, function or existing row changes):
--   command.client_brand_family
--     fender:    Squire, V.C. Squier, V.C. Squier Company  (spellings of Squier seen in readings)
--     ledlenser: LEDLens                                   (typo of Ledlenser seen in readings)
--   command.brand_alias_rules
--     ledlenser: "different" rule LuminAID / Luminair. Luminar, LuminAID and Luminaire are separate
--     brands, so "Luminair" stays its own rival (undoes the automatic merge from PR 470).
-- Effect: picks of these family names count as the client's wins when figures are computed.
-- The rival rule only renames a loss, so no win changes from it.
-- Re-runnable: each insert skips a row that already exists.
--
-- Applied: 9 Dec 2026 by an agent for Brian Watson (his OK in session), via Toolbelt apply_migration.
--
-- Undo:
--   delete from command.client_brand_family
--    where added_by = 'migration 20261209205057 (Magazu/PM38 9 Dec)';
--   delete from command.brand_alias_rules
--    where added_by = 'migration 20261209205057 (Magazu/PM38 9 Dec)';

insert into command.client_brand_family (client_key, brand, added_by)
select v.client_key, v.brand, 'migration 20261209205057 (Magazu/PM38 9 Dec)'
from (values
  ('fender', 'Squire'),
  ('fender', 'V.C. Squier'),
  ('fender', 'V.C. Squier Company'),
  ('ledlenser', 'LEDLens')
) as v(client_key, brand)
where not exists (
  select 1 from command.client_brand_family f
  where f.client_key = v.client_key
    and f.brand_key = btrim(regexp_replace(lower(v.brand), '[^a-z0-9]+', ' ', 'g'))
);

insert into command.brand_alias_rules (client_key, rule, brand, alias, added_by)
select 'ledlenser', 'different', 'LuminAID', 'Luminair', 'migration 20261209205057 (Magazu/PM38 9 Dec)'
where not exists (
  select 1 from command.brand_alias_rules r
  where r.client_key = 'ledlenser'
    and ((r.brand_key = 'luminaid' and r.alias_key = 'luminair')
      or (r.brand_key = 'luminair' and r.alias_key = 'luminaid'))
);
