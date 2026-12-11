# myLexiGo Mandarin — Authentication implementation and testing

Archived after local implementation and the later production membership rollout. The current phone-pilot and legacy-retirement state is in the [active rollout specification](../active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md) and [production record](../HOSTED_DICTIONARY_ROLLOUT_RECORD.md). This older implementation brief is not current deployment guidance.

**Approved product direction:** 2026-12-09  
**Repository destination:** `mandarin/docs/active/AUTHENTICATION_IMPLEMENTATION.md`  
**Execution:** Codex in local checkout; staged implementation and isolated testing authorized. Production deployment, live migration, live enrollment and queue processing require separate explicit approval.

## 1. Goal and scope

Implement durable, independent Mandarin account access using the existing shared Supabase identity infrastructure, without changing the local-first learning model or breaking Mamie Lemonde. Initial access is invitation-only for the owner and her son; future commercial access requires a valid license. Do not implement payments, cloud learning synchronization, FSRS changes, card association repairs, or unrelated UI redesign in this task.

### Approved decisions

- Google sign-in preferred and prominent; email/password alternative including confirmation and recovery.
- Invitation-only initial enrollment; no open enrollment. First testers are the owner and her son, whose actual account identifiers must be supplied privately by the owner before enrollment. Do not guess or hardcode emails.
- Commercial enrollment eventually requires a valid license; identity, app membership and license/entitlement are distinct. Build a replaceable enrollment policy, not a payment integration.
- Personal learning data remains local; existing backup/restore remains available.
- Remember this device, with clear opt-out and sign-out behavior.
- Existing official logo and canonical design system; no independent visual system.
- Mandarin membership independent of Mamie Lemonde; shared identity does not grant sibling membership.

## 2. Required source review and baseline (stage A)

Read applicable `AGENTS.md` files, `mandarin/docs/DESIGN_SYSTEM.md`, `mandarin/docs/design/authentication.md`, `mandarin/docs/SCREENS.md`, `mandarin/docs/design/SCREEN_SPEC_TEMPLATE.md`, `mandarin/docs/active/AUTHENTICATION_STAGE_1.md` if present, authentication audit and existing implementation/migrations. Locate moved or archived files via documentation index. Read existing learner auth, queue, backup and build code before editing. The authentication brief itself was not reviewed by the product owner in full in this chat; its Settings entry point and final visuals are proposals, not blanket approval. Keep UI faithful and provide screenshots for review before release.

Audit on Dec 9 reported local HEAD `64270cd` and cached `origin/main` `0f12558`, 29 modified paths, two deleted and 26 untracked entries; refresh read-only status and compare current branch, remote and deployed artifacts. Do not reset, clean, overwrite, rebase, merge blindly or discard unrelated work. Preserve a safe working baseline; use a separate branch/worktree only if it can include the intended changes safely. Report conflicts and blockers. Identify the deployed revision if possible; do not claim certainty if no build provenance exists.

Owner verified successful cross-origin backup/restore on phone, including My Words, SRS schedules, lesson progress, palace images/pins, settings and existing card rendering. Preserve all six categories and the existing backup format. Preserve personal pronunciation rule editor and rule application from the deployed version; audit found it missing from the working tree. Use synthetic or owner-approved isolated fixture data for regression tests; do not copy private data into logs, repo or shared environments. Do not repeat migration on owner's accepted profile. Preserve local IDs, dates, lesson order, palace references, settings, queue and receipts. Do not change the scheduler as part of auth.

Deliver stage A report with diff inventory, provenance, exact files to touch, and regression baseline. If unresolved local changes make implementation unsafe, stop at that blocker rather than destroy work.

## 3. Identity, membership and isolation (stage B)

Audit reported shared Auth signup trigger `on_auth_user_created` / `handle_new_auth_user` provisions Mamie Lemonde `public.users` and `public.memberships`; live Mandarin membership and helper RPCs absent, three Dec 8 migrations unapplied. Verify current state and existing migration contents. Reuse and reconcile existing work rather than duplicate migrations or assume names/signatures. Inspect sibling dependencies and rollback order. Do not run migrations against live project. Use local Supabase or an explicitly authorized isolated environment with synthetic users. Do not create billable resources without approval. If isolated DB unavailable, prepare migrations and tests but mark execution blocked.

