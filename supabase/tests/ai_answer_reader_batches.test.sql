-- A-12 Batch API job (20261208153351): the batch log is backend only; the queue function returns the same
-- calls as the wrench's query, leaves out in-flight and already-read calls, re-reads with force, and only
-- service_role can run it.
\set ON_ERROR_STOP 1

begin;

delete from command.ai_answer_readings;
-- The snapshot fixture has no stored calls, so inside this transaction the backend view reads a small table
-- of made-up calls with the same columns (rolled back at the end).
create table public.a12_fake_calls as select * from command.ai_answer_reader_calls limit 0;
insert into public.a12_fake_calls (client_key, call_source, call_id, prompt_key, prompt_text, prompt_kind, engine,
  call_status, answer_text, called_at, question_type)
values
  ('fender', 'history_run', '00000000-0000-0000-0000-00000000a001', 'p01', 'Best amp?', null, 'chatgpt', 'answered', 'Get the Boss Katana.', now() - interval '1 day', 'unbranded_discovery'),
  ('fender', 'api_run', '00000000-0000-0000-0000-00000000a002', 'p01', 'Best amp?', null, 'claude_api', 'answered', 'Get the Boss Katana.', now() - interval '10 days', 'unbranded_discovery'),
  ('ledlenser', 'api_run', '00000000-0000-0000-0000-00000000a003', 'l01', 'Best lamp?', null, 'gemini_api', 'answered', 'Ledlenser H7R.', now() - interval '5 days', 'branded_consideration'),
  ('fender', 'api_run', '00000000-0000-0000-0000-00000000a004', 'p02', 'Fact?', null, 'gemini_api', 'answered', 'A fact.', now() - interval '5 days', 'product_fact'),
  ('fender', 'api_run', '00000000-0000-0000-0000-00000000a005', 'p03', 'Probe?', 'probe', 'gemini_api', 'answered', 'Probe.', now() - interval '5 days', 'unbranded_discovery'),
  ('fender', 'api_run', '00000000-0000-0000-0000-00000000a006', 'p01', 'Best amp?', null, 'gemini_api', 'error', null, now() - interval '5 days', 'unbranded_discovery'),
  ('fender', 'api_run', '00000000-0000-0000-0000-00000000a007', 'p01', 'Best amp?', null, 'grok_api', 'answered', 'Old.', now() - interval '40 days', 'unbranded_discovery');
create or replace view command.ai_answer_reader_calls with (security_invoker = true) as select * from public.a12_fake_calls;

-- The 30-day queue: the three answered counted calls (not the fact, the probe, the error or the 40-day-old
-- call), the last 3 days first.
do $$ begin
  if (select array_agg(call_id) from command.ai_answer_reader_queue('rules-x', 30)) is distinct from
     array['00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000a002', '00000000-0000-0000-0000-00000000a003'] then
    raise exception 'queue order or contents wrong: %', (select array_agg(call_id) from command.ai_answer_reader_queue('rules-x', 30));
  end if;
  if (select count(*) from command.ai_answer_reader_queue('rules-x', 90)) <> 4 then
    raise exception 'a wider window should take the 40-day-old call';
  end if;
  if (select count(*) from command.ai_answer_reader_queue('rules-x', 30, array['ledlenser'])) <> 1 then
    raise exception 'client filter wrong';
  end if;
end $$;

-- Expected queue (as owner): every answered call of a counted type, probes left out (no time filter here,
-- the call ids pin the set).
create temporary table expect_q as
select client_key, call_source, call_id from command.ai_answer_reader_calls
where call_status = 'answered' and prompt_kind is distinct from 'probe'
  and question_type in ('unbranded_discovery', 'branded_consideration', 'brand_associated_discovery');

