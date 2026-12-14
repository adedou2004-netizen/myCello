# Known issues and deferred work

KI-002 and KI-020 were updated December 11, 2026. Production statements are dated snapshots. See the [rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md) and [active specifications](active/README.md) for the latest recorded state.

## Maintenance

- Read this register at the start of each development session. Add newly discovered issues as they arise, even when they fall outside the current task.
- Assign each item the next unused `KI-NNN` ID. Keep that ID for the life of the issue. Record its priority, status, date identified, affected functionality, proposed resolution, acceptance criteria, and relevant references.
- Update open items in place as evidence changes. Keep partially resolved items open and record which checks or changes remain. Listing an issue does not authorize implementation.
- After verification, move the entry to **Resolved issues** with the same ID, original issue details, resolution date, implementation reference, and verification results. Retain the history.
- The date identified is the earliest date supported by the available record. Where an older source is undated, use the date the issue was added to this register.

## Open issues

### KI-001 — Authentication and paid licensing

**Priority** High, before commercial release · **Status** Deferred · **Identified** December 2, 2026

**Affected functionality** Published lessons, vocabulary cards, covers, audio, and other protected shared assets. Separate Mandarin membership and the single-account pilot are deployed; new shared signup and invitation redemption remain closed. The catalog still has anonymous read-only paths, and paid licensing is not implemented. [Production rollout](HOSTED_DICTIONARY_ROLLOUT_RECORD.md) · [Open pilot/retirement gates](active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md)

**Proposed resolution** Authenticate learners and validate one-time purchased licenses on the server. Review direct catalog, card, and Storage access together, then retire the temporary anonymous grants when licensed access is ready.

