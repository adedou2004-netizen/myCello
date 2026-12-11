\set ON_ERROR_STOP 1
\encoding UTF8
-- Run only in a fresh, disposable PostgreSQL database.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema private;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('fixture.auth_user_id', true), '')::uuid
$$;
grant usage on schema auth to authenticated;

create table auth.users (
  id uuid primary key, email text, role text default 'authenticated',
  email_confirmed_at timestamptz default now(), is_anonymous boolean default false
);
create table public.users (
  id uuid primary key, auth_user_id uuid unique references auth.users on delete cascade,
  email text unique, username text unique, password_hash text,
  is_admin boolean, is_subscribed boolean, created_at timestamptz, updated_at timestamptz
);
create table public.memberships (
  auth_user_id uuid primary key references auth.users on delete cascade,
  plan text, access_source text, status text
);
create table public.children (
  id uuid primary key, user_id uuid references public.users on delete cascade
);
create table public.man_entries (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users,
  hanzi text, traditional_hanzi text, pinyin text, meaning_en text, entry_type text,
  part_of_speech text[], hsk_level smallint, sound_clue text, usage_note_en text,
  verification_status text, verified_at timestamptz, updated_at timestamptz
);
create table public.man_entry_components (entry_id uuid references public.man_entries);
create table public.man_entry_research (entry_id uuid references public.man_entries);
grant select, insert, update, delete on public.man_entries, public.man_entry_components,
  public.man_entry_research to authenticated, service_role;
alter table public.man_entries enable row level security;
create policy fixture_owner on public.man_entries for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create function public.get_man_published_lesson_catalog() returns jsonb
  language sql security definer set search_path = '' as $$ select '[]'::jsonb $$;
grant execute on function public.get_man_published_lesson_catalog() to anon, authenticated;

insert into auth.users (id,email) values
  ('00000000-0000-4000-8000-000000000001','parent@example.test'),
  ('00000000-0000-4000-8000-000000000002','owner@example.test');
insert into public.users (id,auth_user_id,email,username,is_admin,is_subscribed) values
  ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001','parent@example.test','existing-parent',false,true),
  ('00000000-0000-4000-8000-000000000012',null,'Collision@example.test','legacy-parent',false,false);
insert into public.memberships values ('00000000-0000-4000-8000-000000000001','premium','fixture','active');
insert into public.children values ('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000011');
insert into public.man_entries (id,user_id,hanzi,pinyin,meaning_en,entry_type) values
  ('00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000002','茶','chá','tea','character');

create function public.handle_new_auth_user() returns trigger language plpgsql as $$
begin
  insert into public.users (id, auth_user_id, email, username)
    values (new.id,new.id,new.email,new.id::text)
    on conflict (email) do update set auth_user_id = excluded.auth_user_id;
  insert into public.memberships values (new.id,'free','free','active') on conflict do nothing;
  return new;
end
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_auth_user();

create temp table cutover_baseline as
  select pg_get_triggerdef(oid) as trigger_sql from pg_trigger
  where tgrelid = 'auth.users'::regclass and tgname = 'on_auth_user_created';
create temp table cutover_grants as
  select c.relname, acl.grantee, acl.privilege_type, acl.is_grantable
  from pg_class c cross join lateral aclexplode(c.relacl) acl
  where c.oid in ('public.man_entries'::regclass, 'public.man_entry_components'::regclass, 'public.man_entry_research'::regclass);

\ir ../../supabase/migrations/20261203184414_vocabulary_verification.sql
\ir ../../supabase/migrations/20261208160000_add_application_membership.sql
\ir ../../supabase/migrations/20261208160100_enforce_application_membership.sql
\ir ../../supabase/migrations/20261208160200_enable_explicit_application_enrollment.sql

insert into auth.users (id,email) values
  ('00000000-0000-4000-8000-000000000003','learner@example.test'),
  ('00000000-0000-4000-8000-000000000004','new-parent@example.test'),
  ('00000000-0000-4000-8000-000000000005','collision@example.test'),
  ('00000000-0000-4000-8000-000000000008','second-learner@example.test'),
  ('00000000-0000-4000-8000-000000000009','expired@example.test'),
  ('00000000-0000-4000-8000-000000000010','revoked-invite@example.test');
insert into auth.users (id,email,email_confirmed_at,is_anonymous) values
  ('00000000-0000-4000-8000-000000000006','unconfirmed@example.test',null,false),
  ('00000000-0000-4000-8000-000000000007','anonymous@example.test',now(),true);

insert into private.man_invitations(auth_user_id, expires_at, revoked_at) values
  ('00000000-0000-4000-8000-000000000003', now() + interval '1 day', null),
  ('00000000-0000-4000-8000-000000000008', now() + interval '1 day', null),
  ('00000000-0000-4000-8000-000000000009', now() - interval '1 day', null),
  ('00000000-0000-4000-8000-000000000010', now() + interval '1 day', now());

