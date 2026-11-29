create table public.man_included_lessons (
  id uuid primary key default gen_random_uuid(),
  title text not null check (btrim(title) <> ''),
  source_label text,
  sort_order integer not null default 0,
  published_at timestamptz,
  lesson_cover_image_path text
);

create table public.man_included_lesson_words (
  lesson_id uuid not null references public.man_included_lessons (id) on delete cascade,
  entry_id uuid not null references public.man_entries (id) on delete restrict,
  position integer not null check (position > 0),
  primary key (lesson_id, entry_id),
  unique (lesson_id, position)
);

create index man_included_lesson_words_entry_id_idx
  on public.man_included_lesson_words (entry_id);

alter table public.man_included_lessons enable row level security;
alter table public.man_included_lesson_words enable row level security;

revoke all privileges on table public.man_included_lessons, public.man_included_lesson_words
  from public, anon, authenticated;
grant select, insert, update, delete
  on table public.man_included_lessons, public.man_included_lesson_words
  to service_role;
