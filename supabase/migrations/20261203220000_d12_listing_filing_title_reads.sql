-- NOT APPLIED. Brian Watson applies it (additive; Brian Magazu approved the D-12 method 1 Dec 2026).
--
-- D-12 repeatable miscategorization, Watson's part: the listing read view and the stored title
-- reads (docs/proposals/d12-repeatable-miscategorization.md, Check 2; TDD section 20).
--
-- What it changes
--   ADDITIVE ONLY. It creates one table and two views and changes nothing that exists.
--
--   1. table public.listing_title_reads: one stored title read per listing, input and prompt.
--      A language model (run by the Toolbelt wrench docs/toolbelt-wrenches/d12_title_read.js) reads
--      the title, the Amazon category and the filed product type, and answers what the product is,
--      the words in the title that say so, the Amazon product type that fits best and whether the
--      filed type can hold it. The answer is stored so the dashboard figure does not change between
--      visits. A listing is read again only when its title, Amazon category or product type changes
--      (input_hash) or IntoFocus moves to a new prompt_version or model.
--        client_key       the client's set-aside key (fmic, ledlenser), as public.issue_set_asides
--        asin             the Amazon listing
--        input_hash       sha256 of title, Amazon category ID and product type at read time (the
--                         views below compute it; the wrench copies it)
--        title, product_type, amazon_category_id, amazon_category   what the model was shown
--        read_status      'read' (answer kept) or 'discarded' (answer thrown away; discard_reason
--                         says why, for example the quoted words are not in the title). A discarded
--                         row stops the job asking again for the same input and prompt.
--        what_it_is       the product in a few words
--        quoted_words     the exact words of the title that say so. The check constraint makes the
--                         database refuse a 'read' row whose words are not in the stored title.
--        best_type        the Amazon product type that fits best (for example GUITARS)
--        fits_filed_type  yes, no or unsure
--        model, prompt_version, source_ref (the Toolbelt sub-chat that answered), read_at
--      Unique per (client_key, asin, input_hash, model, prompt_version): a rerun of the same input
--      updates the row instead of adding one.
--      Policy client_read, the same rule as public.issue_set_asides (1.6 lockdown, 20261123130100):
--      a signed-in member reads only their own client's rows; staff read every client; anon reads
--      nothing. No write policy and no write grant for signed-in users: only the fill job writes,
--      through a backend connection (service_role or the Toolbelt Supabase connection).
--
--   2. views public.canvas_listing_filing (Fender, command.fmic_listing_content) and
--      ledlenser.canvas_listing_filing (Ledlenser, ledlenser.listing_content): one row per tracked
--      listing, for Check 1 (the shelf check) and Check 2.
--        asin, title, product_type (Keepa product_type_name, for example GUITARS),
--        product_type_code (Keepa's number), amazon_category (the narrowest Amazon category, for
--        example Solid Body: the last step of category_path), amazon_category_id, amazon_category_path
--        (for example Musical Instruments > Guitars > Electric Guitars > Solid Body), checked_at,
--        input_hash, and the newest kept title read for the current input (title_read_* columns,
--        null until the job has read it).
--      Client isolation (20261123130100): security_invoker = true, so the caller's row policies on
--      the listing tables and on public.listing_title_reads apply; SELECT for authenticated only,
--      nothing for anon or PUBLIC. The same columns for every client.
--
-- input_hash is defined once, here: sha256 (hex) of title, amazon_category_id and product_type as
-- the view shows them, joined by a newline, a null as an empty string.
--
-- Not applied to the SANDBOX, MIRROR or CLAUDE copies: SANDBOX lacks private.can_read_set_aside_client
-- (as with 20261203120000), and the fill job writes to production only.
--
-- Check after applying (expect: f, t, f, t, f, t, t):
--   select has_table_privilege('anon', 'public.listing_title_reads', 'select'),
--          has_table_privilege('authenticated', 'public.listing_title_reads', 'select'),
--          has_table_privilege('authenticated', 'public.listing_title_reads', 'insert'),
--          (select relrowsecurity from pg_class where oid = 'public.listing_title_reads'::regclass),
--          has_table_privilege('anon', 'public.canvas_listing_filing', 'select'),
--          has_table_privilege('authenticated', 'public.canvas_listing_filing', 'select'),
--          has_table_privilege('authenticated', 'ledlenser.canvas_listing_filing', 'select');
--   and, signed in as staff: select count(*) from public.canvas_listing_filing;  (about 3,800)
--                            select count(*) from ledlenser.canvas_listing_filing; (about 940)
--
-- Undo (nothing else depends on these; the wrench is not created until this is applied):
--   drop view if exists public.canvas_listing_filing;
--   drop view if exists ledlenser.canvas_listing_filing;
--   drop table if exists public.listing_title_reads;
--   notify pgrst, 'reload schema';

