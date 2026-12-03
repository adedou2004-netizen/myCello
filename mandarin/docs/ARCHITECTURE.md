# Architecture and operations

## Run

Install the private snapshot at `mandarin/admin/.data/dictionary.json`. With Node.js 22, create `mandarin/admin/.data/.env.local` in a local editor and enter one line in this format:

```dotenv
MYCELLO_SUPABASE_KEY=
```

Paste the Supabase project **Secret key** after the equals sign and save. The `.data` directory is ignored by Git and excluded from the server's browser-facing routes and JSON backups. Use a local editor with AI completion disabled while editing this file. The configured key stays in the Node process and is sent only in authenticated requests to the project's Supabase endpoint.

From the repository root, start the server:

```sh
npm run admin
```

The server verifies an authenticated image read from each private bucket before it begins listening. Open `http://127.0.0.1:8765/` when the terminal reports **Supabase Storage verified**. Node binds only to loopback.

Run `npm run admin -- --offline` to work with the installed dictionary and local card files without a Supabase connection. Use connected mode for remote image previews, synchronization, and publishing.

Restart a running admin server after backend updates. An older server can load the current frontend from disk while still returning HTTP 404 for newly added API routes.

Use **Refresh shared dictionary** in the Vocabulary Browser to import the current Supabase entries by UUID. The first refresh keeps differing local values. Later refreshes update fields that still match the previous shared version and keep local edits. Drafts, pronunciation settings and local-only words remain in the snapshot. Each refresh saves a pre-refresh copy in the private `.data` directory and checks for concurrent saves.

See [Phase 2C shared lessons](SHARED_LESSONS.md) for the learner preview, catalog caching, legacy ID audit, and proposed hosted read contract.

No build system, web framework, authentication service, dictionary API or paid model is needed. `MYCELLO_ADMIN_PORT` optionally changes the port. Keep a stable port/origin: browser learning data is scoped to the origin.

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

This is dual persistence, not a completed IndexedDB-only cutover. The learning app still loads its legacy shared card viewer from Supabase; OCR/drawing libraries and models can require first-load downloads. Administration dictionary and card rendering are local. Device speech synthesis replaces the dictionary-audio Edge Function call; installed browser voices determine pronunciation availability.

## Transfer and privacy

Export an administration JSON to transfer or restore the studio, or a learning bundle to merge words and lessons into Capture. GitHub Pages and localhost maintain separate browser data. Use a personal Capture backup to transfer progress, or use the read-only backup scan in the connected learner Settings to reconcile without restoring it.

### Dictionary synchronization

Add Word and Capture commit the original local word and lesson link together with a pending dictionary submission. Learning can continue immediately. The queue is included in `mandarinAppV2`, the IndexedDB checkpoint, and personal backups. While the connected app is open or reopened, it retries transient failures with backoff and resumes when connectivity returns. Incomplete and ambiguous words wait for review. The local Dictionary review flag is independent of this queue.

The connected, loopback-only learner app uses `POST /api/learner-dictionary-sync`. The server uses its existing Supabase authorization to resolve Hanzi, tone-aware Hanyu Pinyin, and the intended English sense. It acknowledges an existing central UUID or stages missing vocabulary through the service-only `stage_man_learner_vocabulary` RPC. The private queue deduplicates retried submissions and returns a receipt separate from a canonical dictionary ID. Both identifiers are additive metadata. Local IDs continue to identify lesson memberships, progress, cards, examples, and palace pins.

The submission payload permits only Hanzi, traditional Hanzi, Hanyu Pinyin, the English gloss, and entry type. A central UUID can be sent to check an existing association. Captured sentences, private examples, lesson details, source text, and personal pronunciation hints stay on the learner's device and in personal backups. Official Hanyu Pinyin and reviewed Mandarin audio are central dictionary data. Local pronunciation hints remain authoritative through central refreshes and linking.

