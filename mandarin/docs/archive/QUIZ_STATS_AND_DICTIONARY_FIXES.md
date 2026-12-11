# myLexiGo Mandarin — Quiz statistics and dictionary fixes

Date: 2026-12-10
Intended repository destination: `mandarin/QUIZ_STATS_AND_DICTIONARY_FIXES.md` (relative to myCello repository root; if opened directly in the Mandarin workspace, save at its root).
Source of product decisions: `FUTURE_PROGRESS.md`, December 10 section, and approved design discussion.

## Objective and scope
Implement the approved four-tab Quiz experience and address listening hints, dictionary verification terminology and paused mobile dictionary synchronization. Preserve existing working behavior, visual identity, local-first architecture and privacy. No assessment mode/history, new bottom navigation item, AI tutoring, new AI API calls or unrelated roadmap work. Keep FUTURE_PROGRESS.md intact except for evidence-based status updates after completion.

## Stage 0 — Inspect before modifying
- Locate the actual application, deployment configuration, Quiz, My Words, Settings accordion, local dictionary, lesson practice, FSRS, quiz result and backup/restore implementations. Inspect existing types, migrations, tests, auth policies and queue worker. Do not assume names or schema from this specification are actual code identifiers.
- Record current build, branch, data stores, result recording coverage and known gaps. Identify whether existing records distinguish skill, answer outcome, timestamp, entry identity and hints. Check whether drawing/speaking actually have reliable grading; do not invent outcomes.
- Preserve uncommitted user work. Do not reset, delete local data, change production credentials, bypass security or deploy without authorization. Use non-destructive test fixtures, never overwrite actual learner records.

## Stage 1 — Listening quiz
- Keep Hear, Speak and Draw behavior except for the requested Hear correction. In Hear, play target audio; answer choices display only large Hanzi before submission. No pinyin, meaning, pronunciation hint, tooltip or accessible label containing the answer pronunciation. Accessible names may identify the displayed Hanzi without extra hints.
- Use responsive large answer tiles, preferably a two-column grid on phones, accommodating multi-character words without clipping. Retain replay and Next. Require an answer before advancing or explicitly record skip separately; preserve existing interaction where compatible.
- After answer submission, mark correct/incorrect clearly (not color alone), reveal correct Hanzi, pinyin and meaning; optionally show the selected answer information. Lock scoring for that question so replay, repeated taps and Next cannot count it twice. If playback fails, allow retry; do not score as incorrect.
- Test mobile and desktop layouts, long expressions, correct/incorrect outcomes, replay, reload and duplicate taps. Preserve existing accessibility and audio functionality.

## Stage 2 — Dictionary verification and synchronization
Observed mobile screenshot: My Words 308 saved entries, 33 Needs review; Settings says synchronization paused, 6 lookups and 9 submissions waiting, zero linked/submitted/no-match on that device. These are observations, not hardcoded values or proof of a specific cause.

### Separate responsibilities
- Learner captures vocabulary, corrects misrecognized or ambiguous intended text, and practises. Administration verifies shared dictionary readings, meanings and other shared content and approves submissions. Never require the learner to complete central dictionary maintenance.
- Inspect the current Needs review predicate and classify records based on evidence. Use Pending verification for genuinely awaiting dictionary verification; distinguish entries needing learner clarification (e.g. ambiguous capture), and entries awaiting lookup or sync when relevant. Do not blindly rename all 33 or assume all are submitted. Clearly label learning review separately. Counts should reflect actual state; document overlaps and avoid double counting within categories.
- Existing exact verified match should link automatically and populate missing shared fields without overwriting private hints/examples or learning history. Ambiguous matches require clarification or administrative handling rather than automatic incorrect linkage. Missing sufficiently identified entries should enter the existing submission workflow, subject to authorization, moderation and established privacy rules. Incomplete capture must not be silently turned into a guessed shared entry. Never publish personal examples, hints or palace data.

### Diagnose paused synchronization
- Trace deployed mobile queue gating, configuration, sign-in, authorization, network and worker startup. Determine the exact condition responsible for the message 'Open the connected local Mandarin app to synchronize vocabulary.' Check deployed build/version and whether local-only gating is intentional. A desktop app cannot be assumed to access another browser's IndexedDB queue.
- Respect existing permission and approval boundaries; if the deployed app is supposed to support central dictionary sync, enable it through the existing authorized architecture, not by embedding privileged keys or weakening RLS. If a policy or missing configuration requires operator action, report it explicitly instead of bypassing it.
- Keep lookup/submission queues persistent, retryable, idempotent and distinct from account/personal data synchronization. Preserve pending entries during failures and reloads. Reuse existing matching and deduplication logic; don't enable historical bulk submission indiscriminately.
- Show understandable status and actionable reason when paused; distinguish waiting, retrying, held, linked, submitted and approved where supported. Test exact match, missing word, ambiguous match, offline/online recovery, auth failure, duplicate submission and decision refresh using safe fixtures. Never claim mobile production verification if not actually tested.

## Stage 3 — Stats navigation and layout
- Add Stats as fourth tab within Quiz: Hear | Speak | Draw | Stats. Keep existing bottom navigation untouched. Match existing Settings accordion style, navy/green branding, mobile layout and typography.
- Five independent expandable sections in this order: Vocabulary overview; Learning progress; Quiz performance; Review & retention; Words needing practice. All collapsed initially (chosen compact default); no Assessment history or formal assessment. Multiple sections may expand independently. Optionally preserve expanded state locally if consistent with existing UI conventions; no server calls for UI state.
- Show short descriptions on collapsed headers, clear chevrons, keyboard-accessible buttons and aria-expanded. No forced long scrolling, horizontal overflow or changes to existing practice tabs. Use honest empty states and loading/error states where appropriate.

