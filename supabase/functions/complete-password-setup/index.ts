import { admin, corsHeaders, json, requireUser } from '../_shared/push.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const auth = await requireUser(req);
  if (!auth.user) return json({ error: auth.error }, 401);
  const role = auth.user.app_metadata?.app_role;
  if (!['owner', 'viewer'].includes(role) || auth.user.app_metadata?.must_change_password !== true) {
    return json({ error: 'No initial password change is pending.' }, 409);
  }
  const { error } = await admin.auth.admin.updateUserById(auth.user.id, {
    app_metadata: { ...auth.user.app_metadata, must_change_password: false },
  });
  return error ? json({ error: 'Could not complete secure account setup.' }, 400) : json({ ok: true });
});
