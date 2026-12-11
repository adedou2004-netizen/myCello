# myCello Mandarin — Vocabulary Verification and Administrator Approval

## 1. Objective

Implement a complete vocabulary submission, verification, correction, approval and publication workflow within the existing myCello administration application.

The administrator must be able to review newly submitted vocabulary and, with a single approval action, publish verified entries to the central Supabase dictionary.

The application must not automatically publish unverified user submissions.

## 2. Inspect the existing implementation first

Before making changes:

- Inspect the current local repository, including uncommitted changes.
- Review the existing administration application.
- Review the database schema, migrations and RLS policies.
- Review the existing vocabulary capture and submission process.
- Review the dictionary synchronization mechanism.
- Review the documentation in `mandarin/docs`.
- Identify any existing functionality that can be reused.

Relevant existing resources include:

- `public.man_entries`
- `public.man_entry_research`
- `public.man_entry_components`
- `public.vocabulary_cards`
- `mandarin/admin/server.cjs`
- `mandarin/admin/dictionary-sync.cjs`
- `mandarin/docs/DATABASE_SCHEMA.md`
- `mandarin/docs/IMPLEMENTATION_PROGRESS.md`

A previous inspection on December 3, 2026, identified 338 entries in `man_entries` and 325 entries in the legacy `mandarin_entries` table.

Treat these counts as historical observations, not current constants.

Use `man_entries` as the intended revised dictionary. Verify the current application cutover before making changes. Do not introduce new dependencies on the legacy dictionary.

Do not create duplicate functionality or replace existing working features.

## 3. Administrator interface

Add a **Vocabulary Verification** section to the existing administration application.

Maintain the existing visual design, navigation, typography and desktop layout.

### Dashboard counters

Display:

- Pending verification
- Ready for approval
- Requires manual attention
- Approved
- Corrected
- Merged
- Rejected

Counters must reflect actual records rather than hardcoded values.

### Filtering and navigation

Provide filters or tabs for:

- Pending
- Ready for approval
- Requires attention
- Approved
- Corrected
- Merged
- Rejected

Include search by Hanzi, pinyin and English meaning.

### Vocabulary review panel

Display the following information when available:

- Simplified Hanzi, prominently displayed
- Traditional Hanzi
- Official tone-marked Hanyu Pinyin
- English meaning
- Entry type
- Part of speech
- HSK level
- Pronunciation hint
- Usage notes
- Submission date
- Verification results
- Verification sources
- Potential existing dictionary matches

Allow the administrator to edit vocabulary information before approving it.

Use existing database field names and structures wherever possible. Do not create redundant columns.

## 4. Administrator Actions

### 4.1 Verify Now

Provide a button that initiates verification of pending vocabulary.

Programmatic verification must check:

- Required fields.
- Hanzi validity and formatting.
- Pinyin formatting and tone marks.
- Duplicate entries.
- Existing dictionary matches.
- Missing information.
- Conflicting information.
- Potential additional meanings for existing entries.

Distinguish programmatic validation from linguistic verification.

Correct formatting does not guarantee that a translation or pronunciation is linguistically correct.

Allow externally researched linguistic verification results to be recorded or imported without requiring a paid AI API.

Verification alone must not publish vocabulary.

### 4.2 Approve & Publish

When the administrator clicks Approve & Publish:

1. Validate the final vocabulary information.
2. Check for duplicates again against the current database.
3. Insert the entry into `man_entries` if genuinely new.
4. Record verification information and sources when available.
5. Record the administrator's approval and timestamp.
6. Associate the submission with the canonical dictionary entry ID.
7. Update the submission status to approved.
8. Make the approved entry available through the existing dictionary synchronization mechanism.
9. Refresh the administration interface.
10. Display a clear success or failure message.

The administrator must not need to open Supabase manually to complete publication.

Where practical, perform related database operations within one atomic transaction.

Do not mark a submission as approved if publication fails.

Repeated approval requests must not create duplicate entries.

### 4.3 Correct & Approve

When a submitted word contains incorrect information, allow the administrator to edit it before publication.

Examples of corrections include:

- Incorrect Hanzi.
- Incorrect pinyin.
- Incorrect tone.
- Incorrect translation.
- Incorrect part of speech.
- Incorrect pronunciation hint.
- Incomplete definition.
- Incorrect classification.

