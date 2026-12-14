# Mandarin production schema

Verified **December 10, 2026 (Toronto)** in project `dbqrenlvinqheyjppxby` (MammieLemondeWordStorage Project, US East 2, PostgreSQL 17.4), after the dedicated legacy `TRUNCATE` correction and before the later December 10 membership cutover. This is a dated catalog snapshot, not a fully current post-cutover schema. The later membership migrations and one active pilot membership are recorded in [HOSTED_DICTIONARY_ROLLOUT_RECORD.md](HOSTED_DICTIONARY_ROLLOUT_RECORD.md); refresh live metadata before planning another migration. Source comparison used `main` at `64270cdedc5dfd6b89d17cdb14a00fbe6d60b0ae` plus the existing working tree, including the [registered migration](../supabase/migrations/20261210131253_revoke_legacy_mandarin_truncate.sql).

[Production schema diagram](schema.png) · [Documentary DDL snapshot](schema.sql) · [Audit and approval decisions](schema-audit.md) · [Earlier dated observations](DATABASE_SCHEMA.md)

## Scope and methods

Matched the authenticated connector project against the linked project reference and the learner client configuration. An initial metadata discovery used a plain `SELECT`. Detailed catalog and aggregate reads used `BEGIN READ ONLY` after verifying `transaction_read_only=on`. Inspected `pg_class`, `pg_namespace`, `pg_roles`, `pg_attribute`, `pg_attrdef`, `pg_constraint`, `pg_index`, `pg_proc`, `pg_trigger`, `pg_policies`, `pg_depend`, `pg_rewrite`, `pg_extension`, `pg_publication`, `pg_publication_tables`, `information_schema.columns`, `storage.buckets`, `storage.objects` and `cron.job`. Exact table counts and aggregate path checks are point-in-time values. Individual personal records, Auth identities and storage object bodies were excluded.

The 14 listed tables have `postgres` as PostgreSQL owner and enabled, unforced RLS. Application ownership reflects current or historical consumers. The legacy user-scoped tables contain application data. The Supabase identity that owns the editorial dictionary is shared infrastructure, with a distinct application role from the learner who submits a word. Catalog inspection found no views, materialized views, owned sequences, identity/generated columns, app triggers or publication memberships on these 14 tables. No dependent views or materialized views were found. The storage policy `Read approved shared vocabulary card images` has a catalog dependency on `public.vocabulary_cards`. SQL function bodies and HTTP/Storage consumers also create dependencies that a relation dependency search alone cannot reveal.

Columns, indexes, and constraints inherit the owning relation's disposition unless the audit identifies a specific candidate. Current RPCs and shared Auth support routines are KEEP with high confidence. The storage policy inventory marks disabled upload checks through their exact `false` predicates. See the approval table before proposing ACL, policy, or lifecycle changes.

Other project schemas observed include `auth`, `storage`, `private`, `realtime`, `cron`, `extensions`, `graphql`, `graphql_public`, `net`, `vault`, `migration_archive`, `supabase_migrations` and `information_schema`. Platform and unrelated applications are protected. Details below cover the relevant interface to those services.

## Application tables

| Relation | Rows | Classification | Confidence | Ownership and purpose |
| --- | ---: | --- | --- | --- |
| `public.man_entries` | 338 | KEEP | High | Canonical editorial dictionary. One owner. Published membership controls learner access through the catalog RPC. |
| `public.man_entry_components` | 144 | KEEP | High | Ordered component edges for exact dictionary senses. |
| `public.man_entry_research` | 325 | KEEP | High | Editorial origin, source and imported legacy research. |
| `public.man_included_lesson_words` | 338 | KEEP | High | Physical lesson-to-sense join with ordered positions. |
| `public.man_included_lessons` | 28 | KEEP | High | All 28 included lessons have publication timestamps. Cover paths are empty. |
| `public.man_vocabulary_submissions` | 1 | KEEP | High | One pending submission. Original proposal, evidence, decision history and canonical link are protected. |
| `public.mandarin_character_examples` | 11 | INVESTIGATE | Medium | Legacy shared character examples. No physical FK to either dictionary. |
| `public.mandarin_entries` | 325 | MIGRATE | Medium | Historical owner-scoped dictionary. Preserve stable IDs and legacy-only fields before considering retirement. |
| `public.mandarin_entry_links` | 17 | MIGRATE | Medium | Historical entry-to-entry links. Confirm exact mappings and preserve relationship types and order. |
| `public.mandarin_exposures` | 0 | INVESTIGATE | Medium | Empty legacy exposure table. External callers and historical backups remain in scope. |
| `public.mandarin_review_events` | 0 | INVESTIGATE | Medium | Empty legacy review-event table with owner policies and FK dependencies. |
| `public.mandarin_review_states` | 1200 | MIGRATE | Medium | Historical personal scheduling records. Preserve independently of the current browser scheduler. |
| `public.memory_palace_cards` | 30 | KEEP | High | Legacy public image index. Root client source reads it and all 30 IDs have a logical reference from current cards. |
| `public.vocabulary_cards` | 66 | KEEP | High | Approval, exact-sense association, legacy bridge and Storage path catalog. |

`public.man_included_lesson_words` is the physical many-to-many join. `public.man_entry_components` references two dictionary rows per edge. The required research FK has a non-unique index, allowing multiple research rows per entry. Cards and resolved submissions may link to one canonical entry and an entry may have multiple cards/submissions. `vocabulary_cards.legacy_card_id` is a unique **logical** link to `memory_palace_cards.id`, with all 30 historical IDs present. Storage relations are logical bucket/path matches. A card can link to a bundled asset. The shared room template bucket has no corresponding room or pin table in this database.

### `public.man_entries`

`id` `uuid` PK required default `gen_random_uuid()`, `user_id` `uuid` FK required default `auth.uid()`, `hanzi` `text` required, `traditional_hanzi` `text`, `pinyin` `text`, `meaning_en` `text` required, `entry_type` `text` required, `part_of_speech` `text[]`, `hsk_level` `smallint`, `sound_clue` `text`, `audio_path` `text`, `usage_note_en` `text`, `admin_notes` `text`, `verification_status` `text` required default `'unverified'::text`, `verified_at` `timestamp with time zone`, `created_at` `timestamp with time zone` required default `now()`, `updated_at` `timestamp with time zone` required default `now()`.

Constraints `man_entries_entry_type_check` `CHECK ((entry_type = ANY (ARRAY['character'::text, 'expression'::text, 'radical'::text, 'sentence'::text])))`, `man_entries_hsk_level_check` `CHECK (((hsk_level IS NULL) OR (hsk_level > 0)))`, `man_entries_pkey` `PRIMARY KEY (id)`, `man_entries_user_id_fkey` `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`, `man_entries_verification_status_check` `CHECK ((verification_status = ANY (ARRAY['unverified'::text, 'needs_review'::text, 'verified'::text])))`. Indexes `man_entries_pkey`, `man_entries_user_hanzi_idx`, `man_entries_user_pinyin_idx`, `man_entries_user_type_idx`. See the [SQL snapshot](schema.sql) for full index definitions.

Grants `authenticated` DELETE, INSERT, SELECT, UPDATE. `postgres` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. `service_role` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE.

