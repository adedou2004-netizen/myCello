-- Rollback proposal for owner approval. This restores the audited direct ACLs.
-- Run as the recorded owner/grantor (postgres) after a drift check.
-- The audited grants were non-grantable.

begin;

grant truncate on table public.memory_palace_cards, public.mandarin_character_examples
  to anon, authenticated;

grant truncate on table
  public.mandarin_entries,
  public.mandarin_entry_links,
  public.mandarin_exposures,
  public.mandarin_review_events,
  public.mandarin_review_states
  to authenticated;

commit;
