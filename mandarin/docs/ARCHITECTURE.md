# Architecture and operations

## Run

Install the private snapshot at `mandarin/admin/.data/dictionary.json`. With Node.js 22, create `mandarin/admin/.data/.env.local` in a local editor and enter one line in this format:

```dotenv
MYCELLO_SUPABASE_KEY=
```

Paste the Supabase project **Secret key** after the equals sign and save. The `.data` directory is ignored by Git and excluded from the server's browser-facing routes and JSON backups. Use a local editor with AI completion disabled while editing this file. The configured key stays in the Node process and is sent only in authenticated requests to the project's Supabase endpoint.

From the repository root, start the server:

```sh
npm run admin
```

The server verifies an authenticated image read from each private bucket before it begins listening. Open `http://127.0.0.1:8765/` when the terminal reports **Supabase Storage verified**. Node binds only to loopback.

Run `npm run admin -- --offline` to work with the installed dictionary and local card files without a Supabase connection. Use connected mode for remote image previews, synchronization, and publishing.

Restart a running admin server after backend updates. An older server can load the current frontend from disk while still returning HTTP 404 for newly added API routes.

Use **Refresh shared dictionary** in the Vocabulary Browser to import the current Supabase entries by UUID. The first refresh keeps differing local values. Later refreshes update fields that still match the previous shared version and keep local edits. Drafts, pronunciation settings and local-only words remain in the snapshot. Each refresh saves a pre-refresh copy in the private `.data` directory and checks for concurrent saves.

See [Phase 2C shared lessons](SHARED_LESSONS.md) for the learner preview, catalog caching, legacy ID audit, and proposed hosted read contract.

No build system, web framework, authentication service, dictionary API or paid model is needed. `MYCELLO_ADMIN_PORT` optionally changes the port. Keep a stable port/origin: browser learning data is scoped to the origin.

| Data | Storage |
| --- | --- |
| Editable local dictionary, research, components, card metadata, admin lessons | `.data/dictionary.json` |
| Original recoverable administration state | `.data/original-backup.json` |
| Imported raster art and generated local SVG | Embedded in local administration JSON and its export |
| Original cloud vocabulary images | Private `man_vocabularyCard`; legacy art in private `mandarin-assets` |
| Other existing cloud assets | `man_audio`, `man_lesson_covers`, `memory_palaces`; unchanged |
| Local app dictionary, progress, SRS, lesson passes and palace choices | IndexedDB `myCello-learning`, store `snapshots`, key `current`; compatible full JSON in localStorage `mandarinAppV2` |
| Unfinished capture/photo/crop | Existing capture IndexedDB store |

## Learning persistence

Existing synchronous JSON commits remain intact so capture stays atomic and compatible. Each successful save queues a full IndexedDB checkpoint including SRS and lesson passes. The IndexedDB queue snapshots data at enqueue time and serializes writes. Startup recovers IndexedDB if compatibility JSON is absent. When compatibility JSON exists it takes precedence, avoiding replacement with a stale asynchronous checkpoint. A write failure displays a warning; export a backup. Abrupt termination before the queued transaction finishes can leave IndexedDB behind the compatible JSON.

This is dual persistence, not a completed IndexedDB-only cutover. The learning app still loads its legacy shared card viewer from Supabase; OCR/drawing libraries and models can require first-load downloads. Administration dictionary and card rendering are local. Device speech synthesis replaces the dictionary-audio Edge Function call; installed browser voices determine pronunciation availability.

## Transfer and privacy

Administration changes stay local. Export an administration JSON to transfer/restore the studio, or a learning bundle to merge words/lessons into Capture. Browser learning data on GitHub Pages and localhost are separate; use the app backup to transfer progress. Cloud writeback, image upload and publishing are not implemented.

## Existing vocabulary card access

The sync control lists the current and legacy bucket roots and updates local inventory and unambiguous links only after both reads succeed. Existing legacy rows retain their bucket and path. The preview route resolves linked records, tries the local card directory, and can read private objects from either existing card bucket. Use `.data/cards/<bucket>/<object path>` for local copies. The older flat directory layout is also supported for paths unique across buckets. The existing repository-hosted card has a bundled fallback. The administration backup still omits the original cloud image bytes.
