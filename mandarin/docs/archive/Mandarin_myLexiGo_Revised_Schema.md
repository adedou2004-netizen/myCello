# Mandarin myLexiGo — consolidated design and schema specification

November 25, 2026 · Revision 4 · Design specification, not an implementation report

Supersedes Revision 3 of this document. FSRS and the recognition-based learning status rules are approved. No code, Supabase tables, stored images or Canva pages were changed in preparing this revision. Existing physical database names and runtime behavior remain unverified. The Canva design mandarin_myLexiGo (DAHb11SWcYg) has eight pages; precise Quiz labels and screen behavior still need visual verification from the supplied full-size screens.

## 1. Decisions and remaining questions

| Topic | Status | Contract |
| --- | --- | --- |
| Adaptive scheduling | Approved | Use FSRS locally, retaining scheduling state and review history on the phone. No mandatory fixed interval ladder. |
| Quiz records | Approved | Keep quiz_sessions and individual quiz_attempts. Derive results; do not duplicate them in a quiz_results totals table. |
| Speak and Draw grading | Approved | Learner compares with the reference and self-grades. No external speech or handwriting scoring service is required. |
| Review persistence | Approved | Preserve ordered queue, position and one Undo checkpoint across refresh. |
| Lesson pictures | Approved | Optional for included and personal lessons. |
| Vocabulary Card components | Approved | Structured ordered components, with meaning/sound roles; distinguish verified origins from invented mnemonics. |
| Image field names | Approved direction | Use vocabulary_card_image_path, palace_image_path and lesson_cover_image_path on the appropriate shared records. |
| Pronunciation hints | Confirmed intent; structure proposed below | Learners can draw on sounds from any languages they know. Preserve capitalization. Hints are distinct from official pinyin and translations. |
| French translations and interface | No new requirement | Do not infer French UI or French example translations from the pronunciation-hint requirement. Preserve existing optional French content. |
| Backup scope | Delegated design decision | Include all private content, sessions, scheduling state, review/quiz history and pronunciation hints. Include learning preferences with restore choice. |
| Learned | Approved | Three successful recognition practice passes: recognize the word and recall its meaning. Speaking and writing have independent results and do not gate this label. |
| Established | Approved | Successful recognition and meaning recall in an SRS review after an actual gap of at least 30 days since the preceding review. |
| SRS | Approved | Enrollment badge; can accompany Learned, Established or Needs refreshing. |
| Needs refreshing | Approved | Forgotten during an SRS review. Previously established words recover Established after two later successful reviews on separate days; immediate retries do not count. |
| Retry delay, retention and grading buttons | Proposed defaults | 10-minute relearning step; retention target 0.90; Forgot / Hard / Good / Easy. These are configuration proposals rather than further user approvals. |
| Hear vs Recognition | Unresolved | Verify whether Recognition tests written meaning or listening. Do not silently merge those skills. |

The three successful lesson-practice passes remain the existing graduation rule. Recognition is the approved learning criterion. These application labels do not override FSRS scheduling.

## 2. Architecture and privacy

| Location | Content |
| --- | --- |
| Supabase shared catalog | Dictionary senses, shared Vocabulary Cards, included lessons and published shared palaces/pins. Learners read approved, published content. Drafts stay in the administrative workflow. |
| IndexedDB on the phone | Personal vocabulary and lessons, private examples and captures, private cards and palaces, pronunciation hints, practice, FSRS state, review events, queues, Quiz sessions/results and durable learning settings. |
| localStorage | Small UI preference cache and actual last successful backup timestamp. Not the sole copy of essential learning data. |
| Offline app cache | App shell and shared assets required for the downloaded/offline content. IndexedDB alone does not make uncached shared content available offline. |
| Export ZIP | Portable snapshot of private data, local media, learning settings and scheduler metadata. |

FSRS calculations run in the browser. Neither an external API nor a server-side personal review database is needed. Existing local-only privacy rules continue to apply.

