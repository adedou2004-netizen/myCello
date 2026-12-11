# Settings

Status: The accordion and direct Backup & recovery panel are implemented locally and covered by automated and Chromium viewport checks. The implementation specifications are [archived](../archive/SETTINGS_ACCORDION_SPEC.md) after completion. Product-owner visual acceptance remains pending in [SCREENS.md](../SCREENS.md). See the [visual reference](SETTINGS_VISUAL_REFERENCE.png).


## Purpose
Configure learning preferences and backup/restore.

## Entry conditions
Open from the shared header gear. Settings opens as a learner page with Back to the prior view. The existing six bottom destinations remain available.

## Interface elements
Account, Backup & recovery, Dictionary synchronization, and Personal pronunciation rules share one accordion. The account starts expanded on every entry. See the archived [written implementation specification](../archive/SETTINGS_ACCORDION_SPEC.md) for the accepted interaction contract.

## Behavior
The accordion reuses the [account flow](authentication.md), dictionary status, and the personal pronunciation editor. Backup & recovery exposes export and restore directly. Restore validates the file before asking for confirmation to replace data. Feedback stays in Settings, and the prior learning view reads the restored data on Back without a reload. The hosted queue stays paused.

## Data
The existing version 1 export contains the learning snapshot, including saved reviews, Memory Palaces, pronunciation rules, and queue and receipt metadata. Auth session storage is separate. The format includes limited Capture draft metadata, but restore does not rehydrate that draft or its photo. Existing vocabulary and lesson bundles still merge through the file chooser. See [architecture](../ARCHITECTURE.md#transfer-and-privacy).

## Navigation
Return to learning screens.

## Acceptance criteria
- [ ] Obtain owner visual approval for the local preview.
- [ ] Verify on physical devices when the separate release checks are authorized.
