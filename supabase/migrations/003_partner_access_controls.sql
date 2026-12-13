-- All partner-access writes go through the authenticated server function.
-- The browser can read only the grants that belong to the signed-in owner or viewer.
drop policy if exists "owner manages invites" on public.partner_access;
drop policy if exists "owner reads partner grants" on public.partner_access;
create policy "owner reads partner grants" on public.partner_access
  for select to authenticated using (owner_id = auth.uid());
drop policy if exists "viewer reads own grant" on public.partner_access;
create policy "viewer reads own active grant" on public.partner_access
  for select to authenticated using (
    viewer_id = auth.uid() and accepted_at is not null and revoked_at is null
    and (expires_at is null or expires_at > now())
  );
grant select on public.partner_access to authenticated;
revoke insert, update, delete on public.partner_access from anon, authenticated;

-- Compact, non-sensitive totals for the shared progress panel.
create or replace view public.partner_progress_summary as
  select t.owner_id, count(t.id)::integer as topic_count,
    count(t.id) filter (where p.status = 'Completed')::integer as completed_topics
  from public.topics t left join public.topic_progress p on p.topic_id = t.id
  where public.can_view_owner(t.owner_id)
  group by t.owner_id;
grant select on public.partner_progress_summary to authenticated;

-- Keep one active grant per owner and invitee; revocation allows a later re-invite.
create unique index if not exists partner_access_owner_invitee_active_idx
  on public.partner_access(owner_id, lower(invite_email))
  where revoked_at is null;
create index if not exists partner_access_viewer_active_idx
  on public.partner_access(viewer_id, expires_at)
  where accepted_at is not null and revoked_at is null;

-- NULL expiry means no expiry for a manually provisioned grant; normal invites set 30 days.
create or replace function public.can_view_owner(target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() = target or exists (
    select 1 from public.partner_access p
    where p.owner_id = target and p.viewer_id = auth.uid()
      and p.accepted_at is not null and p.revoked_at is null
      and (p.expires_at is null or p.expires_at > now())
  );
$$;

-- A browser can read history but cannot forge delivery attempts or reserve dedupe keys.
drop policy if exists "owner writes only" on public.notification_logs;
drop policy if exists "owner updates only" on public.notification_logs;
drop policy if exists "owner controls notification history" on public.notification_logs;
revoke insert, update, delete on public.notification_logs from anon, authenticated;

-- Retire the legacy subscription table from direct client access. Push Functions use
-- web_push_subscriptions and the service role only.
revoke all on public.push_subscriptions from anon, authenticated;
