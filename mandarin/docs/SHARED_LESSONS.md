# Phase 2C shared lessons

## Local preview and learner access

Start the connected server from the repository root with `npm run admin -- --preview-shared-lessons`. Open `http://127.0.0.1:8765/index.html?sharedPreview=1` or use the port printed by the server. Select **Lessons → Included Lessons**. Use **Refresh included lessons** to pull current metadata and membership. Use a dedicated loopback port for preview so the tests use a separate browser origin and learner profile.

The normal learner URL omits the preview query. The server limits that catalog and its cover route to lessons whose publication time has arrived. Preview requires both a loopback origin and an explicit server launch option. The browser keeps preview catalog data in memory and caches the published catalog separately with a five-minute freshness window. Refresh failures keep the last valid catalog, and a successful empty response replaces it. Practice uses the loaded catalog without refetching each word.

The server reads ordered membership rows joined to a vocabulary projection. It excludes administrative Notes and ownership data. The learner sends no learning data to the catalog endpoints. Covers use a lesson-scoped read route, and recorded word audio can fall back to the existing device voice.

## Legacy compatibility

The original GitHub ordering comes from the bundled `SEED` and its consecutive groups of ten. Bundled entries still support local dictionary and recovery features. The Included Lessons screen takes its titles, memberships, and order from the shared catalog.

The browser maps legacy word IDs through exact Hanzi, normalized pinyin, entry type, and an exact normalized gloss set, with two reviewed UUID exceptions below. Existing explicit shared UUID links on learner records take precedence. It keeps learner records under their existing IDs, including Review and My Words state, lesson practice history, examples, pronunciation overrides, and Memory Palace references. Shared lesson IDs and their ordered queues use UUIDs. Newly saved checkpoints are additive fields in the existing local database snapshot and travel with its existing backup format. Reopening a checkpoint reconciles its queue with the latest membership while retaining its position among surviving words. A new pass uses the current catalog order.

The audit now matches **305 of 307** bundled words. The reviewed exceptions preserve the current Supabase glosses:

| Legacy ID | Word | Shared UUID | Shared gloss |
| --- | --- | --- | --- |
| `s287` | 息 (xī) | `083ee49b-aad1-4ece-b7ed-7fbf8a2ade53` | breath; pause; cease |
| `s288` | 游 (yóu) | `aef41aea-298a-4c49-a552-5980eb87c00f` | roam; move around |

**抢** (`s305`) and **段** (`s306`) have no exact shared entry. The app retains those legacy records without assigning their history to another word.

The audit now matches **30 of 31** legacy lessons by containment of every resolved word in a single shared lesson. L1–L20 retain their counterparts. L21/L22, L23/L24, L25/L26, and L27/L28 map to shared lessons 21, 22, 23, and 24 respectively. L29/L30 both map to shared lesson 25, with L29 covering positions 1–10 after the two reviewed exceptions. L31 remains a partial match to shared lesson 26: five of seven words resolve. A full lesson alias requires the two missing entries and confirmation of their membership. The five resolved words already retain their individual progress. Historical additions stored against legacy course lessons remain in backups. Shared lesson membership comes from the catalog.

The old practice screen kept its in-flight cursor only in memory. There is no older saved cursor to migrate. Existing saved practice results survive, and shared lessons now checkpoint unfinished runs without changing the IndexedDB schema.

## Phase 2D hosted read access

The lesson tables remain service-role-only. Vocabulary remains owner-scoped under RLS. The approved read-only catalog function was installed through the [Phase 2D migration](../supabase/migrations/20261202222425_get_man_published_lesson_catalog.sql). The 28 existing lessons were published after access checks passed. The updated learner client is wired to the function. Application deployment is a separate review step.

Anonymous execution is a **temporary development decision**. Anyone with the browser's public Supabase key can retrieve published curriculum while the `anon` grant is in effect. The `postgres` function owner has access to the source rows. The function uses a fixed search path, an explicit publication filter, and a column allowlist. The migration grants `anon` and `authenticated` EXECUTE on the function and leaves existing table grants and RLS policies in place.

```sql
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
```

## Lesson covers

- **My Lessons.** Choose an optional PNG, JPEG, or WebP when creating a lesson, or open **Edit Cover** from its menu. Saving attaches, replaces, or removes the image in the learner's browser snapshot and version 1 JSON backup. The app validates and sizes the image for local storage. Covers appear on the list and lesson detail. A cover-only edit retains the lesson ID, vocabulary, and practice history.
- **Included Lessons.** Choose, replace, or remove a cover from the connected Admin editor. The Admin sends the image with the lesson edit. The server validates the request, uploads to the private `man_lesson_covers` bucket with a unique path, and uses the existing atomic lesson save RPC for the cover reference and ordered vocabulary. Replacement and removal preserve previously stored assets. Local learner preview keeps its existing explicit loopback gate.
- **Save failures.** A confirmed database rejection deletes only the new object for that attempt via the Storage API. A missing response can hide a successful commit, so the server looks up the saved reference. If it still cannot confirm the outcome, or cannot confirm cleanup, Admin shows the exact private object path. Before removing a retained object, let the interrupted request settle, confirm that no lesson references the path, and obtain approval for that specific deletion. [Supabase Storage deletion](https://supabase.com/docs/guides/storage/management/delete-objects)
- **Hosted learner.** The published catalog still returns `cover_url: null`. The client calls `lesson-covers` separately with the project's browser key. The signer accepts the configured learner origins and signs only valid paths read from currently published lessons. It accepts no object paths from callers. URLs expire after five minutes and stay in memory. Missing images and signer failures leave the catalog and practice usable. The cover access matches the catalog's existing anonymous published-read policy.

### Production approval for hosted covers

1. Approve deploying the `lesson-covers` Edge Function with its production learner origin allowlist and project-managed keys. Verify the browser's publishable key and CORS preflight against the function's gateway configuration. Any gateway adjustment applies only to `lesson-covers`. [Supabase authorization headers](https://supabase.com/docs/guides/functions/auth-headers)
2. Approve publishing the learner Pages build with hosted dictionary processing disabled. Verify the cover on the published learner and confirm that missing images leave lessons usable, draft or future lessons receive no signed cover, and the bucket stays private. Use existing approved cover data or obtain separate approval for a production test upload.

The existing lesson path column, save RPC, and private bucket support this feature. This change requires no database migration or Storage policy change.

## Future development task

- [ ] Require learner authentication and validate a one-time paid license server-side before granting access to lessons, vocabulary cards, lesson covers, and other protected shared assets. Remove the temporary anonymous catalog grant after the licensed access path is verified. Review existing direct card and Storage access so an unlicensed user cannot bypass the license check with a known object URL. Test signed-out, unlicensed, licensed, and revoked access, and keep private learning records on the device. Payment processing and licensing are outside Phase 2D.
