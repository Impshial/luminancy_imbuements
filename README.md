# Luminancy design tools

The homepage opens one shared Imbuements catalog. Anyone who can reach the site can read it, edit decisions and notes, and add or delete custom ideas. The catalog opens at the same address on every device. [Open Luminancy](https://luminancy-imbuements.vercel.app/)

| Tool | Routes | Storage |
| --- | --- | --- |
| Imbuements | `/`, `/index.html`, `/imbuements`, `/imbuements.html` | Existing Supabase catalog |
| Resonator Simulator | `/resonator`, `/resonator.html` | Browser storage and JSON layout files |

## Catalog

The browser loads the saved record before enabling edits. Wait for **Synced** before switching devices. Returning to the page or reconnecting refreshes the catalog. Independent changes merge by entry, and competing changes to an entry can be reviewed. Interrupted saves are retained on the editing device when browser storage is available. Previously pending edits are compared with their saved base and the current record. **Review pending edits** appears when a local version requires a decision.

**Backup JSON** downloads the custom ideas, decisions, and notes. **Import** merges a JSON backup or reviewed HTML file with the current catalog. **Export notes** downloads Markdown. Backups and imports are optional.

## Resonator Simulator

Arrange a Resonator, Resource Block, Mirrors, Splitters and Collectors. **Simulate** previews the beam. **Extract** runs one pulse through the current layout. A Focal Lens selects a color from a mix and a Dampener absorbs the right output. Shift-scroll rotates equipment. Drag empty space to pan, use **Fit layout** to frame all devices, or **Find source** to jump to the Resonator.

Layouts save locally and support undo and redo. **Save layout** and **Load layout** transfer layouts between browsers. The simulator runs independently of the catalog API.

## Local development

Use Node 22.12+ or 24. The app has no runtime package dependencies. Set these server variables in the ignored `.env.local` file or the process environment.

| Variable | Value |
| --- | --- |
| `SUPABASE_URL` | URL of the existing Luminancy Supabase project |
| `SUPABASE_SECRET_KEY` | Server-only secret key for that project |

Run `npm test`, then `npm start`. Open `http://localhost:3000/`. Set `PORT` to use another local port. Tests use fixtures.

## Hosting and storage

Vercel deploys `main` from the repository root. The static output is `public`. The Node function in `api/catalog.js` provides the same-origin catalog API. Configure the two server variables for Production. Use a disposable backend for testing writes.

The API reads and updates only row 1 in `public.luminancy_imbuements_v1`. A save includes its last known revision. A stale revision returns HTTP 409 and the client fetches the current record to reconcile changes. Schema and size validation apply before storage. Cross-origin browser writes are rejected. The database table retains its existing server-only grants and row-level security.

The production table is already provisioned. The SQL in `supabase/setup.sql` is a reference for provisioning a separate empty environment.