begin;

-- 1. Stored title reads ---------------------------------------------------------------------------

create table public.listing_title_reads (
  id uuid primary key default gen_random_uuid(),
  client_key text not null references public.set_aside_clients(client_key),
  asin text not null check (asin ~ '^[A-Z0-9]{10}$'),
  input_hash text not null check (input_hash ~ '^[0-9a-f]{64}$'),
  -- What the model was shown.
  title text not null check (char_length(title) between 1 and 2000),
  product_type text check (product_type is null or char_length(product_type) <= 120),
  amazon_category_id bigint,
  amazon_category text check (amazon_category is null or char_length(amazon_category) <= 300),
  -- The answer.
  read_status text not null check (read_status in ('read', 'discarded')),
  discard_reason text check (discard_reason is null or char_length(discard_reason) <= 300),
  what_it_is text check (what_it_is is null or char_length(what_it_is) between 1 and 200),
  quoted_words text check (quoted_words is null or char_length(quoted_words) between 1 and 200),
  best_type text check (best_type is null or best_type ~ '^[A-Z0-9_]{2,80}$'),
  fits_filed_type text check (fits_filed_type is null or fits_filed_type in ('yes', 'no', 'unsure')),
  -- How it was read.
  model text not null check (char_length(model) between 1 and 120),
  prompt_version text not null check (prompt_version ~ '^[a-z0-9._-]{1,60}$'),
  source_ref text check (source_ref is null or char_length(source_ref) <= 200),
  read_at timestamptz not null default now(),
  -- A kept answer is complete, and its quoted words are in the title it read (exact substring).
  constraint listing_title_reads_read_complete check (
    read_status <> 'read' or (
      what_it_is is not null and quoted_words is not null and best_type is not null
      and fits_filed_type is not null and strpos(title, quoted_words) > 0)),
  constraint listing_title_reads_discard_reason check (
    read_status <> 'discarded' or discard_reason is not null),
  constraint listing_title_reads_one_per_input
    unique (client_key, asin, input_hash, model, prompt_version)
);

create index listing_title_reads_current_idx
  on public.listing_title_reads (client_key, asin, input_hash, read_at desc)
  where read_status = 'read';

comment on table public.listing_title_reads is
  'D-12 Check 2: one stored model read per listing title, input (input_hash), model and prompt version. Filled by the Toolbelt wrench d12_title_read; read through canvas_listing_filing.';
comment on column public.listing_title_reads.input_hash is
  'sha256 hex of title, amazon_category_id and product_type joined by a newline (null as empty), as computed by canvas_listing_filing.';
comment on column public.listing_title_reads.quoted_words is
  'The exact words of the title that say what the product is. A read row is refused unless they are in title.';
comment on column public.listing_title_reads.read_status is
  'read: answer kept. discarded: answer thrown away (discard_reason), kept so the job does not ask again for the same input.';

alter table public.listing_title_reads enable row level security;

create policy client_read on public.listing_title_reads
  for select to authenticated
  using (private.can_read_set_aside_client(client_key));

revoke all on table public.listing_title_reads from anon, authenticated, public;
grant select on table public.listing_title_reads to authenticated;
grant all on table public.listing_title_reads to service_role;

-- 2. Listing read views ---------------------------------------------------------------------------

