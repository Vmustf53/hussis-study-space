# Deployment and service setup

## Current project state

The project has the Vite application, local planner storage, Supabase Auth/cloud sync, SQL migrations, Edge Functions, a service worker, and Vercel build settings. `.env.local` contains the provided project URL and publishable key; both formats were checked without printing their values, and the file is Git-ignored. The linked Supabase project is `anjpfxbioulrkybzvszi`. Migrations 001–004 are applied; the live schema has 21 RLS-enabled tables, 39 foreign keys, 41 indexes, and 79 policies. All three Edge Functions are deployed. VAPID and cron secrets are stored in Supabase, and the `hussi-web-push-dispatch` job is active every minute. Vercel deployment, account creation/invitation, and Android/iOS physical-device push delivery remain to be completed.

## 1. Create a Supabase project

Create a free-tier project in Supabase and note its Project URL and browser-safe publishable key from **Project Settings → API Keys**. A legacy `anon` key also works. Do not use `service_role`, secret API keys, or the database password in browser configuration.

Create `.env.local` from `.env.example` and enter:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

The URL must be HTTPS (localhost is allowed for local development). The key may be an `sb_publishable_...` key or the legacy JWT-style anon key. Vite exposes `VITE_` values to users of the built app; they are public client credentials, protected by Supabase Auth and RLS. `.env.local` and other `.env.*` files are ignored by Git; `.env.example` contains no credentials.

In Supabase **Authentication → URL Configuration**, add the local app URL and final Vercel URL to allowed redirect URLs. For password sign-in, configure the desired email confirmation policy and SMTP/provider from the Supabase dashboard. The app cannot create Hussi or Mustafa accounts until the project exists and their accounts are registered.

## 2. Apply database migrations

For initial setup or a later schema change, authenticate the Supabase CLI, link the project, then run:

```sh
npx supabase login
npx supabase link --project-ref anjpfxbioulrkybzvszi
npx supabase db push
```

The Supabase CLI login prompt is interactive. Run `npx supabase login` in a local terminal where you can complete the secure prompt, then run `npx supabase link --project-ref anjpfxbioulrkybzvszi` there and enter the database password only in the CLI prompt. Do not send either credential in chat or place them in `.env.local`.

The migrations create the planner schema, explicit API role grants, owner-only RLS, accepted/expiring read-only partner access, curated progress views, reminder preferences, private push subscription storage, and notification history. Confirm migrations 001–004 appear in Supabase **Database → Migrations** and inspect policies under **Authentication → Policies**. Do not disable RLS.

The Settings page provides invite, accept, summary-consent, progress-view, and revoke controls. Do not create a partner grant until Hussi explicitly approves Mustafa's email address and the invitee accepts it. The `partner_access.summary_notifications` consent and Hussi's `partner_summary_enabled` preference must both remain true before Mustafa receives a daily summary.

## 3. Configure Web Push and scheduled dispatch

Web Push requires a secure origin (HTTPS in production), browser notification permission, a service worker, and VAPID credentials. This deployment already has a VAPID keypair and random cron secret stored as Supabase Edge Function secrets, with the matching cron secret in Supabase Vault. Neither value is in the repository or `.env.local`. To rotate the VAPID keypair, generate a replacement:

```sh
npx web-push generate-vapid-keys
```

Keep the private key private. Configure Edge Function secrets; substitute values in your own terminal without adding them to Git or chat:

```sh
supabase secrets set \
  VAPID_PUBLIC_KEY='YOUR_PUBLIC_KEY' \
  VAPID_PRIVATE_KEY='YOUR_PRIVATE_KEY' \
  VAPID_SUBJECT='mailto:YOUR_CONTACT_EMAIL' \
  APP_ORIGIN='https://YOUR_VERCEL_DOMAIN'
```

