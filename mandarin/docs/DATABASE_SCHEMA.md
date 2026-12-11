# Database and data structures

This document includes dated baselines. Its December 8 membership findings are superseded by the December 10 production cutover recorded in [HOSTED_DICTIONARY_ROLLOUT_RECORD.md](HOSTED_DICTIONARY_ROLLOUT_RECORD.md). Refresh the live catalog before planning another migration; do not treat historical “not applied” statements below as current state.

The following table describes the November 26, 2026 baseline in Supabase project `dbqrenlvinqheyjppxby`. Later inspections are dated below.

| Table | Observed role |
| --- | --- |
| `man_entries` | 325 revised dictionary entries: UUID, owner, Hanzi, traditional Hanzi, pinyin, English, entry type, HSK, sound clue, notes, verification and timestamps |
| `man_entry_research` | 325 research rows; entry reference, history, source JSON, imported unverified research, verification |
| `man_entry_components` | 144 ordered entry/component references, component role, explanation, verification |
| `vocabulary_cards` | 49 original cloud card records; nullable entry reference, subject, pinyin, sense, bucket/path, pending/approved/rejected, is_shared |
| `mandarin_entries` | 325 legacy dictionary rows still referenced by legacy review/link tables |
| `mandarin_review_states` | Existing cloud review state; not the local learning app's active persistence |
| `memory_palace_cards` | Legacy shared image index still used by the older app viewer |

The November 26 baseline inspection was read-only. Keep the legacy tables while their consumers remain in use.

## Local administration snapshot

`mandarin/admin/.data/dictionary.json` uses `{format:'myCello-admin', version:1, entries, research, components, cards, buckets, objects, lessons?}`. It preserves the exported row fields and IDs. Local-only word fields include `meaning_fr`, `mnemonic`, `filenameMeaning`, `illustration` (raster data URL) and optional `example`. Local generated cards have `local_svg`, `storage_bucket:null`, `review_status:'pending'`, and `is_shared:false`.

`objects` is a point-in-time bucket inventory. The admin can explicitly refresh the root inventories of `man_vocabularyCard` and `mandarin-assets` and reconcile the local snapshot. Legacy objects participate only when an existing card record references them. The report retains unresolved matches and missing inventory paths for review. Refresh does not query or change the live card table.

## Vocabulary card versions

The live `vocabulary_cards` schema inspected on November 27, 2026 already supports multiple rows per entry. `entry_id` is a nullable foreign key to `man_entries.id`, and a unique index covers the linked entry, storage bucket, and object path. Each row has its own ID, review status, sharing flag, and timestamps. The `legacy_card_id` column links migrated legacy records. There is no active-version field or index, and `man_entries` has no `vocabulary_card_path` column. All 33 currently approved rows have an entry link, with no entry having multiple approved rows.

For the later versioning stage, reuse one `vocabulary_cards` row and distinct Storage object path per version. A proposed minimal addition is an active flag on the card row, constrained to linked, approved cards and protected by a partial unique index on `entry_id`. This can leave an entry with no active card before first approval. Switch the active row atomically when replacing or restoring, while retaining approval status, paths, and rows for previous versions. Keep sharing separate from activity. Preserve the entry ID and existing personal references. Verify and backfill existing approvals before the learning viewer depends on the flag. This is a schema proposal for review. Stage 2 requires no migration.

Learning bundles use `{format:'myCello-vocabulary-bundle', version:1, entries, lessons}`. They carry vocabulary, not administration owner IDs or research archives. The learning app uses its existing entry IDs, examples, lessons, reviews, palace and lessonPractice structures.

## Shared Auth identity and app access

The December 8, 2026 baseline confirmed that myCello uses the shared Supabase project. At that time, `auth.users` had an unconditional `AFTER INSERT` trigger named `on_auth_user_created`; its `SECURITY DEFINER` function created legacy Mamie `public.users` and `public.memberships` rows. The December 10 production cutover subsequently detached that trigger, deployed separate app membership, and opened one active Mandarin membership for the approved pilot. New shared signup and invitation redemption remain closed. The full rollout evidence is in [HOSTED_DICTIONARY_ROLLOUT_RECORD.md](HOSTED_DICTIONARY_ROLLOUT_RECORD.md); the next steps are in [active/](active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md).

The following paragraphs record the pre-cutover access review, not current authorization. The December 10 membership cutover and its verified production effects are documented above and in the [rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md). Refresh the live catalog before relying on any dated policy or grant detail.

