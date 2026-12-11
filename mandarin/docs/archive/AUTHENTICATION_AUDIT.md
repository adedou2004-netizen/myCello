# myCello / myLexiGo Mandarin — Authentication readiness audit

**Intended repository destination:** `mandarin/docs/AUTHENTICATION_AUDIT.md` (relative to the myCello repository root; create the docs directory only if needed when saving this specification).

**Date:** December 9, 2026
**Mode:** Read-only investigation. No implementation authorized.

## 1. Context and objective

The new deployment at https://mylexigomandarin.mamielemonde.com opens successfully in the user's browser over HTTPS without certificate warnings. The user confirms there is no login screen yet. Determine what authentication infrastructure, learner identity and persistence mechanisms actually exist before designing authentication or migrating personal data.

Preserve existing functionality and data. The shared dictionary and explicitly approved shared vocabulary assets must remain distinct from private learner vocabulary, examples, Memory Palace pins, lessons and review history. Do not assume a proposed architecture is implemented.

## 2. Restrictions

- Do not edit application source, configuration, migrations or lockfiles.
- Do not change Supabase settings, database records, storage objects, RLS policies or authentication users.
- Do not deploy, commit, push, install dependencies or run migrations.
- Do not run tests or scripts that write to persistent application data. Prefer static inspection and read-only metadata queries where already authorized.
- Never print secrets, tokens, passwords, connection strings or service-role keys. Report environment variable names and presence only.
- If remote access is unavailable, distinguish locally documented configuration from verified remote state. Do not bypass access controls.
- Do not create a login screen or select an authentication method on the user's behalf.

## 3. Repository and deployment baseline

Identify repository root, current branch, HEAD commit, working-tree status and relevant remote configuration (redact credentials). Identify the actual Mandarin application directory, build configuration, entry points and deployment configuration. Determine whether the deployed version can be matched to a commit using existing read-only evidence; otherwise mark it unverified. Do not fetch or change branches as part of this audit.

## 4. Authentication infrastructure

Inspect dependencies, Supabase client initialization, environment configuration, authentication-related modules, routes, components, session handling and authorization checks.

Determine whether sign-up, sign-in, sign-out, session restoration, email verification, password recovery or auth callbacks already exist, even if not exposed in the UI. Identify any development-only identity or anonymous/default learner behavior.

If existing authorized read-only access permits, inspect Supabase Auth provider configuration, site URL, redirect allowlist and relevant schema metadata. Do not create users or test authentication by registering an account. Record whether each item is implemented, partially implemented, absent or unverified.

## 5. Current learner identity and persistence

Trace the source of the current learner ID (if any), its creation, lifetime and use across reads and writes. Identify what happens on refresh, another browser, another device and sign-out if supported. Distinguish actual code behavior from inference.

Inventory storage for:

- Personal vocabulary and pronunciation hints.
- Personal example sentences.
- User-created lessons and lesson practice history.
- Global SRS/FSRS state, review counts and next-review dates.
- Quiz results and unfinished sessions/checkpoints.
- Memory Palace images, pins and vocabulary-card references.
- Pending capture/save/synchronization queues.
- Preferences and backup/restore metadata.
- Shared dictionary, shared lesson content and approved vocabulary-card assets.

For each item, report actual storage location (IndexedDB database/store, localStorage key, Supabase table/bucket, or other), identity/ownership key, read/write code locations, sync behavior, backup coverage and risk when authentication is introduced. Inspect existing backup/restore implementation; do not restore a backup or clear any storage. If browser data cannot be inspected, say so; do not infer its actual contents or counts from schema alone.

## 6. Supabase security and ownership

Inspect existing schema definitions and migrations. With authorized read-only access, verify the deployed schema, relevant ownership columns, foreign keys, RLS enablement and policies, grants, and storage access rules. Distinguish deployed facts from repository-only evidence.

Identify how authenticated and unauthenticated clients can read or write private versus shared data, whether any client uses elevated credentials, and whether ownership relies on a trusted server-side identity or an editable client-side identifier. Report gaps without changing policies. Do not retrieve other learners' private data.

## 7. Existing-data migration readiness

Describe how introducing authentication could affect the current learner's data. Identify whether local data can remain local, which remote data requires an ownership association, and whether pending queues contain identity assumptions. Consider a future account-linking process that preserves IDs, review schedules, lesson associations and Memory Palace references, prevents duplicates, handles interrupted migration, and does not delete original data before verified success.

Provide migration options and their tradeoffs, prerequisites, backup and rollback requirements. These are recommendations only, not authorization to execute migration. Do not assume cloud synchronization of all personal data is required; respect the existing local-first design wherever confirmed.

## 8. Required report

Return a structured Markdown report in the Codex conversation (do not write a report file unless separately authorized):

1. Executive summary and whether authentication implementation is ready to begin.
2. Repository/deployment baseline.
3. Authentication inventory with status and evidence.
4. Learner identity and data-persistence inventory table.
5. Supabase security and ownership findings.
6. Risks to existing learner data, ordered by severity.
7. Recommended staged implementation plan, with prerequisites and acceptance criteria for each stage.
8. Decisions required from the user before implementation (including login method and local/cloud data ownership where unresolved).
9. Verification limitations and blocked checks.
10. Explicit confirmation of whether any files, databases, storage objects, users or deployment settings were changed.

Cite actual repository-relative file paths, line numbers, functions, table names and policy names where available. Clearly label confirmed findings, inferences and unverified items. Do not invent results or expose credentials.

## 9. Acceptance criteria for this audit

The report is sufficient when it explains how the learner is identified today, where existing learning data resides, what authentication infrastructure exists, what security/ownership gaps remain, and what must be done to introduce login without losing existing data. Any inability to verify remote state must be explicit. No implementation or persistent data changes are permitted.

# END OF SPECIFICATION
