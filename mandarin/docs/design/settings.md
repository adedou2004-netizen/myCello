# Settings

Specification status: Draft — not yet approved or complete.

![Settings design](./settings.png)

Design image: expected alongside this file; original PNG upload pending. The following is a starter specification based on prior documented decisions, not a completed visual audit. Confirm all details against the supplied design.

## Purpose
Configure learning preferences and backup/restore.

## Entry conditions
Open from bottom navigation.

## Interface elements
Preferences and recovery controls; exact layout to confirm.

## Behavior
Confirm pronunciation difficulty, pinyin options, backup and restore behavior.

**Dictionary Synchronization** is part of the existing Settings dialog. It shows queued submissions, provides a read-only scan of active personal vocabulary or a personal backup, and displays central candidates for ambiguous matches. Historical submission requires verification-workflow enablement, a current scan, and specific learner approval. [Recovery and privacy rules](../ARCHITECTURE.md#recovery-and-verification)

## Data
Local preferences and backup inventory; see ARCHITECTURE.md. See [DATABASE](../DATABASE.md) and [ARCHITECTURE](../ARCHITECTURE.md).

## Navigation
Return to learning screens.

## Acceptance criteria
- [ ] Confirm visual reference and all controls.
- [ ] Confirm behavior, data writes, navigation and error states.
- [ ] Obtain explicit specification approval.
- [ ] Verify implementation and real-device behavior where applicable.
