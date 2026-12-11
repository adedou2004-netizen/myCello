# myLexiGo — Design System and Agent Instructions

**Status:** Canonical interface design system for myLexiGo Mandarin. The original rules record the design decisions approved on 20 November 2026. The December 9, 2026 inventory identifies implementation evidence and open approvals.

## Purpose

Provide every coding or design agent with one consistent reference for the myLexiGo Mandarin app and its local vocabulary administration interface. Do not redesign approved screens without approval.

## Source of truth and priority

1. **Original brand assets** (especially the user-supplied full myLexiGo logo) take precedence over AI-recreated logos.
2. **Latest user-approved screenshot for each screen** controls page appearance.
3. This Markdown file controls shared design and workflow rules.
4. Existing functional code and database schemas must be inspected before edits; screenshots are visual references, not database specifications.

If these disagree, flag the conflict rather than silently choosing or redesigning. Generated mockups are *proposals*, not evidence that functionality exists. The numerical counts displayed in mockups are illustrative and must not be hard-coded.

Use the current approved deployment alongside the screen references when establishing the baseline. On December 9, the [custom-domain learner](https://mylexigomandarin.mamielemonde.com/) served the official logo, six navigation destinations, and the personal pronunciation rule editor. The deployed HTML differs from the checkout, which lacks that editor. Preserve the deployed editor and per-word pronunciation overrides. The owner confirmed the custom-domain transfer via the existing backup and restore flow and all six personal-data restoration checks. See the [archived authentication audit](archive/AUTHENTICATION_AUDIT.md) and later [rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md).

## Sources and open discrepancies

- The [screen index](SCREENS.md) records the current specifications and visual approval status. The [approved Lessons specification](design/lessons.md) identifies [its reference PNG](design/lessons.png) and lists corrections to apply when interpreting the image. A [second Lessons image](../design-references/mylexigo-lessons.png) is present. Its relationship to the approved reference is unverified.
- The [official logo PNG](../design-references/mylexigo-logo.png) is referenced by the learner and local administration entry points. No separate `myLexiGo-logo-brand-spec(1).md`, equivalent standalone brand specification, approved vector or alternate logo, or attributable Canva export was found in the checkout. Direct Canva sources were not verified. Logo clear space and minimum size are pending an authoritative source. The existing [learner header CSS](../lessons.css) clips the image box to fit the header. Before changing that treatment, compare the rendered mark and its ovals with the official asset at the affected widths.
- The [Review specification](design/review.md) preserves the written Review contract. Its final PNG is pending. The administration dashboard image is available via the [screen index](SCREENS.md), with visual review pending. Other missing references are listed there.
- The previous screen index listed four learner tabs. The current learner markup, deployed HTML, and Lessons specification show the six destinations documented below, with Settings in the header. The original administration rules below describe an earlier vocabulary-only scope. The current [administration markup](../admin/index.html) includes Vocabulary Verification and Included Lessons, and [shared lesson documentation](SHARED_LESSONS.md) records the later workflow. Keep both records and obtain an explicit decision before changing the working interface or reconciling the earlier rules.

The agent must inspect the actual repository to determine its existing structure; do not create duplicate application frameworks or move files needlessly.

## Brand and visual language

- **Logo:** Use the *exact supplied myLexiGo logo image or its original vector source*, including capitalization, navy/green letterforms, and the row of alternating green/blue ovals below the wordmark. **Never** reproduce this with plain text, substitute typefaces, or an AI-generated approximation.
- Palette: white/light surfaces, deep blue for headings and icons, bright green for primary calls to action and selected states. Extract precise hex codes from existing style tokens/assets; values have not yet been finalized in this spec.
- Reuse consistent rounded corners, borders, shadows, typography, spacing and icons. Read the approved references; do not invent a new generic style.
- Implement shared reusable `BrandLogo`, `MobileHeader`, `BottomNavigation`, `PrimaryButton`, and page-layout components (adapt names to existing codebase).
- Match mobile-screen proportions and verify real phone usability. Do not stretch the logo or make it different on different pages.
- Use the name **myLexiGo Mandarin** with this capitalization. Reuse the official artwork and verified variants with their original proportions and colors. Do not crop the source asset or remove its ovals. Follow clear-space and minimum-size rules when an authoritative brand source supplies them.
- Earlier candidate brand colors are blue `#001184`, green `#1C9C02`, and white `#FFFFFF`. White is in use. The candidate blue and green differ from the implementation values below, and no authoritative specification was found to confirm them. Use established tokens for interface work and record any proposed changes for approval.

## Shared styles and component states

These selectors and values describe existing reuse points. A screen-specific rule stays with its screen unless it is already used across the interface.

| Area | Learner | Local administration |
| --- | --- | --- |
| Typography | The [learner entry point](../index.html) uses Nunito with Avenir Next and system fallbacks. `.glyph` uses Noto Serif SC / Songti SC, and `.py` sets prominent tone-marked pinyin. Capture uses Noto Sans CJK SC / PingFang SC for editable Chinese. | [Administration CSS](../admin/style.css) starts with Arial / Microsoft YaHei. Use `.hanzi`, `.reading`, and `.word-reading` for existing word treatments. |
| Background, text, borders | The learner root defines `--bg: #F7F7F7`, `--ink: #3C3C3C`, `--muted: #777`, `--line: #E5E5E5`, and `--blue: #1CB0F6`. Shared branded selectors in [Lessons CSS](../lessons.css) use `--mandarin-navy: #101965`, `--mandarin-edge: #dce3ec`, white surfaces, and `--mandarin-shadow`. Use the existing text/link treatment for the relevant surface and check contrast before reusing accent blue for text. | Use `--ink: #12208a` for headings and links, `--surface: #fbfcff` for panels, `--border: #d2def5`, and `--shadow`. |
| Actions and statuses | Generic `button.primary` uses `--green: #58CC02` and `--green-d: #46A302`. The branded header and selected states use `--mandarin-leaf: #168400` and `--mandarin-lime: #daf9cc`. Review Start has a disabled variant, and `.lesson-dialog :focus-visible` provides a leaf-green outline. Capture uses textual status feedback and `.error`. | Use `--green: #087600` for primary actions, the existing hover and disabled rules, `:focus-visible` for the blue outline, and `.status.verified`, `.status.pending`, and `.status.missing` for success, warning, and missing status. Errors use `#message.error` and `.error`. |
| Layout and controls | Reuse `.brand`, `.brand-actions`, labeled main navigation, `.row`, `.card`, `button.primary`, native form inputs, and `dialog` with `.dlghead` and `.dlgbody`. Base cards use 16 px padding and an 18 px radius, rows use an 8 px gap, and base buttons have a 48 px minimum height, rounded borders, and a pressed offset. Reuse the learner's rounded outline SVGs in `screenIcon()`. | Reuse `.brand`, `.shell`, `aside`, `.panel`, `.word-table`, native forms, and `dialog`. Shared controls use a 10 px radius. Use existing navigation and action icons in the administration markup. |
| Responsive and screen-specific styles | The learner shares a 680 px breakpoint for its centered wide layout. The 420 px calendar rule and [Capture](../capture.css) 520 px form rule are screen-specific, as are lesson cards, the calendar, and [Palace pins](../palaces.css). | The admin CSS adapts at 1210, 790, and 580 px. Preserve the desktop table, details, and sidebar workflows as available space changes. |

Use static HTML, CSS, and JavaScript conventions already in the app. Reuse existing markup and styles for normal, hover where appropriate, keyboard focus, pressed or selected, and disabled controls. Carry selected state in markup such as `aria-current` or `aria-pressed`. For loading, empty, error, and success, reuse existing patterns such as `aria-busy`, specific empty-state text, and inline or live status messages. Explain the next action when recovery is possible. Document any justified screen-specific exceptions in its specification. Adding a framework or design library requires a separate reason and approval.

**Contrast finding.** White on generic learner green `#58CC02` is about 2.09:1. White on candidate green `#1C9C02` is about 3.62:1. Both miss the normal-text target. For an affected action, propose an existing darker leaf shade such as `#168400` with white at about 4.84:1, then verify the actual normal, focus, and hover treatments and obtain approval before changing them.

## Device and accessibility rules

- Design learner screens mobile-first. Keep navigation and controls usable at narrow widths, with no page-level horizontal overflow or lost functions. Keep large Hanzi and tone-marked pinyin readable, including long entries. Extend the same design language to tablet and desktop.
- Keep administration desktop-oriented where it supports efficient table, search, and detail workflows. Adapt controls without forcing the learner navigation onto administration.
- Use semantic HTML, programmatic labels, meaningful image alternatives, keyboard access, and visible focus. Express status in text or another perceivable cue alongside color. Aim for at least 44 CSS px touch targets where feasible. Meet 4.5:1 for normal text and 3:1 for large text and relevant control boundaries and indicators. [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/)
- Preserve existing navigation, local learning data, the deployed pronunciation rule editor, and backup and restore unless a separately approved functional specification changes them.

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

Refer also to the [Review specification](design/review.md).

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

1. Read this file, the [agent guidance](../AGENTS.md), and the applicable [screen spec and approved reference](SCREENS.md). Open the original logo asset and record the deployed baseline where it differs from the checkout.
2. Inspect the existing codebase and relevant data schema before changes.
3. Identify the smallest change, affected screens, and existing components. Document layout decisions and get owner approval for departures from the approved design.
4. Implement only under a separate authorized implementation request. Reuse shared components and brand assets. Obtain owner authorization before deploying.
5. Validate behavior with tests appropriate to the task (search, editing, navigation, Supabase persistence, card creation, responsive layout).
6. Use an available browser at 360 px, 390 px, tablet, and desktop widths. Check keyboard and focus behavior, long text, Hanzi and pinyin, loading and errors, and horizontal overflow. Capture screenshots and compare them at matching reference sizes where available, including header, logo, navigation, spacing, colors, and states.
7. Report changed files, references, reused assets and tokens, tests performed, screenshots, remaining differences, and blockers. Record visual approval only when the owner gives it.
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

- Link any supplied brand specification and missing approved screenshots from the [screen index](SCREENS.md) or the source list above. Keep existing asset locations.
- Confirm authoritative brand typography, exact brand colors, logo clear space, and minimum size when the brand source becomes available.
- The latest final screen can evolve by explicit user approval; update this document accordingly.
