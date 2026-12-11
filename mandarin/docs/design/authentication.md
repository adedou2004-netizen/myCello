# Learner authentication

**Status.** The account flow and membership cutover are implemented and recorded in the [production rollout history](../HOSTED_DICTIONARY_ROLLOUT_RECORD.md). New shared signup and invitation redemption remain closed; the single-account phone pilot and visual design review are tracked separately. The implementation brief is [archived](../archive/AUTHENTICATION_IMPLEMENTATION.md); this file remains a design reference, not an active implementation request.

## Purpose and references

Give approved learners access to their Mandarin account without disrupting local practice or recovery. The first controlled test must accommodate the owner and her son. The custom domain currently supports practice without a sign-in screen.

Use the [canonical design system](../DESIGN_SYSTEM.md), the [official myLexiGo logo](../../design-references/mylexigo-logo.png), and the app's existing labels, form controls, buttons, cards, and status treatments. The [screen index](../SCREENS.md) records visual approval status. No authentication mockup has been approved. The [archived December 9 audit](../archive/AUTHENTICATION_AUDIT.md), [architecture](../ARCHITECTURE.md#approved-application-membership-architecture), and [production rollout record](../HOSTED_DICTIONARY_ROLLOUT_RECORD.md) provide context.

## Proposed layout and interaction

The local preview opens the account section of the [Settings page](settings.md). The shared header carries the official logo. Google sign-in comes first and email/password follows. Backup and restore remain available in their own section. Review the layout, copy, and screenshots before release.

The Google action uses the supplied artwork and colors with a keyboard focus outline. [Google Identity branding guidelines](https://developers.google.com/identity/branding-guidelines)

| State | Proposed behavior |
| --- | --- |
| Signed out | Show the approved sign-in choices and a way back to local practice. |
| Loading or redirecting | Show which action is in progress, prevent duplicate submissions, and announce the status. Recover control after cancellation or failure. |
| Validation, provider failure, or interrupted callback | Associate validation feedback with the relevant input. Give a clear retry or return action and keep focus on useful feedback. |
| Registration or invitation | New shared signup and invitation redemption are currently closed. The approved existing-account pilot has a separate active Mandarin membership. Any broader enrollment policy requires a separate product and security decision; paid licensing remains future work. |
| Signed in with no active Mandarin membership | Explain that Mandarin access is unavailable and surface the approved next step. Local practice and backup remain available. |
| Revoked membership or missing future entitlement | Report inactive membership without promising access. A future licensing policy will distinguish lack of a license from revoked membership. |
| Password recovery | Cover request, expired link, reset, success, and return to sign-in. Password changes affect the shared identity. |
| Signed in and sign-out | Identify the active account, offer sign-out, and return to a clear signed-out state. Remembering a device is opt-in when supported, and the user can return to a tab-only session. Account switching leaves the browser's learning snapshot in place. |

## Responsive, accessibility, and data requirements

Use the design system's device and accessibility checks. Keep primary actions visible and operable on narrow phones and at desktop widths. Verify keyboard order, initial and return focus, status announcements, validation labels, long messages, and provider-button contrast.

Personal learning data stays local with the existing backup and restore flow. Preserve the deployed personal pronunciation rule editor and per-word hints. Account actions must not upload personal data or reassign a device snapshot. Identity uses the shared Supabase project with separate Mandarin app membership. Production signup and invitation redemption remain closed; the approved device pilot and legacy-retirement gates are listed in the [active rollout specification](../active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md).

## Acceptance and owner decisions

- Review the local preview before release. Separate private local profiles and commercial licensing remain follow-up work.
- Verify permitted and unauthorized membership, provider errors and recovery, and sign-out without interrupting local practice. Preserve the established backup/restore baseline and keep the queue idle during ordinary sign-in.
- Real-provider and account-flow design review are separate from implementation; current owner-device pilot checks are in the [active rollout specification](../active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md).
