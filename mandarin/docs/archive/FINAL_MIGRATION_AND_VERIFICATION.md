# myLexiGo — Complete vocabulary workflow and retire legacy architecture

Archived after completing the local reviewer-authorization work. This document does not authorize legacy deletion. Remaining phone-pilot and legacy-retirement gates are consolidated in the [active rollout specification](../active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md); production history is in the [rollout record](../HOSTED_DICTIONARY_ROLLOUT_RECORD.md).

**Intended repository destination:** `mandarin/docs/FINAL_MIGRATION_AND_VERIFICATION.md` (relative to the myCello repository root; adjust only if the local project has a different root).

## Objective
Finish the migration and deliver a working end-to-end vocabulary submission workflow. Preserve working mobile capture, local learning data, vocabulary cards, lessons and SRS. Do not introduce unrelated features or redesign the UI.

## Confirmed observations
- `public.man_entries` is the current dictionary (338 entries reported).
- `public.mandarin_entries` is the legacy dictionary (325 entries reported).
- `public.man_vocabulary_submissions` contained 10 pending submissions: 语, 讲, 认, 拼音, 语音, 讲话, 讲解, 讲课, 花店, 纸伞. All had empty verification and no central entry linkage at inspection.
- Mobile submission receipts exist; Refresh submission decisions returned zero decisions. Reprocessing did not resolve the pending queue.
- The live `public.review_man_vocabulary_submission` function accepts p_id, p_revision, p_admin_id, p_action, p_draft, p_word, p_verification, p_linguistic_evidence, p_expected, p_target_id, p_note and p_resolution. Its body requires p_admin_id = submission.owner_id, checks revision, requires confirmed linguistic evidence for approval/merge, serializes publication and validates a candidate snapshot, inserts/reuses a dictionary entry and records decision metadata transactionally. Its body does not check man_members. Verify actual caller authorization and grants; do not infer that passing an owner UUID authorizes a caller.
- An earlier email comparison suggested an ownership discrepancy, but the expected email was not reliably established. Verify actual authenticated identities, not guesses. Do not change ownership to make tests pass.
- The existing ChatGPT scheduled vocabulary task was intended to be updated to process the submission queue first; verify actual saved configuration separately. Do not implement a redundant paid AI API or new scheduler without approval.
- Legacy foreign keys reference mandarin_entries from mandarin_entry_links (17 rows), mandarin_exposures (0), mandarin_review_states (1,200), mandarin_review_events (0). Counts are observations, not guarantees of current state. No new-schema FK to the old dictionary was found in the prior inspection.

## Stage 1 — Trace and repair the actual workflow
1. Inspect current branch, working tree, deployment configuration, application routes, admin UI, submission client, server handlers, SQL migrations, existing tests and RPC grants/RLS. Identify exact files and deployed version. Preserve uncommitted user changes.
2. Trace Capture/Add Word → local queue → submission receipt → server row → admin verification → approve/merge/correct → central dictionary → refresh decision → local reconciliation. Distinguish pending verification from transmission failure. Verify owner UUID, signed-in user UUID, admin privileges and current dictionary scope. Report any mismatch without revealing credentials.
3. Determine whether approval requires a human administrator. Use existing authorized server path; never impersonate a user, weaken RLS, expose service secrets or fabricate reviewer metadata. If an automated service identity is needed, specify the least-privilege design and obtain approval before changing permissions. Verify whether current owner-scoped dictionary behavior matches intended architecture; do not silently change it to global scope.
4. Fix confirmed defects in the existing path. Use supported statuses, revision checks, validated payloads, tone-aware duplicate matching and the existing transactional RPC. Keep original submissions and stable IDs. Reuse equivalent entries rather than duplicating them. Keep private examples, pronunciation hints and learning history local. No sentence publication from the learner queue.
5. Report actionable errors in the UI; a pending receipt is not approval. Refresh must reconcile final status and central ID while preserving local study progress. Keep existing UI design and avoid unrelated changes.

## Stage 2 — Prove completion
- Run existing tests and add regression coverage for receipt persistence, retries/idempotency, duplicate detection, stale revision, unauthorized access, approval and refresh reconciliation.
- Use isolated test data or a rollback test first. For real pending submissions, use genuine linguistic evidence and the established authorized review path; do not approve solely to increase counts. Do not fabricate audio, HSK level or etymology. If a human approval is required, present the smallest concrete action needed.
- Confirm an approved submission has exactly one correct central entry (or a valid existing equivalent), matching central_entry_id and final decision; the phone refresh sees that decision. Test repeat refresh and repeat submission without duplicates or loss of local progress.
- Report before/after counts by status and per-word disposition, with any genuine blockers. Do not declare a successful test merely because a command ran.

## Stage 3 — Close the legacy migration
- Search active source, deployed build/configuration, admin tools, scripts, functions and scheduled jobs for all legacy `mandarin_` table references. Distinguish historical migrations/docs from runtime references. Include mandarin_character_examples in the inventory, but do not assume it is obsolete just from its name. Do not touch unrelated application tables or storage buckets.
- Compare legacy and current dictionary content by normalized Hanzi, tone-aware reading and meaning, not row counts alone. Report only missing meaningful information and unresolved references; avoid a second full redesign. Verify the user's existing export includes required legacy data and dependent tables, and is restorable; make an additional backup if needed.
- Prepare an explicit retirement migration with exact table list, dependencies, backup location, rollback/recovery steps, and preflight/postflight assertions. Use restrictive drops in dependency order, not broad CASCADE. Preserve current dictionary, submission records, assets and local data. Do not drop production tables until the user explicitly approves the exact deletion list after verification.
- Once approved and executed, re-run the workflow smoke test and verify current table counts and application functionality.