- `man_entries_delete_own` · `authenticated` · DELETE · using `(( SELECT auth.uid() AS uid) = user_id)`.
- `man_entries_insert_own` · `authenticated` · INSERT · check `(( SELECT auth.uid() AS uid) = user_id)`.
- `man_entries_select_own` · `authenticated` · SELECT · using `(( SELECT auth.uid() AS uid) = user_id)`.
- `man_entries_update_own` · `authenticated` · UPDATE · using `(( SELECT auth.uid() AS uid) = user_id)` · check `(( SELECT auth.uid() AS uid) = user_id)`.

### `public.man_entry_components`

`id` `uuid` PK required default `gen_random_uuid()`, `entry_id` `uuid` FK required, `component_entry_id` `uuid` FK required, `position` `integer` required, `role` `text`, `explanation_en` `text`, `verification_status` `text` required default `'needs_review'::text`, `created_at` `timestamp with time zone` required default `now()`, `updated_at` `timestamp with time zone` required default `now()`.

Constraints `man_entry_components_component_entry_id_fkey` `FOREIGN KEY (component_entry_id) REFERENCES man_entries(id)`, `man_entry_components_entry_id_fkey` `FOREIGN KEY (entry_id) REFERENCES man_entries(id) ON DELETE CASCADE`, `man_entry_components_entry_id_position_key` `UNIQUE (entry_id, "position")`, `man_entry_components_pkey` `PRIMARY KEY (id)`, `man_entry_components_position_check` `CHECK (("position" >= 1))`, `man_entry_components_role_check` `CHECK ((role = ANY (ARRAY['semantic'::text, 'phonetic'::text, 'both'::text, 'visual_mnemonic'::text])))`, `man_entry_components_verification_status_check` `CHECK ((verification_status = ANY (ARRAY['unverified'::text, 'needs_review'::text, 'verified'::text])))`. Indexes `man_entry_components_component_idx`, `man_entry_components_entry_id_position_key`, `man_entry_components_pkey`. See the [SQL snapshot](schema.sql) for full index definitions.

Grants `authenticated` DELETE, INSERT, SELECT, UPDATE. `postgres` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. `service_role` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE.

- `man_entry_components_owner` · `authenticated` · ALL · using `(EXISTS ( SELECT 1 FROM man_entries e WHERE ((e.id = man_entry_components.entry_id) AND (e.user_id = ( SELECT auth.uid() AS uid)))))` · check `((EXISTS ( SELECT 1 FROM man_entries e WHERE ((e.id = man_entry_components.entry_id) AND (e.user_id = ( SELECT auth.uid() AS uid))))) AND (EXISTS ( SELECT 1 FROM man_entries c WHERE ((c.id = man_entry_components.component_entry_id) AND (c.user_id = ( SELECT auth.uid() AS uid))))))`.

### `public.man_entry_research`

`id` `uuid` PK required default `gen_random_uuid()`, `entry_id` `uuid` FK required, `verified_origin_en` `text`, `sources` `jsonb` required default `'[]'::jsonb`, `imported_research` `jsonb`, `verification_status` `text` required default `'unverified'::text`, `verified_at` `timestamp with time zone`, `created_at` `timestamp with time zone` required default `now()`, `updated_at` `timestamp with time zone` required default `now()`.

Constraints `man_entry_research_entry_id_fkey` `FOREIGN KEY (entry_id) REFERENCES man_entries(id) ON DELETE CASCADE`, `man_entry_research_pkey` `PRIMARY KEY (id)`, `man_entry_research_sources_check` `CHECK ((jsonb_typeof(sources) = 'array'::text))`, `man_entry_research_verification_status_check` `CHECK ((verification_status = ANY (ARRAY['unverified'::text, 'needs_review'::text, 'verified'::text])))`. Indexes `man_entry_research_entry_idx`, `man_entry_research_pkey`. See the [SQL snapshot](schema.sql) for full index definitions.

Grants `authenticated` DELETE, INSERT, SELECT, UPDATE. `postgres` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. `service_role` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE.

- `man_entry_research_owner` · `authenticated` · ALL · using `(EXISTS ( SELECT 1 FROM man_entries e WHERE ((e.id = man_entry_research.entry_id) AND (e.user_id = ( SELECT auth.uid() AS uid)))))` · check `(EXISTS ( SELECT 1 FROM man_entries e WHERE ((e.id = man_entry_research.entry_id) AND (e.user_id = ( SELECT auth.uid() AS uid)))))`.

### `public.man_included_lesson_words`

`lesson_id` `uuid` FK/PK required, `entry_id` `uuid` FK/PK required, `position` `integer` required.

Constraints `man_included_lesson_words_entry_id_fkey` `FOREIGN KEY (entry_id) REFERENCES man_entries(id) ON DELETE RESTRICT`, `man_included_lesson_words_lesson_id_fkey` `FOREIGN KEY (lesson_id) REFERENCES man_included_lessons(id) ON DELETE CASCADE`, `man_included_lesson_words_lesson_id_position_key` `UNIQUE (lesson_id, "position")`, `man_included_lesson_words_pkey` `PRIMARY KEY (lesson_id, entry_id)`, `man_included_lesson_words_position_check` `CHECK (("position" > 0))`. Indexes `man_included_lesson_words_entry_id_idx`, `man_included_lesson_words_lesson_id_position_key`, `man_included_lesson_words_pkey`. See the [SQL snapshot](schema.sql) for full index definitions.

Grants `postgres` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. `service_role` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE.

No row policies. The direct access path is service-only.

### `public.man_included_lessons`

`id` `uuid` PK required default `gen_random_uuid()`, `title` `text` required, `source_label` `text`, `sort_order` `integer` required default `0`, `published_at` `timestamp with time zone`, `lesson_cover_image_path` `text`.

Constraints `man_included_lessons_pkey` `PRIMARY KEY (id)`, `man_included_lessons_title_check` `CHECK ((btrim(title) <> ''::text))`. Indexes `man_included_lessons_pkey`. See the [SQL snapshot](schema.sql) for full index definitions.

Grants `postgres` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. `service_role` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE.

No row policies. The direct access path is service-only.

### `public.man_vocabulary_submissions`

`id` `uuid` PK required default `gen_random_uuid()`, `owner_id` `uuid` FK required, `submission_key` `text` required, `original_vocabulary` `jsonb` required, `proposed_vocabulary` `jsonb` required, `status` `text` required default `'pending'::text`, `verification` `jsonb` required default `'{}'::jsonb`, `linguistic_evidence` `jsonb` required default `'{}'::jsonb`, `central_entry_id` `uuid` FK, `submitted_at` `timestamp with time zone` required default `now()`, `reviewed_by` `uuid` FK, `reviewed_at` `timestamp with time zone`, `resolved_by` `uuid` FK, `resolved_at` `timestamp with time zone`, `corrected_at` `timestamp with time zone`, `decision_note` `text`, `resolution` `jsonb` required default `'{}'::jsonb`, `review_history` `jsonb` required default `'[]'::jsonb`, `revision` `integer` required default `1`.

