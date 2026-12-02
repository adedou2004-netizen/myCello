create function public.get_man_published_lesson_catalog()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object('lessons', coalesce(jsonb_agg(
    jsonb_build_object(
      'id', l.id, 'title', l.title, 'source_label', l.source_label,
      'sort_order', l.sort_order, 'published_at', l.published_at,
      'cover_url', null,
      'members', coalesce((
        select jsonb_agg(jsonb_build_object(
          'entry_id', m.entry_id, 'position', m.position,
          'word', jsonb_build_object(
            'id', e.id, 'hanzi', e.hanzi, 'traditional_hanzi', e.traditional_hanzi,
            'pinyin', e.pinyin, 'meaning_en', e.meaning_en, 'entry_type', e.entry_type,
            'sound_clue', e.sound_clue, 'audio_path', e.audio_path
          )
        ) order by m.position)
        from public.man_included_lesson_words m
        join public.man_entries e on e.id = m.entry_id
        where m.lesson_id = l.id
      ), '[]'::jsonb)
    ) order by l.sort_order, l.title, l.id
  ), '[]'::jsonb))
  from public.man_included_lessons l
  where l.published_at <= now();
$$;

revoke all on function public.get_man_published_lesson_catalog()
  from public, anon, authenticated;
grant execute on function public.get_man_published_lesson_catalog()
  to anon, authenticated;
