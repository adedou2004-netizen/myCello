# myCello — Vocabulary Card Naming Standard

## Standard filename

`english_pinyin-with-tone-numbers.png`

Use the filename convention only for object and export names. Keep dictionary pinyin in its existing standard Hanyu Pinyin format without inserted syllable hyphens. Display neutral-tone syllables without a tone mark. Write tone 5 in the filename.

| Chinese | Pinyin | Standard filename |
|---|---|---|
| 读 | dú | `read_du2.png` |
| 那 | nà | `that_na4.png` |
| 喝 | hē | `drink_he1.png` |
| 见 | jiàn | `see_jian4.png` |
| 家 | jiā | `home_jia1.png` |
| 回 | huí | `return_hui2.png` |
| 我 | wǒ | `i_wo3.png` |
| 说 | shuō | `speak_shuo1.png` |
| 三 | sān | `three_san1.png` |
| 下午 | xiàwǔ | `afternoon_xia4-wu3.png` |
| 星期 | xīngqī | `week_xing1-qi1.png` |
| 苹果 | píngguǒ | `apple_ping2-guo3.png` |
| 嘴巴 | zuǐba | `mouth_zui3-ba5.png` |
| 的 | de | `possessive-particle_de5.png` |
| 绿 | lǜ | `green_lv4.png` |

## Multiple cards for the same word

Same meaning, different illustrations: `drink_he1.png`, `drink_he1_v2.png`, `drink_he1_v3.png`.

Same character, different meanings: `home_jia1.png`, `family_jia1.png`.

## Strict naming rules

| Element | Rule |
|---|---|
| English identifier | Lowercase |
| Multiple English words | Hyphen |
| English/pinyin separator | Underscore |
| Pinyin | A tone number from 1 to 5 after every syllable, with ASCII letters and no accents |
| Multiple Chinese syllables | Hyphen |
| Neutral tone | Number 5 |
| ü | Use `v`, e.g. `nv3` |
| Additional illustrations | `_v2`, `_v3`, etc. |
| Extension | `.png` |
| Approval status | Stored in database, not filename |

## Reconciliation

1. Inventory existing images in Supabase `man_vocabularyCard`.
2. Compare filenames with vocabulary records, including meaning, pinyin, tone numbers and versions.
3. Produce a migration report identifying incorrect filenames, duplicates, missing images and broken database links.
4. After authorization, correct filenames and database references while preserving approval statuses. Never overwrite or delete approved materials without explicit permission.
5. Retrieve images using the stored bucket and exact object path. A compliant filename is never a substitute for the stored path.
6. Verify the canonical object before updating references. Preserve the original object and the approval and sharing values. Convert non-PNG images to PNG before creating the new object.

## Administration requirements

Automatically generate compliant filenames when creating or uploading vocabulary cards. Distinguish between:

- Approved card with accessible image.
- Approved card with missing image.
- Draft card.
- Rejected card.
- No card created yet.

Show approval independently of image availability. Distinguish an unchecked preview, a missing image, and an unavailable image or connection. Inventory confirms a path was listed. A successful preview confirms it can actually be displayed.

## Implementation status

See [Implementation progress](IMPLEMENTATION_PROGRESS.md) for the verified reconciliation status.
