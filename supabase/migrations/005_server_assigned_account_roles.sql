-- Access roles are written only by Supabase Admin APIs (app_metadata), never by the client.
create or replace function public.is_app_owner()
returns boolean language sql stable set search_path = public as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'app_role' = 'owner', false);
$$;
revoke all on function public.is_app_owner() from public, anon;
grant execute on function public.is_app_owner() to authenticated;

-- Default deny for users without a server-assigned owner role. Viewers can only use
-- the curated partner views after an accepted and active grant.
do $$
declare tbl text;
begin
  foreach tbl in array array[
    'subjects','chapters','topics','topic_progress','daily_plans','daily_availability',
    'tuition_schedule','study_sessions','study_logs','revision_schedule','backlog_tasks',
    'mock_tests','reminder_preferences','notification_logs','push_subscriptions',
    'syllabus_versions','syllabus_sources','audit_history','web_push_subscriptions'
  ] loop
    execute format('drop policy if exists "owner reads only" on public.%I', tbl);
    execute format('drop policy if exists "owner writes only" on public.%I', tbl);
    execute format('drop policy if exists "owner updates only" on public.%I', tbl);
    execute format('drop policy if exists "owner deletes only" on public.%I', tbl);
    execute format('create policy "owner reads only" on public.%I for select to authenticated using (owner_id = auth.uid() and public.is_app_owner())', tbl);
    execute format('create policy "owner writes only" on public.%I for insert to authenticated with check (owner_id = auth.uid() and public.is_app_owner())', tbl);
    execute format('create policy "owner updates only" on public.%I for update to authenticated using (owner_id = auth.uid() and public.is_app_owner()) with check (owner_id = auth.uid() and public.is_app_owner())', tbl);
    execute format('create policy "owner deletes only" on public.%I for delete to authenticated using (owner_id = auth.uid() and public.is_app_owner())', tbl);
  end loop;
end $$;

-- Remove permissive legacy policies introduced by the push migration before relying
-- on the role-aware owner policies above.
drop policy if exists "owner sees notification history" on public.notification_logs;
drop policy if exists "owner controls notification history" on public.notification_logs;
drop policy if exists "owner inserts reminder preferences" on public.reminder_preferences;
drop policy if exists "owner updates reminder preferences" on public.reminder_preferences;

drop policy if exists "profile owner reads only" on public.profiles;
drop policy if exists "profile owner inserts only" on public.profiles;
drop policy if exists "profile owner updates only" on public.profiles;
drop policy if exists "profile owner deletes only" on public.profiles;
create policy "profile owner reads only" on public.profiles for select to authenticated using (id = auth.uid() and public.is_app_owner());
create policy "profile owner inserts only" on public.profiles for insert to authenticated with check (id = auth.uid() and public.is_app_owner());
create policy "profile owner updates only" on public.profiles for update to authenticated using (id = auth.uid() and public.is_app_owner()) with check (id = auth.uid() and public.is_app_owner());
create policy "profile owner deletes only" on public.profiles for delete to authenticated using (id = auth.uid() and public.is_app_owner());

drop policy if exists "owner reads partner grants" on public.partner_access;
create policy "owner reads partner grants" on public.partner_access
  for select to authenticated using (owner_id = auth.uid() and public.is_app_owner());

create or replace function public.can_view_owner(target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (auth.uid() = target and public.is_app_owner()) or exists (
    select 1 from public.partner_access p
    where p.owner_id = target and p.viewer_id = auth.uid()
      and p.accepted_at is not null and p.revoked_at is null
      and (p.expires_at is null or p.expires_at > now())
  );
$$;
revoke all on function public.can_view_owner(uuid) from public, anon;
grant execute on function public.can_view_owner(uuid) to authenticated;

comment on function public.is_app_owner() is 'True only when the trusted Supabase app_metadata app_role claim is owner.';
