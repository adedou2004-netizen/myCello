# myLexiGo — Capture UX simplification

**Status:** Implemented and published to GitHub Pages on December 14, 2026, in `f7f7aab`. Local test results and remaining physical-device checks are recorded in the [Capture design reference](../design/capture.md#automated-checks). Owner acceptance of this revised flow remains open. The [December 14 implementation record](../IMPLEMENTATION_PROGRESS.md#capture-on-github-pages--december-14-2026) records the recognition investigation and its limits.

## Objective
Simplify the existing mobile Capture workflow without replacing its working recognition, persistence, dictionary, synchronization, or lesson integration. This is a focused UX refactor, not a new capture implementation.

## Evidence and baseline
The current mobile workflow successfully recognizes 公司 (gōngsī), automatically selects the complete confirmed text, finds dictionary information, and displays the word in the hsk1 lesson and My Words. The current interface requires excessive scrolling and exposes many technical and optional controls. The screenshots also show 九月 without pinyin or definition and a pending synchronization message; these are separate observations, not diagnosed failures.

## Stage 0 — inspect and protect
- Locate the actual Capture components, state, OCR, dictionary lookup, save handlers, lesson linking, local persistence and synchronization code. Reuse existing interfaces and identify relevant tests.
- Inspect git status; preserve unrelated work. Do not reset or overwrite user changes.
- Establish regression tests for the currently working flow before refactoring where feasible. Do not change database schema, policies, storage paths, OCR engine or SRS logic.

## Desired workflow
Use three compact sequential mobile views with Back navigation and a clear step indicator. Retain existing branding, navigation, accessible touch targets and keyboard support. Avoid rendering the entire workflow as a single long page. Keep the primary action visible where practical without covering content or the keyboard.

### 1. Capture and recognize
- Preserve camera, image selection and manual text entry. Show crop controls after an image is acquired; keep crop, rotate and retake available.
- Recognize text is the primary action. Use the existing working recognition defaults, including oversized-text optimization when appropriate; expose layout and optimization controls under Advanced recognition options. Preserve the exact OCR crop preview as an optional diagnostic.
- Manual entry bypasses image processing. Show progress and recoverable errors. Do not discard input after failure.

### 2. Review and select
- Show recognized text prominently, with direct editing and access to the original crop. Size the text area to its contents rather than reserving a large empty region for a short word.
- Select the whole text automatically by default. For longer passages allow existing character/range/highlight selection controls under Select part of the text. Show the actual selected text clearly.
- Put pinyin-assisted corrections behind an explicit Correct with pinyin action; retain all existing correction capabilities and keyboard accessibility.
- Automatically look up the selected text using the existing dictionary. For an unambiguous match show pinyin and meaning; for multiple matches allow choosing; for missing entries offer editable fields. Do not invent readings or meanings.
- Infer Character for a single character and Expression for an unambiguous multi-character word, using existing supported classifications. For longer or ambiguous text preserve the existing explicit type choice. Allow override. Do not introduce a new part-of-speech classification.
- Continue confirms reviewed text using the existing validation and source-preservation semantics. Editing confirmed text invalidates stale selection/lookup and requires reconfirmation. Preserve the entire confirmed source separately from the vocabulary selection.

### 3. Save vocabulary
- Display selected Chinese, pinyin, meaning and lesson selector. Existing matched dictionary data should not require retyping or reconfirmation field by field. Allow editing via an explicit action and preserve existing entry identity and review history.
- Remember the last successfully used lesson locally using existing preferences or an appropriate local preference; honor a lesson passed by the lesson screen first. Validate remembered lesson availability and never silently select a different lesson if it no longer exists. Preserve existing no-lesson option if supported. Retain New lesson.
- Collapse optional French meaning, contextual pinyin, source translation, source title/page and personal notes under Additional information. Preserve existing privacy and data persistence rules. Required missing data must be surfaced without hiding validation errors.
- Primary action: Save to lesson when a lesson is selected, otherwise Save vocabulary if supported. Reuse existing save/link logic. Prevent double submission and duplicate dictionary entries or lesson membership. Do not reset SRS history or modify existing dictionary data merely by capturing it again.
- Show truthful confirmation only after local vocabulary save and requested lesson link both succeed. Distinguish local save from remote synchronization. If linking fails after saving, disclose partial success and offer safe link retry without duplicating vocabulary. Preserve draft on failure.
- Provide Capture another word (reset capture state, retain lesson preference) and View lesson after success. Back navigation retains draft, selection and optional fields; do not silently discard unsaved edits.

## Data and architecture constraints
Reuse existing data model, identifiers, local OCR, offline behavior, dictionary lookup, source records, synchronization queue, lesson membership and SRS services. No new paid APIs or network dependencies. Keep personal source text and notes private under existing rules. Preserve the rule that new vocabulary enters global SRS after three successful lesson practice passes; capturing alone must not graduate it. Existing SRS entries must retain their status and history. Keep changes limited to Capture UI and necessary supporting state/tests.

## Acceptance tests
1. Photograph and crop 公司; recognize, review, save to hsk1 with no required typing if dictionary data is complete. Verify one dictionary entry and one lesson membership, with correct pinyin and meaning. Repeat and verify no duplicates or history reset.
2. Capture a new word with no match; required missing data can be entered and saved using existing validation.
3. Capture a single character and a multi-line passage; select a subset; verify full confirmed source is retained and the intended subset saved. Test pinyin correction and reconfirmation after edits.
4. Capture from a lesson, then capture another word. Verify explicit lesson context takes precedence and last lesson is remembered. Test deleted lesson, new lesson and existing no-lesson path if available.
5. Test OCR failure, ambiguous dictionary results, failed save, partial link failure, duplicate taps, offline use after OCR assets are available, and pending sync. No false success or lost draft.
6. Verify optional fields persist even when collapsed, and no private context is newly transmitted.
7. Verify phone-width layouts, keyboard navigation, focus, readable large Chinese text, Back behavior and primary action visibility. Standard matched-word path uses at most three compact views; no mandatory scrolling through optional fields. Aim for under 15 seconds of user interaction after camera readiness, excluding OCR processing; report measured results if available, not invented timings.
8. Run relevant existing tests, type checks and build. Verify lesson practice and global SRS behavior are unchanged. Report any tests not run and why.

## Delivery
Implement in the local repository using existing conventions. Report files changed, tests and results, any deviations, and remaining blockers. Do not deploy or push automatically. Do not fix unrelated 九月 metadata or synchronization issues in this assignment; report evidence if encountered. User will review locally before deployment.

END OF SPECIFICATION
