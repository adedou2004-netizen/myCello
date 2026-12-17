# Quiz

Implemented locally. See the [implementation and verification report](../QUIZ_STATS_AND_DICTIONARY_RESULTS.md); physical-device audio and microphone acceptance remains pending.

## Purpose
Practise recognition, pronunciation and stroke order. Use Stats to check personal vocabulary, practice and review history.

## Entry conditions
Open Quiz in the existing bottom navigation.

## Interface elements
Quiz modes appear in the order Hear, Speak, Draw and Stats. Hear uses a two-column grid of Hanzi. Stats keeps Vocabulary overview open. Listening goal, vocabulary growth, practice activity, Quiz performance, Review and words needing practice start collapsed with live summaries. Each opens independently and remembers its state in this browser. Expand Listening goal to edit the target.

## Behavior
- Hear unlocks choices after playback starts. The first answer reveals correctness, the target Hanzi, pinyin and English meaning. Replay is available and Next unlocks after the answer is saved.
- Speak records and plays back the learner’s audio in the current tab. A successful recording counts as ungraded activity.
- Draw uses Hanzi Writer with a stroke-order guide and Watch demonstration. A completed exercise records a guided success.
- Stats filters practice, Quiz and Review charts by local calendar periods. Growth starts with dated vocabulary observations from learning saves. A correct unaided single-Hanzi Hear choice counts toward listening recognition. Historical self-grades lack the prompt evidence needed for written recognition.

## Data
Finalized outcomes and the Hanzi goal are stored in the existing local, backed-up learning snapshot. Quiz leaves scheduled review unchanged. Lesson and Review outcomes are recorded as distinct, self-assessed activities.

## Navigation
Use the mode buttons to switch within Quiz or the existing bottom navigation to leave it. An active Hear question stays available while switching modes in the same tab.

## Acceptance criteria
- [x] Verify layout at phone and desktop widths in Chromium.
- [x] Verify [Stage 3 Statistics](../IMPLEMENTATION_PROGRESS.md#v1-learner-stage-3) with populated, sparse and empty profiles, including backup compatibility.
- [x] Exercise Hear feedback and audio failure, duplicate scoring protection, Stats navigation and backup recovery with synthetic fixtures.
- [ ] Verify live audio and microphone behavior on the learner’s physical device after an authorized release.
