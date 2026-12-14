import { admin, corsHeaders, json, requireUser } from '../_shared/push.ts';

const normalizeEmail = (value: unknown) => typeof value === 'string' ? value.trim().toLowerCase() : '';
const expiresInDays = 30;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const auth = await requireUser(req);
  if (!auth.user) return json({ error: auth.error }, 401);
  const body = await req.json().catch(() => ({}));
  const uid = auth.user.id;
  const action = body.action;
  const role = auth.user.app_metadata?.app_role;
  if (['list', 'invite', 'revoke', 'summary-consent'].includes(action) && role !== 'owner') {
    return json({ error: 'Only the assigned owner account can manage sharing.' }, 403);
  }
  if (action === 'accept' && role !== 'viewer') {
    return json({ error: 'Only an assigned viewer account can accept a shared progress invitation.' }, 403);
  }

  if (action === 'list') {
    const { data, error } = await admin.from('partner_access')
      .select('id,invite_email,viewer_id,expires_at,accepted_at,revoked_at,summary_notifications,created_at')
      .eq('owner_id', uid).order('created_at', { ascending: false });
    return error ? json({ error: 'Could not load sharing access.' }, 400) : json({ grants: data || [] });
  }

  if (action === 'incoming') {
    const { data: shares, error: shareError } = await admin.from('partner_access')
      .select('id,owner_id,invite_email,expires_at,accepted_at,summary_notifications,created_at')
      .eq('viewer_id', uid).not('accepted_at', 'is', null).is('revoked_at', null)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`);
    if (shareError) return json({ error: 'Could not load shared access.' }, 400);
    if (!auth.user.email) return json({ invitations: [], shares: shares || [] });
    const { data, error } = await admin.from('partner_access')
      .select('id,owner_id,invite_email,expires_at,created_at')
      .eq('invite_email', normalizeEmail(auth.user.email)).is('viewer_id', null)
      .is('accepted_at', null).is('revoked_at', null).gt('expires_at', new Date().toISOString());
    return error ? json({ error: 'Could not load invitations.' }, 400) : json({ invitations: data || [], shares: shares || [] });
  }

  if (action === 'invite') {
    const email = normalizeEmail(body.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return json({ error: 'Enter a valid email address.' }, 400);
    if (email === normalizeEmail(auth.user.email)) return json({ error: 'You cannot invite your own account.' }, 400);
    // Expired grants must not occupy the active-invite unique index forever.
    await admin.from('partner_access').update({ revoked_at: new Date().toISOString(), summary_notifications: false })
      .eq('owner_id', uid).eq('invite_email', email).is('revoked_at', null).lt('expires_at', new Date().toISOString());
    const { data: existing } = await admin.from('partner_access').select('id,expires_at,accepted_at,revoked_at')
      .eq('owner_id', uid).eq('invite_email', email).is('revoked_at', null).maybeSingle();
    if (existing) return json({ error: existing.accepted_at ? 'This account already has access.' : 'An active invitation already exists.' }, 409);

    const expiresAt = new Date(Date.now() + expiresInDays * 86_400_000).toISOString();
    const { data: grant, error } = await admin.from('partner_access').insert({
      owner_id: uid, invite_email: email, expires_at: expiresAt,
      summary_notifications: false,
    }).select('id,invite_email,expires_at').single();
    if (error || !grant) return json({ error: 'Could not create the invitation.' }, 400);

    // Sharing uses the already-provisioned private account. No email provider is required.
    return json({ invitation: grant });
  }

  if (action === 'accept') {
    const grantId = typeof body.grantId === 'string' ? body.grantId : '';
    const email = normalizeEmail(auth.user.email);
    if (!email) return json({ error: 'Sign in with the invited account before accepting.' }, 403);
    const { data: grant, error: findError } = await admin.from('partner_access').select('id,owner_id')
      .eq('id', grantId).eq('invite_email', email).is('viewer_id', null).is('accepted_at', null)
      .is('revoked_at', null).gt('expires_at', new Date().toISOString()).maybeSingle();
    if (findError || !grant || grant.owner_id === uid) return json({ error: 'This invitation is invalid, expired, or already used.' }, 404);
    const { error } = await admin.from('partner_access').update({ viewer_id: uid, accepted_at: new Date().toISOString() })
      .eq('id', grant.id).eq('owner_id', grant.owner_id).is('viewer_id', null).is('accepted_at', null).is('revoked_at', null);
    return error ? json({ error: 'Could not accept this invitation.' }, 400) : json({ ok: true, ownerId: grant.owner_id });
  }

  if (action === 'revoke') {
    const grantId = typeof body.grantId === 'string' ? body.grantId : '';
    const { data, error } = await admin.from('partner_access').update({ revoked_at: new Date().toISOString(), summary_notifications: false })
      .eq('id', grantId).eq('owner_id', uid).is('revoked_at', null).select('id').maybeSingle();
    return error ? json({ error: 'Could not revoke access.' }, 400) : data ? json({ ok: true }) : json({ error: 'Active invitation not found.' }, 404);
  }

  if (action === 'summary-consent') {
    const grantId = typeof body.grantId === 'string' ? body.grantId : '';
    const enabled = body.enabled === true;
    if (enabled) {
      const { data: prefs } = await admin.from('reminder_preferences').select('partner_summary_enabled').eq('owner_id', uid).maybeSingle();
      if (!prefs?.partner_summary_enabled) return json({ error: 'Enable partner summaries in notification settings first.' }, 409);
    }
    const query = admin.from('partner_access').update({ summary_notifications: enabled })
      .eq('id', grantId).eq('owner_id', uid).is('revoked_at', null).not('accepted_at', 'is', null);
    const { data, error } = await query.select('id,summary_notifications').maybeSingle();
    if (error) return json({ error: 'Could not update summary consent.' }, 400);
    if (!data) return json({ error: 'Active invitation not found.' }, 404);
    if (enabled && !data.summary_notifications) return json({ error: 'Could not enable this consent.' }, 400);
    return json({ ok: true, enabled });
  }

  return json({ error: 'Unknown action.' }, 400);
});