If rotating the cron secret, set the same new random value as the Edge Function secret and update the Vault secret named `hussi_cron_secret`; `hussi_project_url` is also stored in Vault. Never place these secrets in the app or Vercel. The current VAPID subject uses the Supabase project HTTPS URL. After Vercel is deployed, set `APP_ORIGIN` to the exact deployed origin.

```sh
supabase secrets set CRON_SECRET='YOUR_LONG_RANDOM_SECRET'
```

Deploy or update the functions:

```sh
supabase functions deploy push-settings
supabase functions deploy dispatch-notifications --no-verify-jwt
```

Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` inside Edge Functions. The service-role key must stay server-side; it must never be copied into Vercel or a `VITE_` variable. Function configuration keeps JWT verification on for `push-settings`; the scheduled dispatcher checks the private `x-cron-secret` header itself.

The schedule is installed in `pg_cron` and calls the dispatcher every minute through `pg_net`; the dispatcher evaluates schedule times in `Asia/Kolkata`, respects quiet hours and preferences, and uses a unique delivery key to prevent duplicates. Verify its state under **Integrations → Cron** and inspect the Edge Function logs. See [Supabase's Edge Function scheduling guide](https://supabase.com/docs/guides/functions/schedule-functions) for the supported scheduling model.

In the app, create Hussi's account, sign in, enable notifications, and use **Send test notification**. The browser will prompt for permission only after this user action. Subscription endpoints and keys are stored server-side and never exposed through a client SELECT policy. Expired provider endpoints are removed; attempts and error status are retained in notification history. Mustafa's account email is still needed before Hussi can invite him; Hussi must also create her owner account first.

## 4. Notification behavior

Hussi's defaults use Asia/Kolkata: daily planning 13:30, revision 18:00, inactivity 20:00, pending tasks 20:30, and daily summary 22:00. Session reminders use the configured lead time and a follow-up if an upcoming session remains unstarted. Preferences and quiet hours are editable in Settings. Notifications that fall within quiet hours are skipped for that trigger and are not queued for later delivery.

Mustafa must independently have an authenticated account and accepted read-only access. The app sends him only the end-of-day progress summary, and only while both the grant consent and Hussi's preference are enabled. Revoke the grant or switch the preference off to stop future summaries.

## 5. Deploy to Vercel

Import this Git repository into Vercel. [`vercel.json`](./vercel.json) sets the Vite build command, `dist` output, and SPA route fallback. Add these browser-safe values under **Project → Settings → Environment Variables** for Production (and Preview only if desired):

```text
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Do not add `VAPID_PRIVATE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, or the database password to Vercel. Redeploy after changing environment variables. Add the deployed URL to Supabase Auth redirect allow-lists and update the Edge Function `APP_ORIGIN` to that exact origin.

## 6. Android and iOS PWA verification

Use a deployed HTTPS URL and a real device. On Android, open the site in a supported browser, install/add it to the Home Screen, launch the installed app, sign in, allow notifications, send the test notification, then close the app and repeat with a scheduled reminder. Check delivery with the device offline at trigger time and verify the service worker/browser behavior after reconnecting.

On iPhone/iPad, install the website using **Share → Add to Home Screen**, open the Home Screen web app, sign in, and grant notification permission from an in-app button before testing. Apple supports Web Push for Home Screen web apps on iOS/iPadOS 16.4 and later; browser tabs do not provide the same installed-app push path. Verify with the app closed and inspect notification history/function logs. Delivery still depends on OS permission, network, browser push service, and device power policies. See [Apple's Web Push documentation](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers?language=objc).

These physical-device checks have not been run from this workspace. They require the deployed project, installed devices, and notification permission.

## 7. Local checks and syllabus source

```sh
npm install
npm test
npm run build
```

Official RBSE sources: [Books](https://rajeduboard.rajasthan.gov.in/books/index.htm) and [Syllabus](https://rajeduboard.rajasthan.gov.in/anudeshika-etc/anudeshika-syllabus.htm). Verify the applicable Class 12 year/stream document before entering syllabus rows.