Constraints `man_vocabulary_submissions_central_entry_id_fkey` `FOREIGN KEY (central_entry_id) REFERENCES man_entries(id) ON DELETE RESTRICT`, `man_vocabulary_submissions_check` `CHECK (((status = ANY (ARRAY['approved'::text, 'merged'::text])) = (central_entry_id IS NOT NULL)))`, `man_vocabulary_submissions_check1` `CHECK (((status = ANY (ARRAY['approved'::text, 'merged'::text, 'rejected'::text])) = ((resolved_by IS NOT NULL) AND (resolved_at IS NOT NULL))))`, `man_vocabulary_submissions_check2` `CHECK (((corrected_at IS NULL) OR (status = 'approved'::text)))`, `man_vocabulary_submissions_original_vocabulary_check` `CHECK ((jsonb_typeof(original_vocabulary) = 'object'::text))`, `man_vocabulary_submissions_owner_id_fkey` `FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE RESTRICT`, `man_vocabulary_submissions_owner_id_submission_key_key` `UNIQUE (owner_id, submission_key)`, `man_vocabulary_submissions_pkey` `PRIMARY KEY (id)`, `man_vocabulary_submissions_proposed_vocabulary_check` `CHECK ((jsonb_typeof(proposed_vocabulary) = 'object'::text))`, `man_vocabulary_submissions_resolution_check` `CHECK ((jsonb_typeof(resolution) = 'object'::text))`, `man_vocabulary_submissions_resolved_by_fkey` `FOREIGN KEY (resolved_by) REFERENCES auth.users(id) ON DELETE RESTRICT`, `man_vocabulary_submissions_review_history_check` `CHECK ((jsonb_typeof(review_history) = 'array'::text))`, `man_vocabulary_submissions_reviewed_by_fkey` `FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE RESTRICT`, `man_vocabulary_submissions_revision_check` `CHECK ((revision > 0))`, `man_vocabulary_submissions_status_check` `CHECK ((status = ANY (ARRAY['pending'::text, 'ready'::text, 'attention'::text, 'approved'::text, 'merged'::text, 'rejected'::text])))`. Indexes `man_vocabulary_submissions_owner_id_submission_key_key`, `man_vocabulary_submissions_pkey`, `man_vocabulary_submissions_status_date_idx`. See the [SQL snapshot](schema.sql) for full index definitions.

Grants `postgres` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. `service_role` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE.

No row policies. The direct access path is service-only.

### `public.mandarin_character_examples`

`id` `uuid` PK required default `gen_random_uuid()`, `character` `text` required, `simplified` `text` required, `pinyin` `text`, `sound_clue` `text`, `meaning_en` `text` required, `meaning_fr` `text`, `position` `integer` required default `1`, `created_at` `timestamp with time zone` required default `now()`, `updated_at` `timestamp with time zone` required default `now()`.

Constraints `mandarin_character_examples_character_simplified_key` `UNIQUE ("character", simplified)`, `mandarin_character_examples_pkey` `PRIMARY KEY (id)`, `mandarin_character_examples_position_check` `CHECK (("position" > 0))`. Indexes `mandarin_character_examples_character_simplified_key`, `mandarin_character_examples_pkey`. See the [SQL snapshot](schema.sql) for full index definitions.

Grants `anon` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE. `authenticated` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE. `postgres` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. `service_role` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE.

- `mandarin_character_examples_public_read` · `anon`, `authenticated` · SELECT · using `true`.

### `public.mandarin_entries`

`id` `uuid` PK required default `gen_random_uuid()`, `user_id` `uuid` FK required, `entry_type` `text` required, `simplified` `text` required, `traditional` `text`, `pinyin` `text`, `sound_clue` `text`, `meaning_en` `text` required, `meaning_fr` `text`, `radical` `text`, `components` `text`, `phonetic_component` `text`, `stroke_count` `integer`, `independent_use` `text`, `notes` `text`, `source` `text`, `tags` `text[]` required default `'{}'::text[]`, `character_image_path` `text`, `meaning_image_path` `text`, `mnemonic_image_path` `text`, `audio_path` `text`, `stroke_source` `text` required default `'hanzi_writer'::text`, `first_learned_at` `timestamp with time zone` required default `now()`, `last_used_at` `timestamp with time zone`, `created_at` `timestamp with time zone` required default `now()`, `updated_at` `timestamp with time zone` required default `now()`.

Constraints `mandarin_entries_entry_type_check` `CHECK ((entry_type = ANY (ARRAY['character'::text, 'word'::text, 'sentence'::text, 'expression'::text])))`, `mandarin_entries_independent_use_check` `CHECK (((independent_use IS NULL) OR (independent_use = ANY (ARRAY['yes'::text, 'sometimes'::text, 'component_only'::text]))))`, `mandarin_entries_pkey` `PRIMARY KEY (id)`, `mandarin_entries_stroke_count_check` `CHECK (((stroke_count IS NULL) OR (stroke_count >= 0)))`, `mandarin_entries_user_id_fkey` `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`. Indexes `mandarin_entries_pkey`, `mandarin_entries_user_pinyin_idx`, `mandarin_entries_user_type_idx`. See the [SQL snapshot](schema.sql) for full index definitions.

Grants `authenticated` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE. `postgres` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. `service_role` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE.

- `mandarin_entries_delete_own` · `authenticated` · DELETE · using `(( SELECT auth.uid() AS uid) = user_id)`.
- `mandarin_entries_insert_own` · `authenticated` · INSERT · check `(( SELECT auth.uid() AS uid) = user_id)`.
- `mandarin_entries_select_own` · `authenticated` · SELECT · using `(( SELECT auth.uid() AS uid) = user_id)`.
- `mandarin_entries_update_own` · `authenticated` · UPDATE · using `(( SELECT auth.uid() AS uid) = user_id)` · check `(( SELECT auth.uid() AS uid) = user_id)`.

### `public.mandarin_entry_links`

`id` `uuid` PK required default `gen_random_uuid()`, `user_id` `uuid` FK required, `parent_entry_id` `uuid` FK required, `child_entry_id` `uuid` FK required, `relationship` `text` required, `position` `integer`, `created_at` `timestamp with time zone` required default `now()`.

Constraints `mandarin_entry_links_child_entry_id_fkey` `FOREIGN KEY (child_entry_id) REFERENCES mandarin_entries(id) ON DELETE CASCADE`, `mandarin_entry_links_parent_entry_id_child_entry_id_relatio_key` `UNIQUE (parent_entry_id, child_entry_id, relationship)`, `mandarin_entry_links_parent_entry_id_fkey` `FOREIGN KEY (parent_entry_id) REFERENCES mandarin_entries(id) ON DELETE CASCADE`, `mandarin_entry_links_pkey` `PRIMARY KEY (id)`, `mandarin_entry_links_relationship_check` `CHECK ((relationship = ANY (ARRAY['contains'::text, 'example_of'::text, 'component_of'::text, 'related'::text])))`, `mandarin_entry_links_user_id_fkey` `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`. Indexes `mandarin_entry_links_parent_entry_id_child_entry_id_relatio_key`, `mandarin_entry_links_pkey`. See the [SQL snapshot](schema.sql) for full index definitions.

Grants `authenticated` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE. `postgres` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. `service_role` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE.

- `mandarin_links_delete_own` · `authenticated` · DELETE · using `(( SELECT auth.uid() AS uid) = user_id)`.
- `mandarin_links_insert_own` · `authenticated` · INSERT · check `(( SELECT auth.uid() AS uid) = user_id)`.
- `mandarin_links_select_own` · `authenticated` · SELECT · using `(( SELECT auth.uid() AS uid) = user_id)`.
- `mandarin_links_update_own` · `authenticated` · UPDATE · using `(( SELECT auth.uid() AS uid) = user_id)` · check `(( SELECT auth.uid() AS uid) = user_id)`.

### `public.mandarin_exposures`

`id` `uuid` PK required default `gen_random_uuid()`, `user_id` `uuid` FK required, `entry_id` `uuid` FK required, `exposure_type` `text` required, `context_note` `text`, `used_at` `timestamp with time zone` required default `now()`.

