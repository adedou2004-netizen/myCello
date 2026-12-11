# myLexiGo Mandarin — Settings backup integration correction

**Repository destination:** `mandarin/docs/active/SETTINGS_BACKUP_CORRECTION.md`

## Approved scope
The Settings accordion redesign is visually accepted except for Backup & recovery. The current expanded backup section contains an intermediate button that navigates to Capture, where backup controls are displayed. Remove that detour. Keep Sign in / My account, Dictionary synchronization, Personal pronunciation rules, shared header, navigation, styling and accordion behavior unchanged.

## Architecture and data safety
Inspect the existing backup renderer, event handlers, export/import logic, storage adapters and tests before changing code. Reuse the existing implementation by mounting or extracting a shared backup UI into the Settings backup panel; do not duplicate backup engines, event listeners, IDs or state. Preserve the current backup format, storage schema, validation, preview and confirmation safeguards, queue and receipt ownership, and restore semantics. Do not add authentication tokens to backups. Do not alter production or real learner data. The three synthetic pending items in the isolated preview are not the owner's 14 pending items.

## Screen behavior
- Opening Settings defaults to Sign in (or My account when authenticated). At most one accordion section is expanded. Opening Backup & recovery immediately reveals its actual controls, without an intermediate Open backup and recovery button or navigation to Capture.
- Use the established green primary button and outlined secondary button, navy headings, responsive spacing and existing shared components. Present concise information about what the backup includes; verify against actual serialization before making claims. Suggested labels: Back Up My Data and Restore From Backup. Display last backup status only if a reliable existing value is available; do not invent timestamps or introduce tracking solely for this correction.
- Restore must use the existing file selection, validation and any existing preview/confirmation flow. If confirmation before destructive replacement is missing, report the gap and add a local confirmation safeguard before replacement, preserving existing semantics.
- Keep the learner in Settings during export, cancellation, validation errors and restore feedback, except where an existing necessary reload is required to apply restored data. If a reload is necessary, document and test it.
- Remove backup controls and their empty wrappers from Capture. Capture remains for learning material capture; preserve camera, image selection, manual input and other unrelated features. Keep development diagnostics accessible only through the established development mechanism, not as a normal learner backup control. If no such mechanism exists, retain developer access in development builds and report the approach.
- Preserve unsaved pronunciation edits when switching panels; preserve exact prior learning view on Settings Back. Do not change other approved section contents, including dictionary status and synthetic count rendering.

## Implementation stages
1. Inspect `mandarin/index.html`, `mandarin/dictionary-settings.js`, `mandarin/lessons.css`, the Capture and backup modules, and `mandarin/tests/integration.test.cjs`; identify actual ownership of backup logic. Record baseline test results and preserve unrelated dirty changes.
2. Integrate the existing backup interface directly in the Settings accordion; remove old Capture navigation and duplicate learner backup UI. Reuse styles and existing data actions.
3. Test export and restore using isolated synthetic profiles only. Include cancellation, malformed file handling, confirmation, round-trip data integrity, no duplicate event handlers, and token exclusion. Verify actual backup coverage and document any gaps rather than silently widening scope.
4. Run the full regression suite, Pages build, JavaScript syntax checks and `git diff --check`. Test at 360, 390, 768 and 1280 CSS px. Generate screenshots of expanded Backup & recovery and Capture after removal. Provide the exact isolated local preview URL and report any untested scenarios.

## Acceptance criteria
- One click on Backup & recovery reveals both working backup and restore controls in Settings.
- No intermediate navigation to Capture; no learner-facing duplicate backup panel in Capture.
- Export and restore preserve the existing supported data and backup compatibility; unsafe restore is not performed without confirmation.
- The other three approved sections remain unchanged in appearance and behavior, including the default account panel, exclusive accordion and unsaved edits.
- Settings Back returns to the prior learning view; keyboard and mobile operation remain usable.
- Synthetic test data remains isolated; no live Supabase changes, production deployment, real account enrollment, or pending vocabulary processing. Do not touch the owner's existing learning data or 14 pending items.
- Report actual test counts, changed files, screenshot paths, local URL, limitations and any decisions needed. Stop at local visual approval; Supabase pilot remains a separate authorization.

**END OF SPECIFICATION**
