# myCello — Documentation organization and lifecycle

Archived historical task record. The current lowercase `docs/`, `docs/active/`, and `docs/archive/` rules are maintained in [Mandarin agent guidance](../../AGENTS.md) and the [documentation index](../README.md); follow those current references over any historical paths below.

**Status:** Implemented and verified on December 8, 2026.
**Current workflow:** [Mandarin agent guidance](../../AGENTS.md) and the [documentation index](../README.md).

## Objective
Maintain a concise, reliable source of truth for myCello and reduce redundant agent context consumption. This task concerns documentation only, not application code or Supabase.

## Concurrency constraint
The authentication/synchronization audit is currently in progress. Do not move, rename, edit or delete `docs/AUTHENTICATION_SYNC_AUDIT.md`, its outputs, or any files being used by the ongoing audit. Do not start repository changes until that audit has finished, or until the user explicitly confirms the relevant files are no longer in use. Do not commit unrelated changes or modify another agent's working tree.

## Target organization
```text
mandarin/
  AGENTS.md
  docs/
    ARCHITECTURE.md
    DATABASE_SCHEMA.md
    PRODUCT_REQUIREMENTS.md
    FUTURE_PROGRESS.md
    active/
    archive/
```
These are target canonical names, not assertions that these files already exist. Preserve existing authoritative documents and avoid duplicate sources of truth. If a permanent document cannot be populated reliably, record the gap rather than inventing content.

## Stage 1 — Inventory
- Inspect git status, existing root and nested AGENTS.md files, docs, relevant Markdown files, and references to them.
- Classify files as current authoritative reference, active task, completed historical specification, superseded duplicate, or uncertain.
- Use code and verified implementation evidence to distinguish actual behavior from proposals. Do not infer completion from a filename or a specification.
- Report uncertain classifications and conflicts; leave them in place pending review.
- Preserve root README, setup/deployment guides and required tool-specific files in their appropriate locations.

## Stage 2 — Establish the structure
- Create active/ and archive/ as needed; add brief README/index files if useful to keep empty directories tracked.
- Consolidate confirmed architecture, schema and product requirements into the appropriate canonical references, retaining links to authoritative existing documents where consolidation would be wasteful.
- Keep FUTURE_PROGRESS.md focused on unfinished work and proposals, clearly distinguished from implemented behavior.
- Move verified completed specifications to archive/ using Git-aware moves; update broken relative links and references. Never move an unfinished or actively used file.
- Do not delete documents in this pass. Report obsolete duplicates that could later be removed with explicit approval.

## Stage 3 — Agent guidance
Merge these rules into existing `mandarin/AGENTS.md` without overwriting unrelated instructions or conflicting with higher-level repository guidance:
- Start with the assigned task and the smallest relevant set of current documentation and code.
- Do not bulk-read docs/ or archive/. Consult archived specifications only if explicitly requested or needed to resolve a specific historical question.
- Treat verified current documentation and actual implementation as evidence; flag discrepancies rather than silently rewriting requirements.
- Read the specific active specification named in the task. Do not implement unrelated active or archived work.
- New task specifications belong in docs/active/.
- After implementation and verification, update affected canonical documentation and FUTURE_PROGRESS.md, then move the completed specification into docs/archive/.
- Keep unfinished or blocked tasks active with clear status and blockers.
- Preserve privacy boundaries, approved assets, application behavior and existing data. Never delete or overwrite approved materials without explicit permission.
- Do not add full historical task instructions to AGENTS.md; keep it short.

## Stage 4 — Verification and report
- Inspect git diff and git status; ensure changes are documentation-only and do not include another agent's work.
- Verify moved-file references and Markdown links where practical; record any unverifiable links.
- Report the before/after structure, files moved, canonical documents updated, unresolved conflicts, and active tasks left untouched.
- No automatic commit, push, deployment or database changes. Ask the user to review the documentation diff before committing.

## Acceptance criteria
1. Existing authentication audit and other unfinished work remain accessible and unchanged while active.
2. Current authoritative documentation is clearly distinguished from historical specifications and future plans.
3. Agent instructions are concise and explicitly discourage unnecessary archive reading.
4. Existing information is preserved; no documents are deleted.
5. No application code, database, approved images, or personal learning data is changed.
6. The report identifies any unresolved documentation gaps and confirms scope of changes.
7. Once this task is verified, archive this specification as well, following the same lifecycle.

END OF SPECIFICATION