Constraints `mandarin_exposures_entry_id_fkey` `FOREIGN KEY (entry_id) REFERENCES mandarin_entries(id) ON DELETE CASCADE`, `mandarin_exposures_exposure_type_check` `CHECK ((exposure_type = ANY (ARRAY['lesson'::text, 'conversation'::text, 'reading'::text, 'writing'::text, 'listening'::text, 'sentence'::text, 'other'::text])))`, `mandarin_exposures_pkey` `PRIMARY KEY (id)`, `mandarin_exposures_user_id_fkey` `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`. Indexes `mandarin_exposures_entry_idx`, `mandarin_exposures_pkey`. See the [SQL snapshot](schema.sql) for full index definitions.

Grants `authenticated` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE. `postgres` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. `service_role` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE.

- `mandarin_exposures_delete_own` · `authenticated` · DELETE · using `(( SELECT auth.uid() AS uid) = user_id)`.
- `mandarin_exposures_insert_own` · `authenticated` · INSERT · check `(( SELECT auth.uid() AS uid) = user_id)`.
- `mandarin_exposures_select_own` · `authenticated` · SELECT · using `(( SELECT auth.uid() AS uid) = user_id)`.
- `mandarin_exposures_update_own` · `authenticated` · UPDATE · using `(( SELECT auth.uid() AS uid) = user_id)` · check `(( SELECT auth.uid() AS uid) = user_id)`.

### `public.mandarin_review_events`

`id` `uuid` PK required default `gen_random_uuid()`, `user_id` `uuid` FK required, `entry_id` `uuid` FK required, `skill_type` `text` required, `result` `text` required, `response_ms` `integer`, `hint_used` `boolean` required default `false`, `reviewed_at` `timestamp with time zone` required default `now()`.

Constraints `mandarin_review_events_entry_id_fkey` `FOREIGN KEY (entry_id) REFERENCES mandarin_entries(id) ON DELETE CASCADE`, `mandarin_review_events_pkey` `PRIMARY KEY (id)`, `mandarin_review_events_response_ms_check` `CHECK (((response_ms IS NULL) OR (response_ms >= 0)))`, `mandarin_review_events_result_check` `CHECK ((result = ANY (ARRAY['fast_independent'::text, 'slow_independent'::text, 'self_corrected'::text, 'hinted'::text, 'recognized_not_read'::text, 'read_not_understood'::text, 'incorrect'::text])))`, `mandarin_review_events_user_id_fkey` `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`. Indexes `mandarin_review_events_entry_idx`, `mandarin_review_events_pkey`. See the [SQL snapshot](schema.sql) for full index definitions.

Grants `authenticated` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE. `postgres` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. `service_role` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE.

- `mandarin_events_delete_own` · `authenticated` · DELETE · using `(( SELECT auth.uid() AS uid) = user_id)`.
- `mandarin_events_insert_own` · `authenticated` · INSERT · check `(( SELECT auth.uid() AS uid) = user_id)`.
- `mandarin_events_select_own` · `authenticated` · SELECT · using `(( SELECT auth.uid() AS uid) = user_id)`.

### `public.mandarin_review_states`

`id` `uuid` PK required default `gen_random_uuid()`, `user_id` `uuid` FK required, `entry_id` `uuid` FK required, `skill_type` `text` required, `strength` `numeric(5,2)` required default `0`, `interval_days` `integer` required default `0`, `correct_streak` `integer` required default `0`, `last_result` `text`, `last_response_ms` `integer`, `last_reviewed_at` `timestamp with time zone`, `next_review_at` `timestamp with time zone` required default `now()`, `updated_at` `timestamp with time zone` required default `now()`.

Constraints `mandarin_review_states_correct_streak_check` `CHECK ((correct_streak >= 0))`, `mandarin_review_states_entry_id_fkey` `FOREIGN KEY (entry_id) REFERENCES mandarin_entries(id) ON DELETE CASCADE`, `mandarin_review_states_entry_id_skill_type_key` `UNIQUE (entry_id, skill_type)`, `mandarin_review_states_interval_days_check` `CHECK ((interval_days >= 0))`, `mandarin_review_states_last_response_ms_check` `CHECK (((last_response_ms IS NULL) OR (last_response_ms >= 0)))`, `mandarin_review_states_last_result_check` `CHECK (((last_result IS NULL) OR (last_result = ANY (ARRAY['fast_independent'::text, 'slow_independent'::text, 'self_corrected'::text, 'hinted'::text, 'recognized_not_read'::text, 'read_not_understood'::text, 'incorrect'::text]))))`, `mandarin_review_states_pkey` `PRIMARY KEY (id)`, `mandarin_review_states_skill_type_check` `CHECK ((skill_type = ANY (ARRAY['character_to_meaning'::text, 'character_to_pronunciation'::text, 'character_to_pinyin'::text, 'pinyin_to_character'::text, 'sound_to_character'::text, 'meaning_to_character'::text, 'picture_to_character'::text, 'character_to_picture'::text, 'write_character'::text, 'sentence_reading'::text, 'sentence_use'::text])))`, `mandarin_review_states_strength_check` `CHECK (((strength >= (0)::numeric) AND (strength <= (100)::numeric)))`, `mandarin_review_states_user_id_fkey` `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`. Indexes `mandarin_review_states_due_idx`, `mandarin_review_states_entry_id_skill_type_key`, `mandarin_review_states_pkey`. See the [SQL snapshot](schema.sql) for full index definitions.

Grants `authenticated` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE. `postgres` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. `service_role` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE.

- `mandarin_states_delete_own` · `authenticated` · DELETE · using `(( SELECT auth.uid() AS uid) = user_id)`.
- `mandarin_states_insert_own` · `authenticated` · INSERT · check `(( SELECT auth.uid() AS uid) = user_id)`.
- `mandarin_states_select_own` · `authenticated` · SELECT · using `(( SELECT auth.uid() AS uid) = user_id)`.
- `mandarin_states_update_own` · `authenticated` · UPDATE · using `(( SELECT auth.uid() AS uid) = user_id)` · check `(( SELECT auth.uid() AS uid) = user_id)`.

### `public.memory_palace_cards`

`id` `uuid` PK required default `gen_random_uuid()`, `subject_type` `text` required, `subject_text` `text` required, `storage_path` `text` required, `title` `text`, `note` `text`, `created_at` `timestamp with time zone` required default `now()`, `updated_at` `timestamp with time zone` required default `now()`.

Constraints `memory_palace_cards_pkey` `PRIMARY KEY (id)`, `memory_palace_cards_subject_type_check` `CHECK ((subject_type = ANY (ARRAY['character'::text, 'expression'::text])))`, `memory_palace_cards_subject_type_subject_text_key` `UNIQUE (subject_type, subject_text)`. Indexes `memory_palace_cards_pkey`, `memory_palace_cards_subject_type_subject_text_key`. See the [SQL snapshot](schema.sql) for full index definitions.

Grants `anon` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE. `authenticated` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, UPDATE. `postgres` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. `service_role` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE.

- `Memory palace cards are readable` · `anon`, `authenticated` · SELECT · using `true`.

### `public.vocabulary_cards`

