import type { Session, Topic } from '../types';
import type { DayData } from '../types';
import { supabase } from './supabase';

const localTimestamp = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`).toISOString();
export async function syncPlannerSnapshot(ownerId: string, date: string, topics: Topic[], day: DayData) {
  if (!supabase) return;
  const names = [...new Set(topics.map((t) => t.subject))];
  if (names.length) {
    const subjectRows = names.map((name, index) => ({ owner_id: ownerId, name, color: '#E9A8C1', sort_order: index }));
    const { error: subjectError } = await supabase.from('subjects').upsert(subjectRows, { onConflict: 'owner_id,name' });
    if (subjectError) throw subjectError;
  }
  const { data: subjectRows, error: subjectReadError } = await supabase.from('subjects').select('id,name').eq('owner_id', ownerId);
  if (subjectReadError) throw subjectReadError;
  const subjectIds = new Map((subjectRows || []).map((s) => [s.name, s.id]));
  const chapterNames = [...new Set(topics.map((t) => `${t.subject}\u0000${t.chapter || 'My topics'}`))];
  const chapterPayload = chapterNames.flatMap((key) => {
    const [subject, name] = key.split('\u0000'); const subjectId = subjectIds.get(subject);
    return subjectId ? [{ owner_id: ownerId, subject_id: subjectId, name }] : [];
  });
  if (chapterPayload.length) {
    const { error } = await supabase.from('chapters').upsert(chapterPayload, { onConflict: 'owner_id,subject_id,name' });
    if (error) throw error;
  }
  const { data: chapterRows, error: chapterReadError } = await supabase.from('chapters').select('id,name,subject_id').eq('owner_id', ownerId);
  if (chapterReadError) throw chapterReadError;
  const chapterIds = new Map((chapterRows || []).map((c) => [`${c.subject_id}\u0000${c.name}`, c.id]));
  const topicPayload = topics.flatMap((t) => {
    const chapterId = chapterIds.get(`${subjectIds.get(t.subject)}\u0000${t.chapter || 'My topics'}`);
    return chapterId ? [{ id: t.id, owner_id: ownerId, chapter_id: chapterId, name: t.title }] : [];
  });
  if (topicPayload.length) {
    const { error } = await supabase.from('topics').upsert(topicPayload, { onConflict: 'id' });
    if (error) throw error;
    const progressPayload = topics.map((t) => ({ owner_id: ownerId, topic_id: t.id, status: t.status, confidence: t.confidence, notes: t.notes || null, updated_at: new Date().toISOString() }));
    const { error: progressError } = await supabase.from('topic_progress').upsert(progressPayload, { onConflict: 'topic_id' });
    if (progressError) throw progressError;
  }

  if (day.plan.length) {
    const { data: plan, error } = await supabase.from('daily_plans').upsert({ owner_id: ownerId, plan_date: date }, { onConflict: 'owner_id,plan_date' }).select('id').single();
    if (error) throw error;
    const sessions = day.plan.map((s: Session) => ({ id: s.id, owner_id: ownerId, plan_id: plan.id, topic_id: s.topicId, title: s.title, starts_at: localTimestamp(date, s.start), ends_at: localTimestamp(date, s.end), planned_minutes: Math.max(1, Math.round((new Date(`2000-01-01T${s.end}:00`).getTime() - new Date(`2000-01-01T${s.start}:00`).getTime()) / 60000)), actual_minutes: s.actual || 0, status: s.status }));
    const { error: sessionError } = await supabase.from('study_sessions').upsert(sessions, { onConflict: 'id' });
    if (sessionError) throw sessionError;
    const currentIds = sessions.map((s) => s.id);
    if (currentIds.length) await supabase.from('study_sessions').delete().eq('owner_id', ownerId).eq('plan_id', plan.id).not('id', 'in', `(${currentIds.join(',')})`);
  } else {
    const { data: plan } = await supabase.from('daily_plans').select('id').eq('owner_id', ownerId).eq('plan_date', date).maybeSingle();
    if (plan) await supabase.from('daily_plans').delete().eq('id', plan.id).eq('owner_id', ownerId);
  }
  await supabase.from('daily_availability').upsert({ owner_id: ownerId, day: date, available_start: day.availableStart, available_end: day.availableEnd, dinner_start: day.dinnerStart, dinner_end: day.dinnerEnd }, { onConflict: 'owner_id,day' });
  await supabase.from('tuition_schedule').upsert({ owner_id: ownerId, day: date, has_tuition: day.tuition, starts_at: day.tuition ? day.tuitionStart : null, ends_at: day.tuition ? day.tuitionEnd : null }, { onConflict: 'owner_id,day' });

  const { data: existingBacklog } = await supabase.from('backlog_tasks').select('id,topic_id').eq('owner_id', ownerId).in('status', ['open','planned']);
  const existingByTopic = new Map((existingBacklog || []).map((b) => [b.topic_id, b.id]));
  const backlogRows = day.backlog.map((topicId) => ({ id: existingByTopic.get(topicId) || crypto.randomUUID(), owner_id: ownerId, topic_id: topicId, planned_for: date, status: 'open' }));
  if (backlogRows.length) await supabase.from('backlog_tasks').upsert(backlogRows, { onConflict: 'id' });
  for (const old of existingBacklog || []) if (!day.backlog.includes(old.topic_id)) await supabase.from('backlog_tasks').update({ status: 'planned' }).eq('id', old.id).eq('owner_id', ownerId);
}
