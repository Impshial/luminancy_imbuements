# Luminancy Imbuements

A single shared catalog with no sign-in screen. The app has a small Node backend, a browser interface and one Supabase table. No third-party npm dependencies are required. Use Node 22.12+ or 24. Open START-HERE.md for the Codex task.

## Open the configured local copy

Run `npm start` from this checkout, then open the local Windows shortcut named `.env.bookmark.url`. The shortcut holds the private catalog link. The matching server settings are in `.env.local`. Both files stay on this computer and are excluded from Git and Vercel uploads. Keep a copy of the bookmark in your password manager.

## Before leaving the previous catalog

If personal work is visible in the old browser tab, click **Save a copy** there. Keep that reviewed HTML file somewhere private. The new site cannot read local files or the old browser's storage automatically. Once connected, use **Import** to load the reviewed HTML or a JSON backup. Imports preserve unrelated decisions and ask about conflicting entries.

## Set up once

1. Choose the intended Supabase project. A separate project limits the scope of its server key. Run [supabase/setup.sql](supabase/setup.sql) once in its SQL editor. This creates public.luminancy_imbuements_v1 and seeds an empty row only if absent. The Supabase Data API must serve the public schema for the server. Row-level security is on and browser roles have no table privileges.
2. Copy .env.example to .env.local in this project root. The latter is ignored by Git. Fill in these three server variables.

| Variable | Value |
|---|---|
| SUPABASE_URL | Project URL in the form https://PROJECT_REF.supabase.co |
| SUPABASE_SECRET_KEY | A server-only Supabase secret key starting with sb_secret_. Use a dedicated key for this app. |
| CATALOG_LINK_SHA256 | The 64-hex digest printed by npm run link. |

3. Run `npm run link` once in a private local terminal. Keep the private bookmark in a password manager and paste only its matching hash into CATALOG_LINK_SHA256. The URL ends with #key= followed by 64 random hex characters. The link is separate from the Supabase key. Never use a Supabase credential in a bookmark. Generating a new pair will not take effect until you change the server hash and restart or redeploy.
4. Run `npm test` and `npm start`. Open the generated localhost bookmark, including the fragment. Import any saved work and wait for **Synced**. Make a JSON backup before changing hosts.

## Move to Vercel

1. Use the folder containing package.json as the project root. Import the source without .env.local, backups or reviewed HTML. Use the Other framework preset. The included vercel.json sets public as the output folder. The Node function lives in api/catalog.js. Do not upload only the public folder.
2. In the project's Production environment, set the same three server variables as above before deployment. Use the same Supabase project and the same link hash. Deploy or redeploy after changing variables. Keep production secrets out of untrusted preview builds. There is no database copy or fresh seed on deploy.
3. Replace http://localhost:3000/ in the private bookmark with the production HTTPS address. Preserve the entire #key= suffix. Bookmark the new link on each device. Use a stable production domain. Avoid sending the private link through public chats, issue trackers or screenshots. If Vercel deployment protection is enabled on that domain, it may independently require sign-in.
4. Check a known note on a second device, edit it, then refocus the first window and verify the result. If an empty catalog appears unexpectedly, check the project URL before making changes. Save pending offline edits on the old origin before switching domains.

## Access and recovery

Anyone with the full link can read, change or delete your personal entries. There is no identity system. Built-in proposals are static assets visible to anyone who can fetch the site. To revoke access, create a new link, change the hash on all active instances and retire older deployments that still accept the previous link. A lost link can be replaced this way without losing the database. Never publish the server secret.

The server updates one revision-checked document. After a collision the client merges independent changes and prompts about conflicting entries. The current limit is 2 MB of personal data. The app checks for changes on focus and roughly every 25 seconds while idle. After a successful initial load, interrupted writes can retry from the same browser if storage is permitted. A new offline visit requires a connection to load the database. Wait for **Synced** before clearing a browser or switching devices. The new backup format is JSON. Markdown is for reading.

## References

- [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)
- [Securing the Data API](https://supabase.com/docs/guides/api/securing-your-api)
- [Vercel environment variables](https://vercel.com/docs/environment-variables)
- [Vercel Node.js functions](https://vercel.com/docs/functions/runtimes/node-js)