create or replace view public.canvas_listing_filing
with (security_invoker = true) as
with l as (
  select c.asin::text as asin,
    nullif(btrim(c.title), '') as title,
    nullif(btrim(c.product_type_name), '') as product_type,
    c.product_type_code,
    nullif(btrim(regexp_replace(c.category_path, '^.* > ', '')), '') as amazon_category,
    c.category_id as amazon_category_id,
    nullif(btrim(c.category_path), '') as amazon_category_path,
    c.checked_at
  from command.fmic_listing_content c
), h as (
  select l.*,
    encode(sha256(convert_to(
      coalesce(l.title, '') || E'\n' || coalesce(l.amazon_category_id::text, '') || E'\n'
        || coalesce(l.product_type, ''), 'UTF8')), 'hex') as input_hash
  from l
)
select h.asin, h.title, h.product_type, h.product_type_code, h.amazon_category,
  h.amazon_category_id, h.amazon_category_path, h.checked_at, h.input_hash,
  r.what_it_is as title_read_what_it_is,
  r.quoted_words as title_read_quoted_words,
  r.best_type as title_read_best_type,
  r.fits_filed_type as title_read_fits_filed_type,
  r.model as title_read_model,
  r.prompt_version as title_read_prompt_version,
  r.read_at as title_read_at
from h
left join lateral (
  select t.what_it_is, t.quoted_words, t.best_type, t.fits_filed_type, t.model, t.prompt_version, t.read_at
  from public.listing_title_reads t
  where t.client_key = 'fmic' and t.asin = h.asin and t.input_hash = h.input_hash
    and t.read_status = 'read'
  order by t.read_at desc
  limit 1
) r on true;

comment on view public.canvas_listing_filing is
  'Fender listings: title, Amazon product type, Amazon category (ID and path) and the newest stored title read for the current input. D-12 shelf check and title read.';

revoke all on table public.canvas_listing_filing from anon, public;
grant select on table public.canvas_listing_filing to authenticated;
grant all on table public.canvas_listing_filing to service_role;

create or replace view ledlenser.canvas_listing_filing
with (security_invoker = true) as
with l as (
  select c.asin::text as asin,
    nullif(btrim(c.title), '') as title,
    nullif(btrim(c.product_type_name), '') as product_type,
    c.product_type_code,
    nullif(btrim(regexp_replace(c.category_path, '^.* > ', '')), '') as amazon_category,
    c.category_id as amazon_category_id,
    nullif(btrim(c.category_path), '') as amazon_category_path,
    c.checked_at
  from ledlenser.listing_content c
), h as (
  select l.*,
    encode(sha256(convert_to(
      coalesce(l.title, '') || E'\n' || coalesce(l.amazon_category_id::text, '') || E'\n'
        || coalesce(l.product_type, ''), 'UTF8')), 'hex') as input_hash
  from l
)
select h.asin, h.title, h.product_type, h.product_type_code, h.amazon_category,
  h.amazon_category_id, h.amazon_category_path, h.checked_at, h.input_hash,
  r.what_it_is as title_read_what_it_is,
  r.quoted_words as title_read_quoted_words,
  r.best_type as title_read_best_type,
  r.fits_filed_type as title_read_fits_filed_type,
  r.model as title_read_model,
  r.prompt_version as title_read_prompt_version,
  r.read_at as title_read_at
from h
left join lateral (
  select t.what_it_is, t.quoted_words, t.best_type, t.fits_filed_type, t.model, t.prompt_version, t.read_at
  from public.listing_title_reads t
  where t.client_key = 'ledlenser' and t.asin = h.asin and t.input_hash = h.input_hash
    and t.read_status = 'read'
  order by t.read_at desc
  limit 1
) r on true;

comment on view ledlenser.canvas_listing_filing is
  'Ledlenser listings: title, Amazon product type, Amazon category (ID and path) and the newest stored title read for the current input. D-12 shelf check and title read.';

revoke all on table ledlenser.canvas_listing_filing from anon, public;
grant select on table ledlenser.canvas_listing_filing to authenticated;
grant all on table ledlenser.canvas_listing_filing to service_role;

commit;