**Acceptance criteria** Signed-out, unlicensed, licensed, and revoked users receive the intended access. Direct requests and known image URLs cannot bypass entitlement checks. Privileged credentials remain server-side and personal learning data stays on the learner’s device. [Phase 2D access decision](SHARED_LESSONS.md#phase-2d-hosted-read-access)

### KI-002 — Shared lesson cover images

**Priority** Medium · **Status** Implemented and deployed. Visible-cover verification awaits the first approved lesson cover · **Identified** December 2, 2026

**Affected functionality** Hosted Included Lessons. The published catalog RPC still returns `cover_url: null`. The updated learner requests signed cover URLs separately.

**Resolution so far** Admin can add, replace, and remove covers. A definitive save rejection triggers cleanup of that save's new upload. An uncertain outcome retains the private file and reports its path for reconciliation. The hosted signer uses stored paths for currently published lessons and issues five-minute URLs. Personal covers stay in the learner's snapshot and backup. [Implementation and release checks](SHARED_LESSONS.md#lesson-covers)

**Production verification** Supabase `lesson-covers` v1 is active. GitHub Pages and Cloudflare Pages serve learner release `f634987`. Chromium loaded all 28 Included Lessons on each host and the signer returned an empty list, consistent with zero cover objects and zero published cover assignments. The bucket remained private and Storage policy definitions matched the pre-deployment snapshot. Verify that the first approved published cover displays in the hosted lesson list and detail. [Implementation progress](IMPLEMENTATION_PROGRESS.md#lesson-covers--december-11-2026)

### KI-003 — Legacy vocabulary identity reconciliation

**Priority** Medium · **Status** Partially resolved · **Identified** December 2, 2026

**Affected functionality** Legacy dictionary identities and learner progress. 息 (`s287`) and 游 (`s288`) have verified explicit Supabase UUID mappings in the deployed implementation, with current Supabase definitions preserved. 抢 (`s305`) and 段 (`s306`) had no exact shared entries at the last verification.

**Proposed resolution** Keep the two unmatched local records until the intended shared senses are available. Verify Hanzi, reading, sense, and stable UUID before assigning a link.

**Acceptance criteria** Both remaining matches are verified without conflating senses or changing existing SRS schedules, practice results, pronunciation hints, examples, or other local references. [Legacy compatibility audit](SHARED_LESSONS.md#legacy-compatibility) · [Phase 2E commit](https://github.com/adedou2004-netizen/myCello/commit/64270cdedc5dfd6b89d17cdb14a00fbe6d60b0ae)

### KI-004 — Legacy lesson identity reconciliation

**Priority** Medium · **Status** Partially resolved · **Identified** December 2, 2026

**Affected functionality** Legacy Included Lessons and their practice history. L29 now maps fully to shared Lesson 25, positions 1–10. L31 remains a five-of-seven match to shared Lesson 26, with 抢 and 段 unresolved. The five exact matches retain individual progress.

**Proposed resolution** Reassess L31 after KI-003 and confirm the intended shared lesson memberships before adding a full alias.

**Acceptance criteria** All seven positions are reconciled or any deliberate curriculum difference is documented and approved. Existing lesson history and per-word progress remain accessible. [Legacy compatibility audit](SHARED_LESSONS.md#legacy-compatibility)

### KI-005 — Legacy lesson references in Notes

**Priority** Low · **Status** Deferred · **Identified** December 2, 2026

**Affected functionality** Administration Notes. Legacy MyCello lesson labels remain mixed with supplementary character explanations. Actual memberships come from `man_included_lessons` and `man_included_lesson_words`.

**Proposed resolution** Verify each candidate reference against the current relationships and review a proposed cleanup before editing Notes.

**Acceptance criteria** Only confirmed redundant lesson references are removed. Genuine explanations remain intact, and membership and vocabulary records are unaffected. [Shared lesson rules](FUNCTIONAL_SPEC.md) · [Storage schema](design/storageSchema.md)

### KI-006 — IndexedDB architecture reconciliation

**Priority** Medium · **Status** Deferred · **Identified** November 25, 2026

**Affected functionality** Learner persistence and recovery. The current app uses an IndexedDB snapshot plus a localStorage compatibility copy. The archived Revision 4 proposal described separate stores, but no current migration is scoped.

**Proposed resolution** Keep the deployed persistence contract. Reassess only if a concrete data-loss, capacity, or recovery issue is demonstrated; do not restore the superseded multi-store architecture by default.

**Acceptance criteria** Any future approved change must preserve private lessons, vocabulary, review state, unfinished sessions, pronunciation overrides, Memory Palace pins, and existing backups, with repeatable recovery and no data loss. [Historical Revision 4 proposal](archive/Mandarin_myLexiGo_Revised_Schema.md#4-indexeddb-stores) · [Current architecture](ARCHITECTURE.md)

### KI-007 — Local AI vocabulary card generation

**Priority** Medium · **Status** Deferred · **Identified** December 2, 2026

**Affected functionality** Local card creation and research. The existing generator and exported prompts support manual workflows. The end-to-end Ollama and ComfyUI workflow awaits hardware verification.

**Proposed resolution** Validate the local tools on representative hardware and complete single and batch generation, preview, regeneration, and external prompt fallback.

**Acceptance criteria** Selected missing cards can be generated in batches and reviewed, rejected, or regenerated. Generated images remain private drafts until explicit approval. The external prompt path works independently of local hardware. [Card production specification](design/adminVocabCards.md#card-production-requirements) · [Image prompt](design/vocabulary_card_image_prompt.md)

### KI-008 — Learner-generated vocabulary card submission

**Priority** Medium · **Status** Requires verification · **Identified** November 29, 2026

**Affected functionality** Learner submission and administrator review. Local import and review are implemented in part. The complete learner-to-admin submission path has not been verified.

**Proposed resolution** Trace and verify learner upload, exact vocabulary association, queue visibility, and administrator decisions. Complete any missing steps under an approved scope.

**Acceptance criteria** A learner can submit a finished image as pending. An administrator can review the exact submitted image and approve, reject, or replace it. Pending and rejected images never become shared official cards. Approval does not generate a duplicate image. [November progress snapshot](archive/2026-11-26-PROGRESS.md#remaining) · [Card production specification](design/adminVocabCards.md)

### KI-009 — Hosted application deployment and mobile verification

**Priority** High · **Status** Partially verified on the owner's phone; broader physical-device acceptance pending · **Identified** December 2, 2026

**Affected functionality** Hosted Lessons, existing learner progress, private lessons, practice controls, cards, and audio. Later Cloudflare releases and phone-preview verification are recorded in the [rollout history](HOSTED_DICTIONARY_ROLLOUT_RECORD.md). Earlier Chromium checks at 360 px and 390 px loaded 28 lessons and 338 memberships without horizontal overflow, rendered the approved 读 card, and played its recording.

**Proposed resolution** Complete user acceptance on physical mobile devices using the deployed application and existing learning data.

**Acceptance criteria** On a supported iPhone and Android phone, confirm catalog sync, existing progress and private lessons after reload, practice controls, card images, audio, and backup compatibility. Record devices, browsers, test date, and any follow-up IDs. [Hosted app](https://adedou2004-netizen.github.io/myCello/mandarin/) · [Phase 2E deployment](https://github.com/adedou2004-netizen/myCello/actions/runs/46986058155)

### KI-010 — Unresolved vocabulary card image associations

**Priority** Medium · **Status** Requires verification · **Identified** November 27, 2026

**Affected functionality** Card inventory and legacy/current bucket associations. Earlier reconciliation left images on manual hold, including `week_qi.png`. The old counts need a fresh inventory after subsequent card relinking.

**Proposed resolution** Recheck the live inventory and review unresolved paths against exact word identities, readings, and senses.

**Acceptance criteria** Each remaining object is linked to a verified entry or documented with a hold reason. Existing approval, sharing, and source image bytes survive. [Implementation progress](IMPLEMENTATION_PROGRESS.md) · [Naming standard](vocabulary-card-naming.md) · [November inventory](archive/2026-11-26-RESEARCH.md)

### KI-011 — Administration backups and offline image access

**Priority** Medium · **Status** Deferred · **Identified** November 29, 2026

**Affected functionality** Connected previews, offline use, and recovery. Online private image previews have been verified. Administration backups omit original Supabase image bytes, and durable offline access to those images remains outstanding.

**Proposed resolution** Define an authorized media export, restore, or offline caching workflow with clear coverage in the backup UI.

**Acceptance criteria** A recovery drill verifies which images are recoverable and which require Supabase. Downloadable or cached media respects private access, and restore preserves associations and approval states. [Architecture](ARCHITECTURE.md) · [Decisions](DECISIONS.md#unresolved-work)

### KI-012 — Administration visual and export acceptance

**Priority** Medium · **Status** Pending verification · **Identified** December 2, 2026

**Affected functionality** Administration Dashboard and Vocabulary Card Studio. Mockup comparison, artwork and wordmark parity, and full real-browser export and recovery checks remain open.

**Proposed resolution** Compare the current desktop and narrow layouts with the approved references, then run the pending keyboard, raster export, and backup checks.

**Acceptance criteria** Verify layout, fonts, long content, keyboard navigation, artwork import, SVG preview, PNG export, and backup restoration in a real browser. Record visual deviations and obtain approval for any retained differences. [Design QA](../../design-qa.md) · [Validation plan](TEST_PLAN.md#manual-acceptance-checks-remaining)

### KI-013 — Portable Practice with AI prompts

**Priority** Low · **Status** Deferred · **Identified** November 27, 2026

**Affected functionality** Lessons, Review, and My Words. The portable tutoring prompt workflow is documented as a future feature.

**Proposed resolution** Add a local prompt preview and export for selected words and approved exercise styles.

**Acceptance criteria** Preview and copied text agree, preserve exact senses, and exclude private fields by default. Empty selection and unavailable clipboard have usable states. Export makes no AI network calls and does not alter SRS or lesson practice. [Future development](FUTURE_PROGRESS.md)

### KI-014 — Card version replacement, restoration, and batch review

**Priority** Medium · **Status** Deferred · **Identified** December 2, 2026

**Affected functionality** Administration card review. Individual approval is available. Existing approval protects a word’s current published card from accidental replacement.

**Proposed resolution** Design the explicit active-card replacement and restoration workflow, immutable version assets, and batch review gallery described in the card specification.

**Acceptance criteria** Only one active shared card resolves per vocabulary sense. A deliberate replacement keeps the previous version restorable. Batch approval applies only to explicitly selected drafts. Word identity, SRS, lessons, and Memory Palace links remain intact. [Card production specification](design/adminVocabCards.md#card-production-requirements)

### KI-015 — Cross-device learner synchronization

**Priority** Low · **Status** Deferred · **Identified** December 2, 2026

**Affected functionality** Progress across devices and browser origins. Learner data is stored locally. Backup export and restore provide manual transfer.

**Proposed resolution** Review whether optional synchronization is needed and define its consent, privacy, and conflict rules before implementation.

**Acceptance criteria** Any approved design preserves private data and existing IDs, handles concurrent edits without data loss, and keeps local-only use and manual backup working. [Decisions](DECISIONS.md#unresolved-work) · [Architecture](ARCHITECTURE.md)

### KI-016 — Review scheduler and Quiz decisions

**Priority** Medium · **Status** Requires verification · **Identified** November 25, 2026

**Affected functionality** Review, Quiz, and Word Stats. Hear/Draw/Speak outcomes and local activity recovery are implemented, but Review still uses the existing local scheduler rather than a full FSRS adapter. Any scheduler migration, durable review-event contract, and Undo behavior need separate product decisions and must preserve current history.

**Proposed resolution** Confirm whether scheduler migration and Undo/history changes are still desired. Do not reopen completed Quiz/Stats work to satisfy the historical proposal.

**Acceptance criteria** Any approved scheduler change distinguishes recognition, speaking, writing, practice, and SRS, and preserves verified scheduling and recovery history. [Historical Revision 4 decisions and roadmap](archive/Mandarin_myLexiGo_Revised_Schema.md) · [Quiz implementation record](QUIZ_STATS_AND_DICTIONARY_RESULTS.md)

### KI-017 — Capture and OCR on physical devices

**Priority** Medium · **Status** Pending verification · **Identified** December 2, 2026

**Affected functionality** Mobile capture, cropping, offline OCR, and draft recovery. Existing automated checks do not cover the full real-device camera path.

**Proposed resolution** Run the capture release checklist on Android Chrome and iPhone Safari with representative photos and difficult lighting. Revisit the deferred cloud-engine comparison only if the current pipeline fails the real-photo benchmark.

**Acceptance criteria** Verify camera permissions, touch crop handles, orientation, text correction, draft recovery, and backup restoration, with results recorded per device. [Capture release checks](design/capture.md#remaining-real-device-release-checks) ·

### KI-020 — Personal vocabulary did not reach the central dictionary

**Priority** High · **Status** Read-only restoration implemented. Owner-device verification and two-word pilot approval pending · **Identified** December 3, 2026

**Affected functionality** Add Word, Capture, and recovery of existing personal vocabulary. The original two save paths committed only to device storage and personal Dictionary review.

**Resolution so far** Both paths use a persistent queue and Settings previews reconciliation. The December 10 phone checkpoint reported 15 jobs (six lookups and nine submissions). The December 11 read-only production preflight found one central 读 candidate, one pending 花店 staging row, 338 canonical entries, and 10 pending rows in total. The current owner-device queue and its receipt are still unverified. [Pilot preparation record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md#december-11-2026--bounded-pilot-preparation)

The bounded test starts by checking the existing 读 link and 花店 receipt in the original phone browser profile while processing is paused. Keep the existing 花店 row pending and reconcile its receipt before considering a separate single-item recovery step. [Active rollout specification](active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md)

**Owner phone observation** Sign-in and Manage dictionary submissions reported they were unavailable on that version. The phone showed six awaiting linking, nine pending verification, and zero approved. Refresh gave no visible result. The dedicated Cloudflare build now has a persistent existing-account profile and an independent receipt refresh path. The Edge deployment keeps enrollment and queue writes closed. Device counts and individual receipt matches remain to be verified on the restored build. [Read-only recovery record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md#december-11-2026--read-only-management-restoration)

**Acceptance criteria** Verify the owner-device path against the [hosted sync check](TEST_PLAN.md#hosted-vocabulary-sync-acceptance-check). Confirm the Mandarin Vocabulary Cleanup task can read pending submissions, verify the intended recovery list, and obtain approval before enabling historical submission. [Recovery and verification](ARCHITECTURE.md#recovery-and-verification)

### KI-021 — Legacy Mandarin database privileges

**Priority** High · **Status** Nine `TRUNCATE` grants resolved in production. Other legacy grants remain under review · **Identified** December 10, 2026

**Affected functionality** Legacy dictionary, study records, public examples and Memory Palace card metadata. Browser roles retain table-wide privileges beyond the row policies. SQL privileges were verified from the live catalog. HTTP reachability of table-wide operations was outside the audit.

**Proposed resolution** Review legacy readers and prepare a reversible, scoped ACL migration for owner approval. [Audit S1](schema-audit.md#security-and-operational-findings)

**Acceptance criteria** The unnecessary grants are absent, row-level access and supported clients pass regression checks, and any grant rollback is documented.

### KI-022 — Central dictionary owner and hosted enrollment boundary

**Priority** High · **Status** Production membership cutover deployed; expansion remains gated · **Identified** December 10, 2026

**Affected functionality** Dictionary intake and shared project registration. Separate Mandarin membership and canonical owner guards are deployed. New shared signup and invitation redemption remain closed; broader enrollment and paid entitlements are out of scope.

**Proposed resolution** Preserve the tested single-account boundary and finish the bounded device pilot. Any expansion requires a separate coordinated authorization. [Audit S2–S3](schema-audit.md#security-and-operational-findings) · [Production rollout](HOSTED_DICTIONARY_ROLLOUT_RECORD.md) · [Active pilot specification](active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md)

**Acceptance criteria** Existing identities retain access under the approved enrollment model, foreign ownership cannot invalidate intake, and rollback restores the prior shared contract.

### KI-023 — Hosted shared Memory Palace template listing

**Priority** Medium · **Status** Confirmed, intended asset path pending · **Identified** December 10, 2026

**Affected functionality** Shared room selection. The live private `memory_palaces` bucket contains one root object and zero matching `templates/` images. The hosted learner uses that prefix.

**Proposed resolution** Verify the intended room image and its publication scope before proposing a path or policy change. [Storage inventory](schema.md#storage-configuration)

**Acceptance criteria** Approved templates appear in the hosted viewer, and private uploads and learner pins are preserved.

## Resolved issues

### KI-024 — Password recovery fails after following the reset link

**Priority** P0, commercialization blocker · **Status** Resolved · **Identified and resolved** December 12, 2026

The old client required the requesting tab’s PKCE verifier and replaced callback failures with a generic sign-in error. Release `b8a7e22` shares the expiring recovery verifier across tabs in the same browser profile and keeps the recovery session separate. The owner confirmed password recovery and new password creation on production Android. The owner also confirmed Google sign-in, active Mandarin membership, and preservation of vocabulary, lessons, and SRS progress. [Specification](archive/AUTHENTICATION_RECOVERY_FIX.md) · [Android acceptance](AUTHENTICATION_RECOVERY_RESULTS.md#owner-production-verification)

### KI-025 — Membership check disguises pilot access denial

**Priority** High · **Status** Resolved in learner build `auth-recovery.2` · **Identified and resolved** December 12, 2026

Three Android account checks returned HTTP 403 from `vocabulary-intake` v9. The signed-in identity differed from the active Mandarin member, and the client showed the rejection as a service error. The corrected message identifies pilot access denial separately from `not-enrolled` and technical failures. The owner confirmed the approved Google account shows active membership in production. The negative response was verified by regression test against the existing handler. Membership, pilot authorization, and dictionary processing permissions remain unchanged. [Investigation and test results](AUTHENTICATION_RECOVERY_RESULTS.md#android-membership-follow-up)

### KI-018 — Lesson practice Again did not advance

**Priority** High · **Status** Resolved · **Identified** December 2, 2026 · **Resolved** December 2, 2026

**Affected functionality** Hanzi and Pinyin lesson practice. The old handler saved a failed grade and left the same word on screen.

**Resolution and acceptance** Again records a failure, advances with reveals reset, and defers the missed word without duplicate queue entries or a successful pass. All 71 tests and hosted DOM smoke tests in both practice modes passed. [Implementation commit](https://github.com/adedou2004-netizen/myCello/commit/768028ea8e48b6e3a5fc4d71a29afd03990d63e8) · [Deployment verification](https://github.com/adedou2004-netizen/myCello/actions/runs/46913998451)

### KI-019 — Shared lesson lookups failed on older admin servers

**Priority** High · **Status** Resolved · **Identified** December 2, 2026 · **Resolved** December 2, 2026

**Affected functionality** Local Administration Word Details and dictionary refresh. An older process returned HTTP 404 for new routes. The old local snapshot held 325 entries.

**Resolution and acceptance** The connected server was restarted with current routes and an explicit dictionary refresh added 13 shared entries. Read-only checks verified 338 words, 28 lessons, and 云 in Lesson 25 at position 18. Existing Notes, cards, and pronunciation profiles survived the refresh. [Implementation commit](https://github.com/adedou2004-netizen/myCello/commit/64270cdedc5dfd6b89d17cdb14a00fbe6d60b0ae) · [Local admin setup](ARCHITECTURE.md#run)