Request persistent browser storage where supported and handle refusal normally. Browser storage remains removable by the learner or operating environment; backup/restore is the recovery route. Treat private images as the main storage-volume concern. Never discard history or approved content silently.

## 3. Shared Supabase records

The table below uses logical names. See the [live schema reconciliation](../design/storageSchema.md) for existing tables, the applied Included Lessons migration, and decisions still open.

| Logical table | Fields and purpose |
| --- | --- |
| MAN_entries | id; hanzi; tone-marked pinyin; meaning_en; optional meaning_fr; shared pronunciation guidance; optional hsk_level; verified_at. Each record is one precise meaning/sense. |
| MAN_vocabulary_cards | id; entry_id; vocabulary_card_image_path; status; approved_at; published_at; created_at; verified_origin; mnemonic; components; example_hanzi; example_pinyin; example_en. Preserve any existing French content. |
| MAN_included_lessons | id; title; optional source_label; sort_order; published_at; nullable lesson_cover_image_path. |
| MAN_included_lesson_words | Compound key [lesson_id, entry_id]; position. |
| Shared palace table | id; title; optional location_label; palace_image_path; status; approved_at; published_at; created_at; optional room note only if the editor/viewer supports it. |
| Shared palace pins | palace_id; entry_id; normalized x and y. Use one documented naming family for palace and pin tables. |

Resolve a Vocabulary Card through the exact entry/sense, not Hanzi alone. Select the current approved, published card deterministically. Enforce at most one current published card per sense through an explicit publication rule.

The card image pointer belongs on the card, not duplicated on MAN_entries. Legacy vocabulary_card_image_path or mnemonic_image_path on entries is a migration input only. Verify consumers, migrate and retain compatibility before retiring anything. Existing approved images and their approval statuses remain protected.

Proposed consistent shared palace names are MAN_memory_palaces and MAN_memory_palace_pins. These are logical targets, not authorization to rename existing production tables without inspection.

### Structured components

Both shared and private cards use an ordered components array:

| Component field | Purpose |
| --- | --- |
| hanzi | Display the component prominently, preserving variant forms. |
| pinyin | Official tone-marked reading when the component has one; optional for non-independent graphic components. |
| meaning_en / optional meaning_fr | Meaning or explanatory gloss. |
| role | semantic, phonetic, both, or visual_mnemonic. |
| explanation | Explain the contribution and any limits of the modern visual breakdown. |

Keep verified_origin and mnemonic separate. A visual decomposition is not automatically historical etymology. Historical claims require reliable verification before publication. A full card includes large Hanzi, official pinyin, meaning, components, a distinct mnemonic and at least one example. Private incomplete cards remain drafts. Generating, saving or exporting an image never approves it.

## 4. IndexedDB stores

