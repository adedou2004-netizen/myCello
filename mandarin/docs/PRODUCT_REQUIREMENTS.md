# Product and MVP

myCello Mandarin is a personal, mobile-friendly learning app. The approved administration mockups use the myLexiGo wordmark. Preserve this visual distinction until a brand decision changes it.

The immediate deliverable is a local Admin Studio for the existing vocabulary: search, bulk import, edit, research, connect images, make lessons, prepare complete vocabulary card drafts, and export/restore data. It works without dictionary or AI API calls. The learning app retains its working capture, lessons, quizzes and review functions.

The studio assembles cards from verified educational data and an imported illustration. It does not include a local generative image model. A generated or saved image is a Draft until explicitly approved. Private data remains local. Current publication and dictionary synchronization are described in [architecture](ARCHITECTURE.md#dictionary-synchronization).

Example sentences are optional for this application MVP. Full teaching lessons can still include example sentences. Vocabulary cards and Memory Palaces are separate concepts.

## Learner vocabulary and accounts

- Saving vocabulary works locally, including words added to draft lessons. Online submission and a backup export are independent of a normal save.
- Send eligible dictionary vocabulary for review. Stage genuinely new contributions for an explicit administrator decision. Link equivalent central entries without creating duplicate words.
- Keep personal pronunciation hints, examples, lesson content, progress, and palace pins on the device by default. Preserve their references, the local queue, and learning history through sign-in and central linking.
- Shared identity and separate Mandarin membership are deployed for the approved single-account pilot. New shared signup and invitation redemption remain closed, and paid licensing is deferred. Preserve access to local learning data and existing Mamie Le Monde accounts. See the [production rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md) and [active pilot/retirement gates](active/HOSTED_DICTIONARY_ROLLOUT_PLAN.md).