`id` `uuid` PK required default `gen_random_uuid()`, `entry_id` `uuid` FK, `subject_type` `text` required, `subject_text` `text` required, `pinyin` `text`, `sense` `text`, `storage_bucket` `text`, `vocabulary_card_path` `text` required, `title` `text`, `note` `text`, `review_status` `text` required default `'pending'::text`, `is_shared` `boolean` required default `false`, `legacy_card_id` `uuid`, `created_at` `timestamp with time zone` required default `now()`, `updated_at` `timestamp with time zone` required default `now()`.

Constraints `vocabulary_cards_check` `CHECK (((NOT is_shared) OR (review_status = 'approved'::text)))`, `vocabulary_cards_check1` `CHECK ( CASE WHEN (storage_bucket IS NULL) THEN (vocabulary_card_path ~~ 'https://%'::text) ELSE ((length(btrim(storage_bucket)) > 0) AND (vocabulary_card_path !~ '(^/\|://\|(^\|/)\.\.?(/\|$))'::text)) END)`, `vocabulary_cards_entry_id_fkey` `FOREIGN KEY (entry_id) REFERENCES man_entries(id) ON DELETE SET NULL`, `vocabulary_cards_legacy_card_id_key` `UNIQUE (legacy_card_id)`, `vocabulary_cards_pkey` `PRIMARY KEY (id)`, `vocabulary_cards_review_status_check` `CHECK ((review_status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])))`, `vocabulary_cards_subject_text_check` `CHECK ((btrim(subject_text) <> ''::text))`, `vocabulary_cards_vocabulary_card_path_check` `CHECK ((btrim(vocabulary_card_path) <> ''::text))`. Indexes `vocabulary_cards_entry_image_idx`, `vocabulary_cards_legacy_card_id_key`, `vocabulary_cards_pkey`. See the [SQL snapshot](schema.sql) for full index definitions.

Grants `authenticated` SELECT. `postgres` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. `service_role` DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. The `anon` role also has column-level SELECT on `id`, `subject_type`, `subject_text`, `pinyin`, `sense`, `storage_bucket`, `vocabulary_card_path`, `title`, `note`, `review_status`, `is_shared`.

- `vocabulary_cards_read_own` · `authenticated` · SELECT · using `(EXISTS ( SELECT 1 FROM man_entries e WHERE ((e.id = vocabulary_cards.entry_id) AND (e.user_id = ( SELECT auth.uid() AS uid)))))`.
- `vocabulary_cards_read_shared` · `anon`, `authenticated` · SELECT · using `(is_shared AND (review_status = 'approved'::text))`.

## Server routines and cross-application dependencies

| Routine and arguments | Return and execution | Purpose |
| --- | --- | --- |
| `private.current_app_user_id()` | `uuid`. Definer. `postgres=X/postgres`, `authenticated=X/postgres` | Shared own-account lookup by auth.uid() for legacy child and educator access. |
| `public.get_man_published_lesson_catalog()` | `jsonb`. Definer. `postgres=X/postgres`, `service_role=X/postgres`, `anon=X/postgres`, `authenticated=X/postgres` | Projects published lessons and ordered public vocabulary. It returns null for cover URLs and does not return editorial owner IDs or notes. |
| `public.handle_new_auth_user()` | `trigger`. Definer. `postgres=X/postgres`, `service_role=X/postgres` | Shared Auth trigger routine. Provisions legacy users and a free membership on signup, and can link a legacy profile on email conflict. |
| `public.review_man_vocabulary_submission(p_id uuid, p_revision integer, p_admin_id uuid, p_action text, p_draft jsonb, p_word jsonb, p_verification jsonb, p_linguistic_evidence jsonb, p_expected jsonb, p_target_id uuid, p_note text, p_resolution jsonb)` | `jsonb`. Invoker. `postgres=X/postgres`, `service_role=X/postgres` | Checks revision, canonical owner and latest candidate state, then links, creates, corrects, merges or rejects in a transaction. |
| `public.save_man_included_lesson(p_lesson_id uuid, p_title text, p_source_label text, p_sort_order integer, p_cover text, p_published boolean, p_entry_ids uuid[], p_original jsonb)` | `jsonb`. Invoker. `postgres=X/postgres`, `service_role=X/postgres` | Atomically saves lesson metadata and exact ordered membership with stale-edit checks. |
| `public.stage_man_learner_vocabulary(p_owner_id uuid, p_word jsonb, p_identity_hanzi text, p_reading text)` | `uuid`. Invoker. `postgres=X/postgres`, `service_role=X/postgres` | Validates the single dictionary owner and deduplicates pending intake. |

All six routines are owned by `postgres` and set an empty `search_path`. The four Mandarin RPC definitions are in the SQL snapshot. Shared trigger `auth.users.on_auth_user_created` is `AFTER INSERT FOR EACH ROW` and calls `public.handle_new_auth_user()`. Physical shared FKs include `public.users.auth_user_id` and `public.memberships.auth_user_id` to `auth.users.id`, and `public.children.user_id` to `public.users.id`, each with `ON DELETE CASCADE`. The Mandarin FKs to Auth are in the table descriptions. The submission owner and reviewer/resolver Auth FKs are `ON DELETE RESTRICT`.

Shared boundary columns (catalog metadata only). KEEP, high confidence for Auth, legacy membership/profile/child dependencies and Storage metadata. Educator isolation is shared and protected.

| Relation | Reviewed columns | Catalog ACL |
| --- | --- | --- |
| `storage.buckets` | `id text`, `name text`, `public boolean? default false`, `file_size_limit bigint?`, `allowed_mime_types ARRAY?`, `owner_id text?` | `supabase_storage_admin=a*r*w*d*D*x*t*m*/supabase_storage_admin`, `anon=arwd/supabase_storage_admin`, `authenticated=arwd/supabase_storage_admin`, `service_role=arwdDxtm/supabase_storage_admin`, `postgres=a*r*w*d*D*x*t*m*/supabase_storage_admin` |
| `public.children` | `id integer default nextval('children_id_seq'::regclass)`, `user_id uuid`, `name character varying`, `age integer?`, `created_at timestamp with time zone? default CURRENT_TIMESTAMP`, `updated_at timestamp with time zone? default CURRENT_TIMESTAMP` | `postgres=arwdDxtm/postgres`, `service_role=arwdDxtm/postgres`, `authenticated=arwd/postgres` |
| `public.educator_accounts` | `id uuid default gen_random_uuid()`, `user_id uuid`, `display_name text?`, `school_name text?`, `organization_name text?`, `bio text?`, `is_active boolean default true`, `created_at timestamp with time zone default now()`, `updated_at timestamp with time zone default now()` | `postgres=arwdDxtm/postgres`, `authenticated=arwdDxtm/postgres`, `service_role=arwdDxtm/postgres` |
| `public.memberships` | `auth_user_id uuid`, `plan text default 'free'::text`, `access_source text default 'free'::text`, `billing_interval text?`, `status text default 'active'::text`, `stripe_customer_id text?`, `stripe_subscription_id text?`, `stripe_price_id text?`, `current_period_end timestamp with time zone?`, `complimentary_note text?`, `complimentary_expires_at timestamp with time zone?`, `created_at timestamp with time zone default now()`, `updated_at timestamp with time zone default now()` | `postgres=arwdDxtm/postgres`, `authenticated=rDxtm/postgres`, `service_role=arwdDxtm/postgres` |
| `storage.objects` | `id uuid default gen_random_uuid()`, `bucket_id text?`, `name text?`, `metadata jsonb?`, `owner_id text?` | `supabase_storage_admin=a*r*w*d*D*x*t*m*/supabase_storage_admin`, `anon=arwd/supabase_storage_admin`, `authenticated=arwd/supabase_storage_admin`, `service_role=arwdDxtm/supabase_storage_admin`, `postgres=a*r*w*d*D*x*t*m*/supabase_storage_admin` |
| `public.users` | `id uuid default uuid_generate_v4()`, `email character varying`, `username character varying`, `password_hash character varying?`, `is_admin boolean? default false`, `trial_ends_at timestamp with time zone?`, `is_subscribed boolean? default false`, `created_at timestamp with time zone? default CURRENT_TIMESTAMP`, `updated_at timestamp with time zone? default CURRENT_TIMESTAMP`, `auth_user_id uuid?`, `parent_pin_hash text?`, `parent_pin_failures integer default 0`, `parent_pin_locked_until timestamp with time zone?` | `postgres=arwdDxtm/postgres`, `service_role=arwdDxtm/postgres` |
| `auth.users` | `id uuid`, `email character varying?`, `email_confirmed_at timestamp with time zone?`, `is_anonymous boolean default false` | `supabase_auth_admin=arwdDxtm/supabase_auth_admin`, `dashboard_user=arwdDxtm/supabase_auth_admin`, `postgres=ar*wdDxtm/supabase_auth_admin` |