| Store | Key and fields |
| --- | --- |
| personal_words | word_key primary key; unique identity_key; nullable entry_id; hanzi; pinyin; meaning_en; optional meaning_fr; shared pronunciation snapshot; saved_at; created_at; updated_at. |
| personal_lessons | id; title; optional source_label; status draft/saved; nullable lesson_cover_image_blob; created_at; updated_at. |
| personal_lesson_words | [lesson_id, word_key]; position. |
| lesson_practice | [lesson_kind, lesson_id, word_key]; success_count; attempt_count; last_practiced_at. success_count records successful recognition-and-meaning practice passes; three passes complete recognition practice for that lesson word. |
| lesson_practice_sessions | [lesson_kind, lesson_id]; ordered word_keys; next_index; nullable reversible last_grade checkpoint. |
| personal_pronunciation_hints | word_key primary key; ordered segments [{text, optional language_tag}]; optional note; created_at; updated_at. |
| srs_state | word_key primary key; enrolled_at; scheduler version; exact scheduler card payload; canonical due_at; calendar projection due_on; last_reviewed_at; correct_count; incorrect_count; optional legacy-compatible interval_days and streak. |
| word_learning_state | word_key primary key; learned_at; established_at; refresh_started_at; recovery_success_dates (at most two distinct local dates). Preserve historical achievements while deriving the current visible status. |
| review_events | id; word_key; session_id; queue_item_id; reviewed_at; rating; scheduler version/settings reference; exact scheduler log and sufficient before/after state for audit and reversal; nullable undone_at. Unique [session_id, queue_item_id] prevents duplicate submission. |
| review_sessions | id; review_on; ordered queue items; next_index; initial_word_keys; nullable last_grade; status; created_at; updated_at. Preserve stable queue-item IDs to distinguish a retry from duplicate submission. |
| quiz_sessions | id; skill; ordered word_keys; next_index; completed_at. |
| quiz_attempts | [session_id, question_index]; word_key; skill; is_correct; answered_at. Index [word_key, skill]. |
| captures | id; word_key; optional lesson_id; source_label; ocr_text (including saved typed text); optional image_blob; created_at; updated_at. |
| personal_examples | id; word_key; optional capture_id; hanzi; pinyin; translation_en; created_at; updated_at. Preserve optional French content where already present. |
| personal_vocabulary_cards | id; word_key; vocabulary_card_image_blob; status; mnemonic; components; verified_origin; example_hanzi; example_pinyin; example_en; created_at; updated_at. Approval changes require learner authorization. |
| personal_palaces | id; name; optional description; palace_image_blob; created_at; updated_at. |
| personal_palace_pins | id; palace_id; exact word reference; normalized x and y. Reconcile legacy entry_id/word_key alternatives without losing sense identity. |
| learning_settings | key/value records containing scheduler version/configuration, proposed retention and relearning settings, pinyin preference and any selected pronunciation-help preferences. |

word_key is the immutable local reference used by schedules, lessons and history. identity_key identifies duplicate vocabulary senses during capture/import. A text edit must not change word_key or detach progress. Deduplication must preserve distinct meanings; do not rely on Hanzi alone or treat a translated gloss edit as a new word automatically.

Private pronunciation hints supplement shared guidance without replacing it. For example, the learner may use lower-case u with a French language label and capital H with an English label. The app preserves the exact case and ordering. Language labels are optional; learners may enter a plain free-text hint. All such spellings are labeled approximations, never replacements for official pinyin. No new French translation fields are required by this feature.

## 5. FSRS scheduling contract

### Local state and history

Use a maintained FSRS implementation through a small adapter. Pin the library version, algorithm version and parameter/settings version. The exact internal card schema depends on the chosen implementation; preserve its full serialized payload instead of recreating only selected fields.

The state generally contains memory estimates such as stability and difficulty, review dates, counters and learning/relearning stage. Some versions contain additional estimates. Do not assume two fields are sufficient for every FSRS version. Recall probability can be calculated from state and elapsed time rather than stored as a permanently current value.

Each grade uses current card state, actual review time, rating and configuration. It produces the next state and a review log. Full history is retained for statistics, migration, audit and possible later model optimization; it is not reread in full for every normal scheduling decision. Start with supported default model parameters. Personalized parameter optimization is optional later work.

### Enrollment, successful reviews and lapses

- A newly enrolled word receives its first review the next local day, preserving the established initial enrollment rule. Subsequent intervals follow FSRS.
- The third successful lesson-practice pass enrolls once; it never resets an existing schedule.
- An explicit Save to My Words enrolls immediately for the next day. Saving a personal lesson adds My Words membership; practice graduation enrolls words that were not explicitly enrolled already.
- Passing a Quiz does not automatically update lesson graduation or SRS.
- A forgotten SRS answer updates the existing memory state and enters relearning. Preserve all prior history.
- Proposed relearning delay: 10 minutes. A retry remains due when the app is closed; the learner need not keep the app open.
- A later success allows FSRS to calculate a new interval. Do not hard-code a promise of returning to the previous interval or resetting to the first fixed ladder stage.
- Proposed ratings: Forgot=Again, Hard=remembered with difficulty, Good=remembered, Easy=remembered very easily. A failure must not be silently recorded as Hard.
- Proposed retention target: 0.90. This is a scheduling setting, not a guarantee or an individual word's mastery score.
- The former 1/3/7/14/21/30/60/90-day ladder is illustrative only. Show the actual next date and interval.

