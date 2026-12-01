do $$
declare
  updated_count integer;
begin
  if not exists (
    select 1
    from storage.objects legacy
    join storage.objects canonical
      on canonical.bucket_id = 'man_vocabularyCard'
     and canonical.name = 'small_xiao3.png'
     and canonical.metadata->>'size' = legacy.metadata->>'size'
     and trim(both '"' from canonical.metadata->>'eTag') =
       md5(decode(trim(both '"' from legacy.metadata->>'eTag'), 'hex')) || '-1'
    where legacy.bucket_id = 'mandarin-assets'
      and legacy.name = 'small_xiao.png'
  ) then
    raise exception 'The canonical image does not match the approved legacy image';
  end if;

  update public.vocabulary_cards
  set storage_bucket = 'man_vocabularyCard',
      vocabulary_card_path = 'small_xiao3.png',
      note = regexp_replace(note, ' Canonical image: mandarin-assets/small_xiao\.png\. Signed display URL expires; regenerate from canonical path when needed\.$', '')
  where subject_type = 'character'
    and subject_text = '小'
    and pinyin = 'xiǎo'
    and storage_bucket = 'mandarin-assets'
    and vocabulary_card_path = 'small_xiao.png'
    and review_status = 'approved'
    and is_shared;
  get diagnostics updated_count = row_count;
  if updated_count <> 1 then
    raise exception 'Expected exactly one approved shared card for 小';
  end if;
end $$;

create policy "Read the approved shared small vocabulary card"
on storage.objects
for select to anon
using (
  bucket_id = 'man_vocabularyCard'
  and name = 'small_xiao3.png'
  and exists (
    select 1 from public.vocabulary_cards card
    where card.storage_bucket = storage.objects.bucket_id
      and card.vocabulary_card_path = storage.objects.name
      and card.review_status = 'approved'
      and card.is_shared
  )
);
