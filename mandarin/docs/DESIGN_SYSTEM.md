# myLexiGo — Design System and Agent Instructions

**Status:** Working specification based on the design decisions approved in conversation, 20 November 2026.

## Purpose

Provide every coding or design agent with one consistent reference for the myLexiGo Mandarin app and its local vocabulary administration interface. Do not redesign approved screens without approval.

## Source of truth and priority

1. **Original brand assets** (especially the user-supplied full myLexiGo logo) take precedence over AI-recreated logos.
2. **Latest user-approved screenshot for each screen** controls page appearance.
3. This Markdown file controls shared design and workflow rules.
4. Existing functional code and database schemas must be inspected before edits; screenshots are visual references, not database specifications.

If these disagree, flag the conflict rather than silently choosing or redesigning. Generated mockups are *proposals*, not evidence that functionality exists. The numerical counts displayed in mockups are illustrative and must not be hard-coded.

## Project structure

Suggested files (copy the approved PNGs into the repository yourself):

```text
mandarin/
  DESIGN_SYSTEM.md
  design-references/
    mylexigo-logo.png                # Original user-approved asset, not AI redraw
    review-screen.png                # Latest approved review screen
    vocabulary-management.png        # Approved admin first screen
    vocabulary-card-studio.png       # Approved admin second screen
  specs/
    REVIEW_SCREEN.md
```

The agent must inspect the actual repository to determine its existing structure; do not create duplicate application frameworks or move files needlessly.

## Brand and visual language

- **Logo:** Use the *exact supplied myLexiGo logo image or its original vector source*, including capitalization, navy/green letterforms, and the row of alternating green/blue ovals below the wordmark. **Never** reproduce this with plain text, substitute typefaces, or an AI-generated approximation.
- Palette: white/light surfaces, deep blue for headings and icons, bright green for primary calls to action and selected states. Extract precise hex codes from existing style tokens/assets; values have not yet been finalized in this spec.
- Reuse consistent rounded corners, borders, shadows, typography, spacing and icons. Read the approved references; do not invent a new generic style.
- Implement shared reusable `BrandLogo`, `MobileHeader`, `BottomNavigation`, `PrimaryButton`, and page-layout components (adapt names to existing codebase).
- Match mobile-screen proportions and verify real phone usability. Do not stretch the logo or make it different on different pages.

## Mobile app header

On mobile learning screens, preserve the shared header:

- Original myLexiGo logo, left.
- `Mandarin (中文)` label.
- **Help** control immediately beside **Settings** gear at the right.
- A fine green divider under the header.

Use the same asset and header component on every page.

## Mobile bottom navigation

Exactly six items, in this order:

1. Review
2. My Words
3. Lessons
4. Capture
5. Palaces
6. Quiz

- **No Overview item. No separate Progress item.**
- Highlight the active page in green using a consistent treatment.
- Quiz owns learning statistics/progress reports; do not duplicate a Statistics or Progress tab in this navigation.
- This mobile learning-app navigation is **not** the same as the desktop administration sidebar.

## Review screen — approved behavior

Refer also to `specs/REVIEW_SCREEN.md`.

- When SRS vocabulary is due, open to the **Review landing screen** (not directly to an active flashcard).
- **Keep the monthly calendar visible.** It displays how many vocabulary items are scheduled for review on each day, especially upcoming days, with previous/next month controls.
- Show a compact summary with only the current due count, e.g. **`20 due today`**, and one large **`Start Review`** button.
- **Do not show** a completed/total fraction such as `7/20`, an extra progress bar, or separate statistics cards on this landing screen.
- After the user selects Start Review, open the actual review session.
- Calendar and due-today counts must derive from actual SRS data and the user's local date, not the illustrative values/date in the example screenshot.
- Keep the original myLexiGo logo exactly; use Help and Settings as above.
- Review follows established SRS logic; do not change SRS scheduling solely to implement this visual screen.

## Desktop administration — scope

The administration application runs **locally on the user's Windows PC for now** and communicates with the existing Supabase backend. **Local application does not mean local duplicate dictionary.** Do not deploy publicly without explicit permission.

Main purpose: reliably search, add, correct, verify and manage Mandarin dictionary vocabulary entries and their associated vocabulary cards. **No lessons administration.** Avoid unnecessary statistics pages and dashboards.

