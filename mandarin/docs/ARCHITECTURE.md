# Architecture and operations

## Run

Install the private snapshot at `mandarin/admin/.data/dictionary.json`. With Node.js 22, create `mandarin/admin/.data/.env.local` in a local editor and enter one line in this format:

```dotenv
MYCELLO_SUPABASE_KEY=
MYCELLO_SUPABASE_PUBLISHABLE_KEY=
MYCELLO_VOCABULARY_ADMIN_ID=
```

Set the Supabase project **Secret key**, its **Publishable key**, and the existing confirmed Auth UUID of the canonical dictionary owner. The publishable key and UUID are not service credentials; keep the Secret key private. The `.data` directory is ignored by Git and excluded from the server's browser-facing routes and JSON backups. Use a local editor with AI completion disabled while editing this file. The Secret key stays in the Node process and is sent only in authenticated requests to the project's Supabase endpoint.

From the repository root, start the server:

```sh
npm run admin
```

The server verifies an authenticated image read from each private bucket before it begins listening. Open `http://127.0.0.1:8765/` when the terminal reports **Supabase Storage verified**. Node binds only to loopback.

Run `npm run admin -- --offline` to work with the installed dictionary and local card files without a Supabase connection. Use connected mode for remote image previews, synchronization, and publishing.

Restart a running admin server after backend updates. An older server can load the current frontend from disk while still returning HTTP 404 for newly added API routes.

Use **Refresh shared dictionary** in the Vocabulary Browser to import the current Supabase entries by UUID. The first refresh keeps differing local values. Later refreshes update fields that still match the previous shared version and keep local edits. Drafts, pronunciation settings and local-only words remain in the snapshot. Each refresh saves a pre-refresh copy in the private `.data` directory and checks for concurrent saves.

See [Phase 2C shared lessons](SHARED_LESSONS.md) for the learner preview, catalog caching, legacy ID audit, and proposed hosted read contract.

Local administration runs without a build system, web framework, learner sign-in, dictionary API, or paid model. `MYCELLO_ADMIN_PORT` optionally changes the port. Keep a stable port/origin: browser learning data is scoped to the origin.

| Data | Storage |
| --- | --- |
| Editable local dictionary, research, components, card metadata, admin lessons | `.data/dictionary.json` |
| Original recoverable administration state | `.data/original-backup.json` |
| Imported raster art and generated local SVG | Embedded in local administration JSON and its export |
| Original cloud vocabulary images | Private `man_vocabularyCard`; legacy art in private `mandarin-assets` |
| Other existing cloud assets | `man_audio`, `man_lesson_covers`, `memory_palaces`; unchanged |
| Local app dictionary, progress, SRS, lesson passes and palace choices | IndexedDB `myCello-learning`, store `snapshots`, key `current`; compatible full JSON in localStorage `mandarinAppV2` |
| Unfinished capture/photo/crop | Existing capture IndexedDB store |

## Learning persistence

Existing synchronous JSON commits remain intact so capture stays atomic and compatible. Each successful save queues a full IndexedDB checkpoint including SRS and lesson passes. The IndexedDB queue snapshots data at enqueue time and serializes writes. Startup recovers IndexedDB if compatibility JSON is absent. When compatibility JSON exists it takes precedence, avoiding replacement with a stale asynchronous checkpoint. A write failure displays a warning; export a backup. Abrupt termination before the queued transaction finishes can leave IndexedDB behind the compatible JSON.

This is dual persistence, not a completed IndexedDB-only cutover. The learning app still loads its legacy shared card viewer from Supabase; OCR/drawing libraries and models can require first-load downloads. Administration dictionary and card rendering are local. The main learner uses device speech synthesis; the standalone pronunciation page still calls the deployed legacy dictionary-audio Edge Function, which reads `mandarin_entries`. Do not retire that table until the resolver is migrated and verified. Installed browser voices determine pronunciation availability.

## Transfer and privacy

Export an administration JSON to transfer or restore the studio, or a learning bundle to merge words and lessons through the learner’s Settings → Backup & recovery. GitHub Pages and localhost maintain separate browser data. Use the personal backup in Settings to transfer progress, or use the read-only backup scan in the connected learner Settings to reconcile without restoring it.

