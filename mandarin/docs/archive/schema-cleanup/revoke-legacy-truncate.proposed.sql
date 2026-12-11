-- Proposal for owner approval. Kept outside the active migrations directory.
-- Verified baseline: 2026-12-10, project dbqrenlvinqheyjppxby.
-- Run as the recorded owner/grantor (postgres) after the live preflight.

begin;

revoke truncate on table public.memory_palace_cards, public.mandarin_character_examples
  from anon, authenticated restrict;

revoke truncate on table
  public.mandarin_entries,
  public.mandarin_entry_links,
  public.mandarin_exposures,
  public.mandarin_review_events,
  public.mandarin_review_states
  from authenticated restrict;

commit;
