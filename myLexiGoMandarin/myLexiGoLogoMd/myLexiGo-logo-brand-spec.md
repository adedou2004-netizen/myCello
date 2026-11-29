# myLexiGo — Official Logo and Brand Colour Specification

**Status:** Reference specification for the Mandarin app and future myLexiGo interfaces\
**Source of truth:** The user-provided original logo image, `ChatGPT Image Nov 12, 2026, 09_33_01 PM(1).png`.\
**Important:** Use the original artwork as the master asset. Do not recreate or approximate the logo independently in every screen.

## 1. Official wordmark

The brand is spelled **myLexiGo** (case-sensitive):

- **my** — deep blue.
- **Lexi** — green.
- **Go** — the *same* deep blue as **my**.
- Retain the original bold, italic/slanted, closely joined lettering and its relative proportions. Do not replace it with an ordinary font and assume the result is identical.
- Do not insert spaces between `my`, `Lexi` and `Go`.

## 2. Measured colour references

The following are **exact RGB samples taken from the supplied raster logo**. They are useful as *solid-colour design tokens*, but do not imply that the original artwork uses only two perfectly uniform flat fills. The original graphic has visible variations/gradients and anti-aliasing.

| Token | HEX | RGB | Role |
| --- | --- | --- | --- |
| `--lexigo-blue` | **`#001184`** | **`0, 17, 132`** | `my`, `Go`, brand-blue typography and interface accents |
| `--lexigo-green` | **`#1C9C02`** | **`28, 156, 2`** | `Lexi`, green brand accents |

**Accuracy note:** These HEX values describe sampled pixels in the supplied PNG, **not independently confirmed original vector design parameters**. For the exact logo appearance—including gradients, shape, and edges—display the original image file or an SVG faithfully traced/converted from it. Do not replace its appearance with flat fills merely because these tokens are specified here.

```css
:root {
  --lexigo-blue: #001184;
  --lexigo-green: #1C9C02;
}
```

## 3. Six stones: mandatory brand element

Below the lettering are **exactly six** separate, filled, slanted oval/pebble shapes.

From **left to right**:

1. Small **blue** stone.
2. **Green** stone.
3. **Blue** stone.
4. **Green** stone.
5. **Blue** stone.
6. Large **green** stone.

Keep their **original individual sizes, positions, tilt, spacing and overall sweep**. The count may never change to three, four, five or seven. Do not substitute dots, circles, a continuous underline or a generic arrow. Use the supplied original image for precise geometry; these descriptions do not replace it.

## 4. Rules for all app screens

- Use one canonical logo asset for every header, splash screen, navigation layout and marketing mockup.
- The logo must not be redrawn by AI image generation, typeset anew, or approximated with CSS text.
- Maintain its original aspect ratio and clear space. Use `object-fit: contain` or the equivalent; never stretch or crop.
- On compact mobile layouts, reduce the **whole logo uniformly** so the six stones remain visible.
- Use the same brand-blue and brand-green colour tokens throughout the interface when solid accents are needed. Paler green states or brighter action greens, if desired, must have separate tokens and should **not** be substituted for the logo colours.
- The accompanying label is **Mandarin (中文)**; it is separate from the logo and should not be incorporated into the brand artwork.

## 5. Implementation recommendation

Store the original logo at a stable project path, for example:

```text
public/branding/mylexigo-logo.png
```

Use an exact copy of the provided master logo file. If a verified faithful vector version becomes available, use `mylexigo-logo.svg` instead. The implementation can then reference a **single file**, rather than reassembling the wordmark and stones on each page.

Example HTML:

```html
<img
  src="/branding/mylexigo-logo.png"
  alt="myLexiGo"
  class="brand-logo"
/>
```

```css
.brand-logo {
  display: block;
  width: min(180px, 45vw);
  height: auto;
  object-fit: contain;
}
```

## 6. Acceptance checklist

- [ ] Spelling/capitalization reads exactly `myLexiGo`.
- [ ] `my` and `Go` match in deep blue.
- [ ] `Lexi` is green.
- [ ] There are **exactly six** stones, alternating blue/green from left to right.
- [ ] Stone shapes, sizes and positioning match the original supplied logo, not an interpretation.
- [ ] The exact same master logo file is reused on every screen.
- [ ] The original proportions and any gradients remain intact.
- [ ] Solid UI colour tokens use the measured HEX references where appropriate.

## 7. Source artwork

Reference file supplied by the user:

`ChatGPT Image Nov 12, 2026, 09_33_01 PM(1).png`

**Do not replace this source asset with a logo copied from an AI-generated screenshot.** Screenshots are previews, not branding masters.
