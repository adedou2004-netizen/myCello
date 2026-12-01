-- The six approved images were copied byte-for-byte to unused canonical paths.
-- The draft versions already in the canonical bucket keep their separate links.
do $$
declare
  affected integer;
begin
  with matches(subject_text, pinyin, old_path, new_path, image_bytes) as (
    values
    ('二', 'èr', 'two_er.png', 'two_er4_v2.png', 1551423),
    ('天', 'tiān', 'mem_sky_heaven.png', 'sky_tian1_v2.png', 1254806),
    ('休', 'xiū', 'mem_rest_xiu_card_v2.png', 'rest_xiu1_v2.png', 1546451),
    ('关', 'guān', 'close_guan.png', 'close_guan1_v2.png', 1882672),
    ('读', 'dú', 'mem_read.png', 'read_du2_v2.png', 1864022),
    ('见', 'jiàn', 'mem_see_meet.png', 'see_jian4_v2.png', 2423154)
  )
  update public.vocabulary_cards card
  set storage_bucket = 'man_vocabularyCard',
      vocabulary_card_path = matches.new_path,
      note = regexp_replace(card.note, ' Canonical image: mandarin-assets/[^. ]+\.png\. Signed (display )?URL expires; (renew from canonical path|regenerate from canonical path when needed)\.$', '')
  from matches
  join storage.objects legacy
    on legacy.bucket_id = 'mandarin-assets' and legacy.name = matches.old_path
    and legacy.metadata->>'size' = matches.image_bytes::text
  join storage.objects canonical
    on canonical.bucket_id = 'man_vocabularyCard' and canonical.name = matches.new_path
    and canonical.metadata->>'size' = matches.image_bytes::text
    and canonical.metadata->>'mimetype' = 'image/png'
  where card.subject_text = matches.subject_text
    and card.pinyin = matches.pinyin
    and card.storage_bucket = 'mandarin-assets'
    and card.vocabulary_card_path = matches.old_path
    and card.review_status = 'approved' and card.is_shared
    and not exists (
      select 1 from public.vocabulary_cards other
      where other.storage_bucket = 'man_vocabularyCard'
        and other.vocabulary_card_path = matches.new_path
    );
  get diagnostics affected = row_count;
  if affected <> 6 then
    raise exception 'Expected six approved cards with verified copies, got %', affected;
  end if;
end $$;
