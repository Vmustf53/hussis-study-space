-- Initial Supabase schema. All personal rows belong to the student owner.
create extension if not exists pgcrypto;
create type public.app_role as enum ('owner','viewer');
create type public.topic_status as enum ('Not started','In progress','Completed','Needs revision');
create type public.session_status as enum ('Upcoming','In progress','Completed','Partially completed','Skipped','Rescheduled');

create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default 'Hussi', class_name text default '12th', board text default 'RBSE', stream text default 'Commerce',
 exam_year int default 2027, timezone text not null default 'Asia/Kolkata', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.partner_access (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 viewer_id uuid references auth.users(id) on delete cascade, invite_email text not null, invite_hash text unique,
 expires_at timestamptz, accepted_at timestamptz, revoked_at timestamptz, summary_notifications boolean not null default false,
 created_at timestamptz not null default now(), check(viewer_id is null or owner_id <> viewer_id)
);
create table public.subjects(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, name text not null, color text not null, sort_order int not null default 0, unique(owner_id,name));
create table public.syllabus_versions(id uuid primary key default gen_random_uuid(), owner_id uuid references auth.users(id) on delete cascade, version text not null, source_url text, source_document text, verified_at date, status text not null default 'draft' check(status in ('draft','verified','published')), created_at timestamptz not null default now());
create table public.chapters(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, subject_id uuid not null references public.subjects(id) on delete cascade, syllabus_version_id uuid references public.syllabus_versions(id), name text not null, category text, marks numeric, sort_order int default 0, unique(owner_id,subject_id,name));
create table public.topics(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, chapter_id uuid not null references public.chapters(id) on delete cascade, name text not null, sort_order int default 0, unique(owner_id,chapter_id,name));
create table public.topic_progress(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, topic_id uuid not null unique references public.topics(id) on delete cascade, status public.topic_status not null default 'Not started', confidence int check(confidence between 1 and 5), difficulty int check(difficulty between 1 and 5), notes text, last_studied_at timestamptz, updated_at timestamptz not null default now());
create table public.daily_plans(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, plan_date date not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(owner_id,plan_date));
create table public.daily_availability(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, day date not null, available_start time, available_end time, dinner_start time, dinner_end time, unavailable boolean not null default false, commitments jsonb not null default '[]', unique(owner_id,day));
create table public.tuition_schedule(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, day date not null, has_tuition boolean not null default false, starts_at time, ends_at time, created_at timestamptz not null default now(), unique(owner_id,day), check((has_tuition and starts_at is not null and ends_at is not null) or not has_tuition));
create table public.study_sessions(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, plan_id uuid not null references public.daily_plans(id) on delete cascade, topic_id uuid references public.topics(id) on delete set null, title text not null, starts_at timestamptz not null, ends_at timestamptz not null, planned_minutes int not null check(planned_minutes>0), actual_minutes int not null default 0 check(actual_minutes>=0), status public.session_status not null default 'Upcoming', notes text, revision_confidence int check(revision_confidence between 1 and 5), created_at timestamptz not null default now(), check(ends_at>starts_at));
create table public.study_logs(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, session_id uuid references public.study_sessions(id) on delete set null, topic_id uuid references public.topics(id) on delete set null, started_at timestamptz not null, ended_at timestamptz, minutes int not null default 0, notes text);
create table public.revision_schedule(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, topic_id uuid not null references public.topics(id) on delete cascade, due_on date not null, interval_days int not null, completed_at timestamptz, unique(owner_id,topic_id,due_on));
create table public.backlog_tasks(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, topic_id uuid references public.topics(id) on delete set null, session_id uuid references public.study_sessions(id) on delete set null, planned_for date, status text not null default 'open' check(status in ('open','planned','done','dismissed')), created_at timestamptz not null default now());
create table public.mock_tests(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, subject_id uuid references public.subjects(id) on delete set null, name text not null, max_marks numeric not null, obtained_marks numeric not null, test_date date not null, weak_chapters jsonb not null default '[]', mistakes text, notes text, check(obtained_marks>=0 and obtained_marks<=max_marks));
create table public.reminder_preferences(id uuid primary key default gen_random_uuid(), owner_id uuid not null unique references auth.users(id) on delete cascade, enabled boolean not null default false, quiet_start time, quiet_end time, planning_time time, session_minutes_before int default 10, pending_enabled boolean default true, revision_enabled boolean default true, summary_enabled boolean default true, timezone text not null default 'Asia/Kolkata');
create table public.notification_logs(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, dedupe_key text not null, sent_at timestamptz not null default now(), unique(owner_id,dedupe_key));
create table public.push_subscriptions(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, endpoint text not null unique, p256dh text not null, auth text not null, created_at timestamptz not null default now());
create table public.syllabus_sources(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, version_id uuid not null references public.syllabus_versions(id) on delete cascade, source_url text not null, document_path text, imported_at timestamptz default now(), verified_by uuid references auth.users(id));
create table public.audit_history(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, actor_id uuid references auth.users(id), action text not null, entity text not null, entity_id uuid, details jsonb not null default '{}', created_at timestamptz not null default now());