Design additive application membership and an invitation/entitlement gate independent of Auth identity. Reuse existing `man_members`, `get_man_intake_owner(uuid)`, `enroll_man_member(uuid)` proposals only after reviewing actual signatures, grants, ownership and behavior. Existing Mamie users and memberships must be preserved. Never infer authorization from user-editable metadata, email alone, or client-side flags. Bind verified identity to membership server-side; invitations must be scoped to Mandarin, expirable, revocable, single-use or safely idempotent, and redeemed by intended verified identity. Reject unintended users even if they can authenticate with shared Auth. Avoid leaking whether an email is invited. No implicit sibling provisioning for Mandarin-only identities; ensure legacy Mamie signups still work with an explicitly verified bridge/trigger sequence. If this cannot be demonstrated, do not enable signup or OAuth against production.

Central dictionary owner must remain canonical. Audit existing owner-scoped authenticated writes, central owner cascade, intake function, receipts and service-only RPCs. Propose least-privilege policies and membership checks for intake; keep approved shared read paths intact pending separate commercial entitlement policy. No new public write grants. Use RLS with ownership predicates and appropriate WITH CHECK; prefer invoker functions, restrict execution of privileged RPCs, fix search_path where appropriate. No client secret/service key or receipt signing key. Never delete/rebind existing auth identities or rotate receipt keys in this stage. Do not weaken sibling access controls to resolve failures.

Before implementing Supabase changes consult current official docs/changelog and existing project version/CLI help. Review exact proposed migrations and apply only to isolated test environment; validate migration order, grants/RLS and rollback rehearsal. Produce a production migration plan separately for approval.

## 4. Authentication UI and flows (stage C)

Use existing static learner architecture and auth abstractions (`mandarin/index.html`, `dictionary-auth.js`, `dictionary-settings.js`, `dictionary-submission.js`, build script and related files as verified). Do not introduce a new framework or SDK unless justified and approved. Read the authentication screen brief; update it to reflect the seven approved decisions and clearly distinguish any remaining visual or access-policy proposals. Follow AGENTS.md and canonical tokens, official `mandarin/design-references/mylexigo-logo.png` (verify path), existing typography, controls, spacing, navigation and responsive patterns. No redraw of logo. Document accessible button treatment; reported generic green/white 2.09:1 fails normal-text contrast. Use approved accessible tokens or propose a scoped variant for approval rather than globally recolor. Follow Google's current official sign-in branding requirements. Verify keyboard, focus, labels, screen reader status, error messages, mobile viewport and touch targets.

Keep existing Settings entry point unless brief or usability evidence requires a reviewed change. Do not replace the working home screen with a forced login wall without approval. Show distinct signed-out, authenticating, confirmed but not enrolled, invited, enrolled, revoked/unlicensed, error, recovery and signed-in states. Google preferred; email/password fallback, confirmation/resend, forgot/reset password. Clear actionable errors; no secret or token in URLs/logs after callback processing. Prevent repeated submissions and misleading success. Do not present purchase CTA as functioning until licensing is implemented.

Implement Google OAuth using supported Supabase flow, PKCE where appropriate, exact approved redirect allowlist and verified callback handling. Avoid open redirects and arbitrary origins; preserve intended app return path safely. Validate state/session and handle cancel, expired/invalid/replayed callbacks and cross-tab verifier limitations. Test email signup/confirmation and password reset with isolated email capture or authorized test addresses. Do not edit shared live Auth redirect settings, templates, providers or SMTP. List required dashboard changes and exact proposed redirect URLs (derive from actual app paths; custom origin `https://mylexigomandarin.mamielemonde.com`). Verify Google provider configuration rather than assuming enabled means ready.

Remember-device behavior: default clear UX, explicit opt-out, secure session refresh, no tokens in backups, no logging, avoid unnecessary persistence; document browser storage/XSS tradeoffs in current static architecture. Preserve learning data on sign-out; revoke/clear the relevant session appropriately. Local learning snapshot belongs to browser profile/origin, not account. For initial testing use distinct browser profiles/devices for owner and son. Do not imply account login partitions local data. On account switch warn that local data remains on this browser; do not automatically merge/claim/upload or erase it. Shared-device privacy and separate local profiles are not approved features; flag for future review. Ensure revoked/unlicensed accounts cannot use membership-protected server operations even with stale UI; do not falsely claim local offline data can be remotely revoked.

