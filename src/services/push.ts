import { supabase } from './supabase';

export type ReminderPreferences = {
  enabled: boolean; daily_planning_enabled: boolean; daily_planning_time: string;
  session_reminders_enabled: boolean; session_lead_minutes: number; inactivity_enabled: boolean;
  inactivity_time: string; pending_enabled: boolean; pending_time: string;
  revision_enabled: boolean; revision_time: string; summary_enabled: boolean; summary_time: string;
  quiet_enabled: boolean; quiet_start: string; quiet_end: string; partner_summary_enabled: boolean;
  timezone: 'Asia/Kolkata';
};
export const defaultPreferences: ReminderPreferences = {
  enabled: true, daily_planning_enabled: true, daily_planning_time: '13:30:00',
  session_reminders_enabled: true, session_lead_minutes: 10, inactivity_enabled: true,
  inactivity_time: '20:00:00', pending_enabled: true, pending_time: '20:30:00',
  revision_enabled: true, revision_time: '18:00:00', summary_enabled: true, summary_time: '22:00:00',
  quiet_enabled: true, quiet_start: '23:00:00', quiet_end: '07:00:00', partner_summary_enabled: false,
  timezone: 'Asia/Kolkata',
};
export type NotificationHistory = { id:string; notification_type:string|null; title:string|null; body:string|null; scheduled_for:string|null; status:string; attempt_count:number; last_error:string|null; sent_at:string|null; created_at:string };

export async function getPushPublicKey() {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in before enabling notifications.');
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/push-settings?action=public-key`, { headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${session.access_token}` } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not load the notification key.');
  return data.publicKey as string;
}
export function decodeVapidKey(value: string) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(normalized + '='.repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}
export async function callPushSettings(body: Record<string, unknown>) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.functions.invoke('push-settings', { body });
  if (error) throw new Error(error.message || 'Notification service request failed.');
  if (data?.error) throw new Error(data.error);
  return data;
}
export async function loadPreferences(): Promise<ReminderPreferences> {
  if (!supabase) return defaultPreferences;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return defaultPreferences;
  const { data, error } = await supabase.from('reminder_preferences').select('*').eq('owner_id', user.id).maybeSingle();
  if (error) throw error;
  return { ...defaultPreferences, ...(data || {}), timezone: 'Asia/Kolkata' } as ReminderPreferences;
}
export async function savePreferences(preferences: ReminderPreferences) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in before saving notification preferences.');
  const { error } = await supabase.from('reminder_preferences').upsert({ ...preferences, owner_id: user.id, timezone: 'Asia/Kolkata' }, { onConflict: 'owner_id' });
  if (error) throw error;
}
export async function loadNotificationHistory(): Promise<NotificationHistory[]> {
  const result = await callPushSettings({ action: 'history' });
  return result.notifications || [];
}
