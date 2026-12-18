# Implementation progress

This is a dated implementation history. Its “prepared locally,” “pending,” and “active” statements describe the state at the time of each entry and are superseded where later evidence exists. Current production and pilot history is in [HOSTED_DICTIONARY_ROLLOUT_RECORD.md](HOSTED_DICTIONARY_ROLLOUT_RECORD.md); open implementation gates are in [active/](active/README.md).

## Vocabulary card prompts

### December 18, 2026 · Owner approved

[Release a1c3922](https://github.com/adedou2004-netizen/myCello/commit/a1c392257356cbb15b4adc01e5d7c61dc939e810) uses one [design template](design/vocabulary_card_image_prompt.md) for learner and admin image requests. Single characters use whole-form or verified component guidance. Compound words use constituent blocks. Each request limits printed text to the selected reading, translations and permitted educational lines. Missing details are left for the external tool to verify. Private hints, personal examples and notes are excluded.

All 9 targeted checks and all 180 isolated release tests passed. The build included the versioned generator and Markdown template. [GitHub Pages deployment](https://github.com/adedou2004-netizen/myCello/actions/runs/50322818505) succeeded. The learner HTML, generator and template matched the tested candidate on [GitHub Pages](https://adedou2004-netizen.github.io/myCello/mandarin/) and the [custom domain](https://mylexigomandarin.mamielemonde.com/). Local dialog checks with each served template reproduced the print lists for 生, 同学 and 今天.

[Archived specification](archive/myCello_Vocabulary_Card_Prompt_Redesign.md). No card assets, approval records or learner data changed. External image quality remains for the owner to assess.

## V1 learner Stage 4

### Scoped GitHub Pages update · December 18, 2026

The Help guide protects unsubmitted lesson text, titles and manual fields during shortcut navigation. Lesson details and practice now open the Lessons topic. Restore keeps a recovery copy only when a localStorage snapshot exists. Exported Capture draft fields are not reapplied by restore. Backup format and restore behavior are unchanged.

The release includes Capture attribution and the [resource inventory](THIRD_PARTY_LICENSES.md). Physical Android acceptance is deferred by owner decision. Commercial review remains open.

## V1 learner Stage 3

### Statistics release candidate · December 17, 2026

The Stage 3 release isolates Quiz → Stats on top of `86d0666`. Vocabulary overview stays visible. Six independently expandable summaries remember their state in `myCelloStatsPanelsV1`, outside the learning backup. Existing activity supplies practice and review charts. Optional version 1 `vocabularyHistory` stores saved and learned counts on explicit saves, without backfill. Backups without this field remain valid. Listening recognition still requires a correct unaided single-Hanzi Hear choice. Written recognition remains deferred.

The isolated candidate passed all 165 release tests and the packaged Quiz browser check at 320, 390 and 1280 px. The larger development checkout includes separate unreleased work. Generate a fictional offline preview with `node mandarin/tests/stats-demo.cjs`. No vocabulary card, authentication, transmission or scheduling changes are included. Physical phone acceptance remains open.

## Capture on GitHub Pages · December 14, 2026

The owner confirmed that the Phase 1 build (`f3ffb7d`) saved a captured word to My Words and its intended lesson, with both records still present after reopening. Later that day, `f7f7aab` published the three-step Capture flow and reset each new capture to Paragraph / multiple lines. [Capture UX release](https://github.com/adedou2004-netizen/myCello/actions/runs/49302726059)

Release `6f65bdb` separated the original crop shown in Review from the oversized-print image sent to OCR. It also introduced width-fit preview zoom and four 9 px corner markers with 48 px touch targets. The exact committed HTML, JavaScript and CSS were verified on GitHub Pages after deployment. The release build passed 155 tests. Emulated touch and desktop checks covered the corners, scrolling, zoom and rotation, and the pinned Tesseract worker recognized the same synthetic 医院 photo in both builds with identical OCR input bytes. Physical Android acceptance of the revised controls remains open. [Preview fix release](https://github.com/adedou2004-netizen/myCello/actions/runs/49341678920)

The reported Android OCR recognition failure was investigated separately. Identical synthetic inputs produced identical results before and after the refactor. The original failing photo was unavailable, so a recognition regression on the device remains unconfirmed.

## Lesson covers · December 11, 2026

Personal covers can be added, replaced, and removed in the lesson editor. They persist in the browser snapshot and JSON backup. Admin uses the existing atomic lesson save for Included Lesson cover references and clears a new upload after a confirmed rejection. Hosted learners request short-lived URLs for published covers from `lesson-covers`. The local suite passed 140 tests, and Chromium exercised the cover flow with fixtures at 360, 390, 768, and 1280 pixels. [Shared lessons](SHARED_LESSONS.md#lesson-covers)

Supabase `lesson-covers` v1 is active with gateway JWT verification enabled. Both deployed function files match learner release `f634987`. GitHub Pages and Cloudflare Pages served the matching learner builds with hosted dictionary processing disabled. Chromium loaded 28 Included Lessons on each host. The signer returned HTTP 200 with an empty list from the three allowed origins and rejected a caller-selected object path. Read-only checks found a private bucket, unchanged Storage policy definitions, zero cover objects, and zero published cover assignments. A visible-cover check remains pending the first approved lesson cover. [GitHub Pages deployment](https://github.com/adedou2004-netizen/myCello/actions/runs/48829219188) · [Cloudflare Pages learner](https://mylexigomandarin.mamielemonde.com/) · [KI-002](KNOWN_ISSUES.md#ki-002--shared-lesson-cover-images)

## Batch add words to a personal lesson · December 11, 2026

The card and detail menus for a personal lesson open the same form used for New Lesson. Paste a List, Find a Word, and Add One stage entries for review. Save Changes uses one local snapshot write for vocabulary, lesson membership and dictionary queue jobs. Existing word order, review schedules and practice history remain intact. [Completed specification](archive/ADD_WORDS_TO_LESSON.md)

All 135 Node tests passed. The tests cover both entry points, read-only Included Lessons, distinct senses and duplicates, pending edits, failed-save retry, draft persistence, and the 4-of-13 and 5-of-13 SRS counts. Headless Chrome verified the generated Pages build at 320, 390 and 1280 CSS pixels. The new lesson editor is awaiting publication.

## Authentication and vocabulary sync audit · December 8, 2026

The reported mobile Settings prompt shows that the hosted worker was gated on sign-in. The 14 waiting jobs can include lookup-only work and have no per-job attempt information in Settings. The latest sampled 24-hour Supabase logs returned no intake events. Earlier attempts, job eligibility, and the specific assets loaded on the owner phone were unverified. [Runtime behavior](ARCHITECTURE.md#hosted-sign-in-and-queue-recovery) · [Open verification](KNOWN_ISSUES.md#ki-020--personal-vocabulary-did-not-reach-the-central-dictionary)

Local `main` was at `64270cdedc5dfd6b89d17cdb14a00fbe6d60b0ae` with pre-existing uncommitted changes. GitHub Pages deployed remote `main` at `865fe9f63c809d854eb3934be5a485595a70a012` on December 7. The remote auth, Settings, and queue modules matched the local versions inspected. The active `vocabulary-intake` v1 sources matched the inspected checkout, with gateway JWT verification enabled. Migration `20261203184414` was recorded in production. [Pages deployment](https://github.com/adedou2004-netizen/myCello/actions/runs/47843678411) · [Live schema findings](DATABASE_SCHEMA.md#shared-auth-identity-and-app-access)

All 94 local Node tests passed using mocks or isolated fixtures. Live signup, sign-in, and submission were skipped to preserve the owner queue and database. The OCR benchmark was skipped because it writes an output file. The [audit brief](archive/AUTHENTICATION_SYNC_AUDIT.md) is archived.

## Authentication Stage 1 · local verification

Settings now reports lookup and submission states, safe retry and hold reasons, and the loaded synchronization build identifiers. An eligible retry revalidates the current word. A failed local write leaves the job queued. Sign-out and refresh rejection update the account controls. A hosted account must match the device snapshot's synchronization owner for sends. Claiming remains disabled in the hosted application and was exercised through explicit opt-in in isolated fixtures.

The baseline passed 94 tests. The full suite passed 101 after seven Stage 1 tests were added. Fixtures exercised signed-out saves, a known match, one deduplicated pending record after a lost acknowledgement, account changes and an in-flight refresh, same-tab session restoration, retry filtering, storage failures, and private-field exclusion. The mock staging layer modeled database uniqueness. Live phone verification and verification of a live pending submission remain open at the time of this entry. This change did not deploy or modify production data, Auth settings, or database permissions. [Archived Stage 1 design](archive/AUTHENTICATION_STAGE_1.md) · [Separate pending verification](active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md)

## Application membership isolation · prepared locally

The owner approved shared identity with separate application memberships. The local implementation adds the `man_members` schema and Edge authorization, a separate trigger and grants cutover, and an apply-ready patch for the Mamie Lemonde bridge. The full myCello suite passed 103 tests. The Mamie patch applied to the pinned source in isolation and passed four route tests. A disposable PostgreSQL 17 database passed the compatibility fixture, including parent and child ID preservation, independent and dual membership, revocation, collision handling, dictionary write restrictions, idempotent staging, and administrator approval. The production cutover was subsequently applied; see the [rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md). [Archived cutover plan](archive/AUTHENTICATION_STAGE_1.md#prepared-membership-isolation-and-cutover)

## Explicit enrollment and account recovery · prepared locally

The follow-up adds explicit Mamie and myCello enrollment, PKCE confirmation and password recovery for myCello, and opt-in remembered sign-in on its dedicated origin. All 108 myCello tests passed, including the dedicated-origin Settings flow with a saved queue. The two Mamie patches applied in order to the pinned source and passed six route tests. A fresh PostgreSQL 17 fixture passed the compatibility checks, including service-only enrollment, app isolation, no reactivation of revoked myCello members, and refusal of both enrollment paths when the old trigger was restored in a rollback rehearsal. These checks used mock Auth/HTTP and local database fixtures. Later production state is recorded in the [rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md). [Archived deployment sequence](archive/AUTHENTICATION_STAGE_1.md#explicit-enrollment-and-account-recovery-rollout)

## Vocabulary verification and administrator approval

The admin sidebar now opens a private submission dashboard with live counters, search, editable vocabulary, programmatic checks, research export and import, and explicit approve, correct, merge, reject, and bulk approval actions. Approval publishes or links `man_entries` through a transaction and refreshes the existing admin snapshot. Learner status synchronization uses signed receipts, preserves local IDs and history, and suspends rejected vocabulary from active practice. [Operations and rollout](ARCHITECTURE.md#administrator-vocabulary-verification) · [Archived specification](archive/VOCABULARY_VERIFICATION.md)

- Administration routes and interface live in `admin/server.cjs`, `admin/vocabulary-verification.cjs`, `admin/vocabulary-verification.js`, `admin/app.js`, `admin/index.html` and `admin/style.css`. Learner intake, receipt synchronization and local practice use `admin/learner-dictionary.cjs`, `index.html`, `dictionary-submission.js`, `dictionary-settings.js`, `capture.js` and `capture-core.js`.
- The additive migration introduces the private RLS-enabled queue and two service-only functions. Existing dictionary, card and lesson policies remain in place. The local administration server maps the operator to the configured Supabase Auth UUID and keeps credentials server-side. [Database details](DATABASE_SCHEMA.md#learner-dictionary-intake-and-pronunciation)
- `npm test` passed all 91 tests. Isolated PostgreSQL 17 checks covered private grants, wrong reviewer, retryable and concurrent approvals, atomic rollback, review history, merge enrichment, and rejection. The latest merge check filled a blank English meaning while preserving an existing meaning and both canonical IDs. The production project was used only for schema and catalog reads.
- For connected QA, install the migration in an authorized test project containing the existing admin Storage fixtures. Run `npm run admin` with `MYCELLO_SUPABASE_URL` set to that project's origin, its server credential, and `MYCELLO_VOCABULARY_ADMIN_ID` set to its dictionary owner. Open the printed loopback address and select **Vocabulary Verification**. Use test vocabulary to exercise the queue, approval, learner notices, and backing dictionary refresh.
- The schema migration was applied to production on December 3, 2026 as `20261203184414_vocabulary_verification`. A verified local six-table logical export captured the pre-migration data because no managed snapshot or point-in-time recovery was listed. All 12 post-migration row fingerprints and the published curriculum response matched the baseline. The new queue was empty, service-role reads succeeded, and anonymous access was denied.
- Production learner intake is live through the `vocabulary-intake` Edge Function. A disposable confirmed account used the hosted Add Word flow to submit 纸伞, which the administrator queue returned as pending. The test account was removed and the central dictionary still held 338 entries. The project test suite passed all 94 tests. Historical submission remains disabled pending confirmation that Mandarin Vocabulary Cleanup can read the private queue and explicit approval of recovery submissions. Hosted receipts require the submitting account.

## Approved naming reconciliation · Applied and verified

The local admin generates PNG names with an English identifier, numbered pinyin, syllable hyphens, neutral tone 5, and version suffixes. The filename formatter leaves stored vocabulary pinyin alone. Imported raster cards are converted to PNG. The vocabulary row and preview show approval separately from checked image availability.

The reconciliation command covers the 13 confirmed filename corrections from the audit. It checks all original objects and destination collisions before writing, creates canonical PNGs without upsert, checks the downloaded destination bytes, and updates only exact card references. It preserves source objects, approval, and sharing. The two confirmed distinct associations are 前 and 二. Exact copies of approved legacy artwork are held from automatic local association, and unresolved entries remain on hold. The local snapshot saves through the existing ETag-protected admin endpoint. The command checks PNG previews through that same server.

The live apply created all 13 approved canonical PNGs and left all 13 originals in Storage. It converted `meet_jian4.webp` to PNG and verified the downloaded destination bytes for every correction. The local snapshot now points to the canonical paths. The originals remain on hold in local reconciliation to prevent a second association.

| Cloud record change | Result |
| --- | --- |
| Green and sunrise | Updated to `green_lv4.png` and `sunrise_ri4-chu1.png` |
| Apple and watermelon | Restored image access at the paths already stored in their Draft rows |
| 前 and 二 | Added private Draft links to `front_qian2.png` and `two_er4.png` |

The live check confirmed the same approval and sharing values on all pre-existing cloud card records, unchanged dictionary pinyin, and 35 legacy image objects still present. The running admin served and decoded all 33 approved previews and all nine corrected previews with local card records. There were no failures. The 13 other unresolved image associations remain for manual review, including `week_qi.png`. No duplicate artwork was deleted.

List the fixed plan with `node mandarin/admin/reconcile-card-names.cjs`. The explicit `--apply` flag uses the same local credential configuration as the running admin. The command checks one current and one legacy preview before its first write. Its WebP conversion uses the existing generator's Python environment with Pillow. Set `MYCELLO_CARD_PYTHON` if the Pillow-enabled interpreter is installed elsewhere.

The automated suite passed 48 tests, including configured startup, a simulated full reconciliation, and a repeat run with zero additional writes.

## Stage 2 · Existing vocabulary cards

**November 27, 2026.** The local administration is running at `http://127.0.0.1:8765/`. Authenticated image retrieval through the admin was verified for both private buckets.

### Verified

- The local server returned 325 vocabulary records from the installed snapshot. An independent read-only Supabase query returned 325 live `man_entries` rows. The admin still reads vocabulary from its local snapshot.
- Both Storage buckets are private. Live inventory contains 60 images in `man_vocabularyCard` and 35 in `mandarin-assets`. The current bucket has no approved card records. The signed-in Supabase dashboard rendered `man_vocabularyCard/drink_he1.png`.
- The existing read policy allowed a limited runtime check of `mandarin-assets/drink_he.png`. The card route returned a real PNG. In desktop Chrome, choosing **Cards Approved** and selecting **喝** displayed the approved Supabase image beside the vocabulary table.
- At the tested desktop window size, the sidebar, vocabulary table, pagination, details and card preview fit together without page scrolling. **Create / Edit Card** opened the Studio with the selected entry. The admin still uses a text wordmark and exposes the existing Create Lesson action. The two referenced admin mockups are absent, so exact visual comparison remains pending.
- All 46 Node tests passed.

### Credential and remaining live check

Configure the project Secret key once in `mandarin/admin/.data/.env.local` using the [local setup instructions](ARCHITECTURE.md#run). The credential file is ignored by Git and blocked from browser access. The server verifies each private bucket before opening its localhost listener. Live credentialed startup and both private image routes were verified.

At `http://127.0.0.1:8765/`, select **喝** and verify the approved legacy image and the current-bucket draft from its attached cards. Verify previews before using **Synchronize with Supabase**, which also applies local matches.

### Associations reviewed during reconciliation

Sync created four local Draft links before the live apply. The apply preserved their statuses, corrected the paths for 的 and 二, and added only 二 to the cloud as a new Draft among these four. 的、在 and 妹 already have approved legacy copies, so the current-bucket copies are on hold from automatic association.

| Image | Entry | Meaning |
| --- | --- | --- |
| `possessive-particle_de.png` | 的 · de | possessive particle |
| `to-be-at_zai4.png` | 在 · zài | to be at |
| `two+er4.png` | 二 · èr | two |
| `younger-sister_mei4.png` | 妹 · mèi | younger sister |

Stage 3, cloud publishing, schema migrations, and Git commit preparation remain pending. No cloud records, policies, or assets changed during verification.