## 5. Synchronization and privacy guardrails (stage D)

Owner reports 14 pending items after restoration. Preserve exact existing queue and receipt metadata. Authentication, enrollment, reload, logout and account switching must NOT trigger historical submission, automatic claim, queue drain or receipt reassignment. Keep existing auto-submission/claim gates disabled for production until separately approved. If necessary ensure the isolated test feature flag defaults off and test with synthetic jobs. Design a read-only preview of pending status/ownership as appropriate to existing functionality; no private examples, hints, lessons, SRS or palace data sent to central dictionary. Maintain idempotency and signed receipt ownership; test lost acknowledgement/retry without duplicate staging in isolated environment only. Report how owner can later approve claiming the 14 items, but do not process them now.

## 6. Testing matrix and acceptance (stage E)

Run existing lint/unit/build checks and add focused tests using existing tooling. Verify clean production-style build with no loopback admin path or secret keys. Use test environment and synthetic identities for integration tests; report exact commands and actual results, distinguish automated/manual/not run. Browser checks on desktop and mobile viewport; provide screenshots with no personal data. Real phone and Google OAuth testing require owner interaction and approved environment; provide precise manual steps if unavailable.

| Test | Required result |
|---|---|
| Google preferred, email alternative | Both correct UI and callback paths; no branding drift |
| Uninvited verified identity | No Mandarin membership/entitlement/intake; no unintended sibling records |
| Invited owner/son fixtures | Independent enrollment, correct membership, no sibling provisioning |
| Mamie-only / Mandarin-only / dual / revoked / unconfirmed / signed-out fixtures | Intended app access and isolation; existing sibling login unaffected |
| Invitation replay/expiry/wrong identity | Denied safely or idempotent for valid repeat; no privilege escalation |
| Login/reload/remember opt-out/expiry/sign-out/account switch | Expected session behavior; no learning snapshot overwrite or queue claim |
| OAuth cancel/error/state/replay and email confirmation/recovery | Safe failure and recovery, no open redirect or token leakage |
| Six restoration categories plus personal pronunciation editor | Existing data, IDs, schedules, pins and behavior preserved |
| Backup export/import | Existing format usable, no session tokens; shared references resolve |
| Queue with synthetic 14 pending jobs | Count and receipts unchanged through auth lifecycle; no intake network call |
| Central owner and RLS negative tests | Unauthorized writes/reads and membership bypass blocked; approved shared content unchanged |
| Mobile/desktop/accessibility | Official logo, existing tokens, readable contrast, keyboard and error states; screenshots reviewed |
| Build and deployment provenance | Reproducible build, relevant tests pass, deployment plan/rollback documented |

If a test is blocked, state reason, residual risk, manual verification and required approval. Do not mark an unexecuted test passed. Do not expose secrets or private account identifiers in report.

## 7. Delivery and release gates

Implement in safe local stages A–E; keep changes narrowly scoped and reviewable. Stop at any unsafe dependency or conflict, but complete independent safe work where feasible. No live DB migrations, function deployment, shared Auth settings changes, production signups/invitations, public enrollment, remote pushes/deployments or queue processing without explicit separate authorization. Do not create real accounts on the owner's behalf. Do not overwrite approved design assets. No unrelated refactors. Prepare exact ordered release and rollback checklist: verified backup/baseline; additive membership schema; compatible Mamie bridge; trigger cutover; membership-aware intake and canonical owner restrictions; exact Auth/provider redirects; deploy verified learner build with enrollment/intake gates closed; owner-approved invitation test; separately approved queue claim. Adapt order to actual dependencies and document why. Rollback preserves identities, memberships, receipts, local data and shared content; disable new enrollment/intake first. Do not promise destructive rollback can restore deleted data.

Return report: files changed, decisions and assumptions, migrations prepared/tested, test matrix results, screenshots or paths, manual steps, security findings, unresolved issues, and precise next approval request. Update canonical authentication brief and appropriate docs index/status without duplicating design rules. Keep this spec active until acceptance; archive per existing conventions after approval.

**END OF SPECIFICATION**
