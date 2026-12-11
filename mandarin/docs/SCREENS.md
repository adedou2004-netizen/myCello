# Screens and navigation

Use the [design system](DESIGN_SYSTEM.md) for shared rules and the [screen specification template](design/SCREEN_SPEC_TEMPLATE.md) for new screens. This index tracks specification and visual approval separately from implementation and testing.

| Design | Specification | Specification status | PNG status | Implementation / testing |
| --- | --- | --- | --- | --- |
| Review | [review.md](design/review.md) | Draft with prior written contract | Upload pending | Not assessed against final design |
| My Words | [myWords.md](design/myWords.md) | Draft | Upload pending | Not assessed against final design |
| [Lessons PNG](design/lessons.png) | [lessons.md](design/lessons.md) | Requirements in screen specification | Approved reference with documented corrections | Not assessed against final design |
| Quiz | [quiz.md](design/quiz.md) | Draft | Upload pending | Implemented and locally layout-tested; real-device audio/microphone acceptance pending |
| Capture | [capture.md](design/capture.md) | Draft | Upload pending | Not assessed against final design |
| Memory Palace | [memoryPalace.md](design/memoryPalace.md) | Draft | Upload pending | Not assessed against final design |
| [Settings reference](design/SETTINGS_VISUAL_REFERENCE.png) | [settings.md](design/settings.md) | Written direction approved | Chromium screenshots available | Implementation verified locally; product-owner visual approval pending |
| Authentication | [authentication.md](design/authentication.md) | Design brief for owner review | No approved authentication mockup | Existing-account flow deployed for the approved pilot; wider enrollment remains closed |
| Local Vocabulary Management | [adminVocabMgmt.md](design/adminVocabMgmt.md) | Draft | Upload pending | Not assessed against final design |
| [Local Administration dashboard PNG](design/Local%20Administration%20Vocabulary%20Review%20Dashboard.png) | [Dashboard specification](design/adminVocabCards.md) | Review pending | Available | Automated tests passed. Browser review pending. |
| [Storage Schema PNG](design/storageSchema.png) | [storageSchema.md](design/storageSchema.md) | Draft | Upload pending | Not assessed against final design |

## Shared navigation and existing administration behavior

On launch, one or more words due for review today open Review. With zero words due, the app opens My Lessons. See the [startup routing specification](design/startup.md).

See the [shared learner header and navigation rules](DESIGN_SYSTEM.md#mobile-app-header). Search accepts marked and numbered pinyin. Capture import currently supports learning bundles without replacing progress.

Local Administration combines the Vocabulary Browser, Word Details, and Vocabulary Card Review. Import / Export supports administration JSON backup and restore, learning-bundle export, inventory, connection reports, and unambiguous local matching. Settings explains local and connected launch options.
