# Mandarin myLexiGo — revised screen and schema specification

November 24, 2026 · Revision 2

Reviewed all seven saved pages of [mandarin_myLexiGo](https://www.canva.com/d/_eE3aml921S4piJ), including the different phone states within each page, against this morning’s [storage schema diagram](https://chatgpt.com/library?file_id=libfile_b8f0875b87a4819193ebf1da5589b3fc&account_id=personal) and [storage slides](https://chatgpt.com/library?file_id=libfile_bdc4a57482048191aae5d67adaaf474f&account_id=personal). This is a design-level audit. Physical database names, runtime reads and writes, and existing migration status remain unverified.

This revision records five design decisions: Quiz gets explicit setup, question and results screens in the screen-to-data table. Review saves its queue and one Undo checkpoint. Lesson pictures are optional. Vocabulary Cards store structured components. Backup includes private palaces, pins, unfinished sessions and Quiz history. The three Quiz screens below extend the seven-page Canva reference.

## 1. Every screen and its data

| Canva page and screen | Data read or written | Coverage |
| --- | --- | --- |
| 1 · Settings → My Data | Export all private stores and referenced media listed in §4. Read `mycello:lastBackupAt` for the last export label. Restore reads and validates the ZIP, previews its contents, then replaces browser data in one transaction after confirmation. | List palaces and pins, unfinished sessions and Quiz history in the backup inventory. Show the archive date and relevant record counts on the restore preview. |
| 2 · Review home and calendar | Group `srs_state.due_on` by local calendar date. Start with states due on or before today. Read `review_sessions` to offer Resume Review when a session is open. | Today’s Start Review count includes overdue words. Future day counts use their scheduled dates. Month navigation and open/closed state are temporary UI. |
| 3 · Active Review, calendar closed and open | `review_sessions.word_keys` and `next_index` provide queue, current card and progress. Join vocabulary, cards, examples and pins. Each grade updates `srs_state` and the last-answer checkpoint together. Undo uses that checkpoint. | Both calendar layouts share the session. Opening the calendar pushes the card down. Shuffle reorders the unanswered portion. Refresh opens the saved next card. |
| 4 · Lessons list | Published included lessons and ordered included lesson words. Personal lessons and ordered personal lesson words. Join practice and SRS for progress. Read nullable `cover_image_path` or `cover_image_blob`. | A lesson without a picture uses the full text width. Included lessons are read-only and have no Delete action. |
| 4 · Lesson detail and practice | Lesson header and ordered membership, vocabulary, `lesson_practice` and `lesson_practice_sessions`. Card, examples and audio use the same vocabulary sources as Review. | Base queue and practice totals exist. The Previous/Undo treatment needs a reversible last grade if Undo is interactive here. The third successful practice pass enrolls a word once without resetting an existing schedule. |
| 4 · New Lesson, plus adding words to an existing lesson | `personal_lessons` supplies title, source, draft/saved status and an optional `cover_image_blob`. Write `personal_words` and ordered `personal_lesson_words` links. | Add, replace or remove the picture independently of the words. Create and Save Draft both work without it. Append words without replacing existing rows or practice progress. |
| 5 · Capture input and Check the text | Camera, chosen image or typed text enters transient state. `captures.ocr_text` and `image_blob` retain saved source text and source photo. `personal_words` holds the selected Hanzi, pinyin and meaning. Optionally save the surrounding sentence to `personal_examples`, linked by `capture_id`. | Core save and add-to-lesson behavior are covered. Keep crop box, selection offsets and unsaved OCR fixes transient. Resolve the picked personal lesson and write its membership row for Add to Lesson. Preserve the typed source text when there is no photo. |
| 6 · Memory Palace overview/edit and pin-selected card | Palaces supply room name and background. Pins supply exact vocabulary identity and normalized x/y. Read the matching card’s ordered `components`, origin, mnemonic, illustration and example. | The full card appears below the room. Each component displays Hanzi, tone-marked pinyin and meaning. Close clears the selected pin. Save Palace commits room and pin changes together. |
| 7 · My Words | Select `personal_words` where `saved_at` is present. Search the word snapshot by Hanzi, tone-marked or plain pinyin, or meaning. Join `srs_state` and summarize lesson practice for row status and the known count. | The data is available, but the meaning of “known” needs a documented rule. Use the same rule for the summary, Learned filter, and per-word tag. |
| 7 · Word Stats | `personal_words` provides the header. `srs_state.due_on` and `interval_days` supply next review. Sum lesson grades and global review grades separately. Aggregate `quiz_attempts` by `word_key` and `skill`. | Show total Quiz attempts and correct/attempted for recognition, pronunciation and writing. Use the same local date for the date label and “in N days”. |
| Added · Quiz setup | Select Recognition, Pronunciation or Writing. Read saved `personal_words` to form the question pool. Start writes a `quiz_sessions` row. Resume opens an unfinished row. | Disable Start when the chosen mode has no eligible words. Offer Resume when a Quiz is unfinished. |
| Added · Quiz question and feedback | Read `quiz_sessions.skill`, `word_keys`, `next_index` and the current word. Grade writes `quiz_attempts` and advances the session together. Skip advances the session without a grade. | Show progress and reveal the reference answer after submission. Recognition asks for the meaning. Pronunciation prompts the learner to say the word, then compare with pinyin and audio. Writing prompts the learner to draw the word, then compare with the reference Hanzi. Self-grading for pronunciation and writing is a proposed first version. |
| Added · Quiz results | Read the completed `quiz_sessions` row and its `quiz_attempts`. Compute correct, attempted, skipped and missed words. | Show only the selected skill’s score. Word Stats includes that session’s graded answers in its lifetime per-skill totals. |
| All pages · Header and navigation | Route and selected tab determine chrome. Pinyin preference is in localStorage. Help and fixed labels use app content. | Quiz opens its setup or resumes the current Quiz. During a question, hide any hint that reveals the answer until feedback. |

## 2. Tables and fields added in this revision

### Quiz and Word Stats

| IndexedDB store | Fields and consumers |
| --- | --- |
| `quiz_sessions` | `id` identifies the run. `skill` selects Recognition, Pronunciation or Writing. `word_keys` is the ordered question pool. `next_index` shows progress and resumes the run. `completed_at` is null while open and records completion for Results. |
| `quiz_attempts` | `session_id` groups answers for Results. `question_index` identifies the prompt within the session. Use `[session_id, question_index]` as the key to prevent duplicate grades on retry. `word_key` and `skill` feed the Word Stats index `[word_key, skill]`. `is_correct` and `answered_at` provide the grade and answer chronology. |

Start a single-skill Quiz with unique saved word keys. On a grade, validate that the session still points to the submitted question, write one attempt and advance in the same transaction. On Skip, advance the same queue without a grade. On the final grade or skip, also set `completed_at`. Results shows skipped as question count minus graded answers. Word Stats shows an empty state for a skill with zero graded answers. Quiz leaves the practice tally and the SRS schedule intact. Raw speech and drawing inputs are temporary.

Suggested counting rules for design approval:

| Visible number | Proposed rule |
| --- | --- |
| Words known | Saved words with at least three consecutive correct global reviews, using `srs_state.streak`. This is a simple overall review measure. Recognition, pronunciation and writing results stay visible as separate skills. |
| Words in My Words | One per distinct saved `word_key`. A word in several lessons counts once. Distinct meanings of the same Hanzi count separately. |
| Lesson progress | Distinct lesson words enrolled in SRS / all distinct words in that lesson, per the morning slides. Label this “In review” or “In SRS” if My Words uses the stricter proposed Known rule. |
| Practices / Reviews / Quiz attempts | Practices = summed lesson grades, using `attempt_count`. Reviews = graded SRS answers, using `correct_count + incorrect_count`. Quiz attempts = graded Quiz records. Each mode writes to its own tally. |
| New / Learning / Learned / Due today | Suggested display priority is Due today (including overdue), then Learned, then Learning if lesson practice or SRS history exists, otherwise New. Learned filtering uses the known rule independently of the due badge. Define To Review as due or overdue. |

Install one scheduler policy in app code and derive the Word Stats ladder from it. The mockup illustrates intervals and the morning proposal establishes first review the next local day. Confirm the full sequence and how a miss affects streak and interval. Treat a scheduled date and an interval as different values. Calendar projections use future due dates and do not predict what happens after unanswered reviews.

### Review sessions and Undo

| IndexedDB field in `review_sessions` | Use |
| --- | --- |
| `review_on` | Local start date and session key. Finds today’s session after refresh. A stale prior-day session yields to a new queue from current due states. |
| `word_keys` | Ordered, distinct current-session words. Preserves the deck and its total across refresh. Shuffle changes only the unanswered portion and keeps the checkpoint valid. |
| `next_index` | Position of the next ungraded word. Drives resume and the completed count. |
| `last_grade` | Nullable checkpoint containing `word_key`, prior index, prior SRS row, and the written SRS row for a concurrency check. Supports one Undo, including after refresh. |

Save the queue when Review starts. Commit each grade, the index advance and checkpoint in one transaction. Undo compares the current SRS row with the saved written row before restoring the previous row and index, then clears the checkpoint in that transaction. Keep the just-graded slot fixed when shuffling so Undo can return to it. After the final grade, keep the completed session for the local day so the last answer can still be undone. If Lesson Practice has its own Undo action, store a separate last-grade checkpoint in `lesson_practice_sessions`, including any enrollment the lesson grade created.

### Optional lesson pictures

| Store | Field | Use |
| --- | --- | --- |
| Supabase `MAN_included_lessons` | `cover_image_path`, nullable | Read the optional shared picture on the included lesson list. |
| IndexedDB `personal_lessons` | `cover_image_blob`, nullable | Add, replace or remove the optional private picture in the editor. Render it on the list and include it in the ZIP when present. |

### Structured Vocabulary Card components

Use an ordered `components` array in `MAN_vocabulary_cards` and `personal_vocabulary_cards`. Shared cards use JSONB. Private cards store the same structure in IndexedDB.

| Field in each component | Display |
| --- | --- |
| `hanzi` | Large character or component form. |
| `pinyin` | Hanyu Pinyin with tone marks. |
| `meaning_en` | English meaning. |
| `meaning_fr` | Optional French meaning. |

The array order is the card’s display order. A newly completed shared card must have structured components. Older approved cards can continue using their existing image while components are populated. Private cards can start as drafts and show the sections they have. A complete private-only card also stores `verified_origin`, `example_hanzi`, `example_pinyin`, and `example_en` alongside its existing `mnemonic` and `image_blob`. The word record provides the card title, pinyin and meanings. Keep verified origin and the invented memory aid as separate sections. The palace pin resolves the card by the exact sense.

## 3. Every morning-schema column and its consumer

Section 2 lists each new field and its consumer. This table preserves the baseline column audit.

Names below follow the detailed diagram. The slide deck uses `public.mandarin_entries`, `public.memory_palace_cards`, `public.included_lessons`, `public.included_lesson_words` and `personal_cards` for overlapping concepts. It also calls the legacy entry image field `mnemonic_image_path`, omits some of the diagram’s later stores, and omits pronunciation maps. Use one physical name per concept. Before migrations, reconcile physical names against the existing application and DB, then map aliases at the boundary. `[a,b]` denotes an existing compound key rather than another field.

| Store | Fields from the diagram and their consumers |
| --- | --- |
| Supabase `MAN_entries` | `id` joins lesson items, cards and shared pins, and resolves local word snapshots. `hanzi`, `pinyin`, `meaning_en`, `meaning_fr` supply catalog search and the vocabulary header, including French on the card when present. They also distinguish meanings. `pronunciation` supplies language-keyed tips, including `fr-CA`. `hsk_level` is an optional Studio metadata/filter field and has no learner-screen placement in this Canva design. `verified_at` supports Studio verification status. `vocabulary_card_image_path` (slides alias `mnemonic_image_path`) is a migration input only. Adopt `MAN_vocabulary_cards.image_path` as the live image pointer and retire the legacy field after compatibility verification. |
| Supabase `MAN_vocabulary_cards` | `id` identifies the version or approval target in Studio. `entry_id` matches the exact word meaning. `image_path` resolves the approved asset in `man_vocabularyCard`. `status`, `approved_at`, `published_at` run the approval/publication workflow and determine learner visibility. `created_at` orders Studio drafts and versions. `verified_origin`, `mnemonic`, `example_hanzi`, `example_pinyin`, `example_en` render the distinct card sections. |
| Supabase `MAN_included_lessons` | `id` joins members and anchors local practice sessions. `title`, `source_label` render list/detail and source attribution when present. `sort_order` orders the catalog. `published_at` controls inclusion in the learner catalog. |
| Supabase `MAN_included_lesson_words` | `lesson_id` selects membership. `entry_id` joins catalog details and saved-word progress. `position` supplies default order before Shuffle. `[lesson_id,entry_id]` prevents duplicate membership. |
| Supabase `memory_palaces` | `id` selects a room and joins pins. `title`, `location_label` feed the shared room picker or room detail. `image_path` resolves the background. `status`, `approved_at`, `published_at` control Studio workflow and publication. `created_at` orders Studio records. Optional `mnemonic` has no visible room slot in Canva. Use it in an optional room note on the shared palace or defer it until that note is designed. Shared rooms are read-only in the learner editor. |
| Supabase `MAN_memory_palace_pins` | `palace_id` loads room pins. `entry_id` identifies the precise word and supports lookup from any lesson. `x`, `y` position the marker as normalized image coordinates. When legacy coordinates are absent, a pin can appear in an unplaced list or stay hidden from the image until positioned. |
| IndexedDB `personal_words` | `word_key` links lessons, capture, review, quiz, examples, cards and pins. `entry_id` links the shared catalog where available. Unique `identity_key` prevents duplicate words during lesson imports and capture. `hanzi`, `pinyin`, `meaning_en`, `meaning_fr`, `pronunciation` provide offline search, word rendering and clues. `saved_at` drives My Words membership and saved ordering. `created_at` records original creation across edit/restore. `updated_at` supplies edit recency and a record version check where needed. |
| IndexedDB `personal_lessons` | `id` joins members, capture and practice. `title` and optional `source_label` render list, detail and attribution. `status` drives draft vs. saved views and save behavior. `created_at` preserves original creation through edits and restore. `updated_at` orders recently edited lessons/drafts. |
| IndexedDB `personal_lesson_words` | `lesson_id` and `word_key` join the lesson and selected sense and guarantee one occurrence per lesson. `position` orders the editor, detail and unshuffled practice. |
| IndexedDB `lesson_practice` | `lesson_kind`, `lesson_id`, `word_key` identify the included/personal lesson and exact word. `success_count` drives graduation. `attempt_count` drives Word Stats Practices. `last_practiced_at` identifies the last practice for optional activity detail/recency. |
| IndexedDB `lesson_practice_sessions` | `lesson_kind` and `lesson_id` identify the active session. `word_keys` preserves queue order. `next_index` supplies the next card, progress and resume state. |
| IndexedDB `srs_state` | `word_key` joins the word and prevents duplicate schedules. `enrolled_at` preserves enrollment history and can show when a word entered review. `due_on` drives queue, calendar, badge and Next Review. `interval_days` drives ladder and scheduler. `streak` supports scheduling and the proposed known criterion. `correct_count`, `incorrect_count` supply review totals; `last_reviewed_at` supplies last activity and helps guard Undo against stale data. |
| IndexedDB `captures` | `id` connects source and examples/media references. `word_key` links the selected saved sense. `lesson_id` records optional source lesson context; lesson membership comes from `personal_lesson_words`. `source_label`, `ocr_text`, `image_blob` provide source attribution, original text and the saved photo in a capture detail/reopen flow or archive. `created_at`, `updated_at` support source chronology and edits. A saved source reopening view is not depicted. If the app never reopens captures outside backup, confirm which provenance fields you still want to preserve. |
| IndexedDB `personal_examples` | `id` identifies the editable sentence. `word_key` ties it to the exact saved sense. `capture_id` optionally opens its saved source. `hanzi`, `pinyin`, `translation_en` render the Examples action in Practice and Review. `created_at`, `updated_at` support sentence ordering and edits. |
| IndexedDB `personal_vocabulary_cards` | `id` identifies the private card and media. `word_key` identifies the sense from the pin or vocabulary view. `mnemonic`, `image_blob` render private card content. `created_at`, `updated_at` support draft ordering and editing. A private-card editor or selector is needed if users will create and manage multiple drafts. |
| IndexedDB `personal_palaces` | `id` identifies room and pins. `name` drives the picker. Optional `description` belongs in the New/Edit Palace form if retained. `background_blob` supplies the room image and travels in backup. `created_at`, `updated_at` support record creation and recent room ordering. |
| IndexedDB `personal_palace_pins` | `id` supports stable select, move and remove operations. `palace_id` joins the room. Exactly one of `entry_id` or `word_key` resolves the card sense. `x` and `y` place the pin relative to the displayed image. |
| localStorage and ZIP | `mycello:showPinyin` supplies the display preference. `mycello:lastBackupAt` supplies the local export label. ZIP `manifest.json` uses `format`, `schema_version`, `exported_at`, `stores`, `media` for validation and preview. Media entries use path, MIME type, byte count, and SHA-256 for media resolution and integrity. `records.json` groups rows by store. Keep device preference keys outside the archive. |

Fields with only proposed or administrative consumers are accounted for above. Confirm optional notes, source/reopen details, private draft editing and activity timestamps before committing schema changes. Retain them where the named workflow will read them. IDs, keys, timestamps used for data provenance, and publication flags can have a real application role without appearing in the learner UI.

## 4. Backup and restore

| ZIP content | Required inventory |
| --- | --- |
| `manifest.json` | Format, schema version, export timestamp, store inventory and media inventory. Each media entry identifies the store, record key, field, path, MIME type, byte length and SHA-256. |
| `records.json` · Personal learning | `personal_words`, `personal_lessons`, `personal_lesson_words`, `lesson_practice`, `lesson_practice_sessions`, `srs_state`, `review_sessions`. Include unfinished lesson and Review queues, current indices and Undo checkpoints. |
| `records.json` · Quiz | `quiz_sessions` and `quiz_attempts`. Include unfinished Quiz queues and graded history, along with completed runs used by Results. |
| `records.json` · Private content | `captures`, `personal_examples`, `personal_vocabulary_cards`, `personal_palaces`, `personal_palace_pins`. Include structured private card components in their record. |
| `media/…` | Saved capture images, private Vocabulary Card images, private room backgrounds and optional private lesson pictures. |

Use one consistent browser snapshot. In My Data, show the archive date and counts for words, lessons, palace rooms and pins, unfinished sessions, and Quiz answers on Restore Preview. Validate archive version, schema, local references and media hashes. Preserve shared catalog IDs as references. Confirm before replacing existing private data, and write every store and its media in a single IndexedDB transaction. Roll back on failure. Keep localStorage device preferences on the current device. For older compatible archives, default newly introduced stores to empty and optional picture fields to null. Show quiz history as unavailable when the older archive contains no such records.

### Cross-screen data rules

- Save an explicitly added or captured word to My Words immediately and schedule its first review for the next local day. Saving a personal lesson makes its words My Words members. Its practice can enroll them after three successful passes. Included lesson words enter My Words and SRS after three successful passes, or earlier through an explicit Save to My Words action.
- Reuse the canonical local word when saving again. Preserve existing review dates and history. Stable IDs keep distinct meanings of the same Hanzi separate. Capture saves the source and selected vocabulary together. Add to Lesson attaches the same saved word to an editable lesson.
- Derive calendar counts, progress, labels and quiz ratios from their source records. Keep pinyin and hints tied to the current word. Keep the Known rule and full SRS interval ladder under design review.

## 5. Implementation order and acceptance checks

1. Reconcile physical names against the application and database. Confirm the Known rule, interval policy and Quiz grading UX. Add the three Quiz states to the next visual design iteration.
2. Update the schema and bump the backup manifest version. Support older backups and legacy card media references during migration.
3. Verify that a new lesson can be created with a picture or without one, and that removing it preserves its words and practice. Verify a palace pin loads the correct sense and renders each component with Hanzi, pinyin and meaning. Confirm Add, Move, Remove and Save affect the correct pin.

4. Grade a Review answer, refresh, verify the next card and progress, then Undo. Verify the prior date, interval, counters and queue position are restored. Repeat on the last card. Check the calendar expansion and counts, including overdue words. The third lesson success should enroll a word only once and preserve any existing schedule.
5. Start each Quiz skill and verify Setup, Question, Feedback and Results. Refresh mid-Quiz. Submit a grade twice and confirm it counts once. Verify a skipped answer changes progress without changing accuracy. Check recognition and writing totals independently in Word Stats.
6. Round-trip a ZIP with a room, pins, a background, a lesson picture, structured private card content, unfinished Review and Quiz sessions, and graded Quiz attempts. Restore it into another browser and resume both sessions. Verify the review date and Undo checkpoint survive. A corrupt file or failed write leaves the destination intact.
