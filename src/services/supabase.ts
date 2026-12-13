import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;
const validUrl = (() => { try { const parsed = new URL(url || ''); return parsed.protocol === 'https:' && Boolean(parsed.hostname) || parsed.protocol === 'http:' && parsed.hostname === 'localhost'; } catch { return false; } })();
const validKey = Boolean(anonKey && (/^sb_publishable_[A-Za-z0-9_-]+$/.test(anonKey) || /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(anonKey)));
export const supabaseConfigured = Boolean(validUrl && validKey);
export const supabase = supabaseConfigured ? createClient(url, anonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
}) : null;
