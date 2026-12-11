-- Apply only after the guarded Mamie Lemonde bridge and legacy signup
-- closure are live, the automatic paths are paused, and the owner approves.
begin;

lock table public.man_entries in share row exclusive mode;
do $$
declare
  canonical uuid;
begin
  if not exists (
    select 1 from pg_trigger
    where tgrelid = 'auth.users'::regclass and tgname = 'on_auth_user_created'
      and tgfoid = 'public.handle_new_auth_user()'::regprocedure and not tgisinternal
  ) then
    raise exception 'Legacy Auth trigger changed before cutover';
  end if;

  if exists (
    select 1 from public.users u
    join auth.users a on a.id = u.auth_user_id
    where a.email_confirmed_at is not null and not exists (
      select 1 from public.memberships m where m.auth_user_id = u.auth_user_id
    )
  ) then
    raise exception 'An existing Mamie profile has no membership';
  end if;

  select auth_user_id into strict canonical from private.man_dictionary_owner where singleton;
  if not exists (select 1 from public.man_entries where user_id = canonical)
    or exists (select 1 from public.man_entries where user_id is distinct from canonical) then
    raise exception 'Mandarin dictionary owner changed before cutover';
  end if;
end
$$;

-- Preserve the legacy profile and membership rows. Future shared Auth
-- identities require an explicit app-specific enrollment.
drop trigger on_auth_user_created on auth.users;

revoke insert, update, delete, truncate on public.man_entries,
  public.man_entry_components, public.man_entry_research from public, anon, authenticated;

create function private.require_man_dictionary_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from private.man_dictionary_owner where singleton and auth_user_id = new.user_id
  ) then
    raise exception 'Invalid Mandarin dictionary owner' using errcode = '42501';
  end if;
  return new;
end
$$;

revoke all on function private.require_man_dictionary_owner() from public, anon, authenticated, service_role;
create trigger require_man_dictionary_owner
  before insert or update of user_id on public.man_entries
  for each row execute function private.require_man_dictionary_owner();

commit;