The `public.users` ACL does not grant browser-role table access. `public.memberships` gives authenticated SELECT with own-row RLS. Shared account policies inspected include:

- `public.children` `children_delete_own` · `authenticated` · DELETE · using `(user_id = ( SELECT private.current_app_user_id() AS current_app_user_id))`.
- `public.children` `children_insert_own` · `authenticated` · INSERT · check `(user_id = ( SELECT private.current_app_user_id() AS current_app_user_id))`.
- `public.children` `children_select_own` · `authenticated` · SELECT · using `(user_id = ( SELECT private.current_app_user_id() AS current_app_user_id))`.
- `public.children` `children_update_own` · `authenticated` · UPDATE · using `(user_id = ( SELECT private.current_app_user_id() AS current_app_user_id))` · check `(user_id = ( SELECT private.current_app_user_id() AS current_app_user_id))`.
- `public.educator_accounts` `educator_accounts_insert_own` · `authenticated` · INSERT · check `(user_id = ( SELECT private.current_app_user_id() AS current_app_user_id))`.
- `public.educator_accounts` `educator_accounts_select_own` · `authenticated` · SELECT · using `(user_id = ( SELECT private.current_app_user_id() AS current_app_user_id))`.
- `public.educator_accounts` `educator_accounts_update_own` · `authenticated` · UPDATE · using `(user_id = ( SELECT private.current_app_user_id() AS current_app_user_id))` · check `(user_id = ( SELECT private.current_app_user_id() AS current_app_user_id))`.
- `public.memberships` `memberships_select_own` · `authenticated` · SELECT · using `(auth_user_id = ( SELECT auth.uid() AS uid))`.
- `public.users` `users_select_own` · `authenticated` · SELECT · using `(auth_user_id = ( SELECT auth.uid() AS uid))`.
- `public.users` `users_update_own` · `authenticated` · UPDATE · using `(auth_user_id = ( SELECT auth.uid() AS uid))` · check `(auth_user_id = ( SELECT auth.uid() AS uid))`.

The catalog reported these schema ACLs. `auth` `supabase_admin=UC/supabase_admin`, `anon=U/supabase_admin`, `authenticated=U/supabase_admin`, `service_role=U/supabase_admin`, `supabase_auth_admin=UC/supabase_admin`, `dashboard_user=UC/supabase_admin`, `postgres=U/supabase_admin`; `storage` `supabase_admin=UC/supabase_admin`, `postgres=U*/supabase_admin`, `anon=U/supabase_admin`, `authenticated=U/supabase_admin`, `service_role=U/supabase_admin`, `supabase_storage_admin=UC/supabase_admin`, `dashboard_user=UC/supabase_admin`; `public` `pg_database_owner=UC/pg_database_owner`, `=U/pg_database_owner`, `postgres=U/pg_database_owner`, `anon=U/pg_database_owner`, `authenticated=U/pg_database_owner`, `service_role=U/pg_database_owner`; `realtime` `supabase_admin=UC/supabase_admin`, `postgres=U*/supabase_admin`, `anon=U/supabase_admin`, `authenticated=U/supabase_admin`, `service_role=U/supabase_admin`, `supabase_realtime_admin=UC/supabase_admin`; `private` `postgres=UC/postgres`, `authenticated=U/postgres`; `cron` `supabase_admin=UC/supabase_admin`, `postgres=U*/supabase_admin`. Other public/private routines observed and protected include `public.capture_alycia_rank_snapshot()`, `public.normalize_alycia_vote_label()`, `public.normalize_vocabulary_list_item_review_status()`, `public.sync_book_vocabulary_list_item()`, `public.update_updated_at_column()`.

Installed extensions are `pg_catalog.pg_cron` 1.6, `pg_catalog.plpgsql` 1.0, `extensions.http` 1.6, `extensions.pg_net` 0.14.0, `extensions.pgcrypto` 1.3, `extensions.uuid-ossp` 1.1, `extensions.pg_stat_statements` 1.11, `vault.supabase_vault` 0.3.1. The only observed `cron.job` was `alycia-hourly-rank-capture` (active, `12 * * * *`), with no Mandarin indicator in its command. The only member of `supabase_realtime` was `public.alycia_rank_checks`. Both are protected shared-project dependencies. External schedules and Realtime clients remain unverified.

## Storage configuration

All listed buckets are `STANDARD`, with AVIF autodetection off, versioning disabled and no lifecycle configuration present. Counts are metadata row counts.

| Bucket ID and name | Access flag | Objects | Limit in bytes | Allowed MIME types | Classification, confidence and use |
| --- | --- | ---: | ---: | --- | --- |
| `man_audio` | Public | 309 | 10485760 | `audio/mpeg`, `audio/mp4`, `audio/wav`, `audio/ogg`, `audio/webm` | KEEP | High | Canonical learner audio under `dictionary/`. |
| `man_lesson_covers` | Private | 0 | Unset | Unset | KEEP | High | Private Admin Lessons upload and read target. No stored objects or lesson cover paths. |
| `man_vocabularyCard` | Private | 80 | Unset | Unset | KEEP | High | Case-sensitive canonical card images at bucket root. |
| `mandarin-assets` | Private | 35 | 10485760 | `image/png`, `image/jpeg`, `image/webp`, `image/svg+xml`, `audio/mpeg`, `audio/mp4`, `audio/wav`, `audio/ogg` | KEEP | High | Legacy root assets. Current card catalog has a pending asset here and legacy source still uses this bucket. |
| `mandarin-sounds` | Public | 309 | 10485760 | `audio/mpeg`, `audio/mp4`, `audio/wav`, `audio/ogg`, `audio/webm` | MIGRATE | Medium | Legacy audio under `dictionary/`. Keep until byte parity and clients are verified. |
| `memory_palaces` | Private | 1 | Unset | Unset | KEEP | High | Room-image bucket. One root object and zero images matching the anonymous `templates/` policy. |
| `scenarios` | Public | 5 | Unset | Unset | KEEP | High | Protected other/shared application bucket. |
| `screenshot` | Private | 33 | Unset | Unset | KEEP | High | Protected other/shared application bucket. |
| `sounds` | Public | 1394 | Unset | Unset | KEEP | High | Protected other/shared application bucket. |
| `word-assets` | Private | 0 | Unset | Unset | KEEP | High | Protected other/shared application bucket. |
| `word-images` | Public | 482 | Unset | Unset | KEEP | High | Protected other/shared application bucket. |

