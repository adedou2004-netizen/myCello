# Hosted dictionary pilot and legacy retirement

## Current state

The December 10 production rollout record documents the membership cutover, the active Mandarin account, the published pilot client and the phone queue state. At the latest recorded checkpoint, the owner reported 15 queued phone jobs (six lookups and nine submissions); no phone jobs had been processed. The approved bounded test is one existing 读 lookup followed by one 花店 submission, with the other jobs left untouched. Treat these as dated records, not a live production query. [Production history](../HOSTED_DICTIONARY_ROLLOUT_RECORD.md)

The December 11 automatic Pages build disables account access on the dedicated origin and hosted queue processing in the client. Confirm the pilot client and Edge settings before resuming the phone test. The December 10 record reports shared Auth signup and invitation redemption closed. Pause on account, owner, receipt, candidate, or count mismatches. [Latest Pages release](../HOSTED_DICTIONARY_ROLLOUT_RECORD.md#december-11-2026--automatic-pages-publication)

## Remaining work

1. **Complete the approved two-item phone pilot.** Confirm the intended device/browser profile, active account and local queue preview. Select only 读; verify its canonical match and no staging write. Then select only 花店; verify exactly one pending receipt and unchanged canonical dictionary count. Keep the remaining jobs unselected. Record the observed results without personal identifiers.
2. **Refresh live evidence after the pilot.** Confirm current Pages and Edge versions, intake and invitation switches, membership state, queue counts, and receipt behavior using authorized read-only checks. The production record contains historical settings; do not assume they remain unchanged.
3. **Verify scheduler configuration.** Confirm whether any production scheduler, cron job, or worker processes queued Mandarin work. No scheduled Mandarin database worker was found in the December 10 schema audit. Document the live configuration and owner only if discovered; do not enable a worker as part of this check.
4. **Prepare legacy pronunciation parity.** Trace all active callers and foreign-key dependencies, compare exact resolver behavior and audio bytes, test the canonical resolver against legacy responses, and retain a tested rollback path. The current pronunciation Edge endpoint still depends on `mandarin_entries`.
5. **Gate any legacy retirement separately.** Inventory the exact tables, columns, functions, Storage objects and external callers in scope. Obtain a complete private data-and-asset backup and pass a restore drill. Resolve every dependent caller/FK and demonstrate parity. Obtain explicit owner approval of the exact deletion list and order before preparing or executing destructive SQL. Keep `mandarin_character_examples` and `memory_palace_cards` unless separately proven unused and explicitly approved. Never use `CASCADE`; use child-first `RESTRICT`.

## Stop conditions

Stop the pilot on any unexpected write, duplicate staging row, owner/receipt mismatch, changed candidate, inaccessible learner progress, network ambiguity, or production-count discrepancy. Close intake before any rollback of the hosted client. Do not change database state, deploy, publish, process jobs, or retire legacy objects without the applicable explicit authorization.

## Evidence and boundaries

- The [rollout record](../HOSTED_DICTIONARY_ROLLOUT_RECORD.md) preserves dated deployment, migration, test and phone observations. A record is not a current-state assertion.
- The [schema inventory](../schema.md), [schema audit](../schema-audit.md), and [cleanup plan](../schema-cleanup-plan.md) are dated evidence. Refresh them from production before another migration or deletion decision.
- The latest code suite and build evidence belongs to the [Quiz and Dictionary implementation report](../QUIZ_STATS_AND_DICTIONARY_RESULTS.md). This specification does not claim that documentation work ran tests or changed production.
