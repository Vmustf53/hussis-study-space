import { admin, corsHeaders, json, sendToRecipient } from '../_shared/push.ts';

const TZ = 'Asia/Kolkata';
const parts = (d: Date) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).filter((p) => p.type !== 'literal').map((p) => [p.type, p.value]));
const hhmm = (d: Date) => `${parts(d).hour}:${parts(d).minute}`;
const localDate = (d: Date) => `${parts(d).year}-${parts(d).month}-${parts(d).day}`;
const minuteOf = (v: string) => { const [h, m] = v.slice(0, 5).split(':').map(Number); return h * 60 + m; };
const isQuiet = (prefs: any, now: Date) => {
  if (!prefs.quiet_enabled) return false;
  const current = minuteOf(hhmm(now)); const start = minuteOf(prefs.quiet_start); const end = minuteOf(prefs.quiet_end);
  return start === end ? true : start < end ? current >= start && current < end : current >= start || current < end;
};
const inTriggerWindow = (trigger: Date, now: Date) => trigger.getTime() <= now.getTime() && trigger.getTime() > now.getTime() - 110_000;
const keyFor = (date: string, type: string, id = '') => `${date}:${type}:${id}`;

async function notify(adminOwner: string, prefs: any, now: Date, type: string, key: string, title: string, body: string, partnerSummary = false) {
  if (isQuiet(prefs, now)) return { sent: false, quiet: true };
  const payload = { title, body, url: '/', tag: key, type };
  const own = await sendToRecipient(adminOwner, adminOwner, payload, key, now.toISOString());
  let partner = { sent: false };
  if (partnerSummary && prefs.partner_summary_enabled) {
    const { data: grants } = await admin.from('partner_access').select('viewer_id').eq('owner_id', adminOwner).eq('summary_notifications', true).is('revoked_at', null).not('accepted_at', 'is', null).gt('expires_at', now.toISOString());
    for (const grant of grants || []) {
      const result = await sendToRecipient(adminOwner, grant.viewer_id, payload, key, now.toISOString());
      if (result.sent) partner = result;
    }
  }
  return own.sent || partner.sent ? { sent: true } : own;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const cronSecret = Deno.env.get('CRON_SECRET');
  if (!cronSecret || req.headers.get('x-cron-secret') !== cronSecret) return json({ error: 'Unauthorized scheduler request.' }, 401);
  const now = new Date(); const today = localDate(now); const currentMinute = hhmm(now);
  const { data: allPrefs, error: prefError } = await admin.from('reminder_preferences').select('*').eq('enabled', true);
  if (prefError) return json({ error: 'Could not load notification preferences.' }, 500);
  const results: Array<{ ownerId: string; type: string; sent: boolean; error?: string }> = [];
  for (const prefs of allPrefs || []) {
    const ownerId = prefs.owner_id;
    const { data: viewerGrant } = await admin.from('partner_access').select('id').eq('viewer_id', ownerId)
      .not('accepted_at', 'is', null).is('revoked_at', null)
      .or(`expires_at.is.null,expires_at.gt.${now.toISOString()}`).limit(1).maybeSingle();
    // A viewer account can receive only summaries from the owner who invited them.
    if (viewerGrant) continue;
    const { data: plans } = await admin.from('daily_plans').select('id').eq('owner_id', ownerId).eq('plan_date', today).limit(1);
    const hasPlan = Boolean(plans?.length);
    const { data: sessions } = hasPlan
      ? await admin.from('study_sessions').select('id,title,starts_at,ends_at,planned_minutes,status').eq('owner_id', ownerId).eq('plan_id', plans![0].id)
      : { data: [] as any[] };

    if (prefs.daily_planning_enabled && !hasPlan && currentMinute === String(prefs.daily_planning_time).slice(0, 5)) {
      const sent = await notify(ownerId, prefs, now, 'daily_planning', keyFor(today, 'daily_planning'), 'A little plan for today? ♡', 'Take a moment to choose what feels manageable today.');
      results.push({ ownerId, type: 'daily_planning', sent: sent.sent });
    }

    for (const session of sessions || []) {
      const starts = new Date(session.starts_at);
      if (session.status === 'Upcoming' && prefs.session_reminders_enabled) {
        const before = new Date(starts.getTime() - (prefs.session_lead_minutes || 0) * 60_000);
        if (inTriggerWindow(before, now)) {
          const sent = await notify(ownerId, prefs, now, 'session_start', keyFor(today, 'session_start', session.id), 'Study time is coming up ♡', `${session.title} is on your plan. Your session is ready when you are.`);
          results.push({ ownerId, type: 'session_start', sent: sent.sent });
        }
        const notStarted = new Date(starts.getTime() + 10 * 60_000);
        if (inTriggerWindow(notStarted, now)) {
          const sent = await notify(ownerId, prefs, now, 'session_not_started', keyFor(today, 'session_not_started', session.id), 'No rush, Hussi ♡', `Your ${session.title} session is still waiting. Start, move it, or take a break.`);
          results.push({ ownerId, type: 'session_not_started', sent: sent.sent });
        }
      }
    }

    const localMidnight = new Date(`${today}T00:00:00+05:30`).toISOString();
    const { data: logs } = await admin.from('study_logs').select('id').eq('owner_id', ownerId).gte('started_at', localMidnight).limit(1);
    const noStudy = !logs?.length;
    if (prefs.inactivity_enabled && noStudy && currentMinute === String(prefs.inactivity_time).slice(0, 5)) {
      const sent = await notify(ownerId, prefs, now, 'inactivity', keyFor(today, 'inactivity'), 'A gentle check-in ♡', 'There is still time for one small goal, or a well-earned rest.');
      results.push({ ownerId, type: 'inactivity', sent: sent.sent });
    }

    if (prefs.pending_enabled && currentMinute === String(prefs.pending_time).slice(0, 5)) {
      const { data: pending } = await admin.from('backlog_tasks').select('id').eq('owner_id', ownerId).eq('status', 'open').or(`planned_for.is.null,planned_for.lte.${today}`);
      if (pending?.length) {
        const sent = await notify(ownerId, prefs, now, 'pending_tasks', keyFor(today, 'pending_tasks'), 'A fresh start for your pending goals ♡', `${pending.length} unfinished ${pending.length === 1 ? 'topic is' : 'topics are'} here whenever you’re ready.`);
        results.push({ ownerId, type: 'pending_tasks', sent: sent.sent });
      }
    }

    if (prefs.revision_enabled && currentMinute === String(prefs.revision_time).slice(0, 5)) {
      const { data: due } = await admin.from('revision_schedule').select('id').eq('owner_id', ownerId).is('completed_at', null).lte('due_on', today);
      if (due?.length) {
        const sent = await notify(ownerId, prefs, now, 'revision', keyFor(today, 'revision'), 'A little revision goes a long way ♡', `${due.length} revision ${due.length === 1 ? 'topic is' : 'topics are'} ready for another look.`);
        results.push({ ownerId, type: 'revision', sent: sent.sent });
      }
    }

    if (prefs.summary_enabled && currentMinute === String(prefs.summary_time).slice(0, 5)) {
      const completed = (sessions || []).filter((s: any) => s.status === 'Completed').length;
      const summary = sessions?.length ? `${completed} of ${sessions.length} planned sessions completed today. Every step counts.` : 'Your day is complete. Rest well and be proud of showing up.';
      const sent = await notify(ownerId, prefs, now, 'daily_summary', keyFor(today, 'daily_summary'), 'Your gentle end-of-day note ♡', summary, true);
      results.push({ ownerId, type: 'daily_summary', sent: sent.sent });
    }
  }
  return json({ ok: true, timeZone: TZ, processedUsers: allPrefs?.length || 0, triggers: results.length, results });
});
