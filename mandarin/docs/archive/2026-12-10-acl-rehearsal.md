# Mandarin — isolated ACL correction rehearsal

Destination: `mandarin/docs/2026-12-10-acl-rehearsal.md` in the existing local repository `myCello`.

## Objective and approval boundary
Prepare and, only after the owner explicitly authorizes the rehearsal and the isolated target is verified, test the existing TRUNCATE-only correction and exact rollback. This specification does not authorize production changes, creation of paid infrastructure, or deletion of any data. If no authorized isolated database exists, report the blocker and provide the exact local setup required; never substitute production.

## Inputs
Read the [schema audit](../schema-audit.md), [cleanup plan](schema-cleanup-plan.md), [schema inventory](../schema.md), [historical forward SQL proposal](schema-cleanup/revoke-legacy-truncate.proposed.sql), and [historical rollback proposal](schema-cleanup/restore-legacy-truncate.rollback.proposed.sql). Inspect actual SQL before execution. Preserve existing worktree changes. Verify current PostgreSQL/Supabase tooling and use supported commands. Do not activate the proposed files as migrations yet.

## Scope
Expected direct grants from audit: anon and authenticated on public.memory_palace_cards and public.mandarin_character_examples; authenticated on public.mandarin_entries, public.mandarin_entry_links, public.mandarin_exposures, public.mandarin_review_events and public.mandarin_review_states. Nine grants across seven tables. Verify grantors, grant options, inherited privileges and current baseline; stop if inconsistent. No changes to other privileges, shared Auth, other applications, rows, buckets, RLS or Edge functions.

## Rehearsal
1. Identify isolated target and verify identity independently of production credentials. Use local or existing authorized disposable database with equivalent schema, roles, grants and synthetic fixtures. No personal data needed. Capture baseline direct and effective ACLs, grant options, relevant defaults, policies, constraints and fixture counts. Compare to live read-only evidence; document differences.
2. Apply the reviewed correction in the isolated environment only. Assert that all nine targeted direct grants are gone and effective TRUNCATE permission is absent for the intended roles. If inherited access remains, report it; do not broaden the correction. Verify all unrelated ACLs and policy definitions unchanged and fixture counts intact. Do not truncate real tables or use production as a test target.
3. Test supported learner/admin operations and role-specific access using synthetic fixtures; verify public catalog, dictionary intake and reads as applicable, and shared application compatibility. Distinguish actual endpoint tests from catalogue checks and mark unavailable tests explicitly. Run existing local test suite.
4. Apply the reviewed rollback in isolation and compare ACLs to baseline including grant options, grantor where applicable, effective access, and unrelated grants. Verify fixture counts. Report any mismatch; do not claim exact restoration without evidence. Reapply correction only if useful in the disposable environment and report its final state.
5. Write `docs/active/schema-cleanup/acl-rehearsal-report.md` with target type (no secrets), commands or sanitized SQL, before/after/rollback matrix, tests, limitations, deviations and recommendation. Preserve production schema.png, schema.md and schema.sql as current production snapshots; do not portray isolated changes as live. Update cleanup plan status only. Prepare production preflight and rollback steps for a separate approval, without executing them.

## Acceptance criteria
- Verified authorized isolated target; production unchanged.
- Nine direct grants removed; intended effective permissions verified or residual inheritance explicitly blocked for review.
- Unrelated ACLs, RLS, data and shared services unchanged.
- Rollback restores baseline exactly or discrepancy documented as a blocker.
- Test results and untested boundaries recorded; no secrets or personal records exported.
- Stop at approval gate before production migration, storage changes, deployment, archival or retirement.

END OF SPECIFICATION