The earlier Stage 1 inspection confirmed that the authenticated role had no direct table or column read grant for `public.users` and had an own-row read policy with a read grant for `memberships`. Authenticated writes to dictionary components and research were constrained by parent-entry ownership policies. Child ownership was tied to the legacy profile primary key. The confirmed legacy foreign keys cascaded from Auth identity deletion to profiles and memberships, and from a profile deletion to child records. No grants, policies, or records were changed during that historical inspection. See the [archived Stage 1 design](archive/AUTHENTICATION_STAGE_1.md#stage-1b-draft-access-design-and-rollback).

### Approved application membership isolation

| Object | Deployed contract |
| --- | --- |
| `auth.users` | Shared identity. Existing Auth UUIDs are retained. |
| `public.man_members` | myCello membership keyed by Auth UUID, with `active` or `revoked` status and an enrollment timestamp. RLS is enabled. Only the service role can read or write enrollments. The migration starts with an empty table. |
| `public.users` and `public.memberships` | Mamie Lemonde profile and access records. Existing IDs, parent-child references, plans, status, and roles are retained. |
| `public.get_man_intake_owner(uuid)` | Service-only lookup. An active myCello member receives the privately configured canonical owner UUID. No membership returns null. |
| `public.provision_mamie_parent(uuid)` | Service-only explicit enrollment for a confirmed Auth UUID. Reuses an exact Auth link and preserves an existing plan. A legacy email collision requires manual reconciliation. |
| `private.man_dictionary_owner` | Records the single existing owner discovered during migration. The cutover validates that owner and prevents new rows or ownership changes for another owner. |

The [additive migration](../supabase/migrations/20261208160000_add_application_membership.sql), [enforcement migration](../supabase/migrations/20261208160100_enforce_application_membership.sql), and [explicit enrollment migration](../supabase/migrations/20261208160200_enable_explicit_application_enrollment.sql) are recorded as applied in production. The legacy trigger is detached, direct authenticated dictionary writes were removed, and the active hosted pilot requires membership. Existing owner-scoped reads, the published catalog, and service-only staging and review remain. See the [rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md) for production verification and the [active plan](active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md) for remaining gates.

The explicit enrollment migration introduces two service-only entry points. `enroll_man_member(uuid)` admits a confirmed, non-anonymous identity into myCello only, is idempotent, and never reactivates a revoked membership. `enroll_mamie_parent(uuid)` delegates to the trusted legacy profile and membership routine without touching `man_members`. Both refuse enrollment while the legacy trigger is attached. Their callers verify the shared Auth token and require separate app-specific consent. The production record confirms one active Mandarin pilot membership; new enrollment remains closed.

## Learner dictionary intake and pronunciation

The December 3, 2026 read-only audit found 338 `man_entries` rows under one owner, with 325 `needs_review` and 13 `unverified`. All of those rows belonged to the published curriculum. The revised learner catalog and existing admin refresh use `man_entries`. `mandarin_entries` remains a legacy table. The original dictionary RLS and curriculum publication rules apply to existing entries.

The [additive verification migration](../supabase/migrations/20261203184414_vocabulary_verification.sql) creates the service-only, RLS-enabled `man_vocabulary_submissions` queue with a deduplication key, status index, and canonical foreign key. Its JSON records retain the original and proposed fields, programmatic results, externally researched linguistic evidence, and append-only review history. `stage_man_learner_vocabulary` records intake without publishing. `review_man_vocabulary_submission` requires the configured central owner, checks revision and the latest candidate snapshot, serializes publication, and atomically creates or links the approved `man_entries` row and records the decision. Explicit merge enrichment fills missing metadata. Rejection retains a reason and optional learner-safe advice. Corrected submissions are approved rows with a correction timestamp. Research, components, and cards retain their existing records, grants, and status fields.

On December 8, a read-only check confirmed 338 `man_entries` rows under one owner and one submission still pending from December 3 at 2:06 p.m. Toronto time. The live unique constraint covers `(owner_id, submission_key)`. Staging keys use normalized Hanzi identity, tone-aware pinyin, and lowercased English meaning. Exact retries reuse the existing submission. Equivalent glosses with different wording can stage separately. The service derives the dictionary owner from existing entries and the hosted receipt from the verified submitter. They represent different roles.

The live column audit found no `pronunciation_hint` column in either `man_entries` or legacy `mandarin_entries`. Both contain `sound_clue`, `pinyin`, and `audio_path`. `sound_clue` is an existing editorial aid with downstream readers. The learner's `pronunciationHint` stays in the learner snapshot and personal backup. Central enrollment, lookup and verification use pinyin and audio metadata. If a separate central hint field is discovered in another environment, inventory its owners and consumers, privately export the values, map confirmed personal hints by stable local and central IDs without overwriting learner edits, and verify backup/restore and dependent reads before proposing a separately approved removal. Audit `sound_clue` separately before any change to that field.
