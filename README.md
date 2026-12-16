# Luminancy design tools

The homepage links to Imbuements, Resonator Simulator and Spectra Catalog. Imbuements opens one shared catalog. Anyone who can reach the site can read it, edit decisions and notes, and add or delete custom ideas. The catalog opens at the same address on every device. [Open Luminancy](https://luminancy-imbuements.vercel.app/)

| Tool | Routes | Storage |
| --- | --- | --- |
| Home | `/`, `/index.html` | Tool navigation |
| Imbuements | `/imbuements`, `/imbuements.html` | Existing Supabase catalog |
| Spectra Catalog | `/spectra`, `/spectra.html` | Separate shared Supabase material catalog |
| Resonator Simulator | `/resonator`, `/resonator.html` | Browser storage and JSON layout files |

## Catalog

The browser loads the saved record before enabling edits. Wait for **Synced** before switching devices. Returning to the page or reconnecting refreshes the catalog. Independent changes merge by entry, and competing changes to an entry can be reviewed. Interrupted saves are retained on the editing device when browser storage is available. Previously pending edits are compared with their saved base and the current record. **Review pending edits** appears when a local version requires a decision.

**Backup JSON** downloads the custom ideas, decisions, notes, and Spectra costs. **Import** merges a JSON backup or reviewed HTML file with the current catalog. **Export notes** downloads Markdown. Backups and imports are optional.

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

The website uses the `master` branch and the repository root. The static output is `public`. The Node function in `api/catalog.js` provides the same-origin catalog API. Configure the two server variables for Production. Use a disposable backend for testing writes.

The API reads and updates only row 1 in `public.luminancy_imbuements_v1`. A save includes its last known revision. A stale revision returns HTTP 409 and the client fetches the current record to reconcile changes. Schema and size validation apply before storage. Cross-origin browser writes are rejected. The database table retains its existing server-only grants and row-level security.

The production table is already provisioned. The SQL in `supabase/setup.sql` is a reference for provisioning a separate empty environment.


## Spectra costs and material yields

Open a card's **Spectra cost** in Imbuements to price one application. Zero removes a color. A selected blank stays unpriced. The 123 built-in profiles and seven matching custom IDs use versioned defaults. Explicit changes, decisions and notes stay in the existing Imbuements record. The Markdown export includes totals or subtotals.

The **Spectra Catalog** stores extraction yields independently. **Items** changes one material. **Group by tag** changes the selected colors across every linked member, including individual exceptions on those colors. Undo restores the previous defaults and exceptions. Open a material or tag name to inspect membership, reset an exception, reapply a default or change export eligibility. Membership imports accept resolved CSV or Java data-pack ZIPs containing item tags. Review the proposed differences before applying them.

### Provision the catalog

1. Apply `supabase/spectra.sql` in the site's existing Supabase project. It creates the material records, revision and deletion tracking, and the transactional service-role function. Reapplying the migration preserves saved records.
2. Keep `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in the existing server environment. The browser uses the same-origin endpoints. Deploy the website when the migration is ready.
3. Open `/spectra`. Its first API read initializes the versioned seed transactionally. A fresh store has 1,297 materials, 1,182 assigned and 115 excluded. Later opens read saved values. To check synchronization, edit a cell in a disposable project, wait for **Synced**, then open it in a second browser.
4. **Back up Spectra** includes all candidates, exclusions, tag membership, defaults, individual exceptions and custom IDs. Restore previews changes before saving. Browser drafts use a separate local-storage prefix.

### Use the data pack

Choose **Download data pack** after saving. Put the ZIP directly into the test world's `datapacks` directory and run `/reload`, or reopen the world. Use `/datapack list enabled` to confirm it loaded. Java 1.20.1 uses pack format 15. Exact item profiles take priority over block fallbacks. Omission leaves lower-priority packs and built-in profiles available. Export never updates a running world.

### Disposable browser checks

Run `node --test tests/*.test.js` for the dependency-free suite. For the optional end-to-end check install Playwright and `@electric-sql/pglite` in a test environment, install Chromium with `npx playwright install chromium`, and run `node tests/browser.mjs`. It uses an in-memory PostgreSQL instance, executes both SQL files, checks the anonymous grants, exercises two browser contexts and downloads a real ZIP. Set `TEST_SCREENSHOTS` to keep desktop and phone captures. Production credentials are unnecessary.