The hosted Mandarin app connects to the [vocabulary-intake Edge Function](https://dbqrenlvinqheyjppxby.supabase.co/functions/v1/vocabulary-intake). Under **Settings → Dictionary Synchronization**, learners sign in with a confirmed existing Supabase Auth email/password account. The app keeps the session in tab storage and uploads lexical submissions only when authenticated. The Edge gateway and server validate the user's token, the function limits browser requests to the hosted origin, and elevated credentials remain server-side. The function uses the same matching and staging workflow as the loopback app. Hosted receipts are signed for the submitting account, and the production endpoint rejects historical submission requests.

### Recovery and verification

Use **Settings → Dictionary Synchronization → Scan personal vocabulary** in the connected learner app. It previews existing senses, missing words, ambiguous matches, and incomplete entries. **Dry-run a personal backup** previews saved vocabulary from another origin without restoring or overwriting anything. Check ambiguous results against the listed central senses before choosing a link or correcting the local entry. Review missing words individually before approving submission. The server rechecks each approved word against the current dictionary.

Historical submission is disabled by default. Before enabling it, confirm the authorized production intake and whether the existing daily 7 p.m. **Mandarin Vocabulary Cleanup** task can read pending records from `man_vocabulary_submissions` and provide research for administrator review. A task that only queries `man_entries` cannot see staged submissions. Confirm discovery on a non-historical test entry in an authorized environment. Enable `MYCELLO_ENABLE_HISTORICAL_DICTIONARY_SUBMISSION=1` only after those checks and the owner's approval of the recovery list. The learner still selects and confirms the records. The app retries intake, and the administrator controls publication.

### Administrator vocabulary verification

The [additive verification migration](../supabase/migrations/20261203184414_vocabulary_verification.sql) is recorded in production. Production learner intake and historical recovery remain separate rollout steps. To test the connected local administrator, set the server process environment variable `MYCELLO_VOCABULARY_ADMIN_ID` to the existing Supabase Auth UUID of the dictionary owner and restart the server. The loopback administration session acts as that configured operator. The SQL checks ownership and records the UUID in the review history. The review endpoints use the existing server-side key and same-origin boundary.

Open **Vocabulary Verification** in the administration sidebar. The seven counters come from staged submission records. Corrected and approved are separate dashboard views of final approvals. **Verify Now** saves formatting and dictionary-match checks. An administrator records the linguistic confirmation separately. **Export vocabulary for research** exports submission IDs and lexical fields for pending and attention records. The external task can return per-submission JSON with `submissionId`, a `notes` string, a `sources` array of HTTP or HTTPS links and optional `proposedVocabulary` using the dictionary field names. Importing a result fills a draft. The administrator checks it before marking the reading and meaning reviewed. An additional sense or reading requires confirmation with a rationale. **Merge with existing entry** links an equivalent sense and can explicitly fill missing metadata while preserving existing values. Rejection retains a reason and can carry a separate learner explanation and replacement suggestion.

**Approve & Publish** and **Correct & Approve** check current matches and atomically record the canonical entry or link, original and final vocabulary, evidence, and administrator decision. **Approve Selected** works from verified ready records and reports each publication, link, or failure. A retry of a completed action returns its recorded result. After confirmation, the interface refreshes the existing `man_entries` snapshot. A local refresh error is reported separately from the committed approval. The published curriculum retains its existing rules.

The learner app checks signed receipts on startup, focus, reconnect, or through **Refresh submission decisions**. The receipt grants access to that submission's learner-safe disposition and canonical or suggested lexical fields. It carries no administrator notes, research, or other learner records. Receipts travel with personal backups and remain valid across restarts with a stable `MYCELLO_VOCABULARY_RECEIPT_KEY` or the unchanged server key. Hosted receipts also require the original submitting account. No cross-device notifications run unless the learner transfers that backup. Approved and merged links leave local IDs intact and select one active SRS record per known canonical entry. Learners can apply corrections, with a renewed-practice flag for substantive changes. Rejection suspends active practice and SRS while retaining history and allows correction, replacement, or removal from active study.

## Existing vocabulary card access

The sync control lists the current and legacy bucket roots and updates local inventory and unambiguous links only after both reads succeed. Existing legacy rows retain their bucket and path. The preview route resolves linked records, tries the local card directory, and can read private objects from either existing card bucket. Use `.data/cards/<bucket>/<object path>` for local copies. The older flat directory layout is also supported for paths unique across buckets. The existing repository-hosted card has a bundled fallback. The administration backup still omits the original cloud image bytes.
