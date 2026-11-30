# Review

Specification status: Draft — not yet approved or complete.

![Review design](./review.png)

Design image: expected alongside this file; original PNG upload pending. The following is a starter specification based on prior documented decisions, not a completed visual audit. Confirm all details against the supplied design.

## Purpose
Daily due vocabulary; global FSRS review.

## Entry conditions
Open when eligible vocabulary is due.

## Interface elements
Review prompts and grading controls; exact controls to confirm against mockup.

## Behavior
Keep lesson practice separate from global review; cards optional.

## Data
Read global SRS state; record review outcomes and schedule; see DATABASE.md. See [DATABASE](../DATABASE.md) and [ARCHITECTURE](../ARCHITECTURE.md).

## Navigation
Bottom navigation; exact transitions to confirm.

## Acceptance criteria
- [ ] Confirm visual reference and all controls.
- [ ] Confirm behavior, data writes, navigation and error states.
- [ ] Obtain explicit specification approval.
- [ ] Verify implementation and real-device behavior where applicable.

## Previous detailed specification - reconciliation pending

# myLexiGo — Review Landing Screen Specification

**Screen:** Review (mobile app)

**Status:** Written design contract based on the user's decisions; visual screenshot to be attached separately.

## Purpose

Provide an immediate view of the spaced-repetition workload for today **and for upcoming days**, and let the learner begin today's review in one tap.

## Appearance / layout (top to bottom)

1. Mobile status bar (device controlled, not hard-coded).
2. Shared branded header with **the original myLexiGo logo** at left, `Mandarin (中文)`, **Help** and **Settings** beside each other at right; thin green line underneath.
3. Review heading, green card icon with `字`, and short spaced-repetition subtitle.
4. Month-selection or month-navigation area and optional Shuffle action where applicable.
5. **Visible monthly calendar**, with days arranged in normal calendar order. Each day shows the number of vocabulary items scheduled for SRS review. The selected/current date has a green highlight. Month navigation updates the view.
6. Compact due-today section displaying just **`N due today`** (for example, `20 due today`).
7. Large, easy-to-tap, bright-green **`Start Review`** button.
8. Shared six-item bottom navigation: **Review, My Words, Lessons, Capture, Palaces, Quiz**. Review is highlighted.

## Remove / exclude

- No Overview tab.
- No separate Progress tab.
- No Statistics tab or dashboard on this page; any learning statistics belong in Quiz.
- No `7 / 20` fraction or progress meter on the landing page.
- Do not show an active flashcard before the learner taps Start Review.

## Behavior

- If reviews are due when the learner opens the app, present this landing screen.
- Calendar figures must be populated from actual SRS schedules (not sample numbers from the mockups).
- Today's number must correspond to the current local date and the user's real outstanding due queue.
- Start Review begins the queued review session; distinguish this landing screen from the in-session flashcard display.
- Calendar supports viewing future dates; never imply future scheduled counts are guaranteed to stay unchanged after more study.
- When no words are due, show a clear zero-due state and a suitable disabled or alternate Start action; preserve access to the calendar.

## Visual consistency

- Use the exact approved myLexiGo logo, **including the row of coloured oval shapes**. Do not regenerate or redraw it.
- Reuse the app's shared header, navigation, icons, typography and colour tokens.
- Match the attached approved screenshot for proportions, spacing, card radius and green active states.
- Test at common phone widths; calendar numerals and navigation labels must stay legible.

## Acceptance checks

- [ ] Original logo matches the supplied asset across all screens.
- [ ] Help is next to Settings.
- [ ] Calendar remains visible and days/counts render correctly.
- [ ] Future review counts reflect SRS data.
- [ ] Only the simple due-today count is shown, without a progress fraction/bar.
- [ ] Start Review begins review and does not trigger on page load.
- [ ] Bottom nav has six correct items in the correct order.
- [ ] No Overview or Progress tab exists.
- [ ] Quiz is the location for learning statistics.
- [ ] Mobile screenshot compared with approved reference.

## Instructions for the coding agent

Read `DESIGN_SYSTEM.md` first. Review the supplied reference image (`design-references/review-screen.png`). Implement only the changes required to match it, preserve all existing working SRS behavior, and report any design or data conflicts before changing specifications.