Preserve the original submitted information for auditing.

Record the corrected information, administrator identity and correction date.

After correction:

- Revalidate the entry.
- Check for duplicates.
- Publish the corrected entry or associate it with an existing equivalent dictionary entry.
- Record the corrected status.
- Make the correction available to the learner through the supported synchronization mechanism.
- Preserve original submitted information, administrator identity and correction date.

Prefer correcting valid vocabulary rather than rejecting it unnecessarily.

## 4.4 Merge

When an equivalent dictionary entry already exists:

- Display the submitted word beside the existing dictionary entry and highlight meaningful differences.
- Allow the administrator to select the correct existing entry and approve enrichment of missing information.
- Associate the submission with the canonical entry ID without creating a duplicate.
- Preserve the original submission and review history; record the merged status.
- Reconcile personal vocabulary references without losing learning progress.

Do not merge solely on identical Hanzi. Different readings or genuinely different meanings may require separate entries.

## 4.5 Reject

Reject invalid submissions that cannot reasonably be corrected. Require a reason, such as invalid Hanzi, nonexistent word, incorrect character combination, unverifiable meaning, incorrect information that cannot reasonably be corrected, or other with explanation.

Allow an explanation for the learner, a suggested replacement and a reference to an existing correct dictionary entry. Preserve the original submission, reviewer identity and rejection timestamp. Never publish rejected vocabulary to `man_entries`. Keep it accessible in administration history. Never silently delete personal vocabulary.

## 4.6 Approve Selected

Allow bulk approval only for verified submissions ready for approval. Exclude entries requiring manual attention. Repeat duplicate checks during publication. Report individual successes, merges and failures.

## 4.7 Publication safeguards

Retain the earlier Approve & Publish requirements: explicit administrator approval, final validation, duplicate detection against the current database, insertion or canonical linking, verification sources when available, reviewer and timestamp, submission status and dictionary synchronization. Use atomic transactions where practical; failed writes must not leave falsely approved submissions. Repeated or concurrent requests must not create duplicates. Refresh the interface and report results. No manual Supabase intervention should be needed to finish normal publication.

## 5. Duplicate detection

Reuse existing dictionary matching and pinyin normalization utilities. Compare numbered and tone-marked pinyin, including neutral tone.

| Situation | Action |
|---|---|
| New vocabulary | Insert after approval |
| Identical Hanzi, pronunciation and meaning | Link to existing entry |
| Existing entry with missing information | Propose enrichment |
| Clarification of existing meaning | Propose update |
| Same Hanzi, different pronunciation | Consider separate entry |
| Same Hanzi and pronunciation, distinct meaning | Review as separate sense |
| Ambiguous match | Require administrator review |
| Incorrect information | Correct or reject |

Never overwrite verified dictionary information automatically with unverified submissions.

## 6. Submission storage and statuses

Reuse an existing queue if suitable; otherwise introduce a dedicated table provisionally named `man_vocabulary_submissions`. Include stable submission ID, submitter identifier where available, original and proposed corrected vocabulary, verification results and sources, status, canonical dictionary entry ID, administrator notes, rejection reason, suggested replacement, submission/verification/review timestamps, reviewer identity and synchronization or resolution information.

Suggested statuses: `pending`, `ready_for_approval`, `needs_review`, `approved`, `corrected`, `merged`, `rejected`.

Use constraints, indexes, foreign keys and RLS policies. Keep submitted and approved dictionary information separate. Avoid redundant structures.

## 7. Learner behavior

Allow local practice of pending words, clearly identified as unverified, without publishing them as approved shared dictionary entries.

- Approved: associate with canonical dictionary ID; preserve lessons, correct/incorrect counts, SRS history and Memory Palace associations; prevent duplicates.
- Corrected: notify learner and show correction; preserve progress for minor changes; flag substantial pronunciation, Hanzi or meaning changes for renewed practice while retaining history.
- Merged: reconcile temporary and canonical references; preserve lessons, progress and palace associations; prevent duplicate SRS records.
- Rejected: notify learner, display explanation, suspend active practice and global SRS, show suggested replacement if available; allow acceptance, correction/resubmission or removal. Preserve historical data until resolution. Never silently delete vocabulary.