`man_cover`, `memory-palace-cards` and `memory-palaces` are absent as live bucket IDs. The current app references `memory_palaces`, and the historical root client has a `memory-palace-cards` fallback. Its indexed image paths are absolute HTTPS URLs (30 of 30). No exact matches were found against keys in `mandarin-assets` or `memory_palaces`. Linkage to current cards is through `legacy_card_id`. Parsing the legacy signed URLs produced 29 references to exact root keys in `mandarin-assets`. The remaining URL is a GitHub raw asset. Signed URL expiry and retrieval were not tested. The earlier [Revision 4 diagram](design/storageSchema.png) is preserved with its [historical reconciliation](design/storageSchema.md). It depicts the planned data model, including server rooms/pins and normalized local stores.

Current card distribution:

| Bucket | Status | Shared | Rows | Linked to canonical entry | Legacy ID populated | Missing exact Storage key |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| `man_vocabularyCard` | approved | yes | 33 | 33 | 29 | 1 |
| `man_vocabularyCard` | pending | no | 31 | 27 | 0 | 0 |
| `mandarin-assets` | pending | no | 1 | 1 | 0 | 0 |
| NULL | approved | yes | 1 | 1 | 1 | 1 (verified bundled URL) |

Only the recognized bundled path is handled specially by the current learner. The aggregate does not identify individual objects. The learner uses the published audio path in `man_audio`. `man_audio` and `mandarin-sounds` have 309 matching keys and 309 matching metadata sizes. No ETag pairs matched. This establishes naming overlap, with byte equivalence unresolved. The current room viewer lists `templates/` and can try the root in local Admin. Zero objects match the anonymous template policy. See the [audit](schema-audit.md) for deployment and client caveats.

### Storage policies

`storage.objects` has RLS. Browser roles have ordinary row-level DML grants on `storage.objects` and `storage.buckets`, which are constrained by policies. The inspected `storage.buckets` catalog returned no policies. The following are policy definitions with whitespace normalized. Approved shared card image reads are scoped to `anon` and consult card metadata. The owner-folder path in `mandarin-assets` and exact historical object read exceptions are separate. The `palace_*_upload` policies listed with `false` are inert individually. Other permissive policies still apply if their own predicates match.

| Relation | Policy | Roles | Command | Using | With check |
| --- | --- | --- | --- | --- | --- |
| `storage.objects` | `Allow  anon  uploads  to  scenarios` | `anon` | INSERT | — | `(bucket_id = 'scenarios'::text)` |
| `storage.objects` | `Allow anon upload sjxv4z_0` | `anon` | INSERT | — | `(bucket_id = 'scenarios'::text)` |
| `storage.objects` | `Allow public updates to sounds` | `public` | UPDATE | `(bucket_id = 'sounds'::text)` | — |
| `storage.objects` | `Allow public uploads to sounds` | `public` | INSERT | — | `(bucket_id = 'sounds'::text)` |
| `storage.objects` | `Read approved shared vocabulary card images` | `anon` | SELECT | `((bucket_id = 'man_vocabularyCard'::text) AND (EXISTS ( SELECT 1 FROM vocabulary_cards card WHERE ((card.storage_bucket = objects.bucket_id) AND (card.vocabulary_card_path = objects.name) AND (card.review_status = 'approved'::text) AND card.is_shared))))` | — |
| `storage.objects` | `Read shared memory palace templates` | `anon` | SELECT | `((bucket_id = 'memory_palaces'::text) AND (name ~* '^templates/[^/]+\.(png\|webp\|jpe?g)$'::text))` | — |
| `storage.objects` | `book_image_admin_delete` | `authenticated` | DELETE | `((bucket_id = 'word-images'::text) AND (EXISTS ( SELECT 1 FROM users u WHERE ((u.auth_user_id = ( SELECT auth.uid() AS uid)) AND (u.is_admin = true)))))` | — |
| `storage.objects` | `book_image_admin_insert` | `authenticated` | INSERT | — | `((bucket_id = 'word-images'::text) AND (EXISTS ( SELECT 1 FROM users u WHERE ((u.auth_user_id = ( SELECT auth.uid() AS uid)) AND (u.is_admin = true)))))` |
| `storage.objects` | `book_image_admin_select` | `authenticated` | SELECT | `((bucket_id = 'word-images'::text) AND (EXISTS ( SELECT 1 FROM users u WHERE ((u.auth_user_id = ( SELECT auth.uid() AS uid)) AND (u.is_admin = true)))))` | — |
| `storage.objects` | `book_image_admin_update` | `authenticated` | UPDATE | `((bucket_id = 'word-images'::text) AND (EXISTS ( SELECT 1 FROM users u WHERE ((u.auth_user_id = ( SELECT auth.uid() AS uid)) AND (u.is_admin = true)))))` | `((bucket_id = 'word-images'::text) AND (EXISTS ( SELECT 1 FROM users u WHERE ((u.auth_user_id = ( SELECT auth.uid() AS uid)) AND (u.is_admin = true)))))` |
| `storage.objects` | `mandarin_assets_delete_own` | `authenticated` | DELETE | `((bucket_id = 'mandarin-assets'::text) AND ((storage.foldername(name))[1] = ( SELECT (auth.uid())::text AS uid)))` | — |
| `storage.objects` | `mandarin_assets_insert_own` | `authenticated` | INSERT | — | `((bucket_id = 'mandarin-assets'::text) AND ((storage.foldername(name))[1] = ( SELECT (auth.uid())::text AS uid)))` |
| `storage.objects` | `mandarin_assets_select_own` | `authenticated` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND ((storage.foldername(name))[1] = ( SELECT (auth.uid())::text AS uid)))` | — |
| `storage.objects` | `mandarin_assets_update_own` | `authenticated` | UPDATE | `((bucket_id = 'mandarin-assets'::text) AND ((storage.foldername(name))[1] = ( SELECT (auth.uid())::text AS uid)))` | `((bucket_id = 'mandarin-assets'::text) AND ((storage.foldername(name))[1] = ( SELECT (auth.uid())::text AS uid)))` |
| `storage.objects` | `mandarin_read_memory_image_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'mem_read.png'::text))` | — |
| `storage.objects` | `mandarin_see_meet_memory_image_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'mem_see_meet.png'::text))` | — |
| `storage.objects` | `mandarin_sky_memory_image_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'mem_sky_heaven.png'::text))` | — |
| `storage.objects` | `palace_close_guan_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'close_guan.png'::text))` | — |
| `storage.objects` | `palace_close_guan_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_come_lai_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'come_lai.png'::text))` | — |
| `storage.objects` | `palace_come_lai_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_drink_he_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'drink_he.png'::text))` | — |
| `storage.objects` | `palace_drink_he_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_field_tian_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'field_tian.png'::text))` | — |
| `storage.objects` | `palace_field_tian_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_go_qu_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'go_qu.png'::text))` | — |
| `storage.objects` | `palace_go_qu_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_home_jia_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'home_jia.png'::text))` | — |
| `storage.objects` | `palace_home_jia_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_home_jia_v2_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'home_jia-v2.png'::text))` | — |
| `storage.objects` | `palace_home_jia_v2_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_listen_ting_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'listen_ting.png'::text))` | — |
| `storage.objects` | `palace_listen_ting_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_me_wo_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'me_wo.png'::text))` | — |
| `storage.objects` | `palace_me_wo_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_person_ren_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'person_ren.png'::text))` | — |
| `storage.objects` | `palace_person_ren_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_possessive_de_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'possessive-particle_de.png'::text))` | — |
| `storage.objects` | `palace_possessive_de_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_return_hui_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'return_hui.png'::text))` | — |
| `storage.objects` | `palace_return_hui_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_run_pao_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'run_pao.png'::text))` | — |
| `storage.objects` | `palace_run_pao_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_sit_zuo_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'sit_zuo.png'::text))` | — |
| `storage.objects` | `palace_sit_zuo_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_small_xiao_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'small_xiao.png'::text))` | — |
| `storage.objects` | `palace_small_xiao_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_soil_tu_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'soil_tu.png'::text))` | — |
| `storage.objects` | `palace_soil_tu_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_speak_shuo_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'speak_shuo.png'::text))` | — |
| `storage.objects` | `palace_speak_shuo_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_study_xue_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'study_xue.png'::text))` | — |
| `storage.objects` | `palace_study_xue_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_ten_shi_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'ten_shi.png'::text))` | — |
| `storage.objects` | `palace_ten_shi_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_that_na_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'that_na.png'::text))` | — |
| `storage.objects` | `palace_that_na_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_this_zhe_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'this_zhe.png'::text))` | — |
| `storage.objects` | `palace_this_zhe_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_three_san_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'three_san.png'::text))` | — |
| `storage.objects` | `palace_three_san_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_to_be_at_zai_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'to-be-at_zai.png'::text))` | — |
| `storage.objects` | `palace_to_be_at_zai_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_to_be_shi_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'to-be_shi.png'::text))` | — |
| `storage.objects` | `palace_to_be_shi_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_two_er_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'two_er.png'::text))` | — |
| `storage.objects` | `palace_two_er_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_which_na_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'which_na.png'::text))` | — |
| `storage.objects` | `palace_which_na_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_who_shei_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'who_shei.png'::text))` | — |
| `storage.objects` | `palace_who_shei_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_write_xie_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'write_xie.png'::text))` | — |
| `storage.objects` | `palace_write_xie_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_write_xie_v2_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'write_xie-v2.png'::text))` | — |
| `storage.objects` | `palace_write_xie_v2_upload` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_xiu_corrected_read_20261031` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'mem_rest_xiu_card_v2.png'::text))` | — |
| `storage.objects` | `palace_xiu_corrected_upload_20261031` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_xiu_single_upload_20261031` | `anon` | INSERT | — | `false` |
| `storage.objects` | `palace_younger_sister_mei_read` | `anon` | SELECT | `((bucket_id = 'mandarin-assets'::text) AND (name = 'younger-sister_mei.png'::text))` | — |
| `storage.objects` | `palace_younger_sister_mei_upload` | `anon` | INSERT | — | `false` |

