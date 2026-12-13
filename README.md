# Hussi's Study Space ♡

A mobile-first Class 12 RBSE study planner built with React, Vite, Supabase Auth, and optional Web Push. The app can run without Supabase using local browser storage; cloud sync, authentication, and server-scheduled notifications require the deployment setup in [DEPLOYMENT.md](./DEPLOYMENT.md).

## Local development

```sh
npm install
cp .env.example .env.local
npm run dev
```

Leave the Supabase variables empty to use the local-only planner. For an authenticated Supabase session, fill the URL and publishable key in `.env.local`. Never put a service-role key or VAPID private key in a `VITE_` variable.

## Features

- Planner, syllabus/topic tracking, progress, weekly schedule, backlog, revisions, and settings views.
- Study session timer and plan generation that avoids availability conflicts, tuition, dinner, and midnight.
- PWA manifest, install icon, offline shell cache, and a push-capable service worker.
- Supabase Auth and owner-scoped cloud synchronization when configured.
- Supabase migrations, Edge Functions, per-device Web Push subscriptions, preference controls, notification history, quiet hours, deduplication, and scheduled reminders.
- Responsive styles for phone, tablet, and desktop layouts.

The RBSE syllabus is not prefilled because no verified current syllabus data was supplied. Add only topics checked against the official links in the deployment guide.

## Checks

```sh
npm test
npm run build
```

See [DEPLOYMENT.md](./DEPLOYMENT.md) for Supabase, VAPID, cron, Vercel, account access, and device testing steps.