Respect IndexedDB and backup/restore. Preserve the existing three-successful-lesson-practice-passes rule for graduation into global SRS.

## 8. Daily vocabulary verification

The external ChatGPT automation Mandarin Vocabulary Cleanup runs daily at 7 p.m. Its intended responsibilities are to identify pending/incomplete entries, research pronunciation and meanings, identify possible duplicates, propose corrections, record sources and prepare entries for administrator review. It must not independently approve or publish new submissions.

Provide a documented mechanism to import or record external verification results. No mandatory paid AI APIs. The administrator retains publication authority. Update the external automation separately; application changes do not modify it automatically.

## 9. Vocabulary cards

Vocabulary verification and vocabulary card approval are independent. No illustration is required for dictionary approval. Do not automatically generate or approve cards, replace approved images, change storage paths unnecessarily or modify unrelated Memory Palace functionality. Preserve existing card approval and storage architecture.

## 10. Security and privacy

Only authorized administrators may approve, correct, merge, reject or publish shared vocabulary. Enforce authorization server-side and through database policies; hiding buttons is insufficient. Never expose service-role credentials in browser code. Protect against unauthorized publication, duplicate submissions/approvals, concurrent conflicts, partial writes and access to other users' submissions. Keep personal examples, sentences, information and learning history private; publication must not expose private content.

## 11. Implementation stages

### A — Audit
Inspect existing admin code, schema, submissions, synchronization, authentication/authorization and learner storage. Identify reusable features and discrepancies.

### B — Database and backend
Implement or extend queue, verification status, duplicate detection, approval/correction/merge/rejection transactions and authorization. Version-control migrations. Do not apply untested migrations directly to production.

### C — Administrator interface
Implement real counters, filters, review details, editing, verification results, individual approval, correction and approval, merge, rejection and bulk approval. Preserve existing visual design.

### D — Learner synchronization
Implement status synchronization, canonical reference reconciliation, correction/rejection notices, SRS suspension and progress preservation. Inspect learner identity first. If cross-device notification requires missing authentication or infrastructure, document the dependency and implement supported local behavior without unrelated authentication redesign.

### E — Testing and documentation
Run existing and new tests. Verify administration, vocabulary cards, lessons, Memory Palace and SRS remain functional.

## 12. Acceptance criteria

- [ ] New submissions appear in the administration queue.
- [ ] Administrator can initiate verification and view results.
- [ ] Vocabulary can be edited before approval.
- [ ] One approval action publishes a genuinely new word.
- [ ] Identical submissions do not create duplicates.
- [ ] Incorrect words can be corrected and approved.
- [ ] Submissions can be merged with existing entries.
- [ ] Rejection requires a reason and prevents publication.
- [ ] Multiple verified submissions can be approved together.
- [ ] Failed publication does not leave falsely approved submissions.
- [ ] Repeated approval requests do not create duplicates.
- [ ] Approved vocabulary is available through synchronization.
- [ ] Personal learning progress is preserved.
- [ ] Rejected vocabulary is excluded from active SRS when its status reaches the learner.
- [ ] Unauthorized users cannot publish shared vocabulary.
- [ ] Existing vocabulary cards remain unchanged.
- [ ] No mandatory paid AI API is introduced.
- [ ] Existing application tests pass.

## 13. Documentation and GitHub

Combine this continuation with the existing beginning and save as `mandarin/docs/VOCABULARY_VERIFICATION.md`. Update existing implementation progress and database documentation with completed functionality, database changes, modified files, security policies, test results, limitations, dependencies and local testing instructions. Maintain existing repository structure, avoid unnecessary branches, preserve uncommitted work and do not deploy untested changes.

## 14. Execution instructions

Begin implementation now with the repository and database audit. Proceed incrementally and reuse existing functionality. Prioritize the working administration verification, correction, merge, rejection and publication workflow before advanced learner notifications. Do not stop after planning. Do not repeatedly ask for confirmation on established requirements. Document architectural conflicts; stop only the affected operation if proceeding risks data loss, compromises security or requires an unresolved architectural decision. Continue unaffected work.

Report exactly what was implemented, files modified, database changes, tests, remaining work and instructions for testing locally.

**END OF SPECIFICATION**
