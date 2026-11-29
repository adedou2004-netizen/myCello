-- Additive migration. Keep the legacy index intact for clients on older builds.
create table public.vocabulary_cards (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid references public.mandarin_entries(id) on delete set null,
  subject_type text not null,
  subject_text text not null check (btrim(subject_text) <> ''),
  pinyin text,
  sense text,
  storage_bucket text,
  vocabulary_card_path text not null check (btrim(vocabulary_card_path) <> ''),
  title text,
  note text,
  review_status text not null default 'pending'
    check (review_status in ('pending', 'approved', 'rejected')),
  is_shared boolean not null default false check (not is_shared or review_status = 'approved'),
  legacy_card_id uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (case when storage_bucket is null then vocabulary_card_path like 'https://%'
    else length(btrim(storage_bucket)) > 0
      and vocabulary_card_path !~ '(^/|://|(^|/)\.\.?(/|$))' end)
);

create unique index vocabulary_cards_entry_image_idx
  on public.vocabulary_cards (entry_id, storage_bucket, vocabulary_card_path) nulls not distinct
  where entry_id is not null;
-- Link only unambiguous matches. Preserve the original signed URL in the old
-- index and store the stable object key here. Existing published cards stay shared.
insert into public.vocabulary_cards (
  id, entry_id, subject_type, subject_text, pinyin, sense, storage_bucket,
  vocabulary_card_path, title, note, review_status, is_shared, legacy_card_id,
  created_at, updated_at
)
select m.id, e.id, m.subject_type, m.subject_text, e.pinyin,
  case when m.subject_text = '会' then 'can / know how to' end,
  case when object.key is not null then 'mandarin-assets' end,
  coalesce(object.key, m.storage_path), m.title, m.note, 'approved', true, m.id,
  m.created_at, m.updated_at
from public.memory_palace_cards m
cross join lateral (
  select substring(m.storage_path from
    '^https://[^/]+/storage/v1/object/(?:sign|public|authenticated)/mandarin-assets/([^?]+)') as key
) object
left join lateral (
  select candidate.id, candidate.pinyin
  from public.mandarin_entries candidate
  where candidate.entry_type = m.subject_type and candidate.simplified = m.subject_text
    and 1 = (
      select count(*) from public.mandarin_entries same
      where same.entry_type = m.subject_type and same.simplified = m.subject_text
    )
) e on true;

-- Three existing shared Aid images and one entry-only image already in use.
with artwork(headword, object_key, sense, note, shared) as (
  values
    ('天', 'mem_sky_heaven.png', 'sky / heaven', 'The line above 大 helps you remember 天.', true),
    ('见', 'mem_see_meet.png', 'see / meet', 'An eye on legs goes out to meet someone.', true),
    ('读', 'mem_read.png', 'read', 'Speech on the left and selling on the right.', true),
    ('月', 'mem_moon1.png', 'moon', null, false)
)
insert into public.vocabulary_cards (
  entry_id, subject_type, subject_text, pinyin, sense, storage_bucket,
  vocabulary_card_path, note, review_status, is_shared
)
select e.id, 'character', a.headword, e.pinyin, a.sense, 'mandarin-assets',
  a.object_key, a.note, case when a.shared then 'approved' else 'pending' end, a.shared
from artwork a
join storage.objects o on o.bucket_id = 'mandarin-assets' and o.name = a.object_key
left join lateral (
  select (array_agg(id))[1] as id, min(pinyin) as pinyin
  from public.mandarin_entries where entry_type = 'character' and simplified = a.headword
  having count(*) = 1
) e on true
on conflict do nothing;

-- Existing objects verified visually against the inventory. Registration leaves
-- their approval and sharing unset until reviewed by an administrator.
with inventory(headword, kind, reading, sense, object_key) as (
  values
    ('苹果', 'word', 'píngguǒ', 'apple', 'apple_ping2-guo3.png'),
    ('黑', 'character', 'hēi', 'black', 'black_hei1.png'),
    ('蓝', 'character', 'lán', 'blue', 'blue_lan2.png'),
    ('关', 'character', 'guān', 'close / shut', 'close_guan1.png'),
    ('绿', 'character', 'lǜ', 'green', 'green_lu4.png'),
    ('天', 'character', 'tiān', 'heaven / sky', 'heaven_tian1.png'),
    ('帮', 'character', 'bāng', 'help', 'help_bang1.png'),
    ('缺', 'character', 'quē', 'lack', 'lack_que1.png'),
    ('红', 'character', 'hóng', 'red', 'red_hong2.png'),
    ('休', 'character', 'xiū', 'rest', 'rest_xiu1.png'),
    ('见', 'character', 'jiàn', 'see / meet', 'see_jian4.png'),
    ('天', 'character', 'tiān', 'sky / heaven', 'sky_tian1.png'),
    ('日出', 'word', 'rìchū', 'sunrise', 'sunrise_ri4chu1.png'),
    ('西瓜', 'word', 'xīguā', 'watermelon', 'watermelon_xi1-gua1.png'),
    ('黄', 'character', 'huáng', 'yellow', 'yellow_huang2.png')
)
insert into public.vocabulary_cards (
  entry_id, subject_type, subject_text, pinyin, sense, storage_bucket, vocabulary_card_path
)
select e.id, coalesce(e.entry_type, i.kind), i.headword, i.reading, i.sense,
  'man_vocabularyCard', i.object_key
from inventory i
join storage.objects o on o.bucket_id = 'man_vocabularyCard' and o.name = i.object_key
left join lateral (
  select (array_agg(id))[1] as id, min(entry_type) as entry_type
  from public.mandarin_entries
  where simplified = i.headword
    and (entry_type = i.kind or (i.kind = 'word' and entry_type = 'expression'))
  having count(*) = 1
) e on true
on conflict do nothing;

alter table public.vocabulary_cards enable row level security;
revoke all on public.vocabulary_cards from public, anon, authenticated;
grant select (id, subject_type, subject_text, pinyin, sense, storage_bucket,
  vocabulary_card_path, title, note, review_status, is_shared)
  on public.vocabulary_cards to anon;
grant select on public.vocabulary_cards to authenticated;
grant all on public.vocabulary_cards to service_role;

create policy vocabulary_cards_read_shared on public.vocabulary_cards
  for select to anon, authenticated using (is_shared and review_status = 'approved');
create policy vocabulary_cards_read_own on public.vocabulary_cards
  for select to authenticated using (
    exists (select 1 from public.mandarin_entries e
      where e.id = vocabulary_cards.entry_id and e.user_id = (select auth.uid()))
  );

-- Supabase Storage keeps its existing permissions independently of the catalog.
