begin;

create table public.man_members (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null check (status in ('active', 'revoked')),
  enrolled_at timestamptz not null default now()
);

alter table public.man_members enable row level security;
revoke all on public.man_members from public, anon, authenticated, service_role;
grant select, insert, update on public.man_members to service_role;

create table private.man_dictionary_owner (
  singleton boolean primary key default true check (singleton),
  auth_user_id uuid not null references auth.users(id) on delete restrict
);

alter table private.man_dictionary_owner enable row level security;
revoke all on private.man_dictionary_owner from public, anon, authenticated, service_role;

-- Capture the existing owner without embedding a production identity in source.
do $$
declare
  canonical uuid;
begin
  lock table public.man_entries in share row exclusive mode;
  select user_id into canonical from public.man_entries limit 1;
  if canonical is null or exists (
    select 1 from public.man_entries where user_id is distinct from canonical
  ) then
    raise exception 'Expected exactly one existing Mandarin dictionary owner';
  end if;
  insert into private.man_dictionary_owner (auth_user_id) values (canonical);
end
$$;

create function public.get_man_intake_owner(p_auth_user_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  canonical uuid;
begin
  if not exists (
    select 1 from public.man_members
    where auth_user_id = p_auth_user_id and status = 'active'
  ) then
    return null;
  end if;

  select auth_user_id into canonical from private.man_dictionary_owner where singleton;
  if canonical is null then
    raise exception 'Mandarin dictionary owner is not configured';
  end if;
  return canonical;
end
$$;

revoke all on function public.get_man_intake_owner(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_man_intake_owner(uuid) to service_role;

-- Explicit, trusted Mamie Lemonde enrollment. The caller authorizes the
-- enrollment separately and supplies the verified Auth UUID.
create function public.provision_mamie_parent(p_auth_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_email text;
  profile_id uuid;
begin
  select lower(btrim(email)) into account_email
  from auth.users
  where id = p_auth_user_id and email_confirmed_at is not null
    and role = 'authenticated' and is_anonymous is not true
  for update;

  if nullif(account_email, '') is null then
    raise exception 'Confirmed parent identity required' using errcode = '42501';
  end if;

  select id into profile_id from public.users where auth_user_id = p_auth_user_id;
  if profile_id is null then
    if exists (select 1 from public.users where lower(btrim(email)) = account_email) then
      raise exception 'Existing parent profile requires manual reconciliation' using errcode = '23505';
    end if;

    insert into public.users (id, auth_user_id, email, username, password_hash,
      is_admin, is_subscribed, created_at, updated_at)
    values (p_auth_user_id, p_auth_user_id, account_email,
      'parent_' || replace(p_auth_user_id::text, '-', ''), null, false, false, now(), now())
    returning id into profile_id;
  end if;

  insert into public.memberships (auth_user_id, plan, access_source, status)
  values (p_auth_user_id, 'free', 'free', 'active')
  on conflict (auth_user_id) do nothing;
  return profile_id;
end
$$;

revoke all on function public.provision_mamie_parent(uuid) from public, anon, authenticated, service_role;
grant execute on function public.provision_mamie_parent(uuid) to service_role;

commit;
