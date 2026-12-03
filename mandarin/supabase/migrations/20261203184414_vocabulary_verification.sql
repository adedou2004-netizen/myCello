-- Additive rollout for the learner intake and administrator verification workflow.

create table public.man_vocabulary_submissions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  submission_key text not null,
  original_vocabulary jsonb not null check (jsonb_typeof(original_vocabulary) = 'object'),
  proposed_vocabulary jsonb not null check (jsonb_typeof(proposed_vocabulary) = 'object'),
  status text not null default 'pending' check (status in ('pending', 'ready', 'attention', 'approved', 'merged', 'rejected')),
  verification jsonb not null default '{}'::jsonb,
  linguistic_evidence jsonb not null default '{}'::jsonb,
  central_entry_id uuid references public.man_entries(id) on delete restrict,
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  resolved_by uuid references auth.users(id) on delete restrict,
  resolved_at timestamptz,
  corrected_at timestamptz,
  decision_note text,
  resolution jsonb not null default '{}'::jsonb check (jsonb_typeof(resolution) = 'object'),
  review_history jsonb not null default '[]'::jsonb check (jsonb_typeof(review_history) = 'array'),
  revision integer not null default 1 check (revision > 0),
  unique (owner_id, submission_key),
  check ((status in ('approved', 'merged')) = (central_entry_id is not null)),
  check ((status in ('approved', 'merged', 'rejected')) = (resolved_by is not null and resolved_at is not null)),
  check (corrected_at is null or status = 'approved')
);

alter table public.man_vocabulary_submissions enable row level security;
create index man_vocabulary_submissions_status_date_idx on public.man_vocabulary_submissions (status, submitted_at desc);
revoke all on table public.man_vocabulary_submissions from public, anon, authenticated;
grant select, insert, update on table public.man_vocabulary_submissions to service_role;

create function public.stage_man_learner_vocabulary(
  p_owner_id uuid, p_word jsonb, p_identity_hanzi text, p_reading text
) returns uuid
language plpgsql security invoker
set search_path = ''
as $$
declare
  word jsonb;
  submission_id uuid;
  deduplication_key text;
begin
  if not exists (select 1 from public.man_entries where user_id = p_owner_id)
    or exists (select 1 from public.man_entries where user_id <> p_owner_id)
    or coalesce(length(p_identity_hanzi), 0) not between 1 and 16
    or coalesce(length(p_reading), 0) not between 1 and 100
    or coalesce(length(p_word ->> 'hanzi'), 0) not between 1 and 16
    or coalesce(length(p_word ->> 'traditional_hanzi'), 0) > 16
    or coalesce(length(p_word ->> 'pinyin'), 0) not between 1 and 100
    or coalesce(length(p_word ->> 'meaning_en'), 0) not between 1 and 240
    or (p_word ->> 'entry_type') is distinct from
      (case when length(p_word ->> 'hanzi') = 1 then 'character' else 'expression' end)
  then
    raise exception 'Invalid learner vocabulary submission' using errcode = '22023';
  end if;

  word := jsonb_build_object('hanzi', p_word ->> 'hanzi', 'traditional_hanzi', p_word ->> 'traditional_hanzi',
    'pinyin', p_word ->> 'pinyin', 'meaning_en', p_word ->> 'meaning_en', 'entry_type', p_word ->> 'entry_type');
  deduplication_key := jsonb_build_array(p_identity_hanzi, p_reading, lower(p_word ->> 'meaning_en'))::text;
  insert into public.man_vocabulary_submissions (owner_id, submission_key, original_vocabulary, proposed_vocabulary)
  values (p_owner_id, deduplication_key, word, word)
  on conflict (owner_id, submission_key) do nothing
  returning id into submission_id;
  if submission_id is null then
    select id into strict submission_id from public.man_vocabulary_submissions
    where owner_id = p_owner_id and submission_key = deduplication_key;
  end if;
  return submission_id;
end;
$$;

