# myCello — Hybrid Local Storage and Optional Cloud Synchronization

**Document type:** Architecture proposal (Markdown)

**Status:** Design discussion — **not approved for implementation**

**Date:** 2026-11-17

## 1. Purpose

Define a hybrid storage strategy for myCello that supports local, responsive Mandarin learning while keeping personal data private. Larger learning assets may be downloaded as needed. Cloud synchronization is optional and should not be necessary for daily practice.

This document describes a **proposal**, not a claim that the current application or Supabase database already implements it. Preserve existing working features and data until the implementation plan has been reviewed.

## 2. Principles and existing decisions

1. **Private by default.** Personal lessons, reader-specific example sentences, notes, practice history and progress are private. They must not be published as shared dictionary content automatically.
2. **Offline-capable everyday practice.** Core personal vocabulary, lesson metadata, practice state and SRS data should remain available locally after initialization.
3. **Optional cloud service.** A user can opt into authenticated private cloud backup/synchronization; users who do not opt in should still be able to use the application locally.
4. **No unnecessary full duplication.** The local browser does not need to store every large image, book or historical source merely because a cloud copy exists.
5. **User control.** Explicit actions for downloading lessons/assets for offline use, exporting data, restoring backups, and enabling/disabling sync.
6. **Data safety.** No destructive migrations, overwrites, or silent sharing. Preserve stable identities and existing learning history.

## 3. Logical storage model

| Information | Primary everyday location | Cloud role | Offline behavior |
|---|---|---|---|
| Personal vocabulary and local dictionary additions | IndexedDB | Optional private sync | Available locally |
| Lesson metadata and saved lesson vocabulary | IndexedDB | Optional private sync | Available locally |
| SRS state, practice history and review counters | IndexedDB | Optional private sync | Practice writes locally immediately |
| Private reader examples, sentences and notes | IndexedDB | Optional private sync | Available locally if saved |
| Selected reading passages and attachments | IndexedDB/cache if downloaded | Optional private storage | Available only if downloaded |
| Shared Mandarin dictionary | Supabase/public data source, locally cached as appropriate | Shared source of updates | Cached entries can work offline |
| Approved, shared vocabulary card images / mnemonic artwork | Supabase Storage or equivalent, cached on demand | Shared asset source | Available offline only if cached/downloaded |
| User preferences (e.g. pinyin visibility) | localStorage for small settings; IndexedDB if part of synced state | Optional sync if user chooses | Available locally |
| Pending sync operations | IndexedDB | Uploaded when sync is enabled and connectivity permits | Never discard merely because offline |

**Storage semantics:** IndexedDB is the browser's main structured local database, but **not a permanent backup**. Users may clear it, lose a device, change browsers, or encounter storage eviction. Export and verified cloud synchronization are separate recovery mechanisms.

## 4. Recommended user flows

### A. Local-only user

1. Open myCello and initialize the local IndexedDB schema.
2. Download/cache the required shared vocabulary and application resources when connected.
3. Practice and save answers, lessons and progress locally.
4. Optionally download individual readings or large illustrations for offline use.
5. Export a personal backup when desired; clearly explain the risk of browser storage loss.

**No account or cloud sync required.**

### B. User who enables synchronization

1. The user explicitly enables sync and authenticates.
2. On first sync, reconcile local records with the user's authorized private cloud records; do **not** blindly replace either copy.
3. Persist practice results in IndexedDB first, then enqueue a sync operation.
4. Transfer queued changes in the background when the application is open and online, using retry-safe operations.
5. On another device, authenticate and download the required private records into that device's IndexedDB.
6. Fetch larger materials on demand, or download selected lessons for offline access.
7. Show the most recent *confirmed* sync status and any outstanding changes; do not claim a backup is complete until acknowledged.

**Clarification:** "Cloud synchronization" does **not** require a complete local copy of all cloud files. It does require a coherent and durable local working set, plus sufficient metadata to reconcile changes safely.

### C. Offline practice

1. Display locally available lessons and review items.
2. Record attempts and SRS updates in an IndexedDB transaction.
3. Append the corresponding change to a durable pending-sync queue if sync is enabled.
4. Continue without internet.
5. Reconcile the queue on reconnection, without losing or duplicating attempts.

## 5. Proposed data and synchronization requirements

These are requirements for the eventual technical design, **not final table definitions**:

