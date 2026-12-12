# Authentication recovery diagnosis · December 12, 2026

The dedicated Cloudflare learner serves at `https://mylexigomandarin.mamielemonde.com/` and uses the shared Supabase project `dbqrenlvinqheyjppxby`. The served `dictionary-auth.js` matched the checkout before changes. The repository uses a custom REST client with one explicit callback handler. The existing rollout record documents the dedicated `/?mycello_auth=recover` allowlist entry. The phone report confirms that an email link reached the learner. The public Auth settings endpoint returned HTTP 200 with email and Google enabled, signup disabled, and automatic email confirmation off. That endpoint omits the private recovery template and exact password policy. Those two settings were not independently inspected. [Existing rollout](HOSTED_DICTIONARY_ROLLOUT_RECORD.md)

The confirmed defect is tab-bound recovery state. The recovery request sends an S256 challenge to `/auth/v1/recover`. The only matching verifier was written to `sessionStorage`, regardless of the keep-signed-in choice. Reproducing with two synthetic tabs on the deployed client source showed that the receiving tab throws locally before calling `/auth/v1/token?grant_type=pkce`. The Settings callback replaces the explanation with a generic sign-in error. An intervening password sign-in could also remove the pending recovery record in the original tab. The production phone's specific cause remains unconfirmed. An expired or consumed link, a missing or mismatched verifier, or a provider redirect error could reach the same generic UI. A project-wide log sample returned 11 aggregate `invalid_credentials` events and no attributable recovery error. It does not establish the validity of the supplied password or identify the phone attempt. [Supabase PKCE flow](https://supabase.com/docs/guides/auth/sessions/pkce-flow) · [Auth error codes](https://supabase.com/docs/guides/auth/debugging/error-codes)

## Local repair

The repair retains PKCE and the existing recovery redirect. The one-hour recovery verifier uses a separate origin-local key, available across tabs in the same profile. A browser lock serializes the exchange. Success consumes the verifier and a stale provider link leaves a newer valid request available. A browser without Web Locks uses the requesting tab's session storage. The verified recovery session stays in memory, and the URL is cleaned before the app waits for learning data. The page sends origin-only referrers so callback values are excluded from subsequent resource referrers. Google, confirmation and ordinary sign-in retain their existing handling. [Supabase recovery API](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail)

Settings prefills the recovery email, validates it, shows request progress, and confirms delivery conditionally. Recovery requires a verified session before showing two password fields and a visibility control. The shared project's server policy remains authoritative and safe error codes drive policy feedback. A successful update signs out the recovery context and directs the customer to normal sign-in. The regular authentication and membership paths continue to govern dictionary access. [Email template reference](https://supabase.com/docs/guides/auth/auth-email-templates) · [Password security](https://supabase.com/docs/guides/auth/password-security)

