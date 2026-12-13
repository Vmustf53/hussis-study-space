import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const url = Deno.env.get('SUPABASE_URL')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
export const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
export const userClient = (jwt: string) => createClient(url, anonKey, {
  global: { headers: { Authorization: `Bearer ${jwt}` } },
  auth: { persistSession: false, autoRefreshToken: false },
});

const subject = Deno.env.get('VAPID_SUBJECT') || '';
const publicKey = Deno.env.get('VAPID_PUBLIC_KEY') || '';
const privateKey = Deno.env.get('VAPID_PRIVATE_KEY') || '';
export const vapidConfigured = Boolean(publicKey && privateKey && subject);

export type PushPayload = { title: string; body: string; url?: string; tag: string; type: string };
export async function deliver(subscription: any, payload: PushPayload) {
  if (!vapidConfigured) throw new Error('VAPID keys are not configured');
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return await webpush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth_secret } }, JSON.stringify(payload), { TTL: 3600, urgency: 'normal' });
}

export const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_ORIGIN') || '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Vary': 'Origin',
};
export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
export async function requireUser(req: Request) {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return { user: null, client: null, error: 'Sign in to manage notifications.' };
  const client = userClient(token);
  const { data: { user }, error } = await client.auth.getUser(token);
  if (error || !user) return { user: null, client: null, error: 'Your session is invalid or expired.' };
  return { user, client, error: null };
}

export async function safeLog(input: Record<string, unknown>) {
  return await admin.from('notification_logs').insert(input).select('id').single();
}

export async function sendToRecipient(ownerId: string, recipientId: string, payload: PushPayload, key: string, scheduledFor: string) {
  const { data: log, error: logError } = await safeLog({ owner_id: ownerId, recipient_id: recipientId, dedupe_key: key, notification_type: payload.type, title: payload.title, body: payload.body, scheduled_for: scheduledFor, status: 'queued', attempt_count: 1 });
  if (logError || !log) return { sent: false, duplicate: true };
  const { data: subs, error } = await admin.from('web_push_subscriptions').select('*').eq('owner_id', ownerId).eq('recipient_id', recipientId);
  if (error || !subs?.length) {
    await admin.from('notification_logs').update({ status: 'skipped', last_error: error?.message || 'No active device subscription.' }).eq('id', log.id);
    return { sent: false, error: error?.message || 'No active device subscription.' };
  }
  const outcomes = await Promise.all(subs.map(async (sub: any) => {
    try { await deliver(sub, payload); return { ok: true }; }
    catch (err) {
      const statusCode = Number((err as any)?.statusCode || 0);
      const message = String((err as any)?.body || (err as Error).message || 'Push provider error').slice(0, 500);
      if (statusCode === 404 || statusCode === 410) await admin.from('web_push_subscriptions').delete().eq('id', sub.id);
      return { ok: false, message, statusCode };
    }
  }));
  const failures = outcomes.filter((x) => !x.ok);
  await admin.from('notification_logs').update({ status: failures.length === outcomes.length ? 'failed' : 'sent', sent_at: failures.length === outcomes.length ? null : new Date().toISOString(), last_error: failures.length ? failures.map((x) => x.message).join('; ').slice(0, 500) : null }).eq('id', log.id);
  return { sent: failures.length < outcomes.length, failures: failures.length };
}
