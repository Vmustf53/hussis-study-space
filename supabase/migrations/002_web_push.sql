-- Web Push controls, per-device subscriptions, auditable delivery history, and RLS.
alter table public.reminder_preferences
  add column if not exists daily_planning_enabled boolean not null default true,
  add column if not exists daily_planning_time time not null default '13:30',
  add column if not exists session_reminders_enabled boolean not null default true,
  add column if not exists session_lead_minutes int not null default 10 check(session_lead_minutes between 0 and 120),
  add column if not exists inactivity_enabled boolean not null default true,
  add column if not exists inactivity_time time not null default '20:00',
  add column if not exists pending_enabled boolean not null default true,
  add column if not exists pending_time time not null default '20:30',
  add column if not exists revision_enabled boolean not null default true,
  add column if not exists revision_time time not null default '18:00',
  add column if not exists summary_enabled boolean not null default true,
  add column if not exists summary_time time not null default '22:00',
  add column if not exists quiet_enabled boolean not null default false,
  add column if not exists quiet_start time not null default '23:00',
  add column if not exists quiet_end time not null default '07:00',
  add column if not exists partner_summary_enabled boolean not null default false;

create table if not exists public.web_push_subscriptions(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 recipient_id uuid not null references auth.users(id) on delete cascade,
 endpoint text not null,
 p256dh text not null,
 auth_secret text not null,
 user_agent text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(owner_id,recipient_id,endpoint)
);
alter table public.notification_logs drop constraint if exists notification_logs_owner_id_dedupe_key_key;
alter table public.notification_logs
  add column if not exists recipient_id uuid references auth.users(id) on delete cascade,
  add column if not exists notification_type text,
  add column if not exists title text,
  add column if not exists body text,
  add column if not exists scheduled_for timestamptz,
  add column if not exists status text not null default 'sent',
  add column if not exists attempt_count int not null default 0,
  add column if not exists last_error text,
  add column if not exists sent_at timestamptz;
alter table public.notification_logs add column if not exists created_at timestamptz not null default now();
update public.notification_logs set recipient_id=owner_id where recipient_id is null;
alter table public.notification_logs alter column recipient_id set not null;
-- Failed attempts have no successful-send timestamp.
alter table public.notification_logs alter column sent_at drop not null;
alter table public.notification_logs drop constraint if exists notification_logs_status_check;
alter table public.notification_logs add constraint notification_logs_status_check check(status in ('queued','sent','failed','skipped'));
create unique index if not exists notification_logs_delivery_dedupe on public.notification_logs(owner_id,recipient_id,dedupe_key);
create index if not exists notification_logs_history_idx on public.notification_logs(owner_id,created_at desc);

alter table public.web_push_subscriptions enable row level security;
alter table public.notification_logs enable row level security;
-- Subscription secrets are manipulated only by authenticated Edge Functions. No client SELECT.
revoke all on public.web_push_subscriptions from anon, authenticated;
create policy "owner sees notification history" on public.notification_logs for select using(owner_id=auth.uid());
create policy "owner controls notification history" on public.notification_logs for delete using(owner_id=auth.uid());

-- Existing policies allow owner-only settings writes and reads. Viewer clients cannot read these settings.
create policy "owner inserts reminder preferences" on public.reminder_preferences for insert with check(owner_id=auth.uid());
create policy "owner updates reminder preferences" on public.reminder_preferences for update using(owner_id=auth.uid()) with check(owner_id=auth.uid());

comment on table public.web_push_subscriptions is 'Web Push endpoint credentials. Private to server-side Edge Functions; never expose in a client SELECT.';
comment on table public.notification_logs is 'Delivery attempt history. Dedupe is per owner, recipient and notification key.';
