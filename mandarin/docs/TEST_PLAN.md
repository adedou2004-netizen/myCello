# Validation

Run `npm ci && npm test` from the repository root.

The suite covers existing crop/OCR state, capture, dictionary review, source preservation, duplicate prevention, backup validation and three-successful-practice graduation, plus administration tests for:

- Search using Hanzi, English, marked/numbered/compact/spaced pinyin.
- New filenames and preserving tone distinctions during identity matching.
- Unambiguous image connections, ambiguous exclusions, idempotence and unchanged approval.
- Refusing complete cards without verified history, sources, component roles or artwork.
- Rendering educational SVG text with escaped user content.
- Local HTTP read/write/backup, stale-edit refusal, cross-origin refusal and private-path blocking.
- IndexedDB checkpoint serialization and recovery across store instances.
- Actual administration DOM search, draft generation, persisted pending status, explicit approval and rejection of incomplete generation.
- Actual learning application IndexedDB recovery, grading persistence and vocabulary-bundle merge without loss of progress or duplicate imports.

## Hosted vocabulary sync acceptance check

In an isolated environment, start with a signed-out browser that already has learning history, private fields, lesson links, pins, and queued vocabulary. Include an existing central word and a new eligible word. Sign in, interrupt and restore connectivity, then reload the same tab.

- Existing local IDs and private data survive. The existing word links to its central ID without a duplicate or a pending row.
- The new eligible word reaches `man_vocabulary_submissions` exactly once after retries. `man_entries` may stay unchanged until approval.
- Inspect the vocabulary request and pending row for lexical fields. Personal hints, examples, lesson content, progress, and pins stay local.
- The session survives the reload. The interface explains recoverable failures and holds while keeping jobs available. A lookup-only job cannot stage a row.

This is a reusable isolated end-to-end check, not a live production instruction. The approved bounded phone test and current owner-device evidence are in the [active rollout specification](active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md) and [production rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md). See [KI-020](KNOWN_ISSUES.md#ki-020--personal-vocabulary-did-not-reach-the-central-dictionary) for the recorded remaining work.

## Manual acceptance checks remaining

Open local administration in a real desktop browser and on a narrow screen. Verify layout against supplied mockups, keyboard navigation, full SVG preview, PNG export, imported artwork, backup download and restoration. Check fonts and long meanings/history in generated cards. Verify the learning app on Android/iPhone for IndexedDB persistence, camera/OCR and audio voices.

The earlier OCR benchmark is unchanged; no new OCR recognition engine was introduced. Do not claim browser screenshots, PNG rasterization, or real-phone qualification from DOM tests.