- Stable IDs for dictionary entries, lessons, examples, practice events, images and user-owned records.
- An explicit distinction between shared/public records and private, user-owned records.
- References from private examples to vocabulary entries without automatically publishing the examples.
- Record schema versions and safe local migrations.
- Change identifiers, modification metadata, and **tombstones** for deletions so deleted records do not reappear after syncing.
- Idempotent uploads and downloads, retry handling, and checkpoints or cursors for incremental synchronization.
- A strategy for two devices updating the same item, including how SRS events/history are merged and how conflicting lesson edits are surfaced.
- A separation between structured records and large binary assets; store image references/metadata in the database rather than unnecessarily duplicating files.
- Row Level Security and ownership checks for all private cloud data. Cloud sync is opt-in and should never expose personal user sentences to other learners.
- Clear behavior for logout, disabling sync, deleting local data, deleting cloud data, and account recovery.

**Suggested conflict policy to evaluate:** Keep immutable practice events where feasible and derive review counters/schedules from them; for editable text, detect version conflicts and preserve both versions rather than silently applying "last write wins." This is a proposal requiring review.

## 6. Local storage implementation guidance

- **IndexedDB:** Structured vocabulary, lessons, example sentences, notes, SRS state, practice events, sync queue, download manifest and potentially selected text assets.
- **localStorage:** Only compact, noncritical UI settings. Avoid using it as the primary store for large dictionaries or practice data.
- **Cache Storage / service worker (optional):** App shell and fetched static assets for offline availability, with versioning and cache limits. A service worker is not itself a guaranteed always-running background sync engine.
- **Media files:** Cache or store only the images and readings chosen for offline use; define cache limits and user-visible cleanup controls.
- **Storage durability:** Investigate `navigator.storage.persist()` where supported, but still provide backup mechanisms.

All practice writes must be safe from network delays. Where multiple related local records change together, use IndexedDB transactions.

## 7. Privacy and sharing rules

- Reader-created examples, personally uploaded texts, private lesson content, and learning progress remain private by default.
- A public dictionary entry may be referenced by a private sentence; that link does not change the sentence's privacy.
- Shared vocabulary card images or mnemonic art require explicit approval before publication; **Draft**, **Approved**, and **Rejected** must remain distinct.
- Never infer sharing permission from the fact that an image or entry exists in Supabase or IndexedDB.
- A private local-only user does not have a cloud backup unless they explicitly enable and complete one (or export a backup).

## 8. Interaction and user feedback

Recommended UI information, not necessarily new screens:

- Offline-ready indicator for locally available lessons.
- "Download for offline use" on a reading/lesson, with estimated size if feasible.
- Sync disabled / syncing / up to date / action required states for opted-in users.
- Pending changes count and last *successful* sync timestamp.
- Export/import and restore controls with safeguards against accidental replacement.
- A clear explanation of what happens when the user changes device or clears browser data.

## 9. Implementation stages — proposed, not authorized

1. **Audit the current architecture:** Existing localStorage contract, Capture's IndexedDB draft storage, Supabase tables/storage, existing RLS, links, app references, data volumes, and backup flows.
2. **Confirm the data model:** Identify authoritative fields and IDs; agree on which records are shared, private, local, cached, or synchronizable.
3. **Local repository and migration:** Introduce or extend IndexedDB safely while preserving existing dictionary, lessons, examples, and review history.
4. **Offline support:** Establish core offline practice and explicit download/cache behavior for large assets.
5. **Optional private sync:** Add authentication, secure cloud schema, change journal, reconciliation and error recovery.
6. **Multi-device testing:** Test concurrent edits, offline attempts, deletes, repeated sync, partial failures, import/restore, and reset/reinstall scenarios.
7. **Deployment:** Release only after regression tests confirm existing Capture, quiz, SRS, vocabulary cards and data persistence still work.

## 10. Acceptance criteria

- A local-only learner can practice previously downloaded material without an account or internet connection.
- Answers and progress are committed locally immediately and remain after reopening the app.
- A synced learner can work offline, reconnect, and synchronize without duplicate attempts or lost progress.
- A second device can recover the user's authorized private vocabulary and progress after sync.
- The application does not download all cloud images/books unless explicitly requested or needed.
- Private examples are not visible to other users or inserted into the shared dictionary by default.
- The user can see when changes remain unsynced and can export a backup.
- Existing saved data and approved artwork are not silently overwritten or deleted by migration.

## 11. Unresolved decisions for design review

1. Should **all** private text-based examples and source passages be retained locally, or only selected/cached passages?
2. Is optional cloud sync a paid tier, and what should happen if that subscription stops?
3. What exact shared dictionary subset should be cached by default?
4. How should conflicts on user-edited lessons and examples be resolved?
5. How should the app handle device storage quotas and cleanup requests?
6. What are the existing Supabase table relationships and localStorage/IndexedDB dependencies that must be preserved?
7. Should private cloud data be encrypted beyond provider-side standard storage protections, and what recovery trade-offs would that create?

---

**Implementation status:** No source code, schema, bucket, approval status or user data changed by this specification.