The fix does not write to learning storage. The Chromium fixture compares the complete `mandarinAppV2` snapshot and the `myCello-learning` IndexedDB checkpoint, including vocabulary, central references, pronunciation hints and rules, lessons and membership, review state, palace pins, quiz history, unfinished lesson practice, and queued vocabulary. The version 1 backup format and separate `myCelloCapture` draft store retain their existing behavior. [Storage and recovery](ARCHITECTURE.md#transfer-and-privacy)

## Acceptance results

| Case | Local result | Live or physical-device result |
| --- | --- | --- |
| Existing email/password sign-in | PASS, synthetic authorized accounts | NOT RUN |
| Incorrect credentials | PASS, actionable error in Chromium | NOT RUN |
| Google sign-in | PASS, simulated PKCE redirect and exchange in Chromium | PASS, owner confirmed Google sign-in and active membership on production Android |
| Recovery request | PASS, prefill, URL rejection, duplicate-submit guard and neutral confirmation | PASS, owner confirmed real recovery on production Android |
| Fresh link in same tab | PASS, Chromium synthetic email link | NOT RUN with real email |
| Fresh link in another tab of same profile | PASS, Chromium synthetic email link | NOT RUN with real email |
| Android Chrome direct email link | NOT RUN on physical Android in local testing | PASS, owner confirmed the Android recovery flow |
| Desktop direct email link | PASS, Chromium loopback email fixture | NOT RUN with real email |
| Keep me signed in on and off | PASS, both recovery choices and separate normal session persistence | NOT RUN on owner device |
| Expired, used and malformed links | PASS, synthetic provider rejection, used-link replay and malformed input | NOT RUN with real email |
| Missing verifier | PASS, no exchange or password form for an unrelated browser storage context | NOT RUN on a second physical device |
| Password mismatch and server policy | PASS, local mismatch and synthetic `weak_password` response | NOT RUN against the shared password policy |
| Successful update and subsequent sign-in | PASS, mock server enforces the changed password | PASS for password creation on Android. Subsequent email/password sign-in was not separately reported. |
| Old password rejected | PASS, mock server | NOT RUN against shared Auth |
| Reload and Back/Forward | PASS, Chromium history checks and no duplicate exchange | NOT RUN with real email |
| Different browser or device | PASS, isolated storage fixture rejects the link with guidance | NOT RUN on a separate physical device |
| Unauthenticated password update | PASS, rejected without reaching the update endpoint | NOT RUN against shared Auth |
| Learning data | PASS, snapshot and IndexedDB comparison through recovery, sign-in, sign-out and account switching | PASS, owner confirmed vocabulary, lessons and SRS progress were preserved |
| Dictionary controls | PASS, full suite and browser checks keep the queue idle and recovery isolated | NOT RUN using the owner's account |
| Build and project checks | PASS, 142 Node tests, local Pages build, JavaScript syntax, and diff whitespace. No standalone lint or type-check script is defined. | NOT RUN as a hosted release |

## Approval and real-email verification

The owner approved publishing the corrected learner on the existing production origin and chose Android verification there. Preserve the shared project, current callback allowlist, email template, password policy, provider settings, and enrollment and dictionary processing gates. The owner will enter credentials and request recovery herself. [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates) · [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

### Pre-release rollback baseline

Recorded before the December 12 release. Production Git commit `3a27018711a9f24f82d9fdbaeb21b6bf25a2f3af` corresponds to Cloudflare Pages deployment `953e1b58-804a-4250-adf0-67b23fcae596`. The production and immutable URLs served the same HTML, `dictionary-auth.js`, and `dictionary-settings.js`. The production HTML SHA-256 was `6b84817abfba999a84f7cb2d50ffdd8f973be6f61a3d958a9f72aeab5040aea6`. A local copy and SHA-256 manifest of all 21 allowed public build assets is under `artifacts/auth-recovery-production-baseline/`. To roll back the site if authorized, select that prior production deployment in the existing Cloudflare Pages project and match the public HTML and auth asset checksums afterward. [Immutable production baseline](https://953e1b58.mylexigomandarin.pages.dev/) · [Cloudflare rollback procedure](https://developers.cloudflare.com/pages/configuration/rollbacks/)

### Android phone acceptance

1. Open the existing learner URL in the normal Android Chrome profile that holds the learning data and reload. In **Settings → Backup & recovery**, export a private backup. Note a few saved words, a lesson, review or Quiz progress, Memory Palace pins, and pending dictionary counts for comparison. Preserve the original browser storage.
2. In **Settings → Sign in**, sign out first if necessary. Enter the current email and password and confirm the account appears under **My account**. Sign out again before recovery.
3. Open **Forgot your password?**, check the email address and tap **Send reset email** once. Open the fresh email and tap its link directly. Use regular Chrome in the same browser profile if the mail app offers an in-app browser. A new tab in that profile should open **Choose a new password**. Enter and confirm a new password, tap **Set password**, and confirm the success message.
4. Sign in with the new password, then sign out. Tap **Sign in with Google** and select the approved existing Google identity. Confirm that it returns to Mandarin and shows the expected account and membership.
5. Reopen the learning items and compare the dictionary counts with the baseline. Keep the backup on the device and leave queue processing paused. If something fails, record the visible message and the step. Keep passwords, email links, and tokens private.

### Android membership follow-up

On December 12 the owner confirmed that password recovery and new password creation worked on Android. After sign-in, Settings displayed “Membership could not be checked. Try again.” The three account requests observed at 11:28, 11:30 and 11:33 a.m. Toronto time returned HTTP 403 from deployed `vocabulary-intake` v9. The matching Auth user requests returned HTTP 200. The Edge source and request path place the denial at the pilot check, whose response is “This account does not have access to the dictionary pilot.” The HTTP status was logged. The response body was identified from the deployed handler because these logs omit bodies.

Privacy-preserving comparisons showed that the requests used the same confirmed shared Auth identity, separate from the one active Mandarin member. A scoped database check found no Mandarin membership or Google identity on the requesting account. The Mandarin product uses `public.man_members` and `get_man_account_status(p_auth_user_id uuid)`. The RPC returned `not-enrolled` for the requesting subject. The active member has a linked Google identity, and the RPC returned `enrolled` using the `service_role` execution path. The RPC remains unavailable to `anon` and `authenticated` browser roles.

The `auth-recovery.2` client distinguishes pilot denial, successful membership results including `not-enrolled`, and technical failures. The regression uses the existing handler to reproduce the pilot response and verifies that the client retains the signed-in session across these outcomes. The owner approved releasing only the message correction. [KI-025](KNOWN_ISSUES.md#ki-025--membership-check-disguises-pilot-access-denial)

### Owner production verification

The owner confirmed on December 12 that Google sign-in works on production Android, the approved account shows active Mandarin membership, password recovery works, and existing vocabulary, lessons, and SRS progress are preserved. This closes the reported authentication issue. The owner’s report covers the successful sign-in path. The pilot-denial message is covered by the local regression test. [KI-024](KNOWN_ISSUES.md#ki-024--password-recovery-fails-after-following-the-reset-link)
