import { supabase } from './supabase';

export type PartnerGrant = {
  id: string; invite_email: string; viewer_id: string | null; expires_at: string | null;
  accepted_at: string | null; revoked_at: string | null; summary_notifications: boolean; created_at: string;
};
export type IncomingInvite = { id: string; owner_id: string; invite_email: string; expires_at: string; created_at: string };
export type IncomingShare = PartnerGrant & { owner_id: string };

export async function callPartnerAccess<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.functions.invoke('partner-access', { body });
  if (error) throw new Error(error.message || 'Sharing request failed.');
  if (data?.error) throw new Error(data.error);
  return data as T;
}