-- Partner viewer access is read-only and must be explicitly accepted and unrevoked.
create or replace function public.can_view_owner(target uuid) returns boolean language sql stable security definer set search_path=public as $$
 select auth.uid()=target or exists(select 1 from public.partner_access p where p.owner_id=target and p.viewer_id=auth.uid() and p.accepted_at is not null and p.revoked_at is null and p.expires_at>now()); $$;
alter table public.partner_access enable row level security;
create policy "owner manages invites" on public.partner_access for all using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy "viewer reads own grant" on public.partner_access for select using(viewer_id=auth.uid() and revoked_at is null and accepted_at is not null);
do $$ declare tbl text; begin foreach tbl in array array['profiles','subjects','chapters','topics','topic_progress','daily_plans','daily_availability','tuition_schedule','study_sessions','study_logs','revision_schedule','backlog_tasks','mock_tests','reminder_preferences','notification_logs','push_subscriptions','syllabus_versions','syllabus_sources','audit_history'] loop
 if tbl = 'profiles' then continue; end if;
 execute format('alter table public.%I enable row level security',tbl);
 execute format('create policy "owner reads only" on public.%I for select using(owner_id=auth.uid())',tbl);
 execute format('create policy "owner writes only" on public.%I for insert with check(owner_id=auth.uid())',tbl);
 execute format('create policy "owner updates only" on public.%I for update using(owner_id=auth.uid()) with check(owner_id=auth.uid())',tbl);
 execute format('create policy "owner deletes only" on public.%I for delete using(owner_id=auth.uid())',tbl);
 end loop; end $$;
alter table public.profiles enable row level security;
create policy "profile owner reads only" on public.profiles for select using(id=auth.uid());
create policy "profile owner inserts only" on public.profiles for insert with check(id=auth.uid());
create policy "profile owner updates only" on public.profiles for update using(id=auth.uid()) with check(id=auth.uid());
create policy "profile owner deletes only" on public.profiles for delete using(id=auth.uid());

-- Viewer access is exposed only through curated, read-only views. Base tables stay owner-only,
-- including confidence ratings, reminder settings, and private session/log notes.
create view public.partner_subject_progress as
 select s.owner_id, s.id as subject_id, s.name as subject_name,
 count(t.id) as topic_count, count(t.id) filter(where p.status='Completed') as completed_topics
 from public.subjects s left join public.chapters c on c.subject_id=s.id left join public.topics t on t.chapter_id=c.id
 left join public.topic_progress p on p.topic_id=t.id
 where public.can_view_owner(s.owner_id) group by s.owner_id,s.id,s.name;
create view public.partner_daily_sessions as
 select p.owner_id, p.plan_date, ss.id, ss.title, ss.starts_at, ss.ends_at, ss.planned_minutes, ss.actual_minutes, ss.status,
 sub.name as subject_name
 from public.daily_plans p join public.study_sessions ss on ss.plan_id=p.id
 left join public.topics t on t.id=ss.topic_id left join public.chapters c on c.id=t.chapter_id left join public.subjects sub on sub.id=c.subject_id
 where public.can_view_owner(p.owner_id);
create view public.partner_topic_progress as
 select t.owner_id, t.id as topic_id, t.name as topic_name, c.name as chapter_name, s.name as subject_name, p.status
 from public.topics t join public.chapters c on c.id=t.chapter_id join public.subjects s on s.id=c.subject_id
 left join public.topic_progress p on p.topic_id=t.id where public.can_view_owner(t.owner_id);
create view public.partner_backlog as
 select b.owner_id,b.id,b.planned_for,b.status,t.name as topic_name,c.name as chapter_name,s.name as subject_name
 from public.backlog_tasks b left join public.topics t on t.id=b.topic_id left join public.chapters c on c.id=t.chapter_id
 left join public.subjects s on s.id=c.subject_id where public.can_view_owner(b.owner_id);
create view public.partner_revisions as
 select r.owner_id,r.due_on,r.completed_at,t.name as topic_name,c.name as chapter_name,s.name as subject_name
 from public.revision_schedule r join public.topics t on t.id=r.topic_id join public.chapters c on c.id=t.chapter_id
 join public.subjects s on s.id=c.subject_id where public.can_view_owner(r.owner_id);
create view public.partner_mock_tests as
 select m.owner_id,m.name,m.max_marks,m.obtained_marks,m.test_date,s.name as subject_name
 from public.mock_tests m left join public.subjects s on s.id=m.subject_id where public.can_view_owner(m.owner_id);
grant select on public.partner_subject_progress,public.partner_daily_sessions,public.partner_topic_progress,public.partner_backlog,public.partner_revisions,public.partner_mock_tests to authenticated;
create index study_sessions_owner_plan_idx on public.study_sessions(owner_id,plan_id);
create index topic_progress_owner_status_idx on public.topic_progress(owner_id,status);
create index revision_due_owner_idx on public.revision_schedule(owner_id,due_on) where completed_at is null;
create index backlog_open_owner_idx on public.backlog_tasks(owner_id,planned_for) where status='open';