## Stage 4 — Statistics definitions and data architecture
Compute derived statistics from existing local source records, not independently editable totals. Prefer pure selectors/services with tests. Reuse existing schema; add minimal versioned migration only if needed. Personal statistics stay in local storage/IndexedDB as appropriate to current architecture, not shared dictionary. No additional server calls merely to calculate statistics.

### Vocabulary overview
- Saved vocabulary: count active personal vocabulary entries according to existing identity rules, not central dictionary rows. Learned: actual existing learning/graduation state; still learning: remaining eligible entries, clarify any unclassified or unverified entries rather than guessing. Pending verification is independent and may overlap learning status.
- Preserve existing rule of three successful lesson practice passes for graduation into global SRS. Do not change SRS schedule merely by opening Stats or taking Quiz. Keep lesson practice, quiz, and global review records distinguishable.

### Learning progress
- Unique Hanzi encountered: distinct Han characters in personal entries (Unicode-aware iteration, exclude punctuation, Latin letters, spaces; use existing normalization, do not merge traditional/simplified without explicit mapping).
- Unique Hanzi recognized: individually tested successfully without answer-revealing hints, based on actual qualifying recognition evidence; do not infer recognition of every character in a compound. As an initial explicit definition, count distinct single-Hanzi recognition targets with at least one recorded correct unaided response; label as 'individually recognized at least once', not mastery or retention. If legacy hint exposure is unknown, exclude it from this strict measure and explain. Goal defaults to 200 for the current learner if no existing configurable goal; make it a local setting or reuse existing goal configuration. Historical chart only from dated qualifying evidence; no invented baseline or interpolated past achievements. If no evidence, show not yet measured.

### Quiz performance
- Separate Hear, Speak, Draw. Show attempted (graded), correct, incorrect and accuracy = correct / (correct + incorrect); ungraded, skipped or failed audio/mic events tracked separately when available, never treated as incorrect. Zero denominator displays 'No graded answers yet', not 0%.
- Filters Today, 7 days, All time; use local calendar day boundaries, last seven calendar days including today, and all available history. Apply consistently to all three skills. Historical results with unknown hint settings may be included in general quiz performance but not strict unaided character recognition; identify mixed conditions if relevant.
- Reuse actual outcome records; if coverage absent, begin recording prospectively. Minimal logical event fields if needed: stable attempt ID, timestamp, personal entry/target identity, target Hanzi snapshot if necessary, skill, context (quiz/lesson/review), outcome (correct/incorrect/skipped/ungraded), hint exposure, and grading method where applicable. Map to existing types; do not duplicate existing event stores. Persist once per finalized attempt, not render or replay. Distinguish automated from self-assessed results where meaningful.

### Review & retention
- Due now/today using actual FSRS scheduler semantics (label exactly what is counted), reviews completed today, review accuracy where actual recorded outcomes support it, practice streak using distinct local calendar days with completed review activity (label review streak), and retention only when actual review history supports a defensible metric. Do not equate predicted FSRS retrievability with observed retention; label any prediction explicitly. Missing history means unavailable, not zero failures.

### Words needing practice
- List personal vocabulary with repeated recorded mistakes (initial rule: at least two incorrect outcomes, rank by incorrect count descending, then most recent mistake). Show Hanzi, pinyin, meaning and incorrect counts by skill when known. Distinguish quiz and review context; do not alter SRS automatically. Use a compact initial list (e.g. 10) with existing pagination/expand pattern if needed. Explain no-data state.

## Stage 5 — Persistence and recovery
- Verify results survive reload, tab changes and app restart. Ensure any new local event store/settings are included in existing backup export/restore with versioning, compatibility with old backups, and deduplication on restore. Preserve personal vocabulary, FSRS, lesson progress, palace pins, unfinished sessions and pending queues. No destructive migration or remote upload of personal history. If historical results cannot be recovered, explain when tracking begins.

## Acceptance tests
1. Quiz displays four tabs and existing practice tabs still function; Stats has exactly five sections, collapsed initially, independently expandable at mobile width; no Assessment feature.
2. Hear answer tiles never reveal pinyin/meaning before submission; feedback appears afterward; large Hanzi fit mobile screen; each graded question contributes at most one result.
3. Fixture: Hear 8 correct/2 incorrect => 10 graded and 80%; Speak with zero graded => no accuracy; skipped/ungraded excluded. Today/7 days/All time correctly handle boundaries. No fabricated history.
4. Fixture: 学生, 学校, 同学 => four unique Hanzi encountered; without individual successful unaided tests none qualifies as individually recognized. Repeated success on same single Hanzi counts once.
5. Verify learned counts follow existing rule, not quiz score; opening Stats never changes SRS. Pending verification not treated as learning failure.
6. Dictionary classification distinguishes admin verification from learner clarification; existing verified match links without loss of private fields; absent entry follows approved submission process.
7. Queue persists through failures and reload; diagnosed mobile pause has either a verified fix or a specific documented blocker. No credential exposure or security bypass.
8. Backup/restore round trip preserves actual results and existing data; legacy backups load without fabricated results. Run existing test suite, type checks and build using repository conventions; add focused tests for new selectors and workflow.

## Deliverable and implementation report
Implement in small coherent stages. Report files changed, actual data sources and metric definitions, migration/backup implications, test commands and results, sync root cause and any remaining operator action. Distinguish verified local behavior from unverified deployed/mobile behavior. If synchronization is blocked by access or deployment policy, complete independent work and report the blocker. Do not deploy or commit/push unless separately authorized. Update FUTURE_PROGRESS.md status only for work actually completed; preserve previous roadmap content and unrelated proposals.

END OF SPECIFICATION
