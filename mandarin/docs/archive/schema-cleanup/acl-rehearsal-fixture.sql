-- Synthetic roles and shared dependencies for the local ACL rehearsal.
-- The runner loads the audited table shapes, rules and routine definitions between sections.

-- SETUP
create role anon nologin;
create role authenticated nologin;
create role authenticator login noinherit;
create role service_role nologin bypassrls;
create role supabase_admin nologin;
grant anon, authenticated, service_role to authenticator with inherit false;
grant anon, authenticated to postgres with admin option;

-- DATABASE
grant usage, create on schema public to supabase_admin;
alter default privileges for role postgres in schema public
  grant all on tables to postgres, anon, authenticated, service_role;
alter default privileges for role supabase_admin in schema public
  grant all on tables to postgres, anon, authenticated, service_role;
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('fixture.auth_user_id', true), '')::uuid
$$;
create table auth.users (id uuid primary key);
create table public.acl_fixture_profiles (id uuid primary key references auth.users);
create table public.acl_fixture_children (id uuid primary key, parent_id uuid references public.acl_fixture_profiles);
alter table public.acl_fixture_children enable row level security;
revoke all on public.acl_fixture_profiles, public.acl_fixture_children from anon, authenticated;
grant select on public.acl_fixture_children to authenticated;
create policy fixture_own_child on public.acl_fixture_children to authenticated using (parent_id = auth.uid());

-- DATA
insert into auth.users values
  ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
insert into public.acl_fixture_profiles select id from auth.users;
insert into public.acl_fixture_children select id, id from public.acl_fixture_profiles;
insert into public.mandarin_entries (id, user_id, entry_type, simplified, meaning_en) values
  ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', 'character', '甲', 'first'),
  ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000002', 'character', '乙', 'second');
insert into public.mandarin_entry_links (user_id, parent_entry_id, child_entry_id, relationship) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000012', 'example_of');
insert into public.mandarin_exposures (user_id, entry_id, exposure_type) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000011', 'reading');
insert into public.mandarin_review_states (user_id, entry_id, skill_type) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000011', 'character_to_meaning');
insert into public.mandarin_review_events (user_id, entry_id, skill_type, result) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000011', 'character_to_meaning', 'fast_independent');
insert into public.mandarin_character_examples (character, simplified, meaning_en) values ('甲', '甲', 'first');
insert into public.memory_palace_cards (subject_type, subject_text, storage_path) values
  ('character', '甲', 'https://example.test/rehearsal-card.png');
insert into public.man_entries (id, user_id, hanzi, pinyin, meaning_en, entry_type) values
  ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', '甲', 'jiǎ', 'first', 'character');
insert into public.man_included_lessons (id, title, published_at) values
  ('00000000-0000-4000-8000-000000000021', 'Public fixture', now()),
  ('00000000-0000-4000-8000-000000000022', 'Unpublished fixture', null);
insert into public.man_included_lesson_words values
  ('00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000011', 1);
insert into public.vocabulary_cards (entry_id, subject_type, subject_text, storage_bucket, vocabulary_card_path, review_status, is_shared) values
  ('00000000-0000-4000-8000-000000000011', 'character', '甲', 'man_vocabularyCard', 'fixture.png', 'approved', true),
  ('00000000-0000-4000-8000-000000000011', 'character', '甲', 'man_vocabularyCard', 'draft.png', 'pending', false);

-- BEHAVIOR
begin;
set session authorization authenticator;
set local role anon;
do $$
declare
  palace_count integer := (select count(*) from public.memory_palace_cards);
  example_count integer := (select count(*) from public.mandarin_character_examples);
  card_count integer := (select count(subject_text) from public.vocabulary_cards);
  lesson_count integer := jsonb_array_length(public.get_man_published_lesson_catalog()->'lessons');
begin
  if palace_count <> 1 or example_count <> 1 or card_count <> 1 or lesson_count is distinct from 1 then
    raise exception 'Anonymous learner fixture read failed: palace %, examples %, approved cards %, lessons %, role %, card RLS %',
      palace_count, example_count, card_count, lesson_count, current_user, row_security_active('public.vocabulary_cards');
  end if;
  if has_table_privilege('public.mandarin_entries', 'SELECT')
    or has_function_privilege('public.stage_man_learner_vocabulary(uuid,jsonb,text,text)', 'EXECUTE') then
    raise exception 'Anonymous role can access a private fixture surface';
  end if;
end $$;
set local role authenticated;
set local fixture.auth_user_id = '00000000-0000-4000-8000-000000000001';
do $$
declare visible integer;
begin
  if (select count(*) from public.mandarin_entries) <> 1
    or (select count(*) from public.mandarin_entry_links) <> 1
    or (select count(*) from public.mandarin_review_states) <> 1
    or (select count(*) from public.acl_fixture_children) <> 1
    or not exists (select 1 from public.acl_fixture_children where parent_id = auth.uid())
    or has_function_privilege('public.stage_man_learner_vocabulary(uuid,jsonb,text,text)', 'EXECUTE') then
    raise exception 'Authenticated ownership boundary failed';
  end if;
  update public.mandarin_entries set meaning_en = 'fixture' where id = '00000000-0000-4000-8000-000000000011';
  get diagnostics visible = row_count;
  if visible <> 1 then raise exception 'Own dictionary update failed'; end if;
  update public.mandarin_entries set meaning_en = 'fixture' where id = '00000000-0000-4000-8000-000000000012';
  get diagnostics visible = row_count;
  if visible <> 0 then raise exception 'Cross-owner update succeeded'; end if;
end $$;
set local role service_role;
do $$
declare receipt uuid;
begin
  if (select count(*) from public.mandarin_entries) <> 2
    or (select count(*) from public.vocabulary_cards) <> 2
    or (select count(*) from public.acl_fixture_children) <> 2 then
    raise exception 'Service role fixture reads failed';
  end if;
  select public.stage_man_learner_vocabulary(
    '00000000-0000-4000-8000-000000000001',
    '{"hanzi":"乙","pinyin":"yǐ","meaning_en":"second","entry_type":"character"}'::jsonb, '乙', 'yi3'
  ) into receipt;
  if receipt is null or not exists (
    select 1 from public.man_vocabulary_submissions where id = receipt and status = 'pending'
  ) then raise exception 'Service staging RPC did not create a synthetic pending receipt'; end if;
end $$;
reset session authorization;
rollback;