do $$
begin
  if (select count(*) from public.users) <> 2 or (select count(*) from public.memberships) <> 1 then
    raise exception 'Shared Auth inserts must not project Mamie profiles or memberships';
  end if;
  if not exists (select 1 from public.children where id = '00000000-0000-4000-8000-000000000021'
    and user_id = '00000000-0000-4000-8000-000000000011') then
    raise exception 'Existing child link changed';
  end if;
end
$$;

set role authenticated;
select set_config('fixture.auth_user_id', '00000000-0000-4000-8000-000000000002', false);
do $$
begin
  if (select count(*) from public.man_entries) <> 1 then raise exception 'Existing owner read was removed'; end if;
  if has_table_privilege('public.man_members', 'SELECT')
    or has_table_privilege('public.man_vocabulary_submissions', 'SELECT')
    or has_function_privilege('public.provision_mamie_parent(uuid)', 'EXECUTE')
    or has_function_privilege('public.enroll_man_member(uuid)', 'EXECUTE')
    or has_function_privilege('public.enroll_mamie_parent(uuid)', 'EXECUTE')
    or has_function_privilege('public.get_man_account_status(uuid)', 'EXECUTE')
    or has_table_privilege((select c.oid from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'private' and c.relname = 'man_invitations'), 'SELECT')
    or has_function_privilege('public.get_man_intake_owner(uuid)', 'EXECUTE') then
    raise exception 'Application membership or submissions are exposed directly';
  end if;
  begin
    update public.man_entries set meaning_en = 'blocked';
    raise exception 'Direct dictionary edit succeeded';
  exception when insufficient_privilege then null;
  end;
  if has_table_privilege('public.man_entry_components', 'INSERT')
    or has_table_privilege('public.man_entry_research', 'DELETE') then
    raise exception 'Dictionary dependent writes are still granted';
  end if;
end
$$;
reset role;

set role anon;
select public.get_man_published_lesson_catalog();
do $$
begin
  if has_table_privilege('public.man_members', 'SELECT')
    or has_function_privilege('public.get_man_intake_owner(uuid)', 'EXECUTE') then
    raise exception 'Anonymous membership access is still granted';
  end if;
end
$$;
reset role;

set role service_role;
do $$
declare
  learner uuid := '00000000-0000-4000-8000-000000000003';
  parent uuid := '00000000-0000-4000-8000-000000000001';
  owner_id uuid := '00000000-0000-4000-8000-000000000002';
  other_parent uuid := '00000000-0000-4000-8000-000000000004';
  second_learner uuid := '00000000-0000-4000-8000-000000000008';
  pending_id uuid;
  approved_word uuid;
  word jsonb := '{"hanzi":"竹","pinyin":"zhú","meaning_en":"bamboo","entry_type":"character"}';
