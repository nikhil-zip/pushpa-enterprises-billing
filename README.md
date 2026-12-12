# Pushpa Enterprises Billing

## Run locally

```sh
npm install
npm run dev
```

Supabase credentials are required to enter the billing workspace. The app does not store permanent invoices or assign production invoice numbers in the browser. PDF preview, printing and downloads are available after owner sign-in.

## Supabase setup (free tier)

1. Create a Supabase project and copy its Project URL and publishable/anon key.
2. Copy `.env.example` to `.env.local`, then set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. These are public client values; never put a service-role key in the app.
3. In Supabase SQL Editor, run the current `supabase/schema.sql` (rerun it if you applied an earlier version; it replaces the old broader table policies and grants).
4. Create the owner account from the Supabase dashboard with public sign-ups disabled. Copy the user's UUID from Supabase **Authentication → Users**, then register it as the one allowed billing owner in SQL Editor:

   ```sql
   insert into public.billing_owner (user_id) values ('PASTE-OWNER-USER-UUID-HERE');
   ```

5. Keep public sign-ups disabled. Retain the owner credentials securely. The database denies invoice reads and writes to any other authenticated user. If replacing the owner account, do so from the Supabase SQL Editor as an administrator.
6. Restart Vite after changing environment variables.

The `billing_owner` table is a one-row allowlist; normal clients have no table privileges, and a uniqueness constraint prevents registering a second owner. Invoice tables grant the authenticated role read-only access, with RLS filtering reads to that owner. Writes go through owner-checked functions. `save_invoice` assigns serials using PostgreSQL `nextval`; sequence allocation is atomic, and deleted serials remain consumed. Invoice numbers are immutable through the client API. This app does not use or require a service-role key.

## Google Drive PDF storage

1. In Google Cloud Console, create a project, enable Google Drive API, and configure the OAuth consent screen.
2. Create an OAuth Client ID of type **Web application**. Add the exact app origin (for local use `http://localhost:5173`; add the production Netlify origin after deploy) to **Authorized JavaScript origins**.
3. Set `VITE_GOOGLE_CLIENT_ID` in `.env.local` and the Netlify environment. Do not configure a client secret or private key in this frontend.
4. Choose **Connect Drive** and approve Google's access prompt. New invoice saves upload their PDFs automatically. The integration creates or uses the app-visible `Pushpa Enterprises/Invoices` folders and records the Drive file id/link on the invoice. If an upload fails, use **Retry Drive upload**. Before sending PDF content, the app reserves a Drive file ID and persists it to the invoice. Retries update that same ID, including after an interrupted response, instead of creating a second PDF.

Google OAuth is initiated in the browser using Google's token client. The app requests the `drive.file` scope, holds only the short-lived access token in memory, and does not request or store a refresh token, client secret, or private key. Because that scope exposes files created/opened by this app, a pre-existing folder that Google does not expose to the app may not be discoverable; in that case the app creates its own same-named folder.

## Netlify deploy

Connect the GitHub repository in Netlify. The included `netlify.toml` sets build command `npm run build`, publish directory `dist`, and SPA route fallback. Add the three `VITE_*` environment variables in **Site configuration → Environment variables**, deploy, then add the Netlify production URL to Google OAuth authorized origins. Vite embeds `VITE_*` values in the client bundle, so only public Supabase URL/key and Google OAuth client ID belong there.

## Invoice document

The uploaded DOCX was not present in the project directory during implementation. The preview follows the invoice layout already represented by the supplied starter app, with the business details provided in the request. PDF files use A4 portrait pages and repeat product table headings across pages.
