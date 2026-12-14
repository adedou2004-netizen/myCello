# Capture

Specification status: Draft — not yet approved or complete.

The original Capture design image is not present in the repository. PNG upload remains pending. The following is a starter specification based on prior documented decisions, not a completed visual audit.

## Purpose
Capture vocabulary from entered text or a photo.

## Entry conditions
Entry points to confirm.

## Interface elements
Enter Text and Choose Photo; preserve useful existing capture behavior subject to design review.

## Behavior
Confirm corrected text and intended vocabulary before saving.

## Data
Private capture drafts, vocabulary and lesson links; reconcile with target architecture. See [DATABASE](../DATABASE_SCHEMA.md) and [ARCHITECTURE](../ARCHITECTURE.md).

## Navigation
Return to originating screen; exact transitions to confirm.

## Acceptance criteria
- [ ] Confirm visual reference and all controls.
- [ ] Confirm behavior, data writes, navigation and error states.
- [ ] Obtain explicit specification approval.
- [ ] Verify implementation and real-device behavior where applicable.

## Existing implementation notes (preserved, not final target requirements)


## Implemented flow

The three-step workflow is implemented in the local checkout. See [Capture UX simplification](../active/CAPTURE_UX_SIMPLIFICATION.md) for the acceptance criteria.

1. **Capture and recognize.** Open the rear camera, choose an image, or enter text manually. After acquiring an image, move or resize the crop with touch, pointer, or keyboard arrows (Shift resizes). Rotate and retake are available. Every new capture starts in **Paragraph / multiple lines** mode. **Advanced recognition options** holds the layout selector, oversized-print optimization, and the exact crop submitted to the existing local Tesseract.js worker. A failed recognition attempt keeps the corrected text for another attempt or manual review.
2. **Review and select.** Edit the source, view the original crop, or open **Correct with pinyin** to replace or insert a character. The whole source is selected initially. **Select part of the text** exposes character, range, and native textarea highlighting controls. Local dictionary and reference suggestions can appear while reviewing. The signed-in shared lookup uses the selected Hanzi after confirmation. Continue confirms the whole source and retains the vocabulary selection separately. An edit requires confirmation again.
3. **Save vocabulary.** The entry and the chosen lesson link commit together on the device. A lesson passed by the lesson screen takes priority. Standalone Capture can remember the last successful lesson, create a new lesson, or save to My Words only. **Additional information** holds optional French meaning, source details, and notes. The confirmation names the saved destination and reports dictionary sync status separately. Existing vocabulary retains its identity and review history. New entries graduate to SRS after three successful lesson passes.

The crop preview fits the available width and scrolls for tall images. Preview zoom leaves the selected source pixels intact. Four 9 px corner markers each have a 48 px touch target. Review displays the source crop, while **Exact OCR crop** shows the processed input and its pixel dimensions. Verify the revised controls on Android before closing the [preview fix specification](../active/CAPTURE_OCR_PREVIEW_FIX.md).

## Persistence and privacy

Vocabulary retains the existing `mandarinAppV2` localStorage contract and queues full IndexedDB checkpoints in `myCello-learning` after successful saves. Startup can recover the checkpoint if compatible JSON is absent; see `../ARCHITECTURE.md` for precedence and failure behavior. Capture constructs a detached next snapshot and replaces the whole JSON record atomically; failed writes do not change the in-memory dictionary. This avoids a risky vocabulary migration. A baseline comparison refuses saves after another tab changes the dictionary (not a full distributed synchronization system).

A separate IndexedDB transaction stores the private capture draft, including the normalized photo, crop, corrected text, verification, selection and form fields. Draft writes are serialized and generation-guarded. Restore is explicit. Backgrounding stops camera/OCR and schedules draft persistence; abrupt OS termination before a pending transaction completes can still lose the last unsaved keystrokes.

Versioned JSON backup export/import includes dictionary, lessons, examples, review history and current draft text/form. Photo bytes are deliberately excluded from exported JSON. Imports are validated and require explicit replacement confirmation; previous dictionary bytes are retained under `mandarinAppV2-before-restore`. Corrupt existing JSON is never silently overwritten.

