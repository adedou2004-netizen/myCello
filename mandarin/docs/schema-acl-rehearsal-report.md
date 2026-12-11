# Mandarin ACL rehearsal report

**December 10, 2026 · Isolated rollback verified · Production ACL correction applied and verified**

The membership-catalog observations below describe the ACL-correction checkpoint and are superseded by the later same-day membership cutover in the [hosted rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md).

## Target and scope

The owner approved the isolated rehearsal. It ran in PostgreSQL **17.9**, in the disposable database `acl_rehearsal_b0838180e302` inside the previously verified local cluster. Offline `pg_controldata` verified system identifier `7717657486497177944` and catalog version `202406281`. The runner opened a temporary SCRAM-authenticated listener restricted to IPv4 loopback. Each SQL connection checked the cluster identifier, database name, listener address and grantor before any fixture or ACL statement. The existing PostgreSQL service and Supabase were outside the target. The cluster was shut down after the rehearsal and its temporary password was cleared. The final ACL state matches the original baseline.

Before owner approval, read-only production catalog inspection confirmed the seven tables have owner `postgres` and RLS enabled without FORCE. The nine `TRUNCATE` grants were direct, non-grantable and issued by `postgres`. Neither browser role had an inherited path to those privileges. The fixture reproduced the relevant scoped ACLs and two table default ACLs, and its constraint and policy counts matched the production inventory. Production uses PostgreSQL 17.4. The rehearsal used the 17.9 Windows build, documentary DDL and synthetic data. [Production evidence](schema-cleanup-plan.md#a-security-correction)

## Measured permissions

Each triplet lists effective `TRUNCATE` for `anon` / `authenticated` / `service_role`.

| Relation | Isolated baseline | After correction | After rollback | Constraints / RLS policies |
| --- | --- | --- | --- | --- |
| `public.mandarin_character_examples` | yes / yes / yes | no / no / yes | yes / yes / yes | 3 / 1 |
| `public.memory_palace_cards` | yes / yes / yes | no / no / yes | yes / yes / yes | 3 / 1 |
| `public.mandarin_entries` | no / yes / yes | no / no / yes | no / yes / yes | 5 / 4 |
| `public.mandarin_entry_links` | no / yes / yes | no / no / yes | no / yes / yes | 6 / 4 |
| `public.mandarin_exposures` | no / yes / yes | no / no / yes | no / yes / yes | 4 / 4 |
| `public.mandarin_review_events` | no / yes / yes | no / no / yes | no / yes / yes | 5 / 3 |
| `public.mandarin_review_states` | no / yes / yes | no / no / yes | no / yes / yes | 10 / 4 |

The [archived forward proposal](archive/schema-cleanup/revoke-legacy-truncate.proposed.sql) removed exactly nine direct grants. Effective `TRUNCATE` was absent for every targeted pair. No residual inherited access remained. The [archived rollback proposal](archive/schema-cleanup/restore-legacy-truncate.rollback.proposed.sql) restored all nine grants with the original grantor and without grant option. Neither transaction ran a `TRUNCATE` statement.

The runner compared direct table grants and grant options, effective privileges, column ACLs, ownership, RLS flags and policy definitions, constraints, relevant role membership, default ACLs, and four application routine definitions and ACLs. It also compared counts and row fingerprints for 17 relations. All 20 pre-existing synthetic rows were identical after the correction and rollback. Unscoped permissions, including service access and legitimate row access, matched the baseline throughout.

| State | SHA-256 of the captured catalog and data fingerprint |
| --- | --- |
| Baseline | `9108a9559ad83ae45999943c1f5a5fd7204fc6afc83d3b38c665aca4c6252e90` |
| Corrected | `588dd505eb798c71e633e8f1b1cd6e60240462f30d30a06d1dd2b63b7f4c56b9` |
| Restored | `9108a9559ad83ae45999943c1f5a5fd7204fc6afc83d3b38c665aca4c6252e90` |

## Verification and limitations

| Check | Result |
| --- | --- |
| SQL baseline, correction and rollback | Passed. The baseline matched the scoped ACL expectations, and the only catalog delta after correction was the nine grants and their effective permissions. The final fingerprint matched the baseline exactly. |
| Anonymous learner reads | Passed at all three states. The published catalog returned the published fixture, the public examples and legacy palace card remained readable, and approved card metadata remained visible while its draft stayed private. |
| Authenticated owner access | Passed at all three states. Own entries, links and review state stayed readable. Own-entry update succeeded, cross-owner update affected zero rows, and shared child ownership still isolated two synthetic owners. |
| Privileged service behavior | Passed at all three states. The service role could read both owners' rows and both card states. The actual staging routine created a synthetic pending submission inside a transaction that was rolled back. |
| Application regression suite | `npm.cmd test` passed **119 of 119**, matching the prior baseline. |
| Hosted endpoints and shared application | Untested. SQL role behavior used PostgreSQL sessions that assumed API roles. The fixture modeled shared child ownership. No HTTP Data API, Auth, Storage, Edge gateway, deployed learner/Admin, or Mamie Lemonde end-to-end call ran. |

The first fixture load was rolled back after a card fixture with a relative path and no bucket failed the audited constraint. The corrected fixture supplied the bucket. A subsequent baseline exposed that relations created during the single-user attempt received bootstrap-range object IDs, so PostgreSQL did not apply RLS to them. The passing run recreated fixtures in a fresh database using the normal backend and checked application relation IDs. Loopback startup also required resolving the fixture HBA path from the verified data directory and redirecting the Windows control process logs. These retries occurred before either ACL proposal ran. The earlier synthetic fixture database remains isolated and was left intact.

## Reproduce and review

- `node mandarin/docs/archive/schema-cleanup/acl-rehearsal.cjs --check` validates SQL scope without opening a database.
- `node mandarin/docs/archive/schema-cleanup/acl-rehearsal.cjs --run "<verified local data directory>" "<verified system ID>" "<PostgreSQL 17 bin directory>"` is the historical fresh-target entry point. Do not treat it as a production procedure. The successful run used `--resume` on the same verified cluster to reuse only the already-created synthetic cluster roles, then created a new fixture database. The [archived runner](archive/schema-cleanup/acl-rehearsal.cjs) and [fixtures](archive/schema-cleanup/acl-rehearsal-fixture.sql) contain no production credentials or data.
- PostgreSQL catalog inspection, read/write assertions against synthetic fixtures and cleanup were performed inside the local target. During the rehearsal, the production schema files and production state were unchanged.

## Production approval gate

This section records the pre-approval rehearsal gate. The forward change was later applied under separate owner authorization, as documented below. The rehearsal itself authorized no production action. [Cleanup approval sequence](schema-cleanup-plan.md#a-security-correction)

[PostgreSQL initialization](https://www.postgresql.org/docs/17/app-initdb.html) · [PostgreSQL single-user mode](https://www.postgresql.org/docs/17/app-postgres.html)

## Production execution

**December 10, 2026 · Owner-approved ACL correction applied and verified · Membership observations superseded by later rollout**

Matched the authenticated Supabase project listing and repository linkage to `dbqrenlvinqheyjppxby` (MammieLemondeWordStorage Project, PostgreSQL 17.4). The normalized preflight matched the rehearsal's live baseline for all seven relations, including exact direct ACL items, owner and grantor, grant options, effective `TRUNCATE`, relevant memberships and default ACLs, RLS policy definitions and constraints. The full isolated fingerprint also contains synthetic rows and local database objects. The production comparison used the audited ACL and catalog evidence reproduced in the rehearsal.

Registered and applied `20261210131253_revoke_legacy_mandarin_truncate` in the hosted migration registry. Its single PostgreSQL transaction block checks each table's expected ACL and effective privileges before and after the two reviewed revocations. The [repository migration](../supabase/migrations/20261210131253_revoke_legacy_mandarin_truncate.sql) mirrors the exact registered SQL.

### Verified result

Triplets are effective `TRUNCATE` for `anon` / `authenticated` / `service_role`.

| Relation | Before | After | Count before and after |
| --- | --- | --- | ---: |
| `public.mandarin_character_examples` | yes / yes / yes | no / no / yes | 11 |
| `public.mandarin_entries` | no / yes / yes | no / no / yes | 325 |
| `public.mandarin_entry_links` | no / yes / yes | no / no / yes | 17 |
| `public.mandarin_exposures` | no / yes / yes | no / no / yes | 0 |
| `public.mandarin_review_events` | no / yes / yes | no / no / yes | 0 |
| `public.mandarin_review_states` | no / yes / yes | no / no / yes | 1200 |
| `public.memory_palace_cards` | yes / yes / yes | no / no / yes | 30 |

The production catalog showed exactly nine direct grant removals. Each targeted effective check returned false, with no inherited access or grant option remaining. All unrelated table and column grants, grantors, grant options, default ACLs, role memberships, RLS flags and policies, and constraints matched the preflight across the 14 Mandarin tables. All 14 counts matched, including 338 canonical dictionary entries, 338 lesson memberships, 66 card rows and one submission.

For recovery, the preflight recorded direct ACL item `role=arwdDxtm/postgres` for each of the following grantees:

- `public.mandarin_character_examples` and `public.memory_palace_cards`: `postgres`, `anon`, `authenticated`, and `service_role`.
- `public.mandarin_entries`, `public.mandarin_entry_links`, `public.mandarin_exposures`, `public.mandarin_review_events`, and `public.mandarin_review_states`: `postgres`, `authenticated`, and `service_role`.

No direct ACL item above carried an explicit grant option. The verified [exact rollback](archive/schema-cleanup/restore-legacy-truncate.rollback.proposed.sql) remains available. The before/after comparisons found no attributable regression, so rollback was unnecessary.

### Hosted and local regression checks

| Read-only public or anonymous check | Before and after |
| --- | --- |
| Published lesson catalog RPC | HTTP 200, 28 lessons and 338 memberships |
| Legacy palace-card index | HTTP 200, one row with the one-row limit |
| Public character examples | HTTP 200, one row with the one-row limit |
| Approved shared card metadata | HTTP 200, one row with the one-row limit |
| Legacy dictionary, anonymous | HTTP 401 |
| Vocabulary submissions, anonymous | HTTP 401 |
| Dictionary pronunciation Edge GET | HTTP 200 |

`npm.cmd test` passed **119 of 119**. Hosted tests used the existing public client identity and compared status codes and aggregate counts. Authenticated production journeys, admin writes, intake processing, asset playback and shared-app end-to-end checks were outside these endpoint results. Authenticated and service-role behavior had already passed the isolated SQL rehearsal.

At this ACL checkpoint, the three membership migration versions and `public.man_members` were absent. The subsequent membership rollout supersedes that observation; no later schema snapshot was generated. No production Storage or deployment operations occurred during the ACL correction. The [inventory](schema.md), [SQL snapshot](schema.sql), and [diagram](schema.png) are dated artifacts, not a fully current post-cutover catalog. Legacy consolidation and retirement remain pending separate approval.
