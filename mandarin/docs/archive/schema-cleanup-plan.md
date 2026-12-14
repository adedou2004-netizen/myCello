# Mandarin security correction and legacy consolidation plan

**December 10, 2026 · Production ACL correction verified · Legacy consolidation awaiting review**

This is a dated historical plan, not an execution runbook. The ACL correction and membership cutover have since been applied in production. The [production ACL verification](schema-acl-rehearsal-report.md#production-execution) and [hosted rollout record](../HOSTED_DICTIONARY_ROLLOUT_RECORD.md) supersede earlier preparation statuses. Only the currently consolidated, approval-gated work in the [active rollout specification](../active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md) should be treated as open.

## A. Security correction

[Historical forward SQL proposal](schema-cleanup/revoke-legacy-truncate.proposed.sql) · [Historical rollback proposal](schema-cleanup/restore-legacy-truncate.rollback.proposed.sql)

The isolated rehearsal and exact rollback passed. The owner separately approved production migration `20261210131253_revoke_legacy_mandarin_truncate`, which removed all nine targeted grants. Post-application catalog, row-count and hosted regression checks passed. Further legacy consolidation remains blocked on the gates in the [active rollout specification](../active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md). [Production verification](schema-acl-rehearsal-report.md#production-execution)

The forward transaction revokes only `TRUNCATE` from the nine role/table pairs below. All nine grants were direct, effective and non-grantable. Use the audited table owner and grantor, `postgres`, for the reviewed apply and rollback. The rollback grants the same nine privileges without grant option. PostgreSQL whole-table privileges such as `TRUNCATE` are outside RLS. The supported HTTP APIs do not require `TRUNCATE` for normal reads and row writes. HTTP reachability of that privilege was not tested. [PostgreSQL row security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html) · [REVOKE and RESTRICT](https://www.postgresql.org/docs/17/sql-revoke.html)

| Exact relation | Direct ACL grantees | Effective TRUNCATE before, anon / authenticated / service_role | Direct effect of proposal |
| --- | --- | --- | --- |
| `public.memory_palace_cards` | `postgres`, `anon`, `authenticated`, `service_role` | yes / yes / yes | `anon`, `authenticated` revoked |
| `public.mandarin_character_examples` | `postgres`, `anon`, `authenticated`, `service_role` | yes / yes / yes | `anon`, `authenticated` revoked |
| `public.mandarin_entries` | `postgres`, `authenticated`, `service_role` | no / yes / yes | `authenticated` revoked |
| `public.mandarin_entry_links` | `postgres`, `authenticated`, `service_role` | no / yes / yes | `authenticated` revoked |
| `public.mandarin_exposures` | `postgres`, `authenticated`, `service_role` | no / yes / yes | `authenticated` revoked |
| `public.mandarin_review_events` | `postgres`, `authenticated`, `service_role` | no / yes / yes | `authenticated` revoked |
| `public.mandarin_review_states` | `postgres`, `authenticated`, `service_role` | no / yes / yes | `authenticated` revoked |

For each listed grantee `r`, the exact ACL item was `r=arwdDxtm/postgres`, with no stars and no PUBLIC item. `a/r/w/d/D/x/t/m` are INSERT/SELECT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER/MAINTAIN. All seven owners were `postgres`, with RLS enabled and not forced. `anon` and `authenticated` are NOLOGIN and have no outgoing memberships in the role graph. `authenticator` may assume the two roles and `service_role` via SET, with inheritance disabled on those memberships. `postgres` and `service_role` retain their privileges. No broader inherited path or grant option was present for the target roles.

No global table default ACL was observed. In `public`, both `postgres` and `supabase_admin` have table default ACLs with `arwdDxtm` for `postgres`, `anon`, `authenticated` and `service_role`, from the respective default grantor. Those ACLs affect future tables and warrant separate shared-project review. This proposal preserves all other direct grants, owner assignments, row policies and role memberships. References, Trigger, Maintain and ordinary row grants are separate review items.

### Apply and rollback checks after approval

1. Recheck active project ID, grantor, `pg_class.relacl`, exploded direct grants and their grant options, `pg_auth_members`, `pg_default_acl`, RLS/policy definitions and `has_table_privilege` for the seven tables. Obtain a private ACL/DDL backup and the affected application baseline. If anything differs from this plan, review the delta before proceeding.
2. Rehearse on an authorized disposable PostgreSQL/Supabase environment with synthetic rows, the original role graph, both public policies and legacy owner policies. Compare direct and effective ACLs and `pg_get_expr` policy definitions before and after. Assert that only the nine grants disappeared, and compare row counts/FKs and other privileges. Use real request roles with fixtures for public examples/cards, own and cross-owner reads/writes, service calls and published catalog. Use `has_table_privilege` to check the removed privilege. No truncate statement is needed.
3. Rehearse the rollback after the forward script. Confirm the original grantor, exact ACLs and policy/row fingerprints. In the approved production window repeat the preflight, apply only the reviewed transaction, and rerun catalog checks. Use read-only production checks for current learner, root viewer, pronunciation endpoint, Admin and shared Mamie routes. Use authorized synthetic fixture tests for mutation checks. If access regresses, compare live ACLs and apply the reviewed rollback under owner authorization.
4. Confirm installed CLI version and subcommand help before promoting the proposal with `supabase migration new`. Use the migration workflow with explicit target verification and owner authorization. The local CLI was not available and the offline help attempt returned `ENOTCACHED`. PostgreSQL 17.9 client tools were available. Current Supabase CLI reference and changelog were reviewed. [Supabase CLI](https://supabase.com/docs/reference/cli/introduction#supabase-migration-new) · [Changelog](https://supabase.com/changelog.md)

## B. Consolidation evidence and mapping

Aggregate join on the physical UUID matched all 325 legacy rows to 325 of 338 canonical rows. Both dictionaries have one distinct owner, and all paired rows agree on owner UUID. Exact comparisons include null equality. Counts refer to legacy values. For archive-only fields with empty strings or arrays, counts exclude those empty values. The user's personal fields and review history remain outside the central dictionary.

| Legacy `public.mandarin_entries` field | Proposed destination and disposition | Verified evidence and handling |
| --- | --- | --- |
| `id` | `man_entries.id` · KEEP | 325/325 exact. Use as identity bridge and preserve references. |
| `user_id` | `man_entries.user_id` · KEEP | 325/325 exact. Preserve owning UUID and Auth isolation, with no identity merge. |
| `entry_type` | `man_entries.entry_type` · KEEP | 325/325 exact. Preserve historical classifications and review them separately. |
| `simplified` | `man_entries.hanzi` · KEEP | 325/325 exact. |
| `traditional` | `man_entries.traditional_hanzi` · KEEP | 325/325 exact. |
| `pinyin` | `man_entries.pinyin` · KEEP | 325/325 exact. Preserve tone-aware lookup and legacy variant behavior. |
| `sound_clue` | `man_entries.sound_clue` · KEEP | 222 populated and 325/325 exact, including nulls. Learner pronunciation hints remain local. |
| `meaning_en` | `man_entries.meaning_en` · KEEP | 325/325 exact. No routine deduplication by Hanzi alone. |
| `meaning_fr` | Private archive · ARCHIVE | 325 populated. Current local French gloss can differ. Move to a future editorial field only after purpose and provenance are approved. |
| `radical` | `man_entry_research.imported_research.radical` and archive · KEEP | 200 exact copied values. Treat these as imported research. Resolve a verified radical relation separately. |
| `components` | Imported research plus selective `man_entry_components` · MIGRATE | 200 exact copied raw values. Current 144 structured edges cover 112 entries. Validate exact sense, role, order and intent before filling gaps. |
| `phonetic_component` | Imported research plus verified component relation · MIGRATE | 200 exact copied raw values. Use the phonetic role only after review. |
| `stroke_count` | Imported research and archive · KEEP | 200 exact copied numbers. Preserve source and validation status. |
| `independent_use` | `man_entry_research.imported_research.original_independent_use` · KEEP | 200 exact copied values. Derive an editorial usage note only if approved and verified. |
| `notes` | `man_entries.admin_notes`, imported research, archive · KEEP | 206 populated and 325/325 exact with nulls. Copied research values also match all 206. Keep editorial notes private and do not infer lesson memberships from notes. |
| `source` | `man_entry_research.imported_research.source` · KEEP | 325 exact copies. Keep legacy provenance distinct from verified citations. |
| `tags` | `man_entry_research.imported_research.tags` · KEEP | 220 nonempty, 325 exact JSON matches. Keep array semantics. |
| `character_image_path` | Private archive, then vetted approved card metadata if appropriate · INVESTIGATE | 200 populated. Preserve the raw reference and object bytes. A character artwork path alone does not establish an approved vocabulary-card version. |
| `meaning_image_path` | Private archive, then vetted approved card metadata if appropriate · INVESTIGATE | 200 populated. Check exact sense and image provenance before reusing. |
| `mnemonic_image_path` | Private archive, then vetted approved card metadata if appropriate · INVESTIGATE | 201 populated. Keep owner-only artwork private unless its share status is verified. |
| `audio_path` | `man_entries.audio_path` plus canonical `man_audio` resolver · MIGRATE | 309 populated and 325/325 exact stored values. The last-mile bucket choice differs by client. Verify bytes and keep both URL routes through cutover. |
| `stroke_source` | `man_entry_research.imported_research.stroke_source` · KEEP | 325 exact copies. Keep for writing/source attribution. |
| `first_learned_at` | Private archive · ARCHIVE | 325 populated. A legacy timestamp is not sufficient evidence of a completed review. Keep this metadata outside editorial records. |
| `last_used_at` | Private archive · ARCHIVE | Zero populated. Retain original nulls in archival representation. |
| `created_at` | `man_entries.created_at` plus archive · KEEP | 325/325 exact. |
| `updated_at` | Preserve canonical value and legacy archive timestamp · KEEP | 324 exact, one differs. Record both values in a private manifest and investigate the source of drift before touching either timestamp. |

All 325 paired entries had imported research. One had a nonempty verified origin text. No research count, exact value match or logical card association authorizes publication or loss of unmapped columns. Retain all central-only fields and the 13 unmatched canonical entries. The [production inventory](../schema.md#application-tables) records defaults and constraints.

### Legacy tables, dependencies and classification

| Object | Disposition | Evidence and preservation contract |
| --- | --- | --- |
| `public.mandarin_entries` | MIGRATE | Use the canonical dictionary as the eventual read source once pronunciation and other consumers have parity. Preserve all legacy rows, fields and original owners in private recovery. |
| `public.mandarin_entry_links` | MIGRATE | All 17 are `example_of`. Both endpoints are canonical IDs and share the legacy link owner. Zero coincide with a component edge. Preserve direction, position and IDs in an example model or private archive. A component edge would change their meaning. |
| `public.mandarin_character_examples` | KEEP | 11 public rows, all with a canonical parent by Hanzi, and only three exact simplified-form/reading matches on the example side. Classify by exact reading and sense. Preserve public behavior and ordering before evaluating a separate example model. |
| `public.memory_palace_cards` | KEEP | All 30 match one approved/shared, linked current card by `legacy_card_id`. The root client still reads the legacy table. 29 signed legacy URLs parse to existing keys and one is the bundled GitHub asset. Retain links and status. Signed URL validity remains unverified. |
| `public.mandarin_review_states` | ARCHIVE | All 1,200 rows belong to the same owner as their 200 legacy and canonical entries. Six skill categories have 200 rows each. Every row has zero strength, interval and streak, with no response, last review or result. The data has one distinct due date and one distinct update timestamp. This is consistent with initialized state and shows no completed reviews. |
| `public.mandarin_exposures`, `public.mandarin_review_events` | INVESTIGATE | Both empty, with legacy dictionary and Auth dependencies. Check callers and archival obligations before a retirement proposal. |
| `public.man_entries`, `public.man_entry_research`, `public.man_entry_components`, `public.man_included_lessons`, `public.man_included_lesson_words`, `public.man_vocabulary_submissions`, `public.vocabulary_cards` and their four live Mandarin RPCs | KEEP | Current catalog, Admin, exact card associations and pending intake. Preserve card status, research, component links, publication settings and all queuing and review paths. |
| Shared Auth, database platform services, other app schemas/buckets, cron/realtime and Edge deployments | KEEP | Protected infrastructure. [Shared dependency inventory](../schema.md#server-routines-and-cross-application-dependencies) |
| `temp-memory-palace-upload`, `mandarin-audio-import`, `mycello-card-relink-20261201` | INVESTIGATE | Historical Edge helpers. Deployment metadata alone does not establish caller absence. Treat retirement individually after owner review and retention checks. |

Current IndexedDB `myCello-learning/snapshots/current` stores per-word `db.reviews` keyed by local IDs and canonical aliases, with strength, interval, streak and next due time. This is a different contract from six server rows per word. Actual owner-device snapshots were not inspected, so correlation with current progress remains unverified. Archival recovery has value for fidelity. Import of these initialized rows offers no demonstrated learning benefit and could enqueue already-studied words. Keep the browser's current history authoritative. If useful evidence of previous activity surfaces, offer a privately reviewed, opt-in recovery preview. Resolve exact IDs, show conflicts, import only into missing eligible records, make retries idempotent and verify version 1 export/restore first. [Learner grading](../../index.html#L481) · [Local persistence](../../progress-store.js#L10)

### Deployment and audio

- Root `index.html` has a direct REST consumer of `memory_palace_cards`. The adjacent historical copy additionally reads `mandarin_entries` and legacy assets. Current learner reads the published catalog and resolves `man_audio`; current Admin uses canonical tables and both card buckets. [Root viewer](../../../index.html#L975) · [Learner audio resolver](../../shared-lessons.js#L106) · [Admin card routes](../../admin/server.cjs#L89)
- The checked-out pronunciation page calls the deployed v1 `mandarin-dictionary-audio` function. Live source matches exact `simplified` in `public.mandarin_entries` and takes one row, reads Pinyin and path, and uses `mandarin-sounds`. Keep existing response shape, text validation, CORS, no-result behavior, legacy URLs and client fallback. In the new resolver map `hanzi` to the legacy response name, handle exact readings and duplicate or ambiguous Hanzi without silently switching senses, and use the resolved `man_audio` object. Test the same characters, expressions, missing entries, variants, multiple senses and fallback before switching; keep the old Edge artifact and URL route readily restorable. [Pronunciation page](../../pronunciation/index.html#L46)
- 309 audio pairs match by key under `dictionary/`, with about 5 MB of paired metadata sizes. Local access to the Supabase project HTTP host failed, and the connector supplied metadata only. No byte checksums were taken. With an authorized read path, stream the two raw objects for each manifest key, require a complete successful response, compare SHA-256 and byte length, and record equality or mismatch in a private manifest. Repeat failed pairs. Review any unequal audio by exact word, established response, codec and quality. Keep both buckets and existing URLs until parity, implementation and rollback are proven.
- GitHub Pages root/Mandarin, the public build API and the custom domain `mylexigomandarin.mamielemonde.com` were inaccessible through the fetch path used for this historical audit. Later deployment IDs, served hashes and pilot evidence are in the [rollout record](../HOSTED_DICTIONARY_ROLLOUT_RECORD.md). The local build and working tree are not evidence of the deployed version.
- A read-only aggregate query over the available 24-hour Edge log window returned no matching event messages for the legacy endpoints searched. That window and message filter provide limited visibility. Before route changes, check available host/deployment telemetry and owner confirmation for off-project callers. Avoid collecting IPs, raw URLs with query parameters, receipts, user IDs or object names in the report. See the [archived release checklist](AUTHENTICATION_RELEASE_CHECKLIST.md#baseline-and-rehearsed-boundaries).

### Media inventory and targeted recovery

| Bucket or object | Disposition | Verified evidence and proposed action |
| --- | --- | --- |
| `man_audio` / `mandarin-sounds` | KEEP / MIGRATE | Both public, 309 keys each. See checksum and client compatibility gate above. |
| `man_vocabularyCard` | KEEP | Private and case-sensitive, 80 objects. A single approved/shared card row lacks an exact or case-folded canonical key. |
| `mandarin-assets` | KEEP | Private, 35 objects. 29 are referenced by parsed legacy signed URLs and one by a current pending card. Five match neither checked path. Hold the five, since direct consumers and object history can remain. Keep pending and approved assets. |
| Missing approved card | INVESTIGATE | Identify privately by approved/shared status, canonical bucket and absent exact object. Its unique `legacy_card_id` resolves to an existing legacy object after parsing the signed URL key, and the linked metadata agrees on subject and type. The missing canonical key has no exact match in the legacy bucket. Privately verify the candidate's bytes and exact sense visually against approval evidence and preserve both manifests. If agreed, separately approve copying verified bytes to the existing canonical key with overwrite disabled and leaving paths, flags and legacy source intact. If provenance cannot be proved, retain the row and review the image with the owner. |
| `memory_palaces` | KEEP | Private, one matching image at bucket root and none under `templates/`. The learner's published list and anonymous policy require that prefix, so the root placement explains the empty list. Verify Admin preview, owner intent and template rights. With separate approval, publish a verified shared copy under `templates/` while leaving the root image private and preserving local pins. |
| `man_lesson_covers` | KEEP | Actual private Admin bucket, zero objects. `man_cover` does not exist. Historical `memory-palace-cards` is a fallback name, and the live shared-room name is `memory_palaces`. |

## C. Architecture and release acceptance

| Area | Checkout evidence | Classification and release decision |
| --- | --- | --- |
| FSRS scheduler | `grade()` uses strength, streak and intervals with a hard-coded short retry. No implemented FSRS adapter or persisted scheduler card state was found in learner sources, workers, package dependencies or the three local IndexedDB stores. | Feature acceptance gap for any release claiming FSRS parity. Defer from ACL and legacy cleanup. Preserve current due times and local histories. |
| Per-skill Quiz history and checkpoints | Listen and Draw update the common grade state. Speak uses transient recording and playback. Mode and target are in JavaScript memory; no durable per-skill attempts, sessions or resumable quiz index surfaced. | Feature acceptance gap for the agreed Quiz archive/checkpoint contract. Defer from cleanup. |
| Durable Review and Undo | Review order and position use in-memory state. Included lessons have their own durable `sharedLessonSessions` checkpoints. No durable Review session, event history or one-step Undo transaction was found elsewhere in the current app path. | Feature acceptance gap for a release claiming resumable Review and Undo. Existing included-lesson checkpoint is independent. |
| Backups and media | Version 1 JSON contains learner snapshot and selected draft text/form state. The separate capture recovery store can retain the raw photo on the device. The export omits that photo, standalone card-cache bytes and Supabase media bytes. Personal images embedded in the learning snapshot are carried there. | Full data/media recovery is a blocker for any retirement of those assets or a full backup claim. A broader backup format is deferred from the ACL correction. Preserve the existing JSON contract. |
| Membership and shared signup | Live legacy signup trigger still provisions Mamie profiles and memberships. Hosted intake uses the existing confirmed-identity path. The additive, enforcement and explicit enrollment migrations are pending. The enforcement migration detaches the cross-app trigger, changes canonical dictionary write grants and enforces the canonical owner. Invitation enrollment uses separate app consent. | Blocker for a production enrollment rollout until both apps, mail/provider behavior, redirects, rollback and deployed artifacts are verified. Commercial entitlement is a separate release decision. |

[Historical data design](Mandarin_myLexiGo_Revised_Schema.md) · [Review grading](../../index.html#L481) · [Quiz](../../index.html#L1264) · [Practice checkpoints](../../index.html#L1050) · [Backup](../../capture.js#L404)

The December 10 production record documents the completed membership cutover and the observed existing-account checks. New shared signup and invitation redemption remain closed. Do not follow this historical sequence as a current deployment instruction. Remaining owner-device pilot and legacy retirement work is in the [active rollout specification](../active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md).

## D. Private recovery design

1. Capture transaction-consistent schema definitions, owner/ACL/default ACLs, policies, constraints, migration versions and a scoped legacy row export using an authorized role. Record UTC start/end, source project/commit, counts, scoped table/FK order and a signed manifest of file SHA-256 digests. Preserve legacy contents, original UUID/owner links, timestamps, redacted public reporting fingerprints and pending decisions. Shared Auth is a dependency. Keep production Auth identity exports out of this task and use synthetic identities for rehearsals.
2. Export **Storage bytes separately** from PostgreSQL. Keep original bucket IDs, case-sensitive keys, content type, byte size, SHA-256, approval/record association, original visibility and policy/version metadata in an encrypted private manifest. Retain signed URL referents without copying expiry tokens into Git or logs. Verify completeness by key count and cryptographic checksum before accepting an archive. Capture all affected approved, pending, legacy and unresolved assets. Treat JSON learner backups and the Admin snapshot independently. [Supabase database backups](https://supabase.com/docs/guides/platform/backups)
3. Use an owner-approved encrypted repository outside Git, limited to named custodians with logged access and managed keys. Agree on restricted access and retention before export. Proposed retention is through the compatibility window plus 90 days after verified acceptance, subject to owner policy and deletion authorization. Store checksum manifests separately from credentials, and retain protected copies appropriate to the recovery objective. No new access or export is authorized here.
4. Rehearse in an approved isolated environment. Verify schema and ACL/policies first, then create synthetic shared dependencies, parent dictionary entries and lessons, child and join rows, user-scoped records and media references. Validate FK counts, owner/role isolation, backup checksums, exact audio/image retrieval, current learner JSON restore, pending-card/intake state, Admin paths and both apps' shared-account behavior. Compare private work before and after and attest recovery time and result. Keep original clients and assets usable throughout. For eventual retirement switch verified readers first, then remove individually approved dependent objects before their parents. No CASCADE and no automatic Auth changes.
5. Following any approved and verified migration, regenerate `schema.png`, `schema.md` and `schema.sql` from actual post-change metadata. Keep the editable source, renderer, date and source commit. The SQL snapshot remains documentary and migrations remain the change history. [Agent maintenance rule](../../AGENTS.md)

## Individually approvable changes

| Order | Owner decision | Required result before advancing |
| --- | --- | --- |
| 1 | Completed December 10, 2026. | Rehearsed and applied the approved legacy `TRUNCATE` correction. Verified exact isolated rollback and unchanged production read paths. |
| 2 | Approve private backup/checksum access and compatibility observation. | Obtain the deployment/consumer manifest, safe row and object exports, exact hashes, restore drill and authorized retention. |
| 3 | Approve specific card recovery and shared-room copy as separate decisions. | Verify bytes, permissions and viewer behavior. Preserve pending records, old paths and pins. |
| 4 | Approve pronunciation resolver cutover. | Validate compatible output and audio parity, observe legacy clients, keep original routes and demonstrate rollback. |
| 5 | Approve any example or editorial consolidation, and optional opt-in recovery only if missed learner activity is found. | Keep ownership, original direction and meaning, current browser history and archive restoration. |
| 6 | Approve coordinated app enrollment in a separate release. | Both app owners accept, verified frontend/Edge artifacts are pinned, and cutover/rollback rehearse successfully. Entitlement stays separately scoped. |
| 7 | Review any later retirement candidates individually. | Require proven caller and recovery evidence. No relation, column, object, bucket or Edge deployment meets retirement approval criteria today. |

## Verification, blockers and working tree

- Read-only live checks used `BEGIN READ ONLY` with PostgreSQL catalog and aggregate queries. Verified ACLs and role graph, per-field dictionary parity, imported research, linked owners and asset counts. Retrieved deployed pronunciation source without invoking it.
- Local regression command was `npm.cmd test`. **119 passed, 0 failed**, matching the prior 119-test audit baseline. The two SQL proposals were checked for exact inverse scope and held outside active migrations. `git diff --check` passed. A PostgreSQL service was running on this machine, but its role as an authorized isolated target was not established. No available isolated Supabase/Docker target was established, so SQL execution, endpoint role tests and rollout/rollback rehearsal remain pending.
- Historical rehearsal scripts and SQL now reside in [archive/schema-cleanup/](schema-cleanup/). They are retained as evidence and must not be used as current production instructions.
- Frontend revisions and external caller coverage need deploy-owner/API access. Paired byte parity needs an authorized Storage read route. Candidate approved art and room bytes require private visual confirmation. Current progress equivalence needs owner-approved local snapshot evidence. Backup execution and recovery need an authorized storage location and isolated target.
- The original preparation created rehearsal SQL and local fixtures. Their source and outcomes are retained in the [archive](schema-cleanup/) and [production ACL report](schema-acl-rehearsal-report.md). The December 10 status snapshot is historical.
