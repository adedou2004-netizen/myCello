# myCello Mandarin — Vocabulary card prompt redesign

**Closed December 18, 2026.** The owner approved the redesign. [Implementation and verification](../IMPLEMENTATION_PROGRESS.md#vocabulary-card-prompts) cover the released generator and the three copied prompts. Image quality across external tools remains untested. The [shared template](../design/vocabulary_card_image_prompt.md) is the permanent reference.

## Original specification

**Date:** December 18, 2026

**Intended destination:** `mandarin/docs/active/myCello_Vocabulary_Card_Prompt_Redesign.md`

**Agent:** Codex in the existing VS Code session / Windows checkout.

**Objective:** Improve the existing learner-generated vocabulary card prompts so both ChatGPT and Gemini produce clear, phone-readable illustrated cards. No new image generator, paid API, provider lock-in or database changes.

## 1. Baseline and existing implementation

Stage 4 and its three mobile corrections have been released (reported commit `96be315`; build and deploy workflow verified successful). Preserve the released behavior and unrelated uncommitted Antigravity work.

A read-only inspection of GitHub's default branch identified:
- `mandarin/index.html`: `palaceImagePrompt(e)`, `openPalacePrompt(e)`, and the existing copy-prompt dialog `palacePromptDlg`. At inspection, the generator fetched `./docs/design/vocabulary_card_image_prompt.md`, cached the template promise, substituted {{hanzi}}, {{pinyin}}, {{meaning_en}}, {{traditional}} using the selected entry, and substituted "Unspecified" for other placeholders. The current template also names French meaning, components, etymology, mnemonic and example fields not all populated by that function.
- `mandarin/docs/design/vocabulary_card_image_prompt.md`: existing shared design template uses a portrait 2:3 composition, target 1024 × 1536, asks for history and a separate mnemonic section, and an example sentence when space permits. It already says no private pronunciation hints; the user reported a generated prompt mentioning French pronunciation, so verify the actual served/generated prompt and don't assume the source of that discrepancy.
- `mandarin/palaces.js`: `showPalaceCard(pin)` delegates to shared `openVocabularyCard(word,panel)`; missing-card prompt actions use the existing generator in index.html.

Verify these locations against the user's actual current checkout and established build/test scripts. Avoid a broad repository audit; adapt only if local code differs. Read relevant AGENTS.md and follow existing architecture/document conventions.

**Scope:** permanent prompt design in docs/design, current task specification in docs/active. Prefer preserving one canonical template/build asset and composing only the appropriate format for the selected entry. Do not add a new provider-specific screen, model selector, backend, API call, or separate card-generation workflow.

## 2. Confirmed user decisions from design review

- Two templates: single-character and multi-character words.
- Official tone-marked Hanyu Pinyin; English and French **translations**. No French-ear or phonetic pronunciation approximations in prompts/printed cards.
- Very large accurate target Hanzi and significant component/constituent Hanzi. Legible large high-contrast typography across a smartphone-sized card, including any explanatory text.
- Illustration in or visually integrated with the upper third, ideally storybook/watercolor art, vivid memorable event, no redundant title banner. Avoid separating illustration and character with wasted vertical space; preserve contrast against the illustration.
- Supply an exact **print-text whitelist** before image generation: the model prepares/selects the short educational content first, then generates a single image containing only that text. No extra headers, paragraphs, decorations with text, watermark, or random glyphs. The art itself is flexible.
- Reduce text to fit, never shrink it into fine print. No default example sentence or extended history on a compound word card.
- Optional reference image may be supplied by the learner in their external AI conversation; no new upload UI or reference-image network request is required for this task.
- Use a provider-neutral prompt (ChatGPT, Gemini or another capable image generator), not separate AI-specific prompts. Prompt should request the finished image directly, not merely write a prompt or describe a layout.
- Current approved assets and statuses are untouched. All newly generated images are proposals/drafts until explicit user approval.
- Keep portrait 2:3 (1024 × 1536 target) for the new prompt, consistent with the existing template and successful new examples; this is not a storage constraint or requirement to convert existing landscape cards. No hardwired image resolution validation that rejects old cards.
- Retain detailed educational metadata in existing administrative/research workflow and honor source/licensing requirements; don't append these paragraphs to learner-facing card images. Do not require unsupported research or invent citations. No extra visible learner card metadata outside the image (previous mobile fix).

## 3. Input data and safe prompt composition

Use the existing dictionary entry and verified metadata already available at prompt creation time. Normalize simplified Hanzi and preserve the selected sense and pronunciation. Include French translation, traditional form, historical evidence and known components only when available with suitable existing field mappings; the generator must not presume those fields exist. Do not access personal example sentences or private annotations merely to generate a shareable prompt. Use existing safe/shared data.

Choose single vs multi-character based on actual count of Han characters in normalized target, not JS UTF-16 length or pinyin syllables; support supplementary code points, punctuation and spacing safely. If non-Han/mixed input cannot be reliably segmented, choose conservative generic/multiword treatment that preserves the selected term without inventing constituent meanings. Test representative cases.

If the shared data contains sufficient educational text, fill the exact whitelist directly from it and limit it. If data is missing (e.g. French translation or individual character glosses), do not add a model/API call inside myCello. Direct the external image generator to prepare a short accurate whitelist before rendering based on the selected term and available evidence. Use official pinyin tone marks; verify unsupplied language facts if that external tool can, otherwise omit unverifiable optional detail and never guess etymology. English meaning and selected reading must not be changed to an unrelated sense. French means translation, never "pronunciation in French." Do not render placeholders, "Unspecified", fabricated components or made-up source names.

Prompt should clearly separate:
1. Input context (not for printing): selected word, known exact fields/evidence, requested layout, provider-neutral behavior, references only if supplied/verified.
2. Explicit print-text whitelist for this card; prepare missing fields before image generation as needed. List exact text lines and ordering, no instructions printed on card.
3. Generate one final illustrated image now, not just text or a description; only print whitelist text and no extraneous writing even within illustration (unless explicitly whitelisted).

Do not render both template formats in the same outgoing prompt. Adapt existing template fetch/substitution safely, preserve retries, loading states, stale-request protection, copy fallback, offline/fetch failure behavior and existing dialog. If keeping one markdown design asset, add clearly delimited format sections or controlled conditional blocks consistent with existing code; avoid unresolved template markers in copied output. Ensure template changes are included in the current GitHub Pages build/deployment packaging and not served stale. Keep permanent specification under docs/design.

## 4. Format A — Single character (e.g. 生)

### Required visual hierarchy

- Top ~1/3: memorable illustrated association integrating into the card; main character may flow into the high-contrast lower part of that illustration. Do not let decorative art make target text illegible.
- Main focus: one very large standard simplified character, official pinyin, brief English and French meanings. Optional traditional form only when different, useful and readable.
- Lower area: one to three significant components or a whole-form explanation; large glyphs with their own pinyin and concise English gloss/role if appropriate. For a pictograph whose historical form is best explained as a whole, show that whole-form origin instead of falsely decomposing a modern character. A historical visual element is not necessarily an independently meaningful modern character.
- One short genuine history line (normally up to ~15 English words) if reliably supported, and at most one short invented mnemonic line if needed, labeled "Memory (invented)" or equivalent. If the exact historical origin is disputed either state uncertainty in plain language or omit it.
- One optional useful example WORD (not a sentence) with pinyin and English/French meaning, if it aids recognition and leaves all writing easily legible. No separate default example block when it adds little.

### Illustrative exact-print whitelist for 生 (sample, not a database mutation)

生
shēng
to be born · life · to grow
naître · vie · croître
History: A sprout emerging from the ground.
学生
xuésheng — student / élève

For this pictograph use the illustrated sprout/ground whole form instead of asserting an additive modern character equation. This whitelist omits a separate invented mnemonic because the image itself conveys the visual memory aid. If any historical detail lacks reliable verification, omit it or mark it uncertain. The optional example demonstrates how the character is used in a compound; do not force a separate sentence or tiny paragraphs.

Art guidance (not printed): bright sunrise, sprout growing upward, smiling learner with backpack as a secondary contextual image; clear silhouette of 生, high contrast, uncluttered. Never label 一 as literally meaning ground in ordinary Mandarin, or treat a modern glyph split as proved etymology.

For a verified semantic-phonetic compound, the format may instead show component blocks with each verified meaning/sound role and a short label distinguishing actual history from invented memory association (e.g. 谁). Do not force every character into the same decomposition pattern.

## 5. Format B — Multi-character word (e.g. 同学, 今天)

### Required visual hierarchy

- Top ~1/3: vivid illustration that evokes the word; integrated with the character area, not an extra decorative header.
- Main target word very large, tone-marked pinyin, English and French translations.
- Lower area: one readable constituent block per Han character or meaningful group where more appropriate. Each block shows big Hanzi, pinyin, one short gloss appropriate to this word. Do not recursively break every constituent down into radicals or write its full history.
- End with a short meaning combination or memory association if useful. Formula should be an understandable gloss/memory aid, not asserted historical etymology or guaranteed literal derivation; for opaque idioms do not pretend constituent glosses explain the whole.
- No history paragraph, repeated mnemonic paragraph or example sentence by default. If an exceptional usage needs clarification, use a tiny number of **words**, not tiny type; omit optional details rather than compromising readability.

### Exact-print whitelist for 同学 (the successful ChatGPT and Gemini test)

同学
tóngxué
Classmate
Camarade de classe
同
tóng
Same
学
xué
To study
SAME + STUDY = CLASSMATE

Art guidance (not printed): two classmates studying together at the same desk. Simple warm vivid storybook scene integrated near the top; clear full word beneath or against the quiet light part of the illustration. Place the two character blocks side by side below the main term. The footer is a memory gloss, not a historical formula.

### Exact-print whitelist for 今天

今天
jīntiān
Today
Aujourd’hui
今
jīn
Now
天
tiān
Day
NOW + DAY = TODAY

Art guidance (not printed): person opening a calendar to the current day, sunrise. Do not add dates, month names, decorative text or history of both characters on the compound card. If the art calls for visible calendar text it must appear explicitly in whitelist or remain wordless.

## 6. Generic outgoing prompt pattern

Use the following content structure, adapting to chosen single or multi format and actual available data. This is a design requirement, not a second standalone runtime template.

> Generate one finished illustrated Mandarin learning-card image now. Input context (not to print): [selected word, reading, meaning, verified optional data]. Prepare the short exact print-text list below before generating the image, using the supplied fields, adding only essential accurate missing translations/glosses; omit unsupported optional history. Never print unfilled values or instructions.\
> **Print text only:** [whitelist generated from available data, with concise completion rules for external AI if necessary].\
> **Layout:** 2:3 portrait, upper-third memorable integrated illustration, enormous dark accurate target character(s), large official pinyin and English/French translation, [only single-character or multi-character layout instructions]. All characters and labels readable on a phone; use strong contrast. Shorten optional content rather than reducing font size.\
> **Do not add other writing:** no generic title, extra headings, example sentences, French pronunciation approximations, watermark, filler, or unverified claims. Use illustration creativity within these limits. If supplied, use the reference image only for visual layout/style, not as a source of text for a different word.\
> Generate and display the finished image directly. This is a draft subject to human review; do not upload, approve or save it to the app automatically.

If dynamically preparing the list inside the external AI is necessary, explicitly allow only the enumerated field types with limits; do not ask the external model to print placeholder instructions. The strict allowlist is finalized by the external AI before rendering. When all text is known, output an already complete exact whitelist.

## 7. Implementation and acceptance

1. Inspect the shared generator and existing design markdown, add branching/field handling only as required, and simplify the actual outgoing text to match the two successful designs. Preserve existing button behavior for Memory Palace and all other missing-card entry points. Make copy/loading messages provider-neutral ("Copy this prompt into an image-capable AI") instead of implying ChatGPT is mandatory.
2. Add minimal tests in existing framework for:
   - single Han character (生), uses single-character rules and no default example sentence;
   - 同学 and 今天, use compound rules, not recursive etymology;
   - missing French translation/optional fields and incomplete historical evidence: no Unspecified, unresolved markers, personal hints, or fabricated data in printed instructions; valid external completion direction;
   - correct selected sense/pinyin, supplementary Unicode Han if feasible, mixed/empty term handling;
   - valid template build asset, retry/copy behavior, stale request handling in existing interface, no direct API calls added.
3. Inspect sample copied prompts as rendered to the learner, not just template source. Compare prompt specificity to the successful exact-list samples. One targeted run plus one established release-candidate suite as appropriate; avoid redundant audits and Android USB troubleshooting.
4. Verify approved-card display, metadata suppression, pronunciation and Memory Palace pin behavior remain unchanged. Do not alter existing generated assets, statuses, Supabase data, personal progress or database schema.
5. Report changed files, one single and one multi-character copied prompt excerpt (or where to view them), test results, and any limitation. Do not claim identical rendering across AI providers or that images were generated/tested remotely by Codex. Actual external generation quality will be checked by the user. Keep unrelated work uncommitted; do not commit or deploy until user reviews and authorizes the follow-up.

## Copyable Codex instruction

> Continue from the existing myCello session. Read mandarin/docs/active/myCello_Vocabulary_Card_Prompt_Redesign.md and update the existing shared vocabulary card prompt generator according to its two card formats and strict print-text rules. Preserve current functionality, data and approved cards. Test the change and report results before committing or deploying.

**END OF SPECIFICATION**
