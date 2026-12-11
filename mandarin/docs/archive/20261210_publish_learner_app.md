# Publish redesigned Mandarin learner application

Intended repository destination: `mandarin/docs/active/20261210_publish_learner_app.md`

## Objective
Publish the current redesigned learner application to the exact existing production origin used by the learner. Avoid further database cleanup or architectural changes.

## Established release baseline
Based on the previous agent report: zero database migrations are required for the currently configured learner build; 119 local tests passed; the production TRUNCATE correction is already applied. Registration and hosted dictionary synchronization are disabled and the account callback is unset. A November 17 learner backup passed importer validation, and a prior restore on the custom domain was recorded as successful. A current Supabase restore point and separate Storage backup were not verified.

## Execution
1. Confirm the user has exported a fresh learner backup from each browser/origin containing important current learning data. If not confirmed, stop before publication and request that specific action. Do not overwrite browser data or import an old backup automatically.
2. Identify the exact current production URL/origin and established deployment workflow from repository configuration and existing release documentation. Preserve the same scheme, hostname, port and application path/base configuration; do not switch to a different GitHub Pages hostname or custom domain. Preserve browser storage namespaces, database versions and service-worker compatibility.
3. Record the current production build/commit and a practical frontend rollback procedure. Preserve the previous release artifact or reproducible revision. Do not reset unrelated local changes or commit credentials.
4. Build the current redesigned learner app using the established project workflow. Reuse completed test evidence; run the release build and narrowly scoped checks needed for the exact revision being published. If a material build failure occurs, report it rather than starting a broad audit.
5. Confirm release configuration leaves registration and hosted dictionary sync disabled and the account callback unset as established. Use existing published catalog and media. Apply no database migrations, make no Supabase writes or Storage changes, and do not alter Mamie Lemonde.
6. Publish using the established deployment mechanism. Verify the deployment succeeded and the exact production URL serves the intended revision, with assets loading and no obvious startup errors. Do not claim authenticated or device-specific checks that were not performed.
7. Report production URL, deployed revision, rollback revision/procedure, build/check results and remaining manual validation. Stop after deployment; do not initiate additional cleanup.

## User acceptance checks
On the usual cellphone/browser, confirm My Words, lessons and review progress, Memory Palace images and pins, one vocabulary card and audio playback. Check that any queued vocabulary remains available. If a serious regression occurs, preserve current learner data and use the previous frontend release; do not automatically restore an old learner backup or clear browser storage. A frontend rollback alone may not reverse browser-data changes, so retain the fresh backup.

## Acceptance criteria
- Same production origin and existing application route.
- New learner frontend published and verified, previous frontend recoverable.
- Fresh learner backup confirmed before publishing.
- No database migrations, data deletions, Storage changes, membership changes or unrelated deployments.
- Clear distinction between verified hosted checks and pending personal device checks.

## Production release record

**December 10, 2026 · Published and verified · Personal-device acceptance pending**

The owner confirmed fresh learner exports before publication. The redesigned learner is live at [mylexigomandarin.mamielemonde.com](https://mylexigomandarin.mamielemonde.com/) on the existing HTTPS root route. The Pages project is `mylexigomandarin`, production branch `main`.

| Release evidence | Verified value |
| --- | --- |
| Production deployment | `6babc9b0-23cb-4482-881a-537a665ad68a` · [Immutable deployment](https://6babc9b0.mylexigomandarin.pages.dev/) |
| Exact release source | `2b0d1eb29930f88bb87871300fcbefd812e02ed1`, committed in the isolated release checkout. The source includes the current production vocabulary-card request and the redesign's learner files. |
| Served HTML SHA-256 | `3d5127199f98ecbc7e4c75ba59f62d2f864f6bf31f47727a49fcc608c58432b8` |
| Previous production deployment | `f7e51f19-4b46-4c0e-84a0-83d862fb5752`, source `2e0c591ddb642422335d58d5765144109429782d` · [Previous artifact](https://f7e51f19.mylexigomandarin.pages.dev/) |

The release build and all three Pages tests passed. Production HTML and 18 static assets matched the tested artifact byte for byte. A fresh simulated browser started without observed errors and loaded the published catalog over HTTPS (28 lessons and 338 memberships). The account callback remains unset and registration and hosted dictionary sync remain disabled. Direct Cloudflare upload kept the separate GitHub Pages site unchanged. No personal browser data, database, Storage, membership, or deployment configuration was changed.

For frontend rollback, open the existing Cloudflare Pages project's Deployments list and select **Rollback to this deployment** on the previous production entry above. The separate GitHub Pages origin is not the rollback target. Keep the owner's fresh learner backups and run the personal-device checks in this brief before closing the release.

END OF SPECIFICATION
