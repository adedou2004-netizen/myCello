# Screens and navigation

Each design PNG has a matching Markdown specification in `design/`. General business rules live in FUNCTIONAL_SPEC.md, database definitions in DATABASE.md, and implementation progress in PROGRESS.md. This index tracks specification approval separately from implementation and testing.

| Design | Specification | Specification status | PNG status | Implementation / testing |
| --- | --- | --- | --- | --- |
| [Review PNG](design/review.png) | [review.md](design/review.md) | Draft | Upload pending | Not assessed against final design |
| [My Words PNG](design/myWords.png) | [myWords.md](design/myWords.md) | Draft | Upload pending | Not assessed against final design |
| [Lessons PNG](design/lessons.png) | [lessons.md](design/lessons.md) | Draft | Upload pending | Not assessed against final design |
| [Quiz PNG](design/quiz.png) | [quiz.md](design/quiz.md) | Draft | Upload pending | Not assessed against final design |
| [Capture PNG](design/capture.png) | [capture.md](design/capture.md) | Draft | Upload pending | Not assessed against final design |
| [Memory Palace PNG](design/memoryPalace.png) | [memoryPalace.md](design/memoryPalace.md) | Draft | Upload pending | Not assessed against final design |
| [Settings PNG](design/settings.png) | [settings.md](design/settings.md) | Draft | Upload pending | Not assessed against final design |
| [Local Administration dashboard PNG](design/Local%20Administration%20Vocabulary%20Review%20Dashboard.png) | [Dashboard specification](design/adminVocabCards.md) | Review pending | Available | Automated tests passed. Browser review pending. |
| [Storage Schema PNG](design/storageSchema.png) | [storageSchema.md](design/storageSchema.md) | Draft | Upload pending | Not assessed against final design |

## Shared navigation and existing administration behavior

On launch, one or more words due for review today open Review. With zero words due, the app opens My Lessons. See the [startup routing specification](design/startup.md).

Mobile bottom navigation: Review, My Words, Lessons, Settings; Help at top where specified. Search accepts marked and numbered pinyin. Capture import currently supports learning bundles without replacing progress.

Local Administration combines the Vocabulary Browser, Word Details, and Vocabulary Card Review. Import / Export supports administration JSON backup and restore, learning-bundle export, inventory, connection reports, and unambiguous local matching. Settings explains local and connected launch options.
