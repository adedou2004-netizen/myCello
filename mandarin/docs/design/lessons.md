# Lessons

Specification status: Draft — not yet approved or complete.

![Lessons design](./lessons.png)

Design image: expected alongside this file; original PNG upload pending. The following is a starter specification based on prior documented decisions, not a completed visual audit. Confirm all details against the supplied design.

## Purpose
Select and practice named lessons.

## Entry conditions
Open from bottom navigation or startup when no review is due.

## Interface elements
Lesson list, optional cover, practice controls; exact layout to confirm.

## Behavior
Three successful lesson passes graduate vocabulary to global SRS; lesson practice remains separate.

## Data
Lesson membership and practice progress. See [DATABASE](../DATABASE.md) and [ARCHITECTURE](../ARCHITECTURE.md).

## Navigation
Lesson detail and quiz; transitions to confirm.

## Acceptance criteria
- [ ] Confirm visual reference and all controls.
- [ ] Confirm behavior, data writes, navigation and error states.
- [ ] Obtain explicit specification approval.
- [ ] Verify implementation and real-device behavior where applicable.

## Previous detailed specification - reconciliation pending

# myLexiGo Mandarin — Lessons Screen Specification

**Status:** Visual reference approved for the Lessons screen, subject to the requirements below.

## Purpose and app-opening rule

- On app launch, check the number of vocabulary items **due for spaced-repetition review today** using the real SRS data.
- If one or more reviews are due today, open the **Review** screen with its calendar, today’s due count, and **Start Review** action.
- If **zero** reviews are due today, open the **Lessons** screen shown in the approved reference image.
- Do not hardcode the counts or dates shown in reference images; they illustrate the intended design.
- The user can navigate between screens using the bottom navigation regardless of which screen opens first.

## Approved visual reference

Use the user-approved Lessons screenshot, with these two corrections already requested:

1. **Top header:** Display the exact original `myLexiGo` logo asset, followed by `Mandarin (中文)`, a **Help** control and the **Settings** gear. Use the same shared header used by the Review screen. Do not generate or approximate a different logo.
2. **Bottom navigation:** Exactly six items, in this order:
   - Review
   - My Words
   - Lessons
   - Capture
   - Palaces
   - Quiz

Remove **Overview** and **Progress** from the bottom navigation. The Lessons item must be visually highlighted when this screen is active. Statistics/progress reporting belongs in Quiz, not in a separate bottom tab.

## Lessons page layout

Preserve the visual structure of the supplied reference rather than redesigning it:

- White/light background, deep-blue text, green accents, subtle borders and shadows, rounded cards.
- Page heading with book icon: **Lessons**.
- Subtitle: **Create or use ready-made lessons**.
- Two tabs: **My Lessons** and **Included Lessons**, with the active tab highlighted in soft green.
- Prominent green **+ New Lesson** button.
- Vertically stacked lesson cards with an illustration/thumbnail, title, item count, learning/review status where relevant, progress bar and a `known / total` count.
- A compact overflow (`…`) menu on each lesson card when actions are available.
- Small informational note: lessons need at least 10 items to be practised; drafts may be saved while incomplete (as shown in the reference).
- Persistent six-item bottom navigation.

### Reference content (examples only)

The screenshot shows illustrative lesson cards such as:

- Lesson 1 · Characters 1–10
- Lesson 2 · Characters 11–20
- Travel Vocabulary
- At the Market

These example names, thumbnails, counts and statuses are **not** instructions to seed or replace actual user data. Render real lesson data instead.

## Established lesson-management behavior

- **My Lessons** presents user-created lessons; **Included Lessons** presents the prepared lessons.
- Prepared lessons are **not deletable**. User-created lessons may be deleted with an appropriate confirmation.
- Show lesson progress as **known / total**, based on actual learning state, not a decorative or invented value.
- Existing application learning/SRS behavior and data should be preserved. Do not implement unrelated administration features on this mobile screen.

## Consistency requirements for coding agents

- Read `DESIGN_SYSTEM.md` and inspect the approved Lessons and Review images before modifying this screen.
- Reuse the actual project logo asset and existing shared header, navigation and UI components.
- Match the approved layout, spacing, visual hierarchy, typography, icon treatment, and colors as closely as possible using the application's established design tokens.
- Do not independently change the design, add new navigation items, or insert a statistics dashboard.
- Verify the Help and Settings controls are visible and operable; do not render inactive placeholder buttons as if functional.
- Test both launch scenarios: **reviews due** → Review; **no reviews due** → Lessons.
- Test the six bottom-navigation destinations and active-tab highlighting on a phone-sized viewport.
- Do not delete or overwrite existing lessons, vocabulary or SRS records while implementing visual changes.

## Acceptance checklist

- [ ] When 0 items are due today, the app opens on Lessons.
- [ ] When >0 items are due today, the app opens on Review.
- [ ] Exact original myLexiGo logo appears in the header.
- [ ] Help appears next to Settings at the top.
- [ ] Bottom menu is Review / My Words / Lessons / Capture / Palaces / Quiz, with Lessons active on this screen.
- [ ] No Overview, Progress or Statistics menu item.
- [ ] My Lessons, Included Lessons, New Lesson and actual lesson cards appear.
- [ ] Lesson progress shows actual known/total counts.
- [ ] The layout matches the approved reference on mobile.
