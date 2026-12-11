# myCello Mandarin — Database and storage audit

**Destination:** `mandarin/docs/2026-12-10-mandarin-schema-audit.md` relative to the myCello repository root. If VS Code is opened directly in `mandarin`, use `docs/2026-12-10-mandarin-schema-audit.md`.

**Phase:** Read-only discovery and documentation. Destructive cleanup requires a separate, explicit approval.

## 1. Objective

Inventory the actual live Supabase structures supporting the current Mandarin application, reconcile them with the current application and migration history, identify obsolete structures, and maintain a high-resolution canonical database diagram at `mandarin/docs/schema.png`. Preserve all other applications and shared services. Do not redesign or implement unrelated functionality.

## 2. Establish baseline

- Identify repository root, Mandarin app root, current branch, commit, working-tree changes, deployed version if available, and configured Supabase project identity. Preserve uncommitted user work; never reset or switch branches automatically.
- Identify learner app, administration app, shared libraries, server functions, synchronization workers, scripts, tests, migrations and legacy deployed clients. Search outside the Mandarin subtree for cross-application dependencies when accessible.
- Inspect the existing docs and diagrams before creating replacements. Record differences between previous diagrams, migration-defined structures and live structures.
- Use an authenticated read-only connection for metadata inspection. Verify the target project before querying. Check CLI version/help and current Supabase documentation as needed. Do not expose credentials, personal rows, tokens or service keys in logs or documentation.
- If live access is unavailable, complete source-side inventory, mark live verification blocked, and do not represent migration-derived structures as verified production reality.

## 3. Live inventory (read-only)

Inventory application-owned and relevant shared schemas, tables, columns, types, defaults, constraints, keys, relationships, indexes, views/materialized views, functions/RPC signatures, triggers, sequences, grants, RLS policies, storage bucket configuration and object counts, edge functions, scheduled jobs and relevant publication/realtime dependencies. Use PostgreSQL catalogs and information_schema; inspect storage metadata without altering objects. Do not export user data. Record exact object names and schema qualification; distinguish physical FK relationships from logical application relationships.

Identify ownership separately from naming conventions: a `man_` prefix is not sufficient proof of exclusive use, and legacy Mandarin objects may lack it. Shared authentication, extensions and other applications are protected by default.

## 4. Source dependency matrix

Trace each feature from UI to persistence, including direct and indirect calls, dynamic names, RPCs, triggers, background workers, storage URLs, migrations, scripts, and deployment compatibility.

| Area | Trace |
|---|---|
| Capture / Add Word | lookup, personal capture, pending submission and approval |
| My Words | personal vocabulary, user-specific hints, persistence |
| Review | FSRS state, scheduling, review history |
| Quiz | skill-specific results, checkpoints |
| Lessons | shared and private lessons, practice state, graduation after three successful passes |
| Memory Palace | shared room images, private pins, approved card references |
| Settings | preferences, backup, restoration, unfinished sessions |
| Admin vocabulary | dictionary entries, review and synchronization |
| Admin vocabulary cards | generation prompts, draft/approved/rejected lifecycle, asset retrieval |
| Authentication | registration, membership, isolation, recovery and shared dependencies |

Verify local IndexedDB stores separately; distinguish local-only, shared server, user-scoped server, and storage assets. Do not assume that every historical design decision is implemented. Verify actual bucket names, case, paths and references, including `man_vocabularyCard`, `man_audio`, `man_cover`, and legacy `mandarin-assets`. Locate the actual Memory Palace image bucket. Never remove approved images, personal content or pending submissions.

## 5. Classification and evidence

For each object (including obsolete columns and buckets), report exact name, type, ownership, purpose, evidence (source file:line and/or catalog dependency), data/object count if safe, live/migration status, classification, confidence, proposed action and risk. Classifications: KEEP, MIGRATE, INVESTIGATE, REMOVE AFTER APPROVAL. Absence of a text match does not establish non-use. Check external clients and shared dependencies; if unavailable, mark uncertainty. Flag migration drift, duplicate structures and security issues independently of cleanup candidates. Assess exposed-table RLS, ownership checks, grants, privileged functions, views and storage policies without changing them.

## 6. Documentation deliverables

Place canonical documentation in the Mandarin application's `docs/` directory; do not create a second parallel documentation tree.

- `schema.png`: actual live Mandarin database structure, high-resolution (prefer 4K/5K or larger as needed), legible at normal zoom and when enlarged. Include table names, fields/types, PK/FK markers, relationships/cardinality, groups by function, and clear distinctions between shared and personal data. Include storage bucket relationships and a separate clearly labeled local IndexedDB area if useful; do not depict these as PostgreSQL tables. Label logical links differently from physical FKs. Include verification date, source commit, scope, and legend. Avoid personal data and secrets. Ensure no overlap or clipped text; open the PNG and visually inspect it. If the schema is large, add supplementary detail diagrams but preserve the canonical overview. Keep editable diagram source (e.g. DOT or Mermaid) and a reproducible generation command in docs. Do not substitute a proposed architecture for the live schema. If live verification is blocked, preserve the last verified canonical diagram and create a separately named unverified draft only.
- `schema.md`: detailed inventory of current live structure, data ownership, persistence map, relationships, functions, storage, policies, and known discrepancies. Link to `schema.png` and diagram regeneration instructions.
- `schema.sql`: scoped, schema-only snapshot of verified Mandarin-owned DDL, with required shared dependencies explicitly identified, no user rows or credentials. Clearly mark as documentation, not a migration or an automatically executable restore script; do not include destructive commands. Document omissions or limitations. Preserve existing migration history as the authoritative change sequence.
- `schema-audit.md`: evidence matrix, source/live drift, security findings, cleanup candidates, proposed dependency-safe ordering, backup/restore requirements, and blockers. Include a concise decision table for owner approval.

Archive an existing diagram safely in git history or a clearly labeled historical location; do not delete unrelated docs. During this audit, update canonical files only when verified; label the diagram as pre-cleanup. After separately authorized cleanup, regenerate all three canonical schema files from the actual post-cleanup state.

## 7. Cleanup approval gate (future phase, not authorized here)

Propose exact changes and expected effects; include backup of affected data and storage objects, tested recovery approach, dependency ordering, compatibility with deployed clients, reversible migration where feasible, and post-change tests. No DROP, TRUNCATE, DELETE, UPDATE, bucket removal, policy changes, migration application, production deployment, queue processing, or other database/storage writes during this audit. No cascade deletion. Do not commit/push/deploy automatically. Documentation-only edits and read-only inspections are allowed.

## 8. Acceptance criteria

- Every current learner/admin area has a documented persistence path or explicit blocker.
- All accessible live Mandarin objects and relevant shared dependencies are inventoried and classified with evidence.
- Cross-application and legacy-client risks are explicitly addressed.
- Canonical `docs/schema.png` is generated from verified current live metadata and visually checked, or a clear live-access blocker is recorded and previous verified files preserved.
- `schema.md`, `schema.sql`, and `schema-audit.md` agree with the verified scope and distinguish local vs server data.
- No application code, production data, policies, or storage contents are changed.
- Report files created/updated, exact verification performed, uncertainties and decisions needed. Stop for owner review before cleanup.

## 9. Ongoing documentation rule

Add a scoped rule to the existing Mandarin agent instructions (or document it in `schema.md` if no suitable agent instructions exist): any approved migration affecting Mandarin schema, relationships or storage must include review and regeneration of the canonical schema PNG, Markdown and SQL snapshot after verification. Record the commit and verification date. Never label a proposed or unverified schema as production truth.

**END OF SPECIFICATION**
