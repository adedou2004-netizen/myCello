# Quiz statistics and dictionary fixes

December 10, 2026. Implemented and tested locally on the existing `main` working tree, starting from `64270cd`. This report's deployment snapshots are historical; later phone-pilot releases and state are in the [rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md). [Archived implementation specification](archive/QUIZ_STATS_AND_DICTIONARY_FIXES.md) · [Archived publication specification](archive/20261210_publish_learner_app.md)

## Implementation stages

| Stage | Result |
| --- | --- |
| 0 · Architecture | The learner app reads the existing `mandarinAppV2` compatibility snapshot and persists to the `myCello-learning` IndexedDB store. Before this change, Quiz sessions held no dated outcome history. Hear and Draw called the same interval scheduler as Review. Lesson passes and prior review scheduling provide graduation and scheduling evidence. They lack the event detail needed for retrospective quiz accuracy or retention. |
| 1 · Hear | Two-column Hanzi choices, canonical audio when available with browser speech fallback, retry and replay, and explicit correctness with the target’s pronunciation and meaning after answering. Next requires a saved answer. An attempt ID prevents duplicate scoring, including on mode switches. Draw records guided stroke-order completion and Speak records ungraded microphone activity. |
| 2 · Dictionary | My Words filters reflect mutually exclusive local dictionary states. An acknowledged submission awaiting an administrative decision counts as pending verification. Incomplete or ambiguous captures need clarification, while queued, retrying, held, linked, completed and no-match states have their own labels. A safe verified exact match fills missing shared fields, preserving private fields and local identity. A verified canonical ID can support a lookup for missing fields if the available spelling, reading and sense agree. Sufficiently identified new entries still use the authorized moderation endpoint. Backup scans remain dry runs and historical bulk submission retains its existing approval gate. |
| 3 · Navigation | Stats is the fourth Quiz mode with five independent initially collapsed sections. The existing bottom navigation is preserved. |
| 4 · Metrics | The selectors derive statistics from personal vocabulary, lesson graduation, scheduled reviews and recorded activity. Quiz leaves the interval scheduler unchanged. |
| 5 · Recovery | Optional `learningActivity` version 1 is part of the existing snapshot and version 1 backup. Restore deduplicates valid attempt IDs, retains a local pre-restore copy, and accepts older backups without inventing outcomes. Personal events and goals stay in the learner’s browser and backup files. No schema migration is required. |

## Metric definitions

- Saved vocabulary uses the active entries in the existing My Words view. Learned uses recorded lesson graduation or established Review or Known status. Complete remaining entries are still learning, and incomplete remaining entries are unclassified. Pending verification is a separate count that can overlap learning status.
- Encountered counts Unicode Hanzi in saved simplified and traditional forms. Individually recognized counts one successful unaided Hear answer per distinct single Hanzi. History starts with dated qualifying attempts and the local goal defaults to 200.
- Quiz accuracy uses correct divided by graded attempts. All three modes share local calendar day filters for Today, 7 days and All time. Speak recording is ungraded. Draw records successful guided completion, with no failed grades inferred from an abandoned drawing.
- Due now uses the deployed interval scheduler’s existing eligibility and due timestamp rules. Completed Review events are self-assessments. The streak uses consecutive local review days through today or yesterday. Observed delayed recall uses unaided recorded reviews separated by at least 24 hours from a prior recorded review of the same word.
- Words needing practice start at two recorded misses. The list orders by incorrect count and then by recency, and shows the activity breakdown for Quiz, lessons and Review.

## Verification

- `npm.cmd test` passed all 125 tests, including local-day boundaries, 8 of 10 Hear answers, compound recognition, review and lesson outcomes, replay and duplicate taps, lossless recovery, verified dictionary linking and preservation of private fields, pending and clarification classification, paused and offline queues, account failures and retry deduplication.
- `npm.cmd run build` and Node syntax checks passed. This JavaScript project has no separate type-check command.
- `node mandarin/tests/authentication-browser.cjs <chrome.exe> artifacts/quiz-stats-layout --quiz-only` passed at 320, 390 and 1280 CSS pixels using the local Pages build and fixtures. Checked long Hanzi, overflow, all four mode controls, and independent accordion panels. Audio failure, replay, recording controls and drawing callbacks were checked locally with fixtures. Native audio and microphone on a physical learner device remain unverified.

## Hosted synchronization

A read-only check of the live origin matched the then-released HTML SHA-256 `3d5127199f98ecbc7e4c75ba59f62d2f864f6bf31f47727a49fcc608c58432b8`. The later release and phone queue evidence is in the [production rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md).

The local fix identifies the disabled hosted build and explains that the queue is included in that browser’s Backup & recovery export. A different desktop browser cannot read the phone’s browser snapshot. The subsequent controlled deployment and remaining two-item phone pilot are in the [rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md) and [active rollout specification](active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md). Production Supabase, Storage and deployment were left untouched by the local implementation documented here.

## Files

- Learner UI and persistence use `index.html`, `lessons.css`, `capture.js` and `learning-stats.js`.
- Dictionary client and matching use `dictionary-submission.js`, `dictionary-settings.js` and `supabase/functions/_shared/learner-dictionary.mjs`.
- Pages asset inclusion uses `scripts/build-pages.cjs`. Regression coverage uses `learning-stats.test.cjs`, `dictionary-submission.test.cjs`, `integration.test.cjs`, `admin.test.cjs` and the Chromium fixture harness in `authentication-browser.cjs`.