do $$
declare ids text[]; n int; first_key text; got record;
begin
  select array_agg(call_id) into ids from expect_q;
  

  -- All due, none read yet.
  select count(*) into n from command.ai_answer_reader_queue('rules-x', 30, null, ids, p_limit => 5000);
  if n <> (select count(*) from expect_q) then raise exception 'queue % <> expected %', n, (select count(*) from expect_q); end if;

  -- Hashes are the wrench's: SHA-256 of the answer, and of type|question|answer.
  select * into got from command.ai_answer_reader_queue('rules-x', 30, null, ids, p_limit => 1);
  if got.h <> (select encode(sha256(convert_to(coalesce(c.answer_text, ''), 'UTF8')), 'hex') from command.ai_answer_reader_calls c
               where c.client_key = got.client_key and c.call_source = got.call_source and c.call_id = got.call_id)
     or got.ih <> encode(sha256(convert_to(coalesce(got.question_type, '') || '|' || coalesce(got.prompt_text, '') || '|'
                   || coalesce(got.answer_text, ''), 'UTF8')), 'hex') then
    raise exception 'queue hashes differ from the wrench';
  end if;

  -- p_skip leaves an in-flight call out.
  first_key := got.client_key || '/' || got.call_source || '/' || got.call_id;
  select count(*) into n from command.ai_answer_reader_queue('rules-x', 30, null, ids, p_skip => array[first_key], p_limit => 5000);
  if n <> (select count(*) from expect_q) - 1 then raise exception 'p_skip did not leave the in-flight call out'; end if;

  -- A finished reading of the same answer is not due; force brings it back; a reading under the same rules of
  -- the same input is offered for reuse to the other calls with that input.
  insert into command.ai_answer_readings (client_key, call_source, call_id, answer_hash, status, pick, pick_rule, model,
    reader_version, rules_version, input_hash)
  values (got.client_key, got.call_source, got.call_id, got.h, 'read', 'no_clear_pick', 3, 'claude-haiku-5-5', 'v4-batch', 'rules-x', got.ih);
  select count(*) into n from command.ai_answer_reader_queue('rules-x', 30, null, ids, p_limit => 5000);
  if n <> (select count(*) from expect_q) - 1 then raise exception 'a read call is still due'; end if;
  if (select reusable->>'call_id' from command.ai_answer_reader_queue('rules-x', 30, null, ids, p_limit => 5000)
      where call_id = '00000000-0000-0000-0000-00000000a002') is distinct from got.call_id
     or (select reusable from command.ai_answer_reader_queue('rules-x', 30, null, ids, p_reuse => false, p_limit => 5000)
      where call_id = '00000000-0000-0000-0000-00000000a002') is not null
     or (select reusable from command.ai_answer_reader_queue('rules-z', 30, null, ids, p_limit => 5000)
      where call_id = '00000000-0000-0000-0000-00000000a002') is not null then
    raise exception 'reuse of the same input under the same rules is wrong';
  end if;
  select count(*) into n from command.ai_answer_reader_queue('rules-x', 30, null, array[got.call_id], p_force => true);
  if n <> 1 then raise exception 'force did not bring a read call back'; end if;
  -- With rules refresh, a row read under other rules is due again.
  select count(*) into n from command.ai_answer_reader_queue('rules-y', 30, null, ids, p_rules_refresh => true, p_limit => 5000);
  if n <> (select count(*) from expect_q) then raise exception 'rules refresh did not re-queue the read call'; end if;
  -- A failed reading under 3 attempts is due only 20 minutes after it was saved.
  update command.ai_answer_readings set status = 'failed', pick = null, pick_rule = null, attempts = 1, read_at = now();
  select count(*) into n from command.ai_answer_reader_queue('rules-x', 30, null, ids, p_limit => 5000);
  if n <> (select count(*) from expect_q) - 1 then raise exception 'a just-failed reading is due at once'; end if;
  update command.ai_answer_readings set read_at = now() - interval '21 minutes';
  select count(*) into n from command.ai_answer_reader_queue('rules-x', 30, null, ids, p_limit => 5000);
  if n <> (select count(*) from expect_q) then raise exception 'a failed reading is not retried'; end if;
  -- Paging covers the queue without overlap.
  if (select count(distinct call_id) from (
        select call_id from command.ai_answer_reader_queue('rules-x', 30, null, ids, p_limit => 1, p_offset => 0)
        union all
        select call_id from command.ai_answer_reader_queue('rules-x', 30, null, ids, p_limit => 1, p_offset => 1)) x) <> 2 then
    raise exception 'paging overlaps';
  end if;
end $$;

-- The batch log takes a batch with its items.
insert into command.ai_answer_reader_batches (anthropic_batch_id, kind, rules_version, reader_version, request_count, items)
values ('msgbatch_test_1', 'first', 'rules-x', 'v4-batch', 1, '[{"cid":"r0"}]');
do $$ begin
  begin
    insert into command.ai_answer_reader_batches (anthropic_batch_id, kind, rules_version, reader_version, request_count, items)
    values ('msgbatch_test_1', 'first', 'rules-x', 'v4-batch', 1, '[]');
    raise exception 'a batch id was stored twice';
  exception when unique_violation then null;
  end;
end $$;

-- Backend only.
do $$ begin
  if has_table_privilege('anon', 'command.ai_answer_reader_batches', 'select')
     or has_table_privilege('authenticated', 'command.ai_answer_reader_batches', 'select')
     or not has_table_privilege('service_role', 'command.ai_answer_reader_batches', 'insert')
     or not has_table_privilege('service_role', 'command.ai_answer_reader_batches', 'update') then
    raise exception 'batch log grants wrong';
  end if;
  if has_function_privilege('anon', 'command.ai_answer_reader_queue(text,integer,text[],text[],boolean,boolean,boolean,text[],integer,integer)', 'execute')
     or has_function_privilege('authenticated', 'command.ai_answer_reader_queue(text,integer,text[],text[],boolean,boolean,boolean,text[],integer,integer)', 'execute')
     or not has_function_privilege('service_role', 'command.ai_answer_reader_queue(text,integer,text[],text[],boolean,boolean,boolean,text[],integer,integer)', 'execute') then
    raise exception 'queue function grants wrong';
  end if;
end $$;

rollback;
