-- Install after the membership cutover. App deployments still control whether
-- their explicit self-enrollment endpoints are enabled.
begin;

create function private.require_application_enrollment_cutover()
returns void
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid = 'auth.users'::regclass and not tgisinternal
      and (tgname = 'on_auth_user_created'
        or tgfoid = pg_catalog.to_regprocedure('public.handle_new_auth_user()'))
  ) then
    raise exception 'Application enrollment cutover has not completed' using errcode = '55000';
  end if;
end
$$;

revoke all on function private.require_application_enrollment_cutover() from public, anon, authenticated, service_role;

create table private.man_invitations (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  redeemed_at timestamptz
);
alter table private.man_invitations enable row level security;
revoke all on private.man_invitations from public, anon, authenticated, service_role;

create function public.get_man_account_status(p_auth_user_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when not exists (select 1 from auth.users where id = p_auth_user_id
      and email_confirmed_at is not null and role = 'authenticated' and is_anonymous is not true)
      then 'confirmation-required'
    when exists (select 1 from public.man_members where auth_user_id = p_auth_user_id and status = 'revoked')
      then 'revoked'
    when exists (select 1 from public.man_members where auth_user_id = p_auth_user_id and status = 'active')
      then 'enrolled'
    when exists (select 1 from private.man_invitations where auth_user_id = p_auth_user_id
      and revoked_at is null and redeemed_at is null and expires_at > now())
      then 'invited'
    else 'not-enrolled'
  end;
$$;
revoke all on function public.get_man_account_status(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_man_account_status(uuid) to service_role;

create function public.enroll_man_member(p_auth_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_status text;
begin
  perform private.require_application_enrollment_cutover();
  -- Serialize redemption and invitation revocation for the verified identity.
  perform 1 from private.man_invitations where auth_user_id = p_auth_user_id for update;
  account_status := public.get_man_account_status(p_auth_user_id);
  if account_status = 'enrolled' then return true; end if;
  if account_status <> 'invited' then return false; end if;

  insert into public.man_members(auth_user_id, status)
    values (p_auth_user_id, 'active') on conflict (auth_user_id) do nothing;
  if not found then return public.get_man_account_status(p_auth_user_id) = 'enrolled'; end if;
  update private.man_invitations set redeemed_at = now() where auth_user_id = p_auth_user_id;
  return true;
end
$$;

create function public.enroll_mamie_parent(p_auth_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_application_enrollment_cutover();
  return public.provision_mamie_parent(p_auth_user_id);
end
$$;

revoke all on function public.enroll_man_member(uuid), public.enroll_mamie_parent(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.enroll_man_member(uuid), public.enroll_mamie_parent(uuid) to service_role;

commit;
