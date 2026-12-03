# Database and data structures

Inspected Supabase project `dbqrenlvinqheyjppxby` on November 26, 2026. These are actual tables, not new migrations.

| Table | Observed role |
| --- | --- |
| `man_entries` | 325 revised dictionary entries: UUID, owner, Hanzi, traditional Hanzi, pinyin, English, entry type, HSK, sound clue, notes, verification and timestamps |
| `man_entry_research` | 325 research rows; entry reference, history, source JSON, imported unverified research, verification |
| `man_entry_components` | 144 ordered entry/component references, component role, explanation, verification |
| `vocabulary_cards` | 49 original cloud card records; nullable entry reference, subject, pinyin, sense, bucket/path, pending/approved/rejected, is_shared |
| `mandarin_entries` | 325 legacy dictionary rows still referenced by legacy review/link tables |
| `mandarin_review_states` | Existing cloud review state; not the local learning app's active persistence |
| `memory_palace_cards` | Legacy shared image index still used by the older app viewer |

No table, RLS policy, bucket visibility or cloud row is changed by this implementation. Legacy tables must not be deleted merely because newer names exist.

## Local administration snapshot

`mandarin/admin/.data/dictionary.json` uses `{format:'myCello-admin', version:1, entries, research, components, cards, buckets, objects, lessons?}`. It preserves the exported row fields and IDs. Local-only word fields include `meaning_fr`, `mnemonic`, `filenameMeaning`, `illustration` (raster data URL) and optional `example`. Local generated cards have `local_svg`, `storage_bucket:null`, `review_status:'pending'`, and `is_shared:false`.

`objects` is a point-in-time bucket inventory. The admin can explicitly refresh the root inventories of `man_vocabularyCard` and `mandarin-assets` and reconcile the local snapshot. Legacy objects participate only when an existing card record references them. The report retains unresolved matches and missing inventory paths for review. Refresh does not query or change the live card table.

## Vocabulary card versions

The live `vocabulary_cards` schema inspected on November 27, 2026 already supports multiple rows per entry. `entry_id` is a nullable foreign key to `man_entries.id`, and a unique index covers the linked entry, storage bucket, and object path. Each row has its own ID, review status, sharing flag, and timestamps. The `legacy_card_id` column links migrated legacy records. There is no active-version field or index, and `man_entries` has no `vocabulary_card_path` column. All 33 currently approved rows have an entry link, with no entry having multiple approved rows.

For the later versioning stage, reuse one `vocabulary_cards` row and distinct Storage object path per version. A proposed minimal addition is an active flag on the card row, constrained to linked, approved cards and protected by a partial unique index on `entry_id`. This can leave an entry with no active card before first approval. Switch the active row atomically when replacing or restoring, while retaining approval status, paths, and rows for previous versions. Keep sharing separate from activity. Preserve the entry ID and existing personal references. Verify and backfill existing approvals before the learning viewer depends on the flag. This is a schema proposal for review. Stage 2 requires no migration.

Learning bundles use `{format:'myCello-vocabulary-bundle', version:1, entries, lessons}`. They carry vocabulary, not administration owner IDs or research archives. The learning app uses its existing entry IDs, examples, lessons, reviews, palace and lessonPractice structures.

## Learner dictionary intake and pronunciation

The December 3, 2026 read-only audit found 338 `man_entries` rows under one owner, with 325 `needs_review` and 13 `unverified`. All of those rows belonged to the published curriculum. The revised learner catalog and existing admin refresh use `man_entries`. `mandarin_entries` remains a legacy table. The original dictionary RLS and curriculum publication rules apply to existing entries.

The [additive verification migration](../supabase/migrations/20261203184414_vocabulary_verification.sql) creates the service-only, RLS-enabled `man_vocabulary_submissions` queue with a deduplication key, status index, and canonical foreign key. Its JSON records retain the original and proposed fields, programmatic results, externally researched linguistic evidence, and append-only review history. `stage_man_learner_vocabulary` records intake without publishing. `review_man_vocabulary_submission` requires the configured central owner, checks revision and the latest candidate snapshot, serializes publication, and atomically creates or links the approved `man_entries` row and records the decision. Explicit merge enrichment fills missing metadata. Rejection retains a reason and optional learner-safe advice. Corrected submissions are approved rows with a correction timestamp. Research, components, and cards retain their existing records, grants, and status fields.

The live column audit found no `pronunciation_hint` column in either `man_entries` or legacy `mandarin_entries`. Both contain `sound_clue`, `pinyin`, and `audio_path`. `sound_clue` is an existing editorial aid with downstream readers. The learner's `pronunciationHint` stays in the learner snapshot and personal backup. Central enrollment, lookup and verification use pinyin and audio metadata. If a separate central hint field is discovered in another environment, inventory its owners and consumers, privately export the values, map confirmed personal hints by stable local and central IDs without overwriting learner edits, and verify backup/restore and dependent reads before proposing a separately approved removal. Audit `sound_clue` separately before any change to that field.
