## My Words, lesson practice, and global SRS

**My Words** is the learner’s personal vocabulary collection. Practice happens inside a lesson or through global spaced repetition (SRS). My Words does not have a separate **To Review** tab or practice queue.

### How words are saved and scheduled

| Learner action | My Words | Global SRS |
| --- | --- | --- |
| Save a lesson they created | Save every word in the lesson to My Words. | Practise new words inside the lesson. Enrol each word after its third successful lesson practice. |
| Open a prepared lesson | Opening the lesson alone saves no words. | Opening the lesson alone schedules no reviews. |
| Successfully practise a word for the third time inside a lesson | Save that word to My Words if it is missing. | Enrol that word in global SRS if it is not already enrolled. |
| Tap **Save to My Words** on a word in a prepared lesson | Save only the selected word. | Enrol it immediately and schedule its first review for the next local calendar day. This path does not require three lesson practices. |

Every word enrolled in global SRS must have a corresponding entry in My Words. If a word appears in multiple lessons or is saved again, reuse its existing My Words entry and SRS schedule. Saving a word already in My Words through a prepared lesson still enrols it for tomorrow if it has no SRS schedule yet.

### Lesson progress bar

- Display **X of Y words in SRS**. **X** is the number of words in this lesson enrolled in the learner’s global SRS. **Y** is the total number of words in the lesson.
- Count a word as soon as it is enrolled, including words due on a future day. The bar measures SRS enrolment. A manual save does not establish that the learner knows the word.
- Refresh the count immediately after a successful enrolment and derive it from the saved SRS state when the lesson reopens.

### Acceptance checks

- Given a 20-word prepared lesson with zero words in SRS, saving one word individually immediately shows **1 of 20 words in SRS**. Only that word is saved to My Words and its first review is due tomorrow.
- Saving a new personal lesson of 20 words that are new to the learner adds all 20 to My Words and shows **0 of 20 words in SRS**. After the third successful lesson practice for one word, the bar shows **1 of 20 words in SRS**.
- Saving an already enrolled word again preserves its due date and does not increase the count a second time.
