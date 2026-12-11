# Storage schema

[![Revised storage diagram, revision 4](storageSchema.png)](storageSchema.png)

The [historical revised schema proposal](../archive/Mandarin_myLexiGo_Revised_Schema.md) describes an obsolete target data model. The November 29 reconciliation below records the physical names and migration scope; use the [current architecture](../ARCHITECTURE.md) and [verified schema inventory](../schema.md) for present contracts.

| Diagram | Supabase reconciliation |
| --- | --- |
| `MAN_entries` | `public.man_entries` exists and has a UUID primary key. The legacy app also has `public.mandarin_entries`. Dictionary reads currently use owner-scoped RLS. |
| `MAN_vocabulary_cards` | Existing `public.vocabulary_cards.entry_id` already points to `public.man_entries.id`. The table has `vocabulary_card_path`, `review_status` and `is_shared`. Reconcile any revised card metadata against those rows. |
| `MAN_included_lessons` | New `public.man_included_lessons` stores title, optional source and cover path, ordering, and publication timestamp. |
| `MAN_included_lesson_words` | New `public.man_included_lesson_words` links each lesson to exact `public.man_entries` senses and preserves the order through `position`. |
| Shared palace rooms and pins | Decide how to model cross-language room images and language-specific pin references. The existing `public.memory_palace_cards` is a legacy image index. |
| Shared buckets | Supabase has `man_vocabularyCard`, `man_audio`, `man_lesson_covers` and `memory_palaces`. The card, cover and palace buckets are private. The audio bucket is public. |
| IndexedDB | Personal lessons and examples, captures, pronunciation hints, private palaces and pins, FSRS, Quiz and unfinished sessions live on the learner’s device. |

## Included lessons

The prototype constructs course lessons in the browser from groups of ten seed characters using local IDs. Existing personal lessons are also held in browser data. A future shared catalog import needs a mapping from the lesson items to dictionary UUIDs, preserving ordering and resolving ambiguous meanings before import. The [first migration](../../supabase/migrations/20261129154459_create_man_included_lessons.sql) was applied and verified on November 29, 2026. It creates empty shared tables with one-based positions and unique word and position per lesson. The database grants access to the service role and keeps browser roles out while the publishing path is being designed. A learner-facing publishing path must account for the current owner-scoped dictionary permissions.

The optional cover is a nullable path. Practice, lesson progress and the learner’s SRS state stay on the device. See the [Lessons screen specification](lessons.md).
