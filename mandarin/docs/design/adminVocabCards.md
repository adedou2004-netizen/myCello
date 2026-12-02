# Admin Vocabulary Cards

## Local Administration Vocabulary Review Dashboard

![Dashboard mockup](./Local%20Administration%20Vocabulary%20Review%20Dashboard.png)

The local admin home now combines Vocabulary Management and Vocabulary Cards. The Vocabulary Browser searches Hanzi, pinyin, English, and French and filters by HSK and status. Word Details groups vocabulary editing, components, examples, audio, and editable pronunciation hints. Vocabulary Card Review shows private drafts in Review Queue and shared approved cards in Published.

**Create / Edit Card** opens the authoring dialog. **Export AI card request** fills the [Vocabulary Card Image Prompt](./vocabulary_card_image_prompt.md) for the selected word. Imported and generated cards start as private drafts.

**Approve Locally** keeps a card private. **Approve & Publish** uses the existing Supabase flow for storage-backed cards. **Request Changes** stores a local note and removes the draft from the queue until it is returned for review.

## Earlier card production specification

Specification status: Draft — not yet approved or complete.

![Admin Vocabulary Cards design](./adminVocabCards.png)

Design image: expected alongside this file; original PNG upload pending. The following is a starter specification based on prior documented decisions, not a completed visual audit. Confirm all details against the supplied design.

## Purpose
Research and prepare vocabulary card drafts.

## Entry conditions
Local administration navigation and word selection.

## Interface elements
History, sources, components, mnemonic, illustration import, preview, PNG export, approval/rejection.

## Card production requirements

Manual creation accepts externally completed cards, including cards made with ChatGPT. Support drag-and-drop, file selection, and batch image import. Use the established filename convention to associate an image when its vocabulary entry is unambiguous. Allow manual association for unresolved images.

Automatic creation supports a single entry, selected entries, an entire existing lesson, and entries with missing cards. Reuse existing vocabulary, research, and suitable approved cards. Generate only missing material in the normal workflow. Use a consistent programmatic card template with optional AI-generated illustrations. Track progress per entry, resume interrupted work, and retry failed entries. The MVP requires no paid external AI APIs. Selecting an existing lesson as input is part of card production.

Both methods use the same vocabulary catalog, Supabase Storage, and Draft, Approved, and Rejected workflow. Imported and generated cards start as private Drafts. Support individual decisions and a batch review gallery with explicit multi-selection approval. Approval and public sharing require explicit action.

Allow explicit replacement of the active card with a manually imported or generated card. Keep previous approved versions and allow restoration. Each entry can have one active approved card. Use a separate immutable asset path for each version. Overwriting or deleting approved assets requires explicit authorization. Replacement and restoration change the active card selection while preserving vocabulary identity, learning statistics, SRS, lessons, and personal memory palace associations. The learning app resolves the active approved card regardless of its creation method and respects existing access rules.

## Current scope

Stage 2 covers reliable retrieval and local reconciliation of existing cards. Keep existing creation and review controls available. New production workflows, the review gallery, cloud publishing, and version activation follow separately.

## Data
Research and card metadata use the shared catalog and Storage. See [DATABASE](../DATABASE.md) for the existing relationship and versioning proposal, and [ARCHITECTURE](../ARCHITECTURE.md) for current operations.

## Navigation
Return to vocabulary management or next selected record.

## Acceptance criteria
- [ ] Confirm visual reference and all controls.
- [ ] Confirm behavior, data writes, navigation and error states.
- [ ] Obtain explicit specification approval.
- [ ] Verify implementation and real-device behavior where applicable.

Authoritative generation rules: [Vocabulary card prompts](../vocabulary_card_prompts.md).