### Dictionary synchronization

Lesson **+ Add Word** searches saved vocabulary and can search CC-CEDICT. **Add words in Capture** opens Capture for the selected lesson. Both Capture entry points and the lesson dialog use `CaptureCore.saveVocabulary()` and `captureCommitVocabulary()`. The local save commits vocabulary, lesson links, and any queue record together. Draft status limits lesson practice and has no effect on intake eligibility. The local Dictionary review flag is independent of synchronization. [Lesson save](../index.html#L915) · [Capture save](../capture.js#L376)

The queue lives in `mandarinAppV2`, its IndexedDB checkpoint, and personal backups. Each job records its local ID, vocabulary signature, mode, attempts, and next retry time. New and newly imported eligible words use `new`. Most updates to existing words use `lookup`, which sends a `scan` and can attach an existing central ID. A missing lookup ends without staging a submission. The server matches forms, tone-aware pinyin, and English sense. It stages eligible missing or ambiguous `new` candidates and returns a receipt. Normal saves work without a backup export. [Queue worker](../dictionary-submission.js#L34) · [Intake matching](../supabase/functions/_shared/learner-dictionary.mjs#L147)

The browser sends Hanzi, traditional Hanzi, pinyin, English gloss, entry type, and optionally a central ID for matching. Only the lexical fields are stored with a submission. Captured sentences, source text, examples, lesson details, personal hints, progress, and palace pins stay local and may be carried in personal backups. The English gloss is free text and travels with the vocabulary. Linking and receipts add metadata to the existing local record. Lesson memberships, progress, examples, and pins retain their local IDs. [Database intake contract](DATABASE_SCHEMA.md#learner-dictionary-intake-and-pronunciation)

### Hosted sign-in and queue recovery

On the dedicated Cloudflare Pages origin, **Settings → Dictionary Synchronization** supports the approved existing-account sign-in flow. The browser authentication session is separate from the local learning snapshot; signing in never re-keys or uploads personal study data. New shared Auth signup and invitation redemption remain closed. Hosted receipts are account-bound. [Auth client](../dictionary-auth.js) · [Settings](../dictionary-settings.js)

Hosted requests go to the `vocabulary-intake` Edge Function. The gateway verifies JWTs; the handler checks the dedicated origin, validates the token with Supabase Auth, requires a confirmed non-anonymous identity, and checks active Mandarin membership. Elevated credentials stay server-side. Historical submission remains separately gated. The connected loopback app uses `POST /api/learner-dictionary-sync` with the local admin server's authorization and separate browser storage. [Edge handler](../supabase/functions/vocabulary-intake/handler.mjs#L26) · [Shared identity and access](DATABASE_SCHEMA.md#shared-auth-identity-and-app-access)

The local queue interface separates lookups and submissions, shows safe hold/retry reasons and build identifiers, rechecks eligibility before retries, and preserves queued work after local-save failures. Sign-in alone does not claim an unlinked snapshot. A one-account production pilot is enabled for explicit job selection; the latest rollout record reports no phone jobs processed. The precise remaining steps are in the [active rollout specification](active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md); the production history is in the [rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md).

### Approved application membership architecture

myCello and Mamie Lemonde use one Supabase project and share `auth.users` for identity. Each application authorizes access independently. myCello uses `public.man_members` keyed by Auth UUID. Mamie Lemonde uses its existing `public.users` profile and `public.memberships` and keeps its parent and child IDs and application sessions. The learner's local snapshot claim controls consent to send from that device. Hosted intake separately requires an active myCello membership for lookup, submission, and receipt status. The server checks membership after verifying the Auth token and scopes vocabulary to the configured dictionary owner.

The December 10 production cutover detached the legacy automatic Auth projection and deployed separate app membership checks. The Mamie session bridge preserves existing linked parent profiles and memberships and keeps legacy password sign-in available; explicit Mamie enrollment provisions only Mamie access. One Mandarin membership is active for the recorded pilot, while new shared signup and invitation redemption remain closed. The learner's explicit local job selection controls queue consent. The authentication design does not create cross-device local learning profiles, and commercial licensing remains deferred. [Database contract](DATABASE_SCHEMA.md#approved-application-membership-isolation) · [Rollout history](HOSTED_DICTIONARY_ROLLOUT_RECORD.md) · [Current open steps](active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md)

### Recovery and verification

Use **Settings → Dictionary Synchronization → Scan personal vocabulary** in the connected learner app. It previews existing senses, missing words, ambiguous matches, and incomplete entries. **Dry-run a personal backup** previews saved vocabulary from another origin without restoring or overwriting anything. Check ambiguous results against the listed central senses before choosing a link or correcting the local entry. Review missing words individually before submitting. The server rechecks each word against the current dictionary.

Historical submission is disabled by default. Before enabling it, confirm the authorized production intake and whether the existing daily 7 p.m. **Mandarin Vocabulary Cleanup** task can read pending records from `man_vocabulary_submissions` and provide research for administrator review. A task that only queries `man_entries` cannot see staged submissions. Confirm discovery on a non-historical test entry in an authorized environment. Enable `MYCELLO_ENABLE_HISTORICAL_DICTIONARY_SUBMISSION=1` only after those checks and the owner's approval of the recovery list. The learner still selects and confirms the records. The app retries intake, and the administrator controls publication.

### Administrator vocabulary verification

The [additive verification migration](../supabase/migrations/20261203184414_vocabulary_verification.sql) is recorded in production. Vocabulary Verification on the local administrator requires a confirmed Supabase email/password sign-in. The browser keeps the access token in memory only. Each private queue read and review action is checked against Supabase Auth; the verified UUID must match both `MYCELLO_VOCABULARY_ADMIN_ID` and the canonical dictionary owner. The service key remains server-only. No configured UUID by itself authorizes a caller or supplies reviewer metadata. This local reviewer-auth change has passed regression tests but is not part of the hosted learner deployment.

Open **Vocabulary Verification** in the administration sidebar. The seven counters come from staged submission records. Corrected and approved are separate dashboard views of final approvals. **Verify Now** saves formatting and dictionary-match checks. An administrator records the linguistic confirmation separately. **Export vocabulary for research** exports submission IDs and lexical fields for pending and attention records. The external task can return per-submission JSON with `submissionId`, a `notes` string, a `sources` array of HTTP or HTTPS links and optional `proposedVocabulary` using the dictionary field names. Importing a result fills a draft. The administrator checks it before marking the reading and meaning reviewed. An additional sense or reading requires confirmation with a rationale. **Merge with existing entry** links an equivalent sense and can explicitly fill missing metadata while preserving existing values. Rejection retains a reason and can carry a separate learner explanation and replacement suggestion.

**Approve & Publish** and **Correct & Approve** check current matches and atomically record the canonical entry or link, original and final vocabulary, evidence, and administrator decision. **Approve Selected** works from verified ready records and reports each publication, link, or failure. A retry of a completed action returns its recorded result. After confirmation, the interface refreshes the existing `man_entries` snapshot. A local refresh error is reported separately from the committed approval. The published curriculum retains its existing rules.

The learner app checks signed receipts on startup, focus, reconnect, or through **Refresh submission decisions**. The receipt grants access to that submission's learner-safe disposition and canonical or suggested lexical fields. It carries no administrator notes, research, or other learner records. Receipts travel with personal backups and remain valid across restarts with a stable `MYCELLO_VOCABULARY_RECEIPT_KEY` or the unchanged server key. Hosted receipts also require the original submitting account. No cross-device notifications run unless the learner transfers that backup. Approved and merged links leave local IDs intact and select one active SRS record per known canonical entry. Learners can apply corrections, with a renewed-practice flag for substantive changes. Rejection suspends active practice and SRS while retaining history and allows correction, replacement, or removal from active study.

## Existing vocabulary card access

The sync control lists the current and legacy bucket roots and updates local inventory and unambiguous links only after both reads succeed. Existing legacy rows retain their bucket and path. The preview route resolves linked records, tries the local card directory, and can read private objects from either existing card bucket. Use `.data/cards/<bucket>/<object path>` for local copies. The older flat directory layout is also supported for paths unique across buckets. The existing repository-hosted card has a bundled fallback. The administration backup still omits the original cloud image bytes.
