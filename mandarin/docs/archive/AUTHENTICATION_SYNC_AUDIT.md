# myCello — Authentication and vocabulary synchronization audit

**Intended repository destination:** `myCello/mandarin/docs/AUTHENTICATION_SYNC_AUDIT.md`
**Date:** 2026-12-08
**Stage:** 1 — read-only investigation; no implementation or deployment.

## Objective
Determine why newly saved vocabulary remains in the local synchronization queue, and establish the existing authentication architecture before designing account registration and licensing.

## Confirmed observations
- Supabase `public.man_entries` contains 338 rows.
- `public.man_vocabulary_submissions` contains one pending submission dated December 3, 2026; no subsequent submissions were observed.
- The deployed mobile UI shows `14 awaiting synchronization · 0 need attention` and `Sign in with an existing account to send queued vocabulary for review.` It offers email/password sign-in, with no registration control visible in that section.
- The December 8 personal backup contains the lesson `After change dec 3` with 18 items. Recent CC-CEDICT entries include 语音, 讲话, 讲解 and 讲课, marked locally as dictionary review pending. These four expressions are absent from `man_entries`.
- The owner does not recall creating a myCello learner account. Supabase has four confirmed auth accounts, believed by the owner to originate from Mamie Le Monde parent testing. Their actual app membership is not verified.

## Proposed constraints (not permission to implement)
- Consider reusing Supabase-managed `auth.users` as shared identity; keep application membership, roles, profiles and licenses separate. Verify whether existing architecture supports this safely before recommending it.
- Personal lessons, pronunciation hints, examples, learning progress and memory-palace pins remain local/private. Only eligible dictionary data is submitted under the existing contribution rules.
- Normal word submission must not depend on exporting a backup.
- Preserve existing IndexedDB IDs, learning history, queue records and Mamie Le Monde accounts/data.
- Do not change the current licensing model or introduce payments in this stage.

## Audit tasks
1. Identify current branch, commit, working tree status and relevant deployment configuration. Do not switch branches, clean files, commit or deploy. Distinguish local code from deployed code where evidence exists.
2. Locate Supabase client setup, auth initialization, session restoration, sign-in/sign-out, registration, confirmation and password recovery. List file paths and relevant functions/line numbers. Determine if signup exists anywhere, not just Settings. Check whether auth is shared with other apps and whether separate clients/storage keys are involved.
3. Trace Add Words, lesson Add Words, and Capture → local save → central dictionary lookup → queue enqueue → queue drain → server submission. Identify the actual functions and data structures, guards, triggers and retry logic. Distinguish lookup-only jobs from submissions. Check whether draft lessons affect eligibility.
4. Determine whether missing authentication explains zero transmission attempts; check feature flags, endpoint configuration, connectivity, session callbacks and error handling. Determine whether successful sign-in triggers a queue drain and whether the queue resumes on reload/online. Do not assume authentication is the sole cause.
5. Inspect repository migrations and available read-only schema definitions for `auth.users` triggers, app-specific profiles, roles, grants, RLS and submission RPC/Edge Functions. Identify whether creating a learner account would automatically create a parent profile or grant unintended privileges. Do not execute migrations, create users, call write endpoints or expose secrets. If database access is unavailable, list exact questions for ChatGPT to verify directly.
6. Review submission payload construction: exclude private pronunciation hints, personal examples, lesson details and learning history. Verify duplicate prevention and ownership checks; report any gaps without fixing them.
7. Inspect whether signing in could overwrite, clear or re-key existing local vocabulary, queue or progress, particularly on a device that already has learning data. Report risks and evidence.
8. Inspect existing tests, and identify safe read-only checks. Run only tests known not to mutate production or local learning data; report skipped tests and why.

## Required report
Return a concise report in the Codex conversation, with:
- Current branch/commit and deployment evidence or uncertainty.
- Authentication features: implemented / missing / uncertain, with file references.
- Queue processing trace, and the specific condition(s) blocking submission if established.
- Shared identity compatibility, triggers and cross-app authorization risks.
- Existing data preservation and privacy risks.
- Smallest recommended implementation stages, separating immediate synchronization from registration and later licensing.
- A proposed acceptance test: existing local queue survives sign-in, existing words are linked without duplicates, eligible new words reach the pending submission table exactly once, private data stays local, session persists, errors are visible. No requirement for `man_entries` count to increase before review/approval.
- Any unknowns or blockers and exactly what evidence is needed to resolve them.

## Stop condition
Stop after reporting. Do not edit application files, change database state, register users, reset passwords, change permissions, install dependencies, commit, push or deploy. Wait for the owner to approve the implementation specification.

**END OF SPECIFICATION**
