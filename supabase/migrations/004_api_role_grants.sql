-- Explicit API grants are required in addition to RLS policies. Keep browser
-- access authenticated and owner-scoped; service_role is used only by Edge Functions.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all privileges on all tables in schema public to service_role;

-- Sensitive data and workflows are available only through server-side functions.
revoke insert, update, delete on public.partner_access from anon, authenticated;
revoke all on public.web_push_subscriptions from anon, authenticated;
revoke all on public.push_subscriptions from anon, authenticated;
revoke insert, update, delete on public.notification_logs from anon, authenticated;

-- Mustafa receives only the explicitly curated, read-only progress views.
grant select on public.partner_progress_summary,
  public.partner_subject_progress,
  public.partner_daily_sessions,
  public.partner_topic_progress,
  public.partner_backlog,
  public.partner_revisions,
  public.partner_mock_tests
to authenticated;