## Edge, migrations and client persistence

| Active Edge function | Version | Gateway JWT verification | Ownership / disposition |
| --- | ---: | --- | --- |
| `vocabulary-intake` | 1 | enabled | Mandarin KEEP, high. Deployed source uses current dictionary/submission objects and staging RPC. Working-tree membership contract is pending. |
| `mandarin-dictionary-audio` | 1 | disabled | Mandarin KEEP, high. Direct learner pronunciation client. The deployed function source references `public.mandarin_entries` and `mandarin-sounds`. |
| `mandarin-audio-import` | 7 | enabled | Mandarin INVESTIGATE, medium. Historical import. Confirm configured callers and deployed code. |
| `mycello-card-relink-20261201` | 2 | enabled | Mandarin INVESTIGATE, medium. Relink helper by deployment history and name. Confirm intended retirement. |
| `temp-memory-palace-upload` | 2 | disabled | Mandarin INVESTIGATE, medium. Historical helper. Its source contains a custom header gate and privileged upload path. Runtime authorization was not tested. |
| `repair-all-vocabulary-audio` | 6 | enabled | Shared/other KEEP, high. |
| `repair-secret-engineer-audio` | 5 | enabled | Shared/other KEEP, high. |
| `alycia-rank-ingest` | 2 | disabled | Other application KEEP, high. |
| `alycia-sms-alert` | 3 | disabled | Other application KEEP, high. |

At this snapshot, the three membership migration versions had not yet been applied. The later same-day production rollout record supersedes that finding and reports them applied, with the legacy trigger detached and one active Mandarin pilot membership. The catalog export and SQL snapshot have not been regenerated after that cutover. Earlier hosted baseline migrations are partly missing from the checked-out source. The SQL snapshot supplies inspection evidence only. See [audit drift and rollback](schema-audit.md#drift-and-legacy-compatibility) and the [rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md).

The separately approved `20261210131253_revoke_legacy_mandarin_truncate` migration is registered in production. Before and after catalog comparisons found only nine targeted `TRUNCATE` grant removals. Unrelated ACLs, role memberships, default ACLs, policies, constraints and all 14 table counts matched. See the [production verification and preserved rollback](archive/schema-acl-rehearsal-report.md#production-execution). This inventory predates the later membership cutover; consult the [rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md) and refresh live metadata before planning changes.

The four inspected Mandarin RPC bodies match their checked-out migration definitions after normalizing line endings and surrounding whitespace.

| Persistence | Verified implementation |
| --- | --- |
| IndexedDB `myCello-learning` v1 / `snapshots` / `current` | Whole learner snapshot (entries, examples, lessons, reviews, palace/pins, checkpoints, dictionary queue). `localStorage.mandarinAppV2` is the compatibility copy. [Store](../progress-store.js#L10) · [App](../index.html#L227) |
| IndexedDB `myCelloCapture` v1 / `drafts` / `current` | Unfinished capture text/form, crop and photo for device recovery. [Draft store](../capture.js#L15) |
| IndexedDB `mandarinVocabularyCardImages` v1 / `images` | Per-card image cache where browser storage is available. [Card cache](../vocabulary-cards.js#L14) |
| Browser cache, settings and credentials | Catalog cache in `localStorage.mandarinPublishedLessonCatalogV1`. Preference and local ID data stay origin-specific. Auth uses shared service and optionally remembered, separate session state. [Catalog](../index.html#L231) · [Client Auth](../dictionary-auth.js#L9) |
| Version 1 learner backup | JSON snapshot and selected capture draft fields. Raw capture photo and independent image-cache contents are outside this export. Restore validates and replaces the current snapshot with confirmation. Shared media must still be fetched or separately backed up. [Backup](../capture.js#L404) |
| Local Admin | Dictionary/card snapshot and metadata under `mandarin/admin/.data`. Admin server refreshes catalog and inventory and uses service-backed writes for explicit approval and publishing. A local snapshot does not contain cloud object bytes. [Sync](../admin/dictionary-sync.cjs#L1) · [Server](../admin/server.cjs#L166) |

## Regenerate the diagram

[Editable diagram source](schema-diagram.json) · [Windows renderer](render-schema.ps1)

Update the model from the verified catalog, refresh the date and source commit, and render from the repository root using Windows PowerShell 5.1 with .NET System.Drawing and the Segoe UI and Consolas fonts.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File mandarin/docs/render-schema.ps1
```

The renderer measures each string against its slot and checks table-group height before saving. Open the rendered PNG and verify field text, logical versus physical links and bounds. Update this inventory, the SQL snapshot and the audit evidence from the same verified state.