create function public.review_man_vocabulary_submission(
  p_id uuid, p_revision integer, p_admin_id uuid, p_action text, p_draft jsonb, p_word jsonb,
  p_verification jsonb, p_linguistic_evidence jsonb, p_expected jsonb, p_target_id uuid, p_note text, p_resolution jsonb
) returns jsonb
language plpgsql security invoker
set search_path = ''
as $$
declare
  submission public.man_vocabulary_submissions;
  desired_status text;
  linked_id uuid;
  current_candidates jsonb;
  word_hanzi text := p_word ->> 'hanzi';
  word_traditional text := p_word ->> 'traditional_hanzi';
  decision_time timestamptz := clock_timestamp();
begin
  select * into submission from public.man_vocabulary_submissions where id = p_id for update;
  if not found or p_admin_id is distinct from submission.owner_id then
    raise exception 'Vocabulary submission is unavailable for this administrator' using errcode = '42501';
  end if;

  desired_status := case p_action
    when 'verify' then case when p_verification -> 'valid' is distinct from 'true'::jsonb then 'attention'
      when p_linguistic_evidence -> 'confirmed' = 'true'::jsonb then 'ready' else 'pending' end
    when 'approve' then 'approved' when 'correct' then 'approved'
    when 'merge' then 'merged' when 'reject' then 'rejected' end;
  if desired_status is null then raise exception 'Invalid review action' using errcode = '22023'; end if;
  if submission.status in ('approved', 'merged', 'rejected') and submission.status = desired_status
    and (desired_status <> 'approved' or (submission.corrected_at is not null) = (p_action = 'correct'))
    and (desired_status <> 'merged' or submission.central_entry_id = p_target_id) then
    return to_jsonb(submission);
  end if;
  if submission.revision is distinct from p_revision or submission.status in ('approved', 'merged', 'rejected') then
    raise exception 'Submission changed. Reload it before recording a decision.' using errcode = '40001';
  end if;

  if desired_status in ('approved', 'merged') then
    if p_linguistic_evidence -> 'confirmed' is distinct from 'true'::jsonb then
      raise exception 'Linguistic verification must be confirmed' using errcode = '22023';
    end if;
    -- Server validation uses the shared tone-aware matcher. Recheck its snapshot while serializing publication.
    perform pg_advisory_xact_lock(173216240, 1);
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'hanzi', hanzi, 'traditional_hanzi', traditional_hanzi,
      'pinyin', pinyin, 'meaning_en', meaning_en, 'entry_type', entry_type) order by id), '[]'::jsonb)
    into current_candidates from public.man_entries
    where user_id = submission.owner_id and (normalize(btrim(hanzi)) in (word_hanzi, word_traditional)
      or normalize(btrim(traditional_hanzi)) in (word_hanzi, word_traditional));
    if current_candidates is distinct from (select coalesce(jsonb_agg(value order by value ->> 'id'), '[]'::jsonb)
      from jsonb_array_elements(p_expected)) then
      raise exception 'Dictionary changed. Verify the current matches before publishing.' using errcode = '40001';
    end if;
  end if;

  if desired_status = 'approved' and (p_word ->> 'entry_type') = 'sentence' then
    raise exception 'Sentences cannot be published from the learner submission queue' using errcode = '22023';
  end if;
  if desired_status in ('approved', 'merged') and p_target_id is not null then
    if not exists (select 1 from jsonb_array_elements(current_candidates) candidate where candidate ->> 'id' = p_target_id::text)
      or (desired_status = 'merged' and nullif(btrim(p_note), '') is null)
      or (desired_status = 'approved' and (p_action <> 'correct' or p_verification -> 'formatValid' is distinct from 'true'::jsonb
        or p_verification ->> 'equivalentId' is distinct from p_target_id::text)) then
      raise exception 'An existing equivalent match is required' using errcode = '22023';
    end if;
    linked_id := p_target_id;
    if desired_status = 'merged' and p_resolution -> 'enrich' = 'true'::jsonb then
      update public.man_entries set
        traditional_hanzi = coalesce(nullif(traditional_hanzi, ''), nullif(word_traditional, '')),
        pinyin = coalesce(nullif(pinyin, ''), p_word ->> 'pinyin'),
        meaning_en = case when nullif(btrim(meaning_en), '') is null then p_word ->> 'meaning_en' else meaning_en end,
        part_of_speech = case when coalesce(cardinality(part_of_speech), 0) = 0
          then array(select jsonb_array_elements_text(p_word -> 'part_of_speech')) else part_of_speech end,
        hsk_level = coalesce(hsk_level, (p_word ->> 'hsk_level')::smallint),
        sound_clue = coalesce(nullif(sound_clue, ''), nullif(p_word ->> 'sound_clue', '')),
        usage_note_en = coalesce(nullif(usage_note_en, ''), nullif(p_word ->> 'usage_note_en', '')),
        updated_at = decision_time
      where id = linked_id;
    end if;
  elsif desired_status = 'approved' then
    if p_verification -> 'valid' is distinct from 'true'::jsonb then
      raise exception 'Programmatic validation failed' using errcode = '22023';
    end if;
    insert into public.man_entries (user_id, hanzi, traditional_hanzi, pinyin, meaning_en, entry_type,
      part_of_speech, hsk_level, sound_clue, usage_note_en, verification_status, verified_at)
    values (submission.owner_id, word_hanzi, nullif(word_traditional, ''), p_word ->> 'pinyin', p_word ->> 'meaning_en',
      p_word ->> 'entry_type', array(select jsonb_array_elements_text(p_word -> 'part_of_speech')),
      (p_word ->> 'hsk_level')::smallint, nullif(p_word ->> 'sound_clue', ''), nullif(p_word ->> 'usage_note_en', ''),
      'verified', decision_time)
    returning id into linked_id;
  elsif desired_status = 'merged' then
    raise exception 'An existing equivalent match is required' using errcode = '22023';
  elsif desired_status = 'rejected' and (coalesce(p_resolution ->> 'reason', '') not in (
    'invalid_hanzi', 'nonexistent_word', 'incorrect_combination', 'unverifiable_meaning', 'cannot_correct', 'other')
    or (p_resolution ->> 'reason' = 'other' and coalesce(btrim(p_resolution ->> 'explanation'), '') = '')) then
    raise exception 'A supported rejection reason is required' using errcode = '22023';
  end if;

  update public.man_vocabulary_submissions set
    proposed_vocabulary = case when desired_status = 'approved' then p_word else p_draft end,
    status = desired_status, verification = p_verification, linguistic_evidence = p_linguistic_evidence,
    reviewed_by = p_admin_id, reviewed_at = decision_time,
    resolved_by = case when desired_status in ('approved', 'merged', 'rejected') then p_admin_id end,
    resolved_at = case when desired_status in ('approved', 'merged', 'rejected') then decision_time end,
    central_entry_id = linked_id, corrected_at = case when p_action = 'correct' then decision_time end,
    decision_note = nullif(p_note, ''), resolution = p_resolution, revision = revision + 1,
    review_history = review_history || jsonb_build_array(jsonb_build_object(
      'action', p_action, 'status', desired_status, 'reviewed_by', p_admin_id, 'reviewed_at', decision_time,
      'vocabulary', p_draft, 'verification', p_verification, 'linguistic_evidence', p_linguistic_evidence,
      'central_entry_id', linked_id, 'note', p_note, 'resolution', p_resolution))
  where id = submission.id returning * into submission;
  return to_jsonb(submission);
end;
$$;

revoke all on function public.stage_man_learner_vocabulary(uuid, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.stage_man_learner_vocabulary(uuid, jsonb, text, text) to service_role;
revoke all on function public.review_man_vocabulary_submission(uuid, integer, uuid, text, jsonb, jsonb, jsonb, jsonb, jsonb, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.review_man_vocabulary_submission(uuid, integer, uuid, text, jsonb, jsonb, jsonb, jsonb, jsonb, uuid, text, jsonb) to service_role;
