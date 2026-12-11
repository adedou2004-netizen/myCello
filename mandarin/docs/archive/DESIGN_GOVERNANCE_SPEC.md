# myLexiGo Mandarin — Permanent interface design governance

Archived as completed documentation work. Current standing design rules are in [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md), [Mandarin agent guidance](../../AGENTS.md), and [SCREENS.md](../SCREENS.md).

**Date:** 2026-12-09  
**Archived location:** `mandarin/docs/archive/DESIGN_GOVERNANCE_SPEC.md`.  
**Status:** Approved direction: preserve the existing product visual identity and make consistency mandatory for new interfaces. This specification authorizes documentation changes only, not implementation of authentication or other UI changes.

## 1. Objective

Every new or revised learner or administration interface must look like part of myLexiGo Mandarin. Reuse existing approved design work, maintain accessibility and responsive behavior, and prevent agents from silently replacing working screens or inventing alternative branding. These rules apply to future Codex, Antigravity and other coding-agent sessions.

## 2. Discover existing sources before editing

Inspect the actual local repository, including untracked and modified files. Read applicable `AGENTS.md` files and existing design documentation. Search for the following previously discussed names; their actual paths and current contents have not been independently verified:

- `mandarin/docs/DESIGN_SYSTEM.md`
- `myLexiGo-logo-brand-spec(1).md` or equivalent branding specification
- `mandarin/docs/design/review.md`, `lessons.md` or equivalent screen specifications
- `mylexigo-logo.png` and other approved brand assets
- Existing Canva exports, screen reference images, CSS custom properties, shared styles, and implementation entry points.

Use the current approved deployed interface as a reference; the December 9 audit found that the local checkout and deployed HTML differ. In particular, preserve the deployed personal pronunciation rule editor. Do not assume the local version is the definitive visual or functional baseline.

Record the actual source paths, relevant CSS selectors/tokens, logo asset paths, and any contradictions. Do not invent missing filenames, recreate a logo, or silently choose between conflicting approved sources. If a source is missing, document that fact and request the owner's decision only when needed. Existing documents are to be extended, not replaced by competing specifications.

## 3. Establish one canonical design system

Update the existing master design-system document in place. If none exists, create `mandarin/docs/DESIGN_SYSTEM.md` after verifying the repository conventions. Include or link to the following:

### 3.1 Brand identity

- Product name: myLexiGo Mandarin, using exact capitalization and official assets from the verified brand specification.
- Previously recorded palette: myLexiGo blue `#001184`, green `#1C9C02`, white `#FFFFFF`. These are candidate documented values from earlier design discussions; verify against the authoritative brand files and approved screens before treating them as canonical. Record discrepancies rather than silently changing existing colors.
- Reuse the official logo image/vector and its approved variants; do not redraw, approximate, recolor, distort, crop, or replace it. Respect clear space, minimum size and proportions from the brand specification. Do not fabricate missing brand rules.
- Document approved semantic color roles: background, text, actions, links, borders, disabled, focus, error, success and warning. If a contrast issue exists, report it and propose an accessible variant rather than casually changing brand colors.

### 3.2 Shared visual language

Inventory existing typography (including Hanzi and pinyin rendering), spacing, radii, borders, shadows, button styles, form controls, icon family, header, navigation, cards, dialogs, and responsive breakpoints. Reference actual code and approved designs. Use existing CSS variables/classes and components where possible. Where the app is static HTML/JavaScript, reuse its existing CSS and markup conventions; do not introduce a framework or design library simply for consistency.

Distinguish shared tokens from screen-specific styles. Document reusable component states: normal, hover where appropriate, keyboard focus, pressed, disabled, loading, empty, error and success. Keep screen-specific exceptions explicit and justified.

### 3.3 Screen and device rules

- Learner app: mobile-first, clear navigation, large readable Mandarin characters, readable tone-marked pinyin, accessible controls, no horizontal overflow, no loss of functionality on narrow screens.
- Administration: desktop-oriented where appropriate; maintain existing efficient workflows, visible controls and usable tables. Do not force a phone-style layout onto the administration application.
- Desktop learner UI should adapt the same design language, not become a separate brand.
- Preserve existing navigation, data behavior, local storage and backup/restore, unless a separate approved functional specification authorizes changes.
- Use semantic HTML, accessible labels, visible focus, keyboard navigation, meaningful alt text, and WCAG 2.2 AA contrast targets (4.5:1 normal text, 3:1 large text and relevant UI boundaries). Avoid color-only status cues; keep touch targets comfortably sized (aim for 44 CSS px where feasible).

## 4. Permanent agent instruction

Inspect and amend the applicable existing `AGENTS.md` (merge with its instructions; do not overwrite). If there is no suitable file, create `mandarin/AGENTS.md` so that its scope covers the Mandarin app. If root-level instructions already govern the whole multi-app repository, avoid imposing Mandarin-specific branding on Mamie Lemonde.

Add an enduring rule equivalent to:

> Before creating or modifying any myLexiGo Mandarin interface, read the canonical design system, official branding specification, applicable screen design specification, and approved visual references. Reuse existing tokens, styles, components and official logo assets. Preserve approved layouts and working features. Do not invent a new palette, typography, logo, navigation or design system. If documentation conflicts or an exception is necessary, report it and obtain owner approval before changing the approved design. Validate mobile and desktop behavior, accessibility and visual consistency; report the source references and verification evidence. Do not deploy UI changes without the owner's authorization.

Replace generic paths with the actual verified relative paths in the agent instruction. Include links to the screen-spec index if one exists. Keep the instruction concise and avoid duplicating the complete design system inside AGENTS.md.

## 5. Screen-specific design documentation

Maintain one index of screen specifications in the existing docs structure. Add or update a template for new screen specs containing:

1. Purpose and audience.
2. Existing design-system references and approved visual source.
3. Layout, hierarchy, navigation and official assets.
4. Reused components and token references.
5. Screen states and interactions (including errors and loading).
6. Responsive and accessibility requirements.
7. Functional constraints and regression checks.
8. Approved decisions, proposed exceptions and outstanding questions.
9. Acceptance criteria and approval status.

Do not duplicate branding values across screen files; inherit the master design system.

## 6. Authentication screen — documentation only

Create or extend the existing authentication design document, preferably `mandarin/docs/design/authentication.md` if that matches repository conventions. Link it to the existing authentication architecture documents, including `AUTHENTICATION_STAGE_1.md` if present. This is a design brief, not authorization to implement or deploy.

- Show the actual official myLexiGo logo and product name using the existing app styling, not a generic illustration or substitute logo.
- Reuse the verified application palette, typography, spacing, controls and form styles.
- Present Google sign-in as the owner's preferred method. Google plus email/password fallback was proposed; final method selection is pending explicit confirmation. Use official Google button branding requirements at implementation time; do not recolor Google's logo to match the app.
- Initial testing must accommodate the owner and her son; invitation-only enrollment is proposed, not yet formally confirmed. Do not conflate identity, membership and commercial licensing.
- Document sign-in, registration/invitation, password recovery (if applicable), loading, validation, unauthorized membership, and sign-out states. Include remembered-device behavior as a proposed decision pending confirmation.
- Personal data remains local with the existing backup/restore workflow as the established design direction; no authentication-driven upload, queue claim, data migration or snapshot reset is authorized.
- Preserve shared Supabase identity and separate application membership as the proposed architecture; production signup remains blocked pending the security and membership work identified in the December 9 audit.
- Do not invent final visual placement or copy where existing approved designs do not settle it; provide a proposed design for owner review before implementation.

## 7. Workflow for every future interface change

1. Read applicable agent instructions and design references.
2. Identify approved baseline, affected screens and existing components.
3. Document proposed layout and any genuine design decisions; get approval for departures from established design.
4. Implement only when a separate authorized implementation request exists.
5. Verify at narrow phone (e.g. 360 px), typical phone (390 px), tablet and desktop widths; use actual available browsers/screenshots, not claimed tests. Check keyboard and focus, long text, Hanzi, loading/error states and no horizontal overflow. Verify affected functionality and compare screenshots with approved references.
6. Report changed files, reused tokens/assets, test results, remaining differences and blockers. Do not claim visual approval on the owner's behalf.

## 8. Scope and safeguards for this task

- Documentation changes only. Do not edit HTML, CSS, JavaScript, database schema, Auth, storage, policies, deployment settings, or existing learner data.
- Do not reset, stash, checkout, clean, pull, merge, commit or push the dirty working tree as part of this task. Preserve unrelated modifications and untracked work.
- No new dependencies, deployment or production enrollment.
- Preserve existing documents and approved design references; use targeted edits.
- Do not mark an unverified design as approved. If direct access to Canva or deployed visuals is unavailable, report that limitation.

## 9. Acceptance criteria for documentation delivery

- [ ] Existing design files, logo and CSS sources located and actual paths reported (or missing items identified).
- [ ] One canonical master design document is designated and updated without losing prior rules.
- [ ] Applicable AGENTS.md contains mandatory pre-UI design instructions with verified links.
- [ ] Screen-specific spec index/template is established without duplicate competing rules.
- [ ] Authentication design brief inherits the design system and distinguishes confirmed requirements from pending decisions.
- [ ] Existing branding, learner experience and administration design are preserved.
- [ ] Documentation links resolve and changed-file diff is reviewed; no unrelated files modified.
- [ ] Final report lists actual paths, modifications, conflicts, unverified items and decisions requiring owner approval.
- [ ] No application or database implementation occurred.

## 10. Final report format

Return: (1) discovered authoritative files and assets; (2) documented design tokens and any discrepancies; (3) exact files changed and summaries; (4) permanent agent rule location; (5) authentication design brief status; (6) checks performed and results; (7) unresolved decisions or missing sources; (8) explicit confirmation that no code, data or deployment was changed.

**END OF SPECIFICATION**
