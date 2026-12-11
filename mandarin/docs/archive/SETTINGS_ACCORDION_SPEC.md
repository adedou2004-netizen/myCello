# myLexiGo Mandarin — Settings page redesign

**Status:** Approved design direction; local implementation authorized.  
**Date:** 2026-12-09  
**Repository:** myCello, Mandarin application (`mandarin/`)  
**Destination for this specification:** `mandarin/docs/active/SETTINGS_ACCORDION_SPEC.md`  
**Visual reference destination:** `mandarin/docs/design/SETTINGS_VISUAL_REFERENCE.png`

## 1. Objective and scope

Replace the long Settings modal with a compact, responsive Settings page using the application's existing visual language. Present four accordion sections, with the sign-in/account section open initially and no more than one expanded at any time. This is a presentation and navigation change to the locally implemented authentication stages A–E, not an authentication, storage, or enrollment redesign.

The owner approved the latest design direction and the accordion behavior. The written requirements below take precedence over any conflicting details in the reference PNG. The PNG is a visual guide, not a pixel-perfect source of truth or an approved production screen.

## 2. Before editing

- Inspect the current local working tree, current Settings entry point, authentication components, route/navigation mechanism, backup/recovery screen, pronunciation editor, dictionary synchronization summary, styles and existing tests. Preserve unrelated and uncommitted changes. Do not reset, clean, overwrite or switch branches to obtain a pristine baseline.
- The reported local implementation uses `mandarin/index.html`, `mandarin/dictionary-settings.js`, `mandarin/dictionary-auth.js` and `mandarin/lessons.css`; verify actual locations before editing. Reuse the existing authentication and Settings business logic rather than creating a second implementation.
- Read the existing authentication brief and release checklist (`mandarin/docs/design/authentication.md` and `mandarin/docs/active/AUTHENTICATION_RELEASE_CHECKLIST.md`, if present). Preserve their safety gates.
- Review the original application header and the visual reference. Use the real application assets and existing shared styling, not recreated logo artwork or a screenshot embedded in the UI.

## 3. Page design

### Application shell

- Open Settings as a proper page within the existing application shell, not a long overlay/modal. Reuse the existing page navigation mechanism and shared header/footer.
- Preserve the existing myLexiGo logo, `Mandarin (中文)` label, help control, thin green header divider, navy headings, white background, and green action styling. Use the same typography, spacing, borders and icon style as the other application pages.
- Display the page heading `Settings` in the same style as other pages. Provide the usual back navigation to the prior screen. Omit the redundant Settings gear while already on Settings, without shifting or breaking the rest of the shared header. Preserve the six existing bottom navigation destinations and existing navigation behavior; do not invent a Settings tab.
- Keep content inside the viewport, with ordinary page scrolling only as needed. Avoid nested scrolling, horizontal overflow, clipped labels, excessive padding and large empty gaps. On desktop reuse the existing responsive shell/content widths; do not stretch the form unnecessarily.

### Accordion layout (top to bottom)

| Section | Heading | Collapsed summary | Suggested icon |
|---|---|---|---|
| Account | `Sign in` when signed out; `My account` when authenticated | `Manage your Mandarin account` or accurate current account status | Person outline |
| Backup | `Backup & recovery` | `Protect and restore local Mandarin data.` | Database/backup outline |
| Dictionary | `Dictionary synchronization` | Actual synchronization status and actual pending count | Refresh arrows |
| Pronunciation | `Personal pronunciation rules` | `Customize your sound clues.` | Speaker outline |

Use rounded, lightly bordered cards, consistent navy text, green outline icons, a right-side chevron and a subtle light-green expanded heading. Make the entire header a tappable disclosure control. The application logo appears only in the shared header; do not repeat it in the account card. The visual reference shows `Mandarin account`, a Settings gear and an example count of 14; these are overridden by the requirements above. Do not hard-code 14 or any other queue count.

## 4. Accordion state and interaction

- Use a single presentation-state value (for example `activeSection: 'account' | 'backup' | 'dictionary' | 'pronunciation' | null`). This is not an authentication or database field.
- On each new entry into Settings, initialize the active section to `account`. Signed-out users see Sign in expanded; signed-in users see My account expanded.
- Opening a different section closes the previously expanded section in the same update. Clicking the current expanded section closes it; zero expanded sections is valid. Never allow two sections to be expanded simultaneously.
- Use the stable section key `account` independently of the heading text, so authentication state changes do not create duplicate sections or reset unrelated state.
- Authentication callbacks, invitation flows and recovery links must continue to reveal the appropriate account UI when necessary; preserve existing callback handling and security behavior. Ordinary status refreshes must not unexpectedly reset the selected accordion or interrupt typing.
- Collapsing a section must not save, submit, restore, enroll, synchronize or otherwise mutate application data. Do not lose an unsaved pronunciation edit merely because another section is opened; preserve drafts in the existing UI state where feasible without persisting new sensitive information. Keep existing security handling of credentials; never persist passwords as accordion state.
- Use accessible native buttons or equivalent disclosure semantics, `aria-expanded`, appropriate accessible panel associations, keyboard activation, visible focus, and hidden inactive panels that cannot receive tab focus. Ensure usable touch targets and a logical reading order.

## 5. Section contents — reuse current functionality

### A. Sign in / My account