### Intraday due times and calendar counts

Canonical due_at must retain a timestamp to represent a ten-minute retry. The older date-only due_on is insufficient by itself.

Calendar due_on is a projection of due_at in the active local timezone. Rebuild its index/projection when timezone rules require it; never let a stale projection override due_at. Future calendar counts show currently scheduled distinct words, not predicted future answers. Today includes overdue words. Distinguish ready now from a retry due later today so the app does not offer an empty Start action.

Use distinct word counts in daily badges. Track scheduled review events separately from unique words. Show the original session progress (for example 7/20) from initial_word_keys and completed first presentations; place retry progress in a separate small label instead of silently changing 20.

### Transaction, refresh and Undo

Commit the new scheduler state, review event, counters, queue advance/retry and last-answer checkpoint in one IndexedDB transaction. A duplicate submission writes no second event.

A retry is a separate queue item with its own ID and availability time. Do not let the original unique-word queue rule prevent relearning. Shuffle only eligible unanswered items, preserve retry times and keep the last graded item available for Undo.

Undo checks that the current scheduler row still matches the checkpoint's written version. It restores all prior scheduling state, counters and queue changes, marks the associated event undone, and clears the checkpoint atomically. Undone events are excluded from statistics and model-training input. Refresh preserves the remaining delay and checkpoint.

Completed sessions remain available for last-answer Undo while the checkpoint is current. A new day's session reconciles current due state rather than blindly restoring a stale prior-day queue. A stale or concurrent edit cannot be overwritten by Undo.

## 6. Quiz, practice and visible statistics

### Approved learning statuses

These are product rules, independent of the scheduler's memory estimates. Never use FSRS stability or predicted recall probability alone to declare a word Established.

- Learned: three successful recognition practice passes, recognizing the word and recalling its meaning. Record learned_at once. Included lesson graduation and its enrollment remain atomic; explicit prior enrollment does not bypass recognition practice.
- SRS: show as a separate enrollment badge. It can accompany Learned, Established or Needs refreshing.
- Established: a successful recognition/meaning SRS answer after an actual elapsed gap of at least 30 days since the immediately preceding effective review. Use the pre-answer last-review timestamp, not word age, future interval or the interval just scheduled. Record established_at as a historical achievement.
- Needs refreshing: a forgotten SRS answer starts or restarts a refresh episode; preserve learned_at and established_at. Clear its recovery dates on another forgotten answer.
- A previously established word returns to Established after two later successful SRS reviews on distinct local calendar dates following the latest lapse. Immediate retries after revealing an answer do not qualify. Store qualifying local dates so refresh/restart does not double-count a day. These successes occur on the dates FSRS schedules; do not force daily reviews solely to satisfy this rule.
- For words not yet established, clearing a refresh episode must not award Established without the 30-day criterion. Use the same two-distinct-day recovery condition as the consistent display rule, then show Learned if its practice criterion was met, otherwise its learning state.
- Display priority: Needs refreshing, then Established, then Learned, otherwise Learning/New as applicable. SRS is separate. The Learned total is cumulative; current status totals must not misleadingly imply non-overlapping enrollment counts.
- Speaking, writing and Quiz accuracy remain separate. Quiz success does not automatically award the lesson-practice achievement or alter the schedule.
- Grade and Undo transactions include word_learning_state. Undo restores historical achievement fields, refresh dates and review state together. Restoring a backup preserves this state.
- Migrations must not invent recognition successes or an Established achievement from interval length alone. Preserve known legacy evidence and identify unavailable history.

