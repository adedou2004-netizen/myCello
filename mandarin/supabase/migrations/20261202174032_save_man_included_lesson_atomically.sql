create function public.save_man_included_lesson(
  p_lesson_id uuid,
  p_title text,
  p_source_label text,
  p_sort_order integer,
  p_cover text,
  p_published boolean,
  p_entry_ids uuid[],
  p_original jsonb
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_lesson public.man_included_lessons%rowtype;
  current_members jsonb;
  current_ids uuid[];
  saved_id uuid := p_lesson_id;
begin
  if saved_id is null or p_entry_ids is null or p_published is null
     or array_position(p_entry_ids, null::uuid) is not null
     or cardinality(p_entry_ids) <> (select count(distinct word_id) from unnest(p_entry_ids) as words(word_id)) then
    raise exception 'Invalid or duplicate lesson membership' using errcode = '22023';
  end if;

  if p_original is null then
    insert into public.man_included_lessons (id, title, source_label, sort_order, published_at, lesson_cover_image_path)
    values (saved_id, p_title, p_source_label, p_sort_order, case when p_published then now() end, p_cover);
  else
    select * into current_lesson from public.man_included_lessons where id = saved_id for update;
    if not found then
      raise exception 'Lesson no longer exists' using errcode = '40001';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('entry_id', entry_id, 'position', position) order by position), '[]'::jsonb),
           coalesce(array_agg(entry_id order by position), '{}'::uuid[])
      into current_members, current_ids
      from public.man_included_lesson_words where lesson_id = saved_id;

    if current_members is distinct from p_original->'members'
       or current_lesson.title is distinct from p_original->>'title'
       or current_lesson.source_label is distinct from p_original->>'source_label'
       or current_lesson.sort_order is distinct from (p_original->>'sort_order')::integer
       or current_lesson.published_at is distinct from (p_original->>'published_at')::timestamptz
       or current_lesson.lesson_cover_image_path is distinct from p_original->>'lesson_cover_image_path' then
      raise exception 'Lesson changed since it was opened' using errcode = '40001';
    end if;

    update public.man_included_lessons
      set title = p_title, source_label = p_source_label, sort_order = p_sort_order,
          published_at = case when p_published then coalesce(current_lesson.published_at, now()) end,
          lesson_cover_image_path = p_cover
      where id = saved_id;
  end if;

  if p_entry_ids is distinct from coalesce(current_ids, '{}'::uuid[]) then
    delete from public.man_included_lesson_words where lesson_id = saved_id;
    insert into public.man_included_lesson_words (lesson_id, entry_id, position)
      select saved_id, words.entry_id, words.ordinality::integer
      from unnest(p_entry_ids) with ordinality as words(entry_id, ordinality);
  end if;
  return jsonb_build_object('id', saved_id);
end;
$$;

revoke all on function public.save_man_included_lesson(uuid, text, text, integer, text, boolean, uuid[], jsonb)
  from public, anon, authenticated;
grant execute on function public.save_man_included_lesson(uuid, text, text, integer, text, boolean, uuid[], jsonb)
  to service_role;
