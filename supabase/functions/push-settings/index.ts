import { admin, corsHeaders, deliver, json, requireUser, safeLog, vapidConfigured } from '../_shared/push.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method === 'GET' && new URL(req.url).searchParams.get('action') === 'public-key') {
    const key = Deno.env.get('VAPID_PUBLIC_KEY');
    return key ? json({ publicKey: key }) : json({ error: 'Push delivery is not configured yet.' }, 503);
  }
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const auth = await requireUser(req);
  if (!auth.user) return json({ error: auth.error }, 401);
  const body = await req.json().catch(() => ({}));
  const action = body.action;
  const uid = auth.user.id;
  const accountRole = auth.user.app_metadata?.app_role;
  if (['preferences', 'history'].includes(action) && accountRole !== 'owner') {
    return json({ error: 'Only the owner account can manage private reminders and notification history.' }, 403);
  }

  if (action === 'preferences') {
    if (accountRole !== 'owner') return json({ error: 'Only the assigned owner account can manage reminders.' }, 403);
    const { data: viewerGrant } = await admin.from('partner_access').select('id').eq('viewer_id', uid)
      .not('accepted_at', 'is', null).is('revoked_at', null)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).limit(1).maybeSingle();
    if (viewerGrant) return json({ error: 'Viewer accounts can receive only summaries approved by the owner.' }, 403);
    const input = body.preferences || {};
    const allowed = ['enabled','daily_planning_enabled','daily_planning_time','session_reminders_enabled','session_lead_minutes','inactivity_enabled','inactivity_time','pending_enabled','pending_time','revision_enabled','revision_time','summary_enabled','summary_time','quiet_enabled','quiet_start','quiet_end','partner_summary_enabled','timezone'];
    const values = Object.fromEntries(Object.entries(input).filter(([key]) => allowed.includes(key)));
    if (values.timezone && values.timezone !== 'Asia/Kolkata') return json({ error: 'The planner timezone is fixed to Asia/Kolkata.' }, 400);
    const { data, error } = await admin.from('reminder_preferences').upsert({ owner_id: uid, timezone: 'Asia/Kolkata', ...values }, { onConflict: 'owner_id' }).select().single();
    if (error) return json({ error: error.message }, 400);
    return json({ preferences: data });
  }

  if (action === 'history') {
    const { data, error } = await admin.from('notification_logs').select('id,notification_type,title,body,scheduled_for,status,attempt_count,last_error,sent_at,created_at').eq('owner_id', uid).eq('recipient_id', uid).order('created_at', { ascending: false }).limit(50);
    return error ? json({ error: error.message }, 400) : json({ notifications: data });
  }

  if (action === 'subscribe' || action === 'unsubscribe' || action === 'test') {
    const ownerId = body.ownerId || uid;
    let isOwner = accountRole === 'owner' && ownerId === uid;
    const { data: viewerGrant } = await admin.from('partner_access').select('id').eq('viewer_id', uid)
      .not('accepted_at', 'is', null).is('revoked_at', null)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).limit(1).maybeSingle();
    if (viewerGrant && isOwner) return json({ error: 'Viewer accounts cannot create owner reminder subscriptions.' }, 403);
    if (!isOwner) {
      const { data: grant } = await admin.from('partner_access').select('owner_id').eq('owner_id', ownerId).eq('viewer_id', uid).is('revoked_at', null).not('accepted_at', 'is', null).gt('expires_at', new Date().toISOString()).eq('summary_notifications', true).maybeSingle();
      if (!grant) return json({ error: 'Hussi has not enabled your optional summary notifications.' }, 403);
      const { data: prefs } = await admin.from('reminder_preferences').select('partner_summary_enabled').eq('owner_id', ownerId).maybeSingle();
      if (!prefs?.partner_summary_enabled) return json({ error: 'Summary notifications are currently disabled by Hussi.' }, 403);
    }
    if (action === 'subscribe') {
      const sub = body.subscription;
      if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth || sub.endpoint.length > 2048) return json({ error: 'The browser returned an invalid push subscription.' }, 400);
      const scheme = new URL(sub.endpoint).protocol;
      if (scheme !== 'https:' && !(scheme === 'http:' && new URL(sub.endpoint).hostname === 'localhost')) return json({ error: 'The push endpoint must use HTTPS.' }, 400);
      const { error } = await admin.from('web_push_subscriptions').upsert({ owner_id: ownerId, recipient_id: uid, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth_secret: sub.keys.auth, user_agent: req.headers.get('user-agent')?.slice(0, 300) || null, updated_at: new Date().toISOString() }, { onConflict: 'owner_id,recipient_id,endpoint' });
      return error ? json({ error: error.message }, 400) : json({ ok: true });
    }
    if (action === 'unsubscribe') {
      const { error } = await admin.from('web_push_subscriptions').delete().eq('owner_id', ownerId).eq('recipient_id', uid).eq('endpoint', body.endpoint || '');
      return error ? json({ error: error.message }, 400) : json({ ok: true });
    }
    if (!isOwner) return json({ error: 'Test notifications are only available on your own account.' }, 403);
    const payload = { title: 'Your push is ready ♡', body: 'Notifications are connected to this device.', url: '/', tag: `test-${crypto.randomUUID()}`, type: 'test' };
    const log = await safeLog({ owner_id: uid, recipient_id: uid, dedupe_key: payload.tag, notification_type: 'test', title: payload.title, body: payload.body, scheduled_for: new Date().toISOString(), status: 'queued', attempt_count: 1 });
    if (log.error || !log.data) return json({ error: 'Could not record the test notification.' }, 400);
    const { data: subs } = await admin.from('web_push_subscriptions').select('*').eq('owner_id', uid).eq('recipient_id', uid);
    if (!subs?.length || !vapidConfigured) {
      await admin.from('notification_logs').update({ status: 'failed', last_error: !vapidConfigured ? 'VAPID keys are not configured.' : 'No device subscription found.' }).eq('id', log.data.id);
      return json({ error: !vapidConfigured ? 'VAPID keys are not configured.' : 'Enable notifications on this device first.' }, 400);
    }
    const results = await Promise.all(subs.map(async (sub: any) => { try { await deliver(sub, payload); return null; } catch (e) { return String((e as Error).message); } }));
    const errors = results.filter(Boolean);
    await admin.from('notification_logs').update({ status: errors.length === results.length ? 'failed' : 'sent', sent_at: errors.length === results.length ? null : new Date().toISOString(), last_error: errors.join('; ').slice(0, 500) || null }).eq('id', log.data.id);
    return errors.length === results.length ? json({ error: errors[0] }, 502) : json({ ok: true });
  }
  return json({ error: 'Unknown action.' }, 400);
});