## Deliverables and acceptance criteria
- Actual code changes and tests for confirmed bugs, not just a plan. List changed files, test commands/results, and deployment status; do not deploy unapproved changes.
- One concise report identifying whether the remaining blocker is application code, authorization, scheduled task, or human review. Provide precise evidence.
- A safe legacy retirement migration ready for explicit approval, with backup and dependency findings.
- Migration is finished only when the full submission/decision loop works and legacy retirement is completed or an explicit documented dependency prevents it. No indefinite parallel architecture.

END OF SPECIFICATION

## Execution record — local implementation and verification

The checkout was `main` at `64270cd`, five commits behind `origin/main`, with a large pre-existing dirty worktree. Existing user changes were preserved. No fetch, merge, reset, commit, push, production database write, migration apply, submission decision, deployment, or scheduled-task edit was performed.

### Stage 1 — implemented locally

- The local review API now requires a bearer token verified against Supabase Auth for every private queue read and review action. It accepts only the confirmed, non-anonymous, authenticated account whose UUID matches `MYCELLO_VOCABULARY_ADMIN_ID`; the verification module separately checks that UUID against the canonical dictionary owner before reading submissions or recording a decision.
- The reviewer signs in directly with Supabase email/password from the local administration page. The access token stays in page memory, is not persisted, and is verified server-side on each request. The server requires HTTPS for the configured Supabase project endpoint; the Supabase Secret key remains server-only. Configure `MYCELLO_SUPABASE_PUBLISHABLE_KEY` and `MYCELLO_VOCABULARY_ADMIN_ID` alongside the existing local server configuration.
- Existing revision checks, linguistic confirmation, tone-aware duplicate detection, transactional review RPC, submission IDs, local receipt reconciliation and learner-local study data remain intact. Added regression coverage for non-owner access, reviewer identity, HTTPS-only verification, the protected HTTP route, and the authenticated browser flow.
- Documentation now distinguishes the main learner's device speech from the standalone pronunciation page, which still calls the deployed legacy audio function.

### Stage 2 — local tests pass; production/phone proof remains blocked

- `node --test mandarin/tests/vocabulary-verification.test.cjs`: **9 passed, 0 failed**.
- `npm test`: **132 passed, 0 failed**.
- `npm run build`: passed; generated the public learner build in `out/`.
- The prior production records document one pending submission at the latest schema checkpoint; the ten-item count in this specification is historical. No live status recount or linguistic review was performed in this implementation. No production submission was approved or changed.
- The browser test proves the local reviewer login, queue, approval request, dictionary refresh callback, and sign-out path with isolated fixtures. It does not prove a deployed phone receipt refresh or an actual production dictionary entry. Those checks require deployment and a real, authorized human review with genuine evidence. The existing external scheduled ChatGPT task's saved configuration was not accessible for verification; repository audit found no scheduled database worker. No scheduler was added.

### Stage 3 — legacy retirement is not safe to prepare or execute yet

- The current source/build search found no legacy `mandarin_*` table reads in the built learner. The standalone pronunciation page remains a live deployed consumer: the production audit records its Edge function reading `mandarin_entries` and returning HTTP 200. Keep `mandarin_entries` and its audio compatibility path until an equivalent resolver and rollback have been verified. The older `memory_palace_cards` reader is a separate live dependency and is also retained.
- The latest documented inventory records 325 `mandarin_entries`, 17 `mandarin_entry_links`, 1,200 initialized `mandarin_review_states`, zero `mandarin_exposures`, zero `mandarin_review_events`, and 11 `mandarin_character_examples`. The 325 legacy entries match 325 of 338 canonical entries by UUID, but the legacy records also contain fields and references not covered by a row-count comparison. The examples table remains KEEP; its data is not included in a proposed deletion.
- A possible future restrictive deletion set, only after all gates pass, is `mandarin_entry_links`, `mandarin_exposures`, `mandarin_review_events`, `mandarin_review_states`, then `mandarin_entries` (children before parent, with `RESTRICT`, never `CASCADE`). This is not an executable or approved proposal: the deployed audio consumer, external callers, historical data preservation, and exact current dependencies have not been retired or reverified.
- No complete private export covering these tables and dependent data, validated restore, verified asset-byte backup, or recovery location is established by the repository evidence. The existing learner/admin exports do not demonstrate that coverage. A verified backup and restore rehearsal, resolver parity, current external-caller/deployment audit, exact FK recheck, and user approval of the deletion list are prerequisites. No retirement migration was created or run.

**Disposition:** the reviewer-authorization defect is fixed and local validation passes. End-to-end production completion is blocked by live human review/deployment verification and legacy preservation/compatibility gates—not by the local workflow tests. Keep this specification active until those gates are completed.
