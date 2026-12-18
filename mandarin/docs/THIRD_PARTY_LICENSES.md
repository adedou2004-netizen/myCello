# Third-Party Licenses and Attribution Inventory

**Date:** December 17, 2026

**Scope:** myLexiGo Mandarin learner web application (`mandarin/index.html` and `scripts/build-pages.cjs` bundle) and runtime-loaded resources.

**Status:** Verified against repository files, `package-lock.json`, and upstream license sources. Commercial distribution and legal compliance remain separate owner/legal review gates; this inventory does not constitute legal clearance.

## 1. Bundled and Runtime Learner Resources

| Resource | Path / URL | Version / Revision | Upstream Source | Copyright / Attribution | License | Distribution & Modifications | Obligations & Unresolved Gates |
|---|---|---|---|---|---|---|---|
| **CC-CEDICT** (Chinese–English dictionary) | `mandarin/lesson-dictionary-worker.js` (`dictionaryURL`) | Pin `99cabc3c8d7f9f65e4fe815a123d328bed2607b6` (`cedict_ts.u8` via `liamsaliba/cc-cedict-stardict`) | [CC-CEDICT Wiki](https://cc-cedict.org/wiki/start) · [MDBG CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) | CC-CEDICT contributors, published by MDBG | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Fetched on demand by Web Worker (`lesson-dictionary-worker.js`) when searching Find a Word or Capture reference lookup; cached locally in browser Cache API (`mycello-lesson-dictionary-v1`). In-app display shortens glosses (strips Hanzi-only/non-letter glosses and truncates > 240 chars in `capture.js` / `index.html`). | **Attribution:** Preserved in Find a Word (`#addWordAttribution`), Capture reference lookup (`#capLookup`), and Help → Dictionary sources & licenses. **ShareAlike & distribution gate:** Any distributed adapted CC-CEDICT data must remain under CC BY-SA 4.0 and customer terms must not restrict CC BY-SA 4.0 rights. ShareAlike does not apply to unrelated app code. Owner/legal review required before commercial distribution of any pre-bundled or server-cached adapted dictionary subsets. |
| **Tesseract.js** (OCR library) | `mandarin/index.html` (`https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js`, SRI `sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F`) | `5.1.1` | [naptha/tesseract.js](https://github.com/naptha/tesseract.js) | Tesseract.js contributors / Jerome Wu | [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) | Loaded from jsDelivr CDN when `mandarin/index.html` runs; used by `mandarin/capture.js` for client-side OCR. Unmodified upstream build. | Retain Apache-2.0 notice in documentation/About. Verify whether CDN delivery vs self-hosting is desired for commercial release. |
| **Tesseract.js Chinese Simplified model (`chi_sim`)** | `mandarin/capture.js` (`https://cdn.jsdelivr.net/npm/@tesseract.js-data/chi_sim@1.0.0/4.0.0_best_int`) | `1.0.0` / `4.0.0_best_int` | [tesseract-ocr/tessdata_best](https://github.com/tesseract-ocr/tessdata_best) | Tesseract OCR contributors | [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) | Downloaded at runtime by Tesseract.js worker on first Capture OCR run; cached by browser/IndexedDB. Unmodified upstream traineddata. | Retain Apache-2.0 notice. Requires internet access on first OCR run. |
| **Hanzi Writer** (stroke-order library) | `mandarin/index.html` (`https://cdn.jsdelivr.net/npm/hanzi-writer@3.7.3/dist/hanzi-writer.min.js`, SRI `sha384-xd6VpwMU5AxPFzG/nyhXrW70SSR2usiUNV8RrA0wlOjYlCrZyzZC6JiR/mT51pm2`) | `3.7.3` | [chanind/hanzi-writer](https://github.com/chanind/hanzi-writer) | David Chanin (`chanind`) | [MIT License](https://opensource.org/licenses/MIT) | Loaded from jsDelivr CDN; used in Quiz → Draw. Unmodified upstream build. | Retain MIT copyright and license notice in documentation/About. |
| **Hanzi Writer Character Data** (stroke-order graphics, derived from *Make Me a Hanzi*) | Loaded dynamically at runtime by `hanzi-writer@3.7.3` from jsDelivr CDN (`hanzi-writer-data`) | Matches `hanzi-writer@3.7.3` default CDN data | [skishore/makemeahanzi](https://github.com/skishore/makemeahanzi) · [chanind/hanzi-writer-data](https://github.com/chanind/hanzi-writer-data) | Arphic Technology Co., Ltd. (original fonts) / Shaunak Kishore (*Make Me a Hanzi*) | [Arphic Public License (APL)](https://www.gnu.org/licenses/license-list.html#Arphic) | Fetched per character on demand by Hanzi Writer in Quiz → Draw. Unmodified upstream data. | Retain APL attribution and notice; if stroke data is ever bundled or modified, distribute under APL terms. |
| **Nunito** (web font) | `mandarin/index.html` (`https://fonts.googleapis.com/css2?family=Nunito:wght@700;800&display=swap`) | Weights 700, 800 | [Google Fonts: Nunito](https://fonts.google.com/specimen/Nunito) | Vernon Adams, Cyreal, Jacques Le Bailly | [SIL Open Font License 1.1](https://scripts.sil.org/OFL) | Loaded from Google Fonts stylesheet at runtime; falls back to system fonts (`Avenir Next`, sans-serif) offline. | Retain OFL 1.1 attribution. Note privacy/GDPR consideration of Google Fonts external requests for commercial release. |

## 2. First-Party & Browser-Provided Resources (Not Third-Party Bundled)

- **myLexiGo logo & UI assets:** `mandarin/design-references/mylexigo-logo.png`, `mandarin/memory-palace/hui.svg`, and inline SVG icons (`screenIcons` in `mandarin/index.html`) — first-party project assets.
- **Google Sign-In button asset:** `mandarin/design-references/google-sign-in.png` — used only for Google OAuth sign-in in Settings when enabled (`dictionaryGoogleEnabled`). Subject to Google Brand Guidelines when OAuth is active.
- **Browser Web APIs:** `SpeechSynthesis` (model pronunciation fallback), `MediaRecorder` (Quiz → Speak local recording), `Canvas` / `getUserMedia` (Capture camera), `IndexedDB` / `localStorage` (local persistence). Provided by the user's browser; no third-party code bundled.
- **Hosted backend / Supabase:** `mandarin/index.html` communicates with Supabase (`SUPABASE_URL`, `SUPABASE_KEY` publishable key) only for dictionary auth/sync/shared lessons/cards when signed in or fetching public catalog.

## 3. Development & Test Dependencies (`package.json`, Not Shipped to Learners)

These packages are in `devDependencies` / `dependencies` in root `package.json` for local testing, image processing, and Pages build scripts (`scripts/build-pages.cjs`) and are **not** bundled into `out/` for learner browsers:
- `jsdom` (`26.1.0`, MIT) — DOM test environment
- `fake-indexeddb` (`6.0.0`, Apache-2.0) — IndexedDB test mock
- `pngjs` (`7.0.0`, MIT) — PNG test fixture helper
- `tesseract.js` (`5.1.1`, Apache-2.0) — Node OCR benchmark test

## 4. Open Commercial Release Gates (Non-Code)

1. **Legal review of CC BY-SA 4.0:** Confirm customer terms of service do not restrict CC BY-SA 4.0 rights for dictionary entries/glosses, and verify whether any server-side or pre-bundled adapted CC-CEDICT subset requires a public download link.
2. **CDN & Font self-hosting:** Decide before commercial launch whether jsDelivr (`hanzi-writer`, `tesseract.js`, `chi_sim`, `hanzi-writer-data`) and Google Fonts (`Nunito`) should be self-hosted for offline reliability and privacy compliance.
3. **Arphic Public License notice:** Verify APL compliance for runtime-loaded stroke data if offline bundling is introduced later.