Supabase tables, policies, image assets, and approval statuses are unchanged. There is no cloud vocabulary synchronization. Administration vocabulary/lesson bundles can be merged through Capture import without replacing learning progress. Recognition is local; first use requires internet to load CDN scripts, WASM and Chinese traineddata. Full offline app installation/caching is not claimed.

## Concurrency and errors

Capture revision and job IDs invalidate stale OCR completions. A 90-second watchdog and Cancel terminate the worker. New images clear prior output. Camera epochs stop streams that arrive after navigation or cancellation. Streams stop on navigation, pagehide, or backgrounding. Blob URLs are revoked on replacement/exit. OCR errors and empty results never substitute vocabulary. All results remain unverified until user confirmation; confidence is advisory, not proof of correctness.

`?captureDebug=1` exposes source dimensions, source-pixel crop, processed OCR dimensions/scale, raw text, line boxes/confidence, engine/language, job IDs and timing. These remain in the tab and are not sent to telemetry.

## Automated checks

The three-step Capture build passed its automated tests, including resetting the layout on a new capture. A local Chromium fixture verified keyboard crop controls, focus on step changes, save-button visibility at 360, 390, 768, and 1280 CSS pixels, and an offline local save with simulated recognition. The standalone OCR benchmark could not start because its fixture script requires a Linux-style `python3` environment with Pillow and its fixture fonts.

- `npm ci && npm test`: pure rule tests and DOM integration tests with jsdom and fake IndexedDB.
- `npm run test:ocr`: actual Tesseract WASM recognition on generated Chinese fixtures. Requires Python 3, Pillow, and `/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc` (plus DejaVu Sans for pinyin). Script generates inputs in ignored `tests/results/fixtures` and writes `tests/results/ocr-benchmark.json`.
- The OCR benchmark uses a known selected region, excludes pinyin above that region, and applies the same `CaptureCore.textScale` rule as the application. Python/Pillow performs fixture resizing; browser canvas interpolation can differ slightly.

Measured in this environment after crop/size optimization: clear `她今天非常`, a full sentence, two lines, a pinyin-excluded line, and dense print returned exact Chinese character sequences. Blank and English-only crops returned no Chinese. The deliberately blurred fixture returned empty text, correctly requiring retry/manual entry. These synthetic results are not a real-phone accuracy claim.

## Remaining real-device release checks

The cloud browser could not connect to the local preview, so no visual/browser-camera pass is claimed. Before production release, verify on Android Chrome and iPhone Safari:

- Camera permission allow/deny, camera focus, rapid captures and navigation while permission is pending.
- Portrait/landscape crop alignment, all four touch handles, full-image crop, rotation, narrow layout and safe-area actions.
- Real books/screens with glare, shadows, perspective, small print and pinyin annotations.
- Native textarea selection, two-tap range selection, keyboard navigation and screen-reader announcements.
- Reload/draft restoration with real Blob storage, storage exhaustion, backup download/restore and existing vocabulary preservation.

OCR remains fallible. A cloud-engine comparison is deferred unless the corrected pipeline fails the real-photo benchmark. No cloud service was provisioned or charged.


## Personal dictionary review

Every Capture save commits `dictionaryReview: "pending"` on the canonical dictionary entry in the same localStorage snapshot as vocabulary, source context and lesson links. Recapturing an existing word requeues that entry without duplicating it. Library offers All words and Needs review filters. Missing pinyin/English meanings and legacy captured examples (photo/manual sourceType) also appear without a destructive migration.

Capture and Add Word share the same central submission queue for eligible vocabulary. The device save completes before submission. The queue sends a lexical record and keeps selected sentences, source context, and personal pronunciation hints in the device snapshot and personal backups. [Submission and recovery](../ARCHITECTURE.md#dictionary-synchronization)

Open saved entry and dictionary rows open the selected word directly, independent of Today SRS. Review allows editing pinyin, English and optional French, with the saved source context visible. Save changes keeps edited entries pending; Save and mark reviewed requires pinyin and English, persists `dictionaryReview: "reviewed"`, and does not change SRS eligibility, history, lesson links, or practice passes. Conflicting tabs and storage failures use the same atomic save guard as Capture. Backups preserve the review field with all other entry metadata.

The UI explicitly says saved on this device. This is browser-local personal data, not authenticated account storage or cross-device synchronization. No private vocabulary is sent to Supabase or the shared card index by this feature.
