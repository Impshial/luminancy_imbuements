# Luminancy design tools

The homepage links to Imbuements, Resonator Simulator, Spectra Catalog and Research Designer. Imbuements opens one shared catalog. Anyone who can reach the site can read it, edit decisions and notes, and add or delete custom ideas. The catalog opens at the same address on every device. [Open Luminancy](https://luminancy-imbuements.vercel.app/)

| Tool | Routes | Storage |
| --- | --- | --- |
| Home | `/`, `/index.html` | Tool navigation |
| Imbuements | `/imbuements`, `/imbuements.html` | Existing Supabase catalog |
| Spectra Catalog | `/spectra`, `/spectra.html` | Separate shared Supabase material catalog |
| Resonator Simulator | `/resonator`, `/resonator.html` | Browser storage and JSON layout files |
| Research Designer | `/research`, `/research.html` | Page memory only |

## Research Designer

Orrery Alignment reads the Spectra Catalog through GET `/api/spectra`. The game checks the nine playtest profiles before using them. When a profile changes it labels the local snapshot and keeps the rest of the Catalog. An offline game has 14 materials. Reloading clears the board. Run `node tests/research-browser.mjs` with the same Playwright settings as the other browser checks.

## Catalog

The browser loads the saved record before enabling edits. Wait for **Synced** before switching devices. Returning to the page or reconnecting refreshes the catalog. Independent changes merge by entry, and competing changes to an entry can be reviewed. Interrupted saves are retained on the editing device when browser storage is available. Previously pending edits are compared with their saved base and the current record. **Review pending edits** appears when a local version requires a decision.

**Backup JSON** downloads the custom ideas, decisions, notes, and Spectra costs. **Import** merges a JSON backup or reviewed HTML file with the current catalog. **Export notes** downloads Markdown. Backups and imports are optional.

## Resonator Simulator

Place a Resonator and select a Platform to choose a Sample. The simulator reads the shared Spectra Catalog with GET `/api/spectra`. Profiles resolve by kind and registry ID. Refresh reloads saved yields. Custom samples use relative strengths and work offline. White and Color views share a 48-cell route with a six-Splitter limit. The first empty Platform can show a guide cube. Extraction uses the first eligible real Sample.

Extract models one strength-15 pulse. A successful eight-second trial costs 100 mB. Interference shuts down after half a second and costs 5 mB. Inspect projected and completed collector gains, losses and overflow. Audio, model geometry and the Spectra texture are served locally. To rebuild the indexed device geometry from the supplied reference assets, run `python tools/build-optics.py PATH/TO/reference` with Pillow installed.

Shift-scroll or use the on-screen rotation arrows to turn a device. Drag to pan, use Fit layout to frame the board, or Find source to center the Resonator. Version 5 layout files preserve per-station profiles and starting quantities. Versions 1–4 import their manual palettes as Custom samples. Trials only affect the current display.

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
