-- Verified production correction. The single DO statement is transactional.
-- Only the nine reviewed TRUNCATE grants are revoked.
do $acl_migration$
declare
  target record;
  case_name text;
  table_oid oid;
  actual_acl text[];
  expected_acl text[];
begin
  if current_user <> 'postgres' then
    raise exception 'Expected the audited postgres grantor';
  end if;
  for case_name in select unnest(array['before', 'after'])
  loop
    if case_name = 'after' then
      revoke truncate on table public.memory_palace_cards, public.mandarin_character_examples
        from anon, authenticated restrict;
      revoke truncate on table
        public.mandarin_entries,
        public.mandarin_entry_links,
        public.mandarin_exposures,
        public.mandarin_review_events,
        public.mandarin_review_states
        from authenticated restrict;
    end if;

    for target in select * from (values
      ('mandarin_character_examples', array['anon=arwdDxtm/postgres', 'authenticated=arwdDxtm/postgres', 'postgres=arwdDxtm/postgres', 'service_role=arwdDxtm/postgres']::text[]),
      ('mandarin_entries', array['authenticated=arwdDxtm/postgres', 'postgres=arwdDxtm/postgres', 'service_role=arwdDxtm/postgres']::text[]),
      ('mandarin_entry_links', array['authenticated=arwdDxtm/postgres', 'postgres=arwdDxtm/postgres', 'service_role=arwdDxtm/postgres']::text[]),
      ('mandarin_exposures', array['authenticated=arwdDxtm/postgres', 'postgres=arwdDxtm/postgres', 'service_role=arwdDxtm/postgres']::text[]),
      ('mandarin_review_events', array['authenticated=arwdDxtm/postgres', 'postgres=arwdDxtm/postgres', 'service_role=arwdDxtm/postgres']::text[]),
      ('mandarin_review_states', array['authenticated=arwdDxtm/postgres', 'postgres=arwdDxtm/postgres', 'service_role=arwdDxtm/postgres']::text[]),
      ('memory_palace_cards', array['anon=arwdDxtm/postgres', 'authenticated=arwdDxtm/postgres', 'postgres=arwdDxtm/postgres', 'service_role=arwdDxtm/postgres']::text[])
    ) as baseline(table_name, acl)
    loop
      select c.oid, array(select item::text from unnest(c.relacl) as item order by item::text)
        into strict table_oid, actual_acl
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relname = target.table_name
          and c.relkind = 'r' and c.relowner = 'postgres'::regrole
          and c.relrowsecurity and not c.relforcerowsecurity;

      expected_acl := target.acl;
      if case_name = 'after' then
        expected_acl := array(
          select case when item like 'anon=%' or item like 'authenticated=%'
            then replace(item, 'D', '') else item end
          from unnest(expected_acl) as item order by item
        );
      end if;
      if actual_acl is distinct from expected_acl
        or has_table_privilege('authenticated', table_oid, 'TRUNCATE') <> (case_name = 'before')
        or has_table_privilege('anon', table_oid, 'TRUNCATE') <>
          (case_name = 'before' and target.table_name in ('memory_palace_cards', 'mandarin_character_examples'))
        or not has_table_privilege('service_role', table_oid, 'TRUNCATE')
      then
        raise exception 'Mandarin ACL % check failed for public.%', case_name, target.table_name;
      end if;
    end loop;
  end loop;
end
$acl_migration$;