Signed out:
- Heading `Sign in`, simple person icon, no duplicate logo.
- Brief explanation that learning data stays in this browser and signing in or switching accounts does not switch the local learning profile. Preserve the existing shared-device disclosure rather than implying account-isolated local learning data.
- Existing opt-in `Keep me signed in on this device` setting, unchecked by default for new sessions, subject to existing session logic.
- Official Google button artwork and Google-first ordering. Retain existing email/password inputs, sign-in action, confirmation/resend and password-recovery controls. Keep secondary recovery controls compact and expandable as in the reference.
- Keep validation, error messages, loading state, focus management, OAuth/PKCE and callback processing intact.

Signed in:
- Heading `My account`. Reuse existing account identity, membership state, invitation acceptance, remembered-device/tab-only controls and sign-out. Keep the existing distinctions between signed-in, uninvited, invited, enrolled and revoked states. Do not create new enrollment functionality or imply membership just because authentication succeeded.

### B. Backup & recovery

- Retain the existing dedicated My Data / backup and recovery experience and all current backup preview, export, restore, confirmation and error behavior.
- Provide its existing entry action within this accordion. Reuse the original backup screen rather than building a competing backup implementation. Do not initiate backup/restore merely by expanding the panel.
- Any displayed last-backup status must be sourced from existing actual state; do not invent dates or persistence features.
- Preserve version 1 backup compatibility and exclusion of session tokens. Do not change the format or schema.

### C. Dictionary synchronization

- Show the actual paused/available status and actual pending count from the existing summary, including zero when appropriate. The owner's production device previously displayed 14 pending; the local preview displayed zero. These are distinct browser origins/profiles and must not be conflated or copied.
- Inside the accordion, retain the current read-only lookup/submission status, waiting/retrying/held counts, device totals, and relevant explanations. Keep diagnostics such as the sync build identifier unobtrusive within this section.
- Preserve the current hosted queue-processing-off gate. No new claim, submit, scan or processing action may bypass existing guards. Opening Settings, expanding a panel, signing in or switching accounts must not trigger queue processing.

### D. Personal pronunciation rules

- Reuse the existing textarea, rule syntax and explanatory text, `Save personal rules`, and `Use previous built-in clues` action.
- Preserve tone-insensitive matching, the current fallback behavior, empty-rule semantics, per-word manual override precedence, and existing application to old/new vocabulary. Personal rules remain personal and must not be sent to the shared dictionary as a consequence of the redesign.
- No rewrite of rule parsing, storage or individual-word overrides is in scope.

## 6. Implementation sequence

1. Inspect and document the existing entry/exit behavior and reusable components.
2. Replace the Settings modal presentation with the shared page shell, retaining navigation context and callback compatibility.
3. Implement one accordion-state owner and integrate the existing section renderers and handlers without duplicating listeners or business logic.
4. Apply responsive styling using existing tokens/classes and real brand assets. Keep the Google sign-in branding unchanged.
5. Add focused regression tests for navigation, accordion state and preserved function wiring. Run the existing learner/server tests, relevant build, syntax checks and `git diff --check`.
6. Open the local preview and produce screenshots for owner review. Do not deploy or start the Supabase pilot.

## 7. Acceptance criteria

- Settings opens as a coherent app page from the existing gear; the heading is Settings; no redundant gear or duplicate logo appears on that page. Back and bottom navigation return to the proper existing destinations.
- At entry, only Sign in (or My account if already authenticated) is expanded. Clicking Backup, Dictionary, or Pronunciation closes the account panel; switching between every pair maintains at most one expanded panel. Clicking the open header collapses it. Leaving and re-entering resets the default to the account panel.
- At 360, 390, 768 and 1280 CSS pixels, content is readable, controls are reachable, and there is no horizontal overflow or nested Settings modal scroll. Inactive headers are compact; all four headings should fit on a typical phone when collapsed. Expanded content may naturally require page scrolling on short viewports.
- Keyboard and screen-reader disclosure semantics, focus, validation messages and navigation work. No hidden inputs remain in the tab order.
- Existing Google/email/recovery and membership states are reachable through the new layout; use synthetic/mock flows only for this task, unless separately authorized. No real credentials required.
- Backup/recovery entry and existing controls work as before. Personal pronunciation saves/reset and per-word precedence behave unchanged; opening and closing sections does not accidentally save or discard an unsaved edit.
- Synthetic pending queue and learning snapshot survive Settings interactions, sign-in/sign-out simulation and account switching without processing or reassignment. Actual counts are rendered dynamically. No local owner profile is imported, reset or replaced.
- Existing regression suite and build pass, or report baseline/new failures explicitly; do not claim success without test evidence.

## 8. Deliverables for visual approval

Return a concise implementation report with changed files, test commands/results, unresolved issues, and exact local preview URL. Capture screenshots using synthetic data at minimum for:
- phone, initial Sign in expanded;
- phone, Backup expanded;
- phone, Dictionary expanded (show a synthetic nonzero queue);
- phone, Pronunciation expanded;
- phone, all collapsed;
- desktop, initial Settings;
- authenticated My account state (synthetic).

Suggested screenshot destination: `artifacts/settings-redesign/`. Provide actual paths and confirm whether screenshots were generated. Report any deviations from the visual reference and written requirements for the owner's review. Do not represent the proposed reference as an actual implementation screenshot.

## 9. Explicit release boundaries

Authorization covers local UI implementation and local/synthetic testing only. Do not deploy to production, change live Supabase (including migrations, Auth configuration, accounts, invitations or Edge functions), start the isolated pilot, enroll accounts, process the owner's pending items, change database schemas, or alter the owner's existing production/phone learning data. Do not commit/push unless separately requested. Preserve unrelated Mamie work and the existing dirty checkout. Real OAuth, email delivery, gateway and physical-phone validation remain separate release gates.

**END OF SPECIFICATION**