| Number | Source and rule |
| --- | --- |
| My Words count | Distinct saved word_key values; multiple lessons do not duplicate a word. Distinct senses remain distinct records. |
| Quiz recognition/pronunciation/writing ratios | Correct graded quiz_attempts / all graded quiz_attempts for that exact skill. |
| Total quiz attempts | Sum those graded attempts. An unanswered or skipped prompt is excluded. |
| Practices | Sum lesson_practice.attempt_count across applicable lessons for that word. |
| SRS reviews | All effective graded review_events, including relearning, reconciled with preserved legacy counters. Explain any legacy history gap. |
| Calendar badge | Distinct currently scheduled words by local date, including overdue words in today's display. |
| Lesson progress | Distinct words completing three successful recognition practice passes in that lesson / distinct words in that lesson. SRS enrollment alone does not count. |
| Learned total | Distinct saved words with learned_at; includes later established or refreshing words because the initial achievement is retained. Label this cumulative count clearly. |
| Established total | Distinct saved words currently showing Established, excluding those still needing refreshing. |
| Needs refreshing total | Distinct saved words with an unresolved refresh_started_at. |
| SRS total | Distinct saved words with an SRS state; overlaps learning statuses. |
| Next review | Actual due_at rendered locally, with interval from the scheduler. |

Quiz grades advance the session and record the attempt atomically. Skip advances without a grade. Finished results derive graded and skipped counts from the completed session. Pronunciation and drawing use self-grading after revealing the reference. Raw microphone/drawing inputs are temporary unless a separate saving feature is approved.

Verify Hear vs Recognition against the full-size Quiz design. If listening and written recognition are distinct tasks, use distinct skill IDs and labels. Do not merge their histories under a misleading label.

## 7. Screen behavior and required design updates

| Screen | Data and intended change |
| --- | --- |
| Settings / My Data | Show the complete backup inventory, actual last export and validated restore preview. Explain local storage briefly. |
| Review home / calendar | Derive current due dates from FSRS. Offer Resume when an active valid session exists. Distinguish ready-now reviews and later retries. |
| Active Review | Preserve large characters and pinyin preference. Calendar expansion pushes the card down. Show actual next interval after grading where useful. Persist retries, queue and Undo. |
| Lessons / New Lesson | Optional picture, text-only layout when absent, draft/save behavior, append without replacing progress. Included lessons are read-only with no Delete. |
| Capture / Check the Text | Preserve source type, edit OCR/text, select words, save to My Words, then optionally attach to an editable lesson. Reuse exact word identities. |
| Memory Palace | Add/Move/Remove pins and Save; selected card expands below palace. Render components and separate origin/mnemonic sections. |
| My Words / Word Stats | Independent skill ratios, practice/review counts, actual next FSRS date. Use Learned, SRS, Established and Needs refreshing with the approved recognition rules. Add editable My pronunciation hint in an appropriate word-detail area. |
| Quiz | Verify setup, question, reveal/self-grade, results and resume against existing eighth page. Hide answer-revealing hints before response. |
| Shared header / footer | Preserve consistent navigation including My Words. Do not introduce French UI solely to support French sound clues. |

Keep the existing mobile-first scrolling behavior. No change to art or approval status is implicit in this specification.

## 8. Backup and restore

Settings copy:

“Back up My Words, lessons and pictures; examples and captures; personal pronunciation hints; private Vocabulary Cards and Memory Palaces with their pins; practice, spaced reviews and Quiz history; unfinished sessions and learning preferences.”

| Archive part | Required content |
| --- | --- |
| manifest.json | Format/schema version, exported_at, store/media inventory, scheduler algorithm/library/configuration versions and history-coverage metadata. |
| records.json | All private stores in section 4, including word_learning_state, full FSRS payloads, review_events, queues, retry times, Undo checkpoints, hint segments and learning_settings. |
| media/ | Private lesson covers, capture photos, Vocabulary Card images and palace backgrounds. Each manifest entry identifies record/field/path/MIME/size/hash. |

Export a consistent snapshot. Validate record types, references, scheduler payload/version support and media hashes before replacing destination data. Show archive date, record counts and unfinished-session counts. Restore exact due instants and scheduler state; do not enroll restored words anew or silently reschedule every word.

