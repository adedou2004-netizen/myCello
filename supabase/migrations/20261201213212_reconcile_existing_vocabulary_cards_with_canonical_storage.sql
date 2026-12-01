-- Preserve approved card identities and leave both image copies in Storage.
do $$
declare
  affected integer;
begin
  with matches(subject_text, pinyin, old_path, new_path) as (
    values
    ('三', 'sān', 'three_san.png', 'three_san1.png'),
    ('人', 'rén', 'person_ren.png', 'person_ren2.png'),
    ('写', 'xiě', 'write_xie-v2.png', 'write_xie3.png'),
    ('十', 'shí', 'ten_shi.png', 'ten_shi2.png'),
    ('去', 'qù', 'go_qu.png', 'go_qu4.png'),
    ('听', 'tīng', 'listen_ting.png', 'listen_ting1.png'),
    ('哪', 'nǎ', 'which_na.png', 'which_na3.png'),
    ('喝', 'hē', 'drink_he.png', 'drink_he1.png'),
    ('回', 'huí', 'return_hui.png', 'return_hui2.png'),
    ('土', 'tǔ', 'soil_tu.png', 'soil_tu3.png'),
    ('在', 'zài', 'to-be-at_zai.png', 'to-be-at_zai4.png'),
    ('坐', 'zuò', 'sit_zuo.png', 'sit_zuo4.png'),
    ('妹', 'mèi', 'younger-sister_mei.png', 'younger-sister_mei4.png'),
    ('学', 'xué', 'study_xue.png', 'study_xue2.png'),
    ('家', 'jiā', 'home_jia-v2.png', 'home_jia1.png'),
    ('我', 'wǒ', 'me_wo.png', 'me_wo3.png'),
    ('是', 'shì', 'to-be_shi.png', 'be_shi4.png'),
    ('来', 'lái', 'come_lai.png', 'come_lai2.png'),
    ('田', 'tián', 'field_tian.png', 'field_tian2.png'),
    ('的', 'de', 'possessive-particle_de.png', 'possessive-particle_de5.png'),
    ('说', 'shuō', 'speak_shuo.png', 'speak_shuo1.png'),
    ('谁', 'shéi', 'who_shei.png', 'who_shei2.png'),
    ('跑', 'pǎo', 'run_pao.png', 'run_pao3.png'),
    ('这', 'zhè', 'this_zhe.png', 'this_zhe4.png'),
    ('那', 'nà', 'that_na.png', 'that_na4.png')
  )
  update public.vocabulary_cards card
  set storage_bucket = 'man_vocabularyCard',
      vocabulary_card_path = matches.new_path,
      note = regexp_replace(card.note, ' Canonical image: mandarin-assets/[^. ]+\.png\. Signed (display )?URL expires; (renew from canonical path|regenerate from canonical path when needed)\.$', '')
  from matches
  join storage.objects legacy
    on legacy.bucket_id = 'mandarin-assets' and legacy.name = matches.old_path
  join storage.objects canonical
    on canonical.bucket_id = 'man_vocabularyCard' and canonical.name = matches.new_path
   and canonical.metadata->>'size' = legacy.metadata->>'size'
   and (
     trim(both '"' from canonical.metadata->>'eTag') = trim(both '"' from legacy.metadata->>'eTag')
     or case when trim(both '"' from legacy.metadata->>'eTag') ~ '^[0-9a-f]{32}$'
       then trim(both '"' from canonical.metadata->>'eTag') =
         md5(decode(trim(both '"' from legacy.metadata->>'eTag'), 'hex')) || '-1'
       else false end
   )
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
  if affected <> 25 then
    raise exception 'Expected 25 byte-matched approved cards, got %', affected;
  end if;

  -- Link existing files with one verified dictionary match as private drafts.
  with candidates(hanzi, pinyin, meaning_en, entry_type, image_path, sense) as (
    values
    ('秋', 'qiū', 'autumn', 'character', 'autumn_qiu1.png', null),
    ('手机', 'shǒujī', 'cell phone; mobile phone', 'expression', 'cell-phone_shou3-ji1.png', null),
    ('教室', 'jiàoshì', 'classroom', 'expression', 'classroom_jiao4shi4.png', null),
    ('早', 'zǎo', 'early; morning', 'character', 'early_zao3.png', null),
    ('晚', 'wǎn', 'late; evening', 'character', 'evening_wan3.png', null),
    ('起床', 'qǐchuáng', 'to get up; get out of bed', 'expression', 'get-out-of-bed_qi3-chuang2.png', null),
    ('见', 'jiàn', 'see; meet', 'character', 'meet_jian4.png', 'meet'),
    ('月', 'yuè', 'moon; month', 'character', 'moon_yue4.png', 'moon'),
    ('电影院', 'diànyǐngyuàn', 'cinema; movie theater', 'expression', 'movie-theater_dian4-ying3-yuan4.png', null),
    ('午', 'wǔ', 'noon', 'character', 'noon_wu3.png', null),
    ('一', 'yī', 'one', 'character', 'one_yi1.png', null),
    ('读', 'dú', 'read', 'character', 'read_du2.png', null),
    ('睡觉', 'shuìjiào', 'to sleep; go to bed', 'expression', 'sleep_shui4-jiao4.png', null),
    ('明天', 'míngtiān', 'tomorrow', 'expression', 'tomorrow_ming2-tian1.png', null),
    ('非常', 'fēicháng', 'very; extremely', 'expression', 'very_fei1-chang2.png', null)
  )
  insert into public.vocabulary_cards (
    entry_id, subject_type, subject_text, pinyin, sense,
    storage_bucket, vocabulary_card_path, review_status, is_shared
  )
  select entry.id, entry.entry_type, entry.hanzi, entry.pinyin, candidates.sense,
         'man_vocabularyCard', candidates.image_path, 'pending', false
  from candidates
  join public.man_entries entry on entry.hanzi = candidates.hanzi
    and entry.pinyin = candidates.pinyin
    and entry.meaning_en = candidates.meaning_en
    and entry.entry_type = candidates.entry_type
  join storage.objects image on image.bucket_id = 'man_vocabularyCard'
    and image.name = candidates.image_path
  where not exists (
    select 1 from public.vocabulary_cards other
    where other.storage_bucket = 'man_vocabularyCard'
      and other.vocabulary_card_path = candidates.image_path
  );
  get diagnostics affected = row_count;
  if affected <> 15 then
    raise exception 'Expected 15 private draft links, got %', affected;
  end if;
end $$;

-- The hosted learner can read images only through approved shared card records.
create policy "Read approved shared vocabulary card images"
on storage.objects
for select to anon
using (
  bucket_id = 'man_vocabularyCard'
  and exists (
    select 1 from public.vocabulary_cards card
    where card.storage_bucket = storage.objects.bucket_id
      and card.vocabulary_card_path = storage.objects.name
      and card.review_status = 'approved'
      and card.is_shared
  )
);

drop policy if exists "Read the approved shared small vocabulary card" on storage.objects;