begin
  if public.get_man_account_status(learner) <> 'invited'
    or public.get_man_account_status(other_parent) <> 'not-enrolled'
    or public.enroll_man_member(other_parent)
    or public.enroll_man_member('00000000-0000-4000-8000-000000000009')
    or public.enroll_man_member('00000000-0000-4000-8000-000000000010') then
    raise exception 'Uninvited, expired, revoked or different identities were admitted';
  end if;
  if not public.enroll_man_member(learner) or not public.enroll_man_member(learner)
    or not public.enroll_man_member(second_learner)
    or public.enroll_man_member('00000000-0000-4000-8000-000000000006')
    or public.enroll_man_member('00000000-0000-4000-8000-000000000007') then
    raise exception 'Explicit myCello enrollment must be idempotent and require confirmed Auth';
  end if;
  if public.get_man_account_status(learner) <> 'enrolled'
    or public.get_man_account_status(second_learner) <> 'enrolled' then
    raise exception 'Invited fixture accounts did not independently enroll';
  end if;
  if public.get_man_intake_owner(learner) is distinct from owner_id
    or public.get_man_intake_owner(parent) is not null then
    raise exception 'Parent-only and learner-only memberships were not isolated';
  end if;
  if public.provision_mamie_parent(parent) is distinct from '00000000-0000-4000-8000-000000000011'::uuid
    or public.enroll_mamie_parent(other_parent) is distinct from other_parent
    or public.enroll_mamie_parent(other_parent) is distinct from other_parent
    or public.get_man_intake_owner(other_parent) is not null then
    raise exception 'Provisioning changed the existing parent ID or was not idempotent';
  end if;
  begin
    perform public.provision_mamie_parent('00000000-0000-4000-8000-000000000005');
    raise exception 'An email collision was automatically linked';
  exception when unique_violation then null;
  end;
  begin
    perform public.provision_mamie_parent('00000000-0000-4000-8000-000000000006');
    raise exception 'Unconfirmed parent was provisioned';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.provision_mamie_parent('00000000-0000-4000-8000-000000000007');
    raise exception 'Anonymous parent was provisioned';
  exception when insufficient_privilege then null;
  end;

  insert into public.man_members (auth_user_id,status) values (parent,'active');
  if public.get_man_intake_owner(parent) is distinct from owner_id then raise exception 'Dual membership was denied'; end if;
  update public.man_members set status = 'revoked' where auth_user_id = learner;
  if public.get_man_intake_owner(learner) is not null or public.enroll_man_member(learner)
    or public.get_man_account_status(learner) <> 'revoked' then
    raise exception 'Revoked membership was admitted or reactivated';
  end if;

  begin
    insert into public.man_entries (user_id,hanzi) values (learner,'竹');
    raise exception 'A different dictionary owner was allowed';
  exception when insufficient_privilege then null;
  end;
  pending_id := public.stage_man_learner_vocabulary(owner_id, word, '竹', 'zhu2');
  if public.stage_man_learner_vocabulary(owner_id, word, '竹', 'zhu2') is distinct from pending_id then
    raise exception 'Staging retry created a duplicate';
  end if;
  begin
    perform public.review_man_vocabulary_submission(pending_id, 1, parent, 'approve', word, word,
      '{"valid":true}', '{"confirmed":true}', '[]', null, '', '{}');
    raise exception 'A sibling account acquired administrator privileges';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.review_man_vocabulary_submission(pending_id, 1, owner_id, 'approve', word, word,
      '{"valid":true}', '{"confirmed":false}', '[]', null, '', '{}');
    raise exception 'A word was published before linguistic confirmation';
  exception when invalid_parameter_value then null;
  end;
  approved_word := (public.review_man_vocabulary_submission(pending_id, 1, owner_id, 'approve', word, word,
    '{"valid":true}', '{"confirmed":true}', '[]', null, '', '{}') ->> 'central_entry_id')::uuid;
  if approved_word is null or approved_word is distinct from
    (public.review_man_vocabulary_submission(pending_id, 1, owner_id, 'approve', word, word,
      '{"valid":true}', '{"confirmed":true}', '[]', null, '', '{}') ->> 'central_entry_id')::uuid
    or (select count(*) from public.man_entries where hanzi = '竹') <> 1 then
    raise exception 'Approval failed or a stale approval published a duplicate';
  end if;
end
$$;

-- Rollback rehearsal. Even with deployment flags enabled, restoring the legacy
-- trigger would block both self-enrollment RPCs at the database boundary.
reset role;
begin;
do $$
declare
  acl record;
begin
  execute (select trigger_sql from cutover_baseline);
  drop trigger require_man_dictionary_owner on public.man_entries;
  for acl in
    select * from cutover_grants where grantee = 'authenticated'::regrole
      and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')
  loop
    execute format('grant %s on public.%I to authenticated%s', acl.privilege_type, acl.relname,
      case when acl.is_grantable then ' with grant option' else '' end);
  end loop;
  if (select pg_get_triggerdef(oid) from pg_trigger where tgrelid = 'auth.users'::regclass
    and tgname = 'on_auth_user_created') is distinct from (select trigger_sql from cutover_baseline) then
    raise exception 'Legacy trigger definition changed during rollback';
  end if;
  if exists (
    (select * from cutover_grants)
    except
    (select c.relname, a.grantee, a.privilege_type, a.is_grantable
      from pg_class c cross join lateral aclexplode(c.relacl) a
      where c.oid in ('public.man_entries'::regclass, 'public.man_entry_components'::regclass, 'public.man_entry_research'::regclass))
  ) or has_table_privilege('authenticated', 'public.man_entries', 'TRUNCATE') then
    raise exception 'Rollback did not restore the fixture grants or widened TRUNCATE';
  end if;
end
$$;
set local role service_role;
do $$
begin
  begin
    perform public.enroll_man_member('00000000-0000-4000-8000-000000000003');
    raise exception 'myCello enrollment accepted the restored projection';
  exception when object_not_in_prerequisite_state then null;
  end;
  begin
    perform public.enroll_mamie_parent('00000000-0000-4000-8000-000000000004');
    raise exception 'Mamie enrollment accepted the restored projection';
  exception when object_not_in_prerequisite_state then null;
  end;
end
$$;
rollback;
reset role;

do $$
begin
  if not exists (select 1 from public.memberships where auth_user_id = '00000000-0000-4000-8000-000000000001'
    and plan = 'premium' and access_source = 'fixture' and status = 'active')
    or not exists (select 1 from public.users where id = '00000000-0000-4000-8000-000000000012' and auth_user_id is null)
    or exists (select 1 from public.users where auth_user_id in ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000008')) then
    raise exception 'Existing Mamie records changed or a learner acquired a Mamie profile';
  end if;
  if (select count(*) from public.man_vocabulary_submissions s join public.man_entries e on e.id = s.central_entry_id
      where s.status = 'approved' and e.hanzi = '竹') <> 1 then
    raise exception 'Rollback rehearsal did not preserve the approved submission and central word';
  end if;
end
$$;