Restore learning preferences by default, with a keep-current-preferences option. Scheduler configuration needed to interpret restored state is mandatory metadata, not a cosmetic preference; incompatible retained settings require an explicit migration/preview. Store transactional settings in IndexedDB. Apply localStorage UI cache only after successful restore.

Keep the actual last successful export timestamp local; do not falsely report the restored archive's date as a new backup. Restore content and media in one IndexedDB transaction after validation. Abort leaves existing data intact.

Older compatible archives require explicit migrations. Preserve legacy schedules/counters; do not fabricate past FSRS grades. If complete dated legacy review history exists, evaluate a supported replay migration. Otherwise use a documented initialization policy and identify incomplete historical coverage. An unsupported future scheduler version must fail safely instead of guessing.

## 9. Implementation sequence

1. Finish design decisions: exact Quiz skill mapping; confirm proposed grading buttons, retry delay and retention default. Other approved work can proceed independently.
2. Inspect repository and actual Supabase/browser schemas read-only. Document physical-to-logical names and existing cache/offline behavior. Do not assume any design change has already shipped.
3. Pin the FSRS implementation and define its adapter/payload serialization. Update schema diagram, browser schema version and migration/backup contracts.
4. Implement private pronunciation hints, explicit image fields through compatible migration, optional covers and structured components.
5. Implement atomic FSRS grades/events, intraday retries, calendar projections, refresh and Undo.
6. Connect Quiz and Word Stats without mixing quiz/practice/SRS counters. Apply the approved recognition learning statuses independently of speaking and writing results.
7. Complete local persistence handling and export/restore, then verify on a real mobile browser and offline.
8. Review changed Canva screens and screen-to-data traceability. Implementation starts only upon a coding request.

## 10. Acceptance criteria

- The same sense in two lessons keeps one local identity and review state; distinct meanings of identical Hanzi stay separate.
- A lesson works with or without a picture. Removing its cover preserves vocabulary and progress.
- Personal hints preserve exact capitalization, language labels, ordering and text through refresh/export/restore.
- Shared origins and private mnemonics remain visibly distinct. A generated image never changes approval status automatically.
- The third successful practice pass enrolls once. Explicit saving and later graduation preserve any existing FSRS schedule.
- With the same state, time, rating and settings, the adapter reproduces the supported scheduler result; tests use the pinned library contract.
- A forgotten mature word keeps its history, gains an intraday retry and receives a calculated later interval after relearning.
- Refresh and phone restart preserve current state and pending retry timestamps. Offline grades do not require network calls.
- Duplicate submissions count once; multiple real retries count as separate events.
- Undo restores full state, counters, event effectiveness and queue position, including the final answer and a lapse that created a retry.
- Calendar counts use local dates and distinct words; overdue items and later-today retries are labeled consistently. Timezone changes do not create duplicate reviews.
- Recognition, pronunciation and writing statistics remain independent. Quiz skips do not reduce accuracy or modify SRS.
- A ZIP with private media, pronunciation hints, unfinished Quiz/Review, retry and Undo restores correctly into another browser. A corrupt or unsupported archive leaves destination data intact.
- Three recognition successes award Learned independently of pronunciation/writing results. An actual 30-day recall gap awards Established; a newly scheduled 30-day interval does not.
- A lapse shows Needs refreshing while preserving achievement history. Immediate retries and two successes on the same date cannot restore Established; two qualifying later dates can. Undo and ZIP restore preserve these transitions.
- No student learning records are written to Supabase.

## References

- Prior source: Revision 3 of this same specification, November 25, 2026.
- Visual reference: the historical Revision 4 diagram is not included in the repository. See the current [production schema diagram](../schema.png) for the deployed catalog instead.
- Anki FSRS explanation: https://docs.ankiweb.net/faqs/what-spaced-repetition-algorithm
- Anki scheduling options: https://docs.ankiweb.net/manual/deck-options
- TypeScript implementation documentation to inspect when pinning a version: https://open-spaced-repetition.github.io/ts-fsrs/

These references explain the scheduling approach; the chosen implementation's pinned contract governs exact serialization and calculations.
