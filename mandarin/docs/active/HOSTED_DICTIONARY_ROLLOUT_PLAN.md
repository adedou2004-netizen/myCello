# Hosted dictionary pilot and legacy retirement

## Current state

The December 10 phone checkpoint reported 15 queued jobs (six lookups and nine submissions). The December 11 database preflight found one central 读 (dú) candidate and one already-pending 花店 (huādiàn) submission. The server row does not establish what the phone saved. Reconcile the two items on the original device before deciding whether any request is needed. [Pilot preparation record](../HOSTED_DICTIONARY_ROLLOUT_RECORD.md#december-11-2026--bounded-pilot-preparation)

The owner reported that the December 11 cover release showed six awaiting linking, nine pending verification, zero approved, and no visible refresh result. Account and submission management were unavailable on her phone. The restoration enables the existing account and explicit receipt refresh on the dedicated Cloudflare origin while keeping queue processing disabled. [Read-only restoration](../HOSTED_DICTIONARY_ROLLOUT_RECORD.md#december-11-2026--read-only-management-restoration)

## Bounded two-word check

**Awaiting owner approval.** Approve the read-only check on the original signed-in phone profile. Keep the existing 读 link or report it missing, and match the existing 花店 receipt without submitting a job. The regular **Refresh submission decisions** action is available for the owner's account-wide read-only checks. The two-word check itself uses the two local records and fresh read-only server evidence.

1. Use the same phone, browser profile, and dedicated learner origin. Open **Settings → Dictionary synchronization → Preview vocabulary queue** and the local dictionary decisions. Record only the counts and the categories for 读 and 花店. If confirmation requires a backup, keep the export private and compare it locally. Keep the browser's site data and the original backup.
2. For **读**, check whether the local entry already links to the one central `dú` candidate. Compare the reading, intended sense, and central link. Production identifies the central record as `needs_review`. A valid link establishes dictionary identity while the verification status stays as recorded. If the link is missing or mismatched, hold the item for review. A separately authorized retry must use only a read-only lookup for this word and must leave canonical and staging counts at their refreshed baselines.
3. For **花店**, check **Pending verification** and the saved receipt reference on the phone. Compare the saved submission ID privately with the one existing pending server row. Record the match result without copying IDs, receipts, or account details into Git. The server row has no central link. Keep it pending. If the receipt is missing, bound to a different account, or points elsewhere, stop for receipt reconciliation. Keep **Refresh submission decisions** unused during this check because it can send all pending receipts for the linked account.
4. Finish when the 读 link and 花店 receipt are accounted for and all other jobs and personal learning records are preserved. Keep the queue paused. Any later network step needs fresh counts, the approved device and subject, and enforcement of the named operation before opening the client. A single-account allowlist alone still permits that account to send other eligible words.

## Remaining work

1. **Complete the two-item phone reconciliation above.** Record the results without personal identifiers or receipt contents.
2. **Refresh live evidence before any authorized recovery attempt.** Confirm current Pages and Edge versions, intake and invitation switches, membership state, queue counts, and receipt behavior. The production record contains historical settings.
3. **Verify scheduler configuration.** Confirm whether any production scheduler, cron job, or worker processes queued Mandarin work. No scheduled Mandarin database worker was found in the December 10 schema audit. Document the live configuration and owner only if discovered; do not enable a worker as part of this check.
4. **Prepare legacy pronunciation parity.** Trace all active callers and foreign-key dependencies, compare exact resolver behavior and audio bytes, test the canonical resolver against legacy responses, and retain a tested rollback path. The current pronunciation Edge endpoint still depends on `mandarin_entries`.
5. **Gate any legacy retirement separately.** Inventory the exact tables, columns, functions, Storage objects and external callers in scope. Obtain a complete private data-and-asset backup and pass a restore drill. Resolve every dependent caller/FK and demonstrate parity. Obtain explicit owner approval of the exact deletion list and order before preparing or executing destructive SQL. Keep `mandarin_character_examples` and `memory_palace_cards` unless separately proven unused and explicitly approved. Never use `CASCADE`; use child-first `RESTRICT`.

## Stop conditions

Stop the pilot on any unexpected write, duplicate staging row, owner/receipt mismatch, changed candidate, inaccessible learner progress, network ambiguity, or discrepancy against the refreshed baselines. Close intake before any rollback of an enabled pilot client. The current preparation authorizes read-only reconciliation. A network retry or any production state change needs separate authorization.

## Evidence and boundaries

- The [rollout record](../HOSTED_DICTIONARY_ROLLOUT_RECORD.md) preserves dated deployment, migration, test and phone observations. A record is not a current-state assertion.
- The [schema inventory](../schema.md), [schema audit](../schema-audit.md), [archived cleanup plan](../archive/schema-cleanup-plan.md), and [ACL correction evidence](../archive/schema-acl-rehearsal-report.md#production-execution) are dated evidence. Refresh live evidence before another migration or deletion decision.
- The latest code suite and build evidence belongs to the [Quiz and Dictionary implementation report](../QUIZ_STATS_AND_DICTIONARY_RESULTS.md). This specification does not claim that documentation work ran tests or changed production.
