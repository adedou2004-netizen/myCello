# myCello Mandarin — Add words to an existing lesson

Implemented and verified locally on December 11, 2026. See [implementation progress](../IMPLEMENTATION_PROGRESS.md#batch-add-words-to-a-personal-lesson--december-11-2026) for verification and release status.

This specification extends the [Lessons screen specification](../design/lessons.md). Use the New Lesson panel in the [Lessons visual reference](../design/lessons.png) and follow the [My Words, lesson practice, and global SRS rules](../myCello-my-words-and-srs-rules.md).

## Entry points

- Add **+ Add Words** to the **⋯** menu on each user-created lesson card under **My Lessons** and to the **⋯** menu inside that lesson.
- Both entry points open the same form for the selected lesson, including user-created drafts. Included lessons are read-only and do not offer **Add Words**.

## Shared form

- Reuse the **New Lesson** form. In this flow, set the heading to **Add Words**, prefill the existing lesson title, and show its saved vocabulary and current word count. The title identifies the lesson in this flow.
- Match the approved design. Reuse the shared myLexiGo Mandarin header with Help and Settings, the rounded cards, navy text and green actions, and the six-tab bottom navigation with **Lessons** selected.
- Keep all three input modes: **Paste a List** for a batch of vocabulary, **Find a Word** to search existing vocabulary by Hanzi, pinyin, or English, and **Add One** for manual entry.
- Show pending additions in the vocabulary list before saving. Let the learner correct or remove a pending row. Reuse the app’s vocabulary identity rules so duplicates already in the lesson count once, while distinct meanings can remain separate.

## Save and return

- Use **Save Changes** as the primary action. Save additions to the same lesson ID, preserve the order and practice history of its existing words, and append the new entries in the order shown. Return to the updated lesson after saving.
- Add the saved words to **My Words**, reusing existing entries. Newly added words without an active SRS record follow the usual rule and enter global SRS after three successful lesson practices. Existing SRS records keep their due dates and history.
- Apply the existing 10-word minimum for opening practice. A draft with fewer than 10 words can still save its additions and be reopened later.
- If the learner leaves with pending additions, offer to keep editing or discard the unsaved changes. If saving fails, keep the additions available for retry. Use the existing persistence layer and make retries safe so a partial or repeated save cannot create duplicate lesson memberships or My Words entries.

## Progress

Display **X of Y words in SRS**, where **X** is the number of lesson words already enrolled in global SRS and **Y** is the lesson’s total word count. Adding three words with no SRS records changes **4 of 10** to **4 of 13**. If one of the three is already enrolled, the result is **5 of 13**. This follows the detailed My Words and SRS rules, which also count words enrolled through an explicit **Save to My Words** action.

## Implementation order and acceptance checks

1. Wire the two lesson menus to the shared form using the existing lesson ID. Verify that both open the same saved lesson and that included lessons offer no edit action.
2. Verify that a batch can be added in a single paste and that all three input modes can contribute to the same set of pending changes. Adding a word already in the lesson should leave its count unchanged.
3. Save and reopen the lesson. Verify that its original ID, existing word order, and practice history are preserved, and that the additions are present in the lesson and in My Words. Verify that a draft below the practice minimum can save.
4. Verify the **4 of 13** and **5 of 13** progress cases and preserve any existing SRS due dates.
5. Verify on a phone-sized viewport that the shared header and navigation match the reference. Check that discarding unsaved changes leaves stored data intact and that retrying a failed save creates no duplicates.
