# Capture — OCR image preview sizing fix

Intended repository destination: `mandarin/docs/active/CAPTURE_OCR_PREVIEW_FIX.md`

## Objective
Correct the reported reduction of the image to 25% during the OCR capture workflow. Make Chinese text large enough to read and select on an Android phone in portrait orientation, without regressing working capture behavior.

## Investigation
- Reproduce the transition where the image becomes too small. Identify the actual cause in the current code, including CSS sizing, container constraints, transforms, canvas sizing and OCR preprocessing as applicable.
- Determine whether 25% describes display scale, OCR input downsampling, or both. Record the actual image dimensions and rendered dimensions before and after the transition. Do not assume the cause.

## Implementation
- Replace inappropriate fixed preview scaling with responsive sizing that uses the available mobile viewport width while preserving aspect ratio.
- Allow tall or wide images to remain readable through zoom and pan or scrolling as appropriate; reuse existing controls where possible. Avoid forcing a full tall image into a tiny preview.
- Preserve the selected region, selection handles and coordinate mapping between the displayed image and source pixels across zoom, resize and orientation changes.
- Keep display scaling separate from OCR input resolution. Preserve the existing OCR engine and working preprocessing unless evidence establishes that preprocessing itself causes the defect. If so, report the evidence and proposed change before altering OCR processing.
- Avoid introducing extra mandatory steps or settings. Preserve existing capture modes, save behavior, lesson assignment and desktop usability.

## Crop handles — four corners
- Retain exactly four visible corner crop handles: top-left, top-right, bottom-left and bottom-right. Each must remain independently draggable; do not introduce extra visible edge handles.
- Make the visible handles considerably smaller than the current implementation so they do not obscure Chinese characters or the crop boundary. Suggested starting size: 8–10 CSS pixels per visible marker, adjusted against the existing design; keep the border thin and distinguishable.
- Decouple the visible marker from its invisible interactive hit area. Aim for a 48 × 48 CSS pixel touch target per corner (at least 44 × 44 where practical), centered on the visible marker. These are proposed implementation defaults, not measured existing dimensions.
- Ensure touch targets remain usable at viewport edges, are not clipped by the preview container, and do not change size with image zoom. Resolve overlapping targets deterministically by proximity to the intended corner; avoid accidental dragging of another corner or the selection itself.
- Preserve existing crop geometry, accurate source-pixel mapping, minimum crop constraints and desktop pointer behavior. Keep drag responsive on Android; prevent page scrolling only during an active handle drag, without breaking normal preview scrolling or zooming.
- No additional mandatory controls or steps. Do not alter the OCR engine to implement this visual/touch interaction change.

## Acceptance criteria
- On an Android portrait viewport, the image uses the available preview width by default and does not unexpectedly shrink to 25% during OCR.
- Chinese characters remain readable or can be enlarged using accessible existing or necessary minimal zoom controls.
- Exactly four small visible corner markers remain; they obscure substantially less text than before, while their invisible touch targets remain generous. Verify each corner can be dragged with a finger, including near image edges and on a small crop; test at multiple zoom levels. Record before/after visible marker and hit-area dimensions.
- Selection remains accurate and the OCR receives the intended source region; no unintended loss of resolution.
- Existing capture-to-My-Words and selected-lesson behavior is not regressed.
- Test portrait mobile, tall and wide images, rotation, and desktop; run existing automated tests and add focused regression coverage where feasible.
- Report root cause, files changed, before/after dimensions, test results and any outstanding real-device verification. Do not claim Android acceptance without real-device testing.
- Keep this specification active until the user explicitly accepts the result. Do not deploy or push without authorization.

END OF SPECIFICATION