### Administration navigation

Keep the same shared myLexiGo branding/header and consistent sidebar on both administration screens:

- Vocabulary (main landing screen)
- Vocabulary Cards (Studio)
- Import / Export
- Settings (including existing backup/restore)

No Lessons, Dashboard, separate Statistics or Review Queue unless the user later authorizes them.

### Screen 1: Vocabulary Management

- First screen when starting local administration.
- Keep searchable vocabulary table, details pane, Hanzi/pinyin/English/French search, relevant filtering and word editing.
- Use **one compact row** of actionable vocabulary-status filters/counts, rather than a duplicated row of statistic tiles plus a row of filters. Examples shown in mockups: All Words, Verified, Cards Approved, Cards Missing, Needs Review, Drafts. Verify definitions and real counts from the database.
- The `Create / Edit Card` action opens Studio with the selected vocabulary record already loaded.
- Preserve original colour language, sidebar illustrations, and table/details design as closely as possible.

### Screen 2: Vocabulary Card Studio

- Keep the Studio's approved research and preview layout largely unchanged; **do not redesign its content area**.
- Add/reuse the same shared myLexiGo logo, header and sidebar used on Screen 1.
- Support single-word research, verified character/component origins, clear separation of history versus invented memory trick, mnemonic editing, illustration and card preview, approval and saving.
- Remove `Full Lesson`; administration does not create lessons.
- On approval, persist the image to the existing Supabase Storage bucket **`man_vocabularyCard`** and correctly update the dictionary-card relationship/status in existing data structures.
- Filename convention: one English meaning, underscore, ASCII pinyin with numbered tones; hyphens between syllables (example: `strawberry_cao3-mei2.png`). Follow approved existing rules for multi-meaning entries.
- Return to Vocabulary Management, reflecting updated card status, when the user finishes the workflow.

### Dictionary integrity

- Existing Supabase data is authoritative. Inspect actual tables, keys, bucket contents and relationships first; never infer them from a screenshot.
- Search by simplified/traditional Hanzi where supported, tone-marked and tone-insensitive pinyin, and English meaning; support useful partial matching.
- Check for duplicate records while preserving different meanings/pronunciations.
- Do not overwrite cards or vocabulary records without approval.
- Keep existing application source local and protect privileged credentials; never expose service-role secrets in client-side code or commit `.env` secrets.
- Avoid unnecessary paid services/API calls.

### Settings and backup

Keep settings minimal. The user already has a restore function; do not rebuild it without assessing the current implementation.

- Supabase connection diagnostics (without exposing secrets)
- Existing backup and restore controls
- Data validation / import-export when useful

A **complete backup** should account for the local administration source/configuration template, relevant Supabase database records/schema, and the actual card image files in Supabase Storage. A database export alone does not back up the PNGs. Test restoration safely, not against live data without approval.

## Agent workflow — mandatory

1. Read this file and any per-screen spec; open the *approved screenshot* and original logo asset.
2. Inspect the existing codebase and relevant data schema before changes.
3. Identify the smallest change needed; do not redesign other screens.
4. Implement using shared components and preserved brand assets.
5. Validate behavior with tests appropriate to the task (search, editing, navigation, Supabase persistence, card creation, responsive layout).
6. Capture a screenshot at the same viewport size as the approved reference and visually compare header, logo, navigation, spacing, colours and states.
7. Report remaining mismatches and the tests actually performed. Do not claim a feature is working without verification.
8. For future design changes, provide **both written instructions and an updated visual mockup** for approval before significant UI changes.

## Things an agent must NOT do

- Replace the logo with retyped text or an AI variation.
- Remove the monthly review calendar.
- Add Overview/Progress tabs to the mobile navigation.
- Replace the simple `20 due today` + `Start Review` section with a progress dashboard.
- Add lesson administration to the local admin interface.
- Add duplicate statistics rows to Vocabulary Management.
- Redesign Vocabulary Card Studio without authorization.
- Hardcode mockup dates, status counts, or database content.
- Deploy local administration publicly without authorization.

## Files still to be supplied/confirmed

- The original logo file and user-approved final screenshots must be placed in `design-references/`.
- Exact brand typography/hex colours should be extracted from the real project rather than guessed from generated images.
- The latest final screen can evolve by explicit user approval; update this document accordingly.
