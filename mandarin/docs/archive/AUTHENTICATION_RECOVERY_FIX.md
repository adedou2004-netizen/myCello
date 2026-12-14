# myLexiGo Mandarin — Authentication diagnosis and recovery fix

**Priority:** P0 — commercialization blocker  
**Date:** December 12, 2026  
**Archived disposition:** The [recovery results](../AUTHENTICATION_RECOVERY_RESULTS.md#owner-production-verification) record December 12 owner acceptance on production Android. The original requirements and observations below describe the task before that verification.

## 1. Objective

Diagnose and repair the deployed Mandarin application's authentication and password recovery workflow. Deliver a reliable, understandable experience on Android Chrome and desktop browsers while preserving the existing shared sign-in identity and local learning architecture. This is a targeted repair, not an authentication redesign or a migration of learning data.

## 2. Observed evidence

- On Android Chrome, email/password sign-in displayed “Could not sign in. Check your account details.” The validity of the entered credentials has not been established.
- A password reset email was received and its link returned the user to the application's Settings screen.
- The callback displayed “Sign-in could not be completed. Start again in this tab.” No create-new-password screen appeared.
- The recovery instructions say to copy the confirmation or reset link and open it in the same tab. The user initially pasted the link into the recovery email field, demonstrating a UX ambiguity.
- Chrome's tab count increased from five to seven during testing. Cross-tab storage is a hypothesis, not a confirmed cause. Same-tab recovery has not been conclusively verified with a fresh unused link.
- The latest screenshot shows both generic error messages. Google sign-in has not been verified in this session.
- The “Keep me signed in on this device” checkbox was unchecked in the screenshots. Its relationship to the failure is unknown.

## 3. Phase A — Investigate before changing code

1. Inspect repository instructions, current branch, git status, application root, authentication modules, deployment configuration, Supabase client initialization and installed SDK version. Preserve unrelated uncommitted changes. Do not reset or clean the working tree.
2. Identify the deployed custom-domain origin and base path, the actual shared Supabase identity project, callback routes, recovery redirect target, email template and authentication configuration. Check that production and local configurations are consistent where appropriate. Do not expose secrets or change shared settings blindly.
3. Trace `resetPasswordForEmail`, the configured auth flow (PKCE or implicit), the storage adapter and verifier lifetime, `detectSessionInUrl`, any explicit `exchangeCodeForSession` or `verifyOtp` calls, auth state listeners, callback parsing and URL cleanup. Check for duplicate exchanges, callback routing races, multiple client instances, listener registration timing and recovery state being overwritten by generic sign-in logic.
4. Examine how the keep-signed-in setting changes storage and session persistence. Determine whether it prevents recovery across tabs or causes storage to be cleared before the callback is handled. Check expiry, consumed links, email client behavior and redirect errors as separate possibilities.
5. Inspect existing logs or reproduce with a disposable test account, using fresh links. Capture the actual sanitized error code and relevant execution path. Never log passwords, full reset URLs, authorization codes, tokens, PKCE verifiers or personal email addresses.
6. Compare the intended implementation with official Supabase documentation matching the installed SDK. Useful starting points: https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail and https://supabase.com/docs/guides/auth/sessions/pkce-flow . Verify applicability to the actual configuration.
7. Record the confirmed root cause, or explicitly label remaining hypotheses and blockers. Do not assume that PKCE is the cause just because another tab was opened.

## 4. Phase B — Implement the smallest robust fix

### Recovery request
- Prefill the recovery email from the sign-in form, while permitting edits.
- Label the field clearly as an email address; validate format and prevent URLs being submitted there.
- Provide a clear send-request state, prevent duplicate submissions, and show a neutral confirmation that does not disclose whether an account exists.
- Remove instructions requiring customers to copy URLs or understand Supabase. Normal email link clicking must work for supported browsers.

### Recovery callback
- Implement one authoritative callback handling path compatible with the actual configured flow and SDK. Avoid competing automatic and manual code exchanges.
- Ensure recovery is correctly identified and handled before normal sign-in redirects or generic error states can replace it.
- Handle a fresh recovery email opened in another tab of the same browser profile, regardless of keep-signed-in preference. If the current flow cannot meet this requirement safely, evaluate a supported recovery-specific token-hash/OTP verification approach or another documented solution. Do not weaken PKCE globally or bypass authentication controls. Changes to shared email templates or shared identity configuration require explicit impact analysis and user authorization before applying them to production.
- Handle missing, expired, invalid, already-used and failed-verification links with understandable guidance and a way to request a fresh link. Never treat an unverified URL parameter as proof of identity.
- Keep recovery credentials out of logs, analytics and persistent learning records; remove sensitive callback URL parameters after processing as appropriate to the SDK.

### Create a new password
- Display a dedicated recovery state or screen using the existing design, accessible only after a valid recovery authentication context is established.
- Include new password and confirmation, show/hide controls, clear policy validation and submission feedback. Use the configured server password requirements rather than inventing a conflicting policy.
- Update the password through the authenticated Supabase API (`updateUser` where appropriate). Do not store the password locally.
- On success, show an explicit confirmation and a clear route to normal sign-in or the existing signed-in flow, consistent with the existing shared session policy. Do not accidentally grant application entitlements merely because a recovery session exists.
- Clear stale sign-in/recovery errors on new attempts and transitions. Provide actionable user-facing errors and safe developer diagnostics; avoid account enumeration.

## 5. Architecture and data protection

- Preserve the existing shared identity project, authorization and licensing boundaries, existing Google and email/password paths, and intended session persistence behavior.
- Keep auth session state separate from learning state. Do not clear browser storage globally, delete IndexedDB, reset learning data, or migrate learning records to server accounts as part of this fix.
- Preserve vocabulary, personal pronunciation hints, lessons, vocabulary cards and references, Memory Palace pins, FSRS/SRS state, quiz history, unfinished practice and synchronization queues. Inspect actual storage names and backup implementation; these are functional invariants, not asserted table names.
- Signing in, signing out, recovering a password and switching accounts must preserve the current browser-local learning model. Do not change data ownership behavior in this task. Ensure existing synchronization and privacy controls continue to apply.
- No unrelated feature work, UI redesign, schema migrations or destructive operations. Preserve existing mobile navigation and Settings styling.

## 6. Implementation sequence

A. Inspect and reproduce; write a short root-cause report.  
B. Add targeted regression tests and repair callback/storage/state handling.  
C. Improve recovery request and password-entry UI.  
D. Run existing tests, type checks, lint and production build using actual repository scripts.  
E. Test local or preview deployment and prepare production verification instructions.  
F. Report changed files, results, configuration dependencies and remaining manual verification. Do not deploy, push, change live shared identity settings or modify production users without authorization.

## 7. Acceptance criteria and test matrix

Use a disposable test account and fresh reset links for each independent recovery test. Where real email/mobile testing is unavailable, mark it NOT RUN rather than passed. Do not use the owner's live account for password changes without permission.

| Test | Required result |
|---|---|
| Valid email/password sign-in | Existing authorized account signs in normally |
| Incorrect credentials | Safe actionable error; no crash or unrelated callback error |
| Google sign-in | Existing OAuth behavior works; no regression |
| Recovery request | Valid email accepted; URL input rejected; understandable confirmation |
| Fresh link, same tab | Verified callback opens new-password UI |
| Fresh link, different tab in same profile | Verified callback opens new-password UI |
| Android Chrome, direct email link | Recovery works without manual URL copying |
| Desktop, direct email link | Recovery works without manual URL copying |
| Keep signed in on/off | Repeat recovery with both settings; normal session persistence remains correct |
| Expired/used/malformed link | Safe explanation and option to request new link |
| Missing verifier if applicable | Safe failure or supported recovery path; no security bypass |
| Password mismatch or policy failure | Clear error; recovery screen stays usable where valid |
| Successful password update | Success confirmation; new password works on subsequent normal sign-in |
| Old password after successful update | No longer authenticates |
| Refresh/back during callback | No duplicate exchange or misleading success; safe retry if required |
| Different browser/device | Supported behavior documented and tested; clear recovery guidance if unsupported |
| Unauthenticated access to password recovery form | Cannot update another user's password or bypass verification |
| Learning data regression | Before/after comparison confirms no loss through sign-in, sign-out, password recovery and switching accounts |
| Dictionary synchronization | Existing access controls and queue behavior preserved |
| Existing application checks | Build, type checks and relevant existing tests pass, or pre-existing failures documented |

For learning data, use a test fixture or backup and compare record counts plus representative records/relationships, not only UI visibility. Never clear the user's real browser data as a troubleshooting shortcut.

## 8. Required final report

Return:
- Confirmed root cause with evidence, or unresolved diagnostic limitations.
- Files changed and rationale.
- Any shared identity or deployment settings needing owner action, exact safe steps and expected impact on other applications.
- Test results individually marked PASS / FAIL / NOT RUN, with relevant evidence.
- Remaining manual Android and desktop test instructions, if any.
- Any risks, assumptions or deviations from this specification.
- Git status and deployment status. Do not claim that production is fixed based solely on a local build.

Do not stop after diagnosis if a safe local fix can be implemented. Do stop before unauthorized production changes or destructive actions. Keep the work focused on this blocker.

**END OF SPECIFICATION**
