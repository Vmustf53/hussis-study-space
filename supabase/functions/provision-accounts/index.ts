import { admin, corsHeaders, json } from '../_shared/push.ts';

const headers = {
  ...corsHeaders,
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-account-provisioning-secret',
};
const accounts = [
  { email: 'husainalic53@gmail.com', role: 'owner', name: 'Husaina', passwordKey: 'ownerPassword' },
  { email: 'vmustf53@gmail.com', role: 'viewer', name: 'Mustafa Vakil', passwordKey: 'viewerPassword' },
] as const;

function equalSecret(a: string, b: string) {
  const enc = new TextEncoder();
  const left = enc.encode(a);
  const right = enc.encode(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0;
}

async function findUser(email: string) {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const user = data.users.find((item) => item.email?.toLowerCase() === email);
    if (user) return user;
    if (data.users.length < 1000) break;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  const expectedSecret = Deno.env.get('ACCOUNT_PROVISIONING_SECRET') || '';
  const suppliedSecret = req.headers.get('x-account-provisioning-secret') || '';
  if (!expectedSecret || !equalSecret(expectedSecret, suppliedSecret)) return json({ error: 'Not authorized.' }, 401);

  const body = await req.json().catch(() => ({}));
  const passwords = accounts.map((account) => body[account.passwordKey]);
  if (passwords.some((password) => typeof password !== 'string' || password.length < 16 || password.length > 128)) {
    return json({ error: 'Provide strong initial passwords for both private accounts.' }, 400);
  }

  try {
    // Resolve both records first so creation is idempotent and duplicate-free.
    const existingUsers = await Promise.all(accounts.map((account) => findUser(account.email)));
    const results: Array<{ role: string; accountStatus: 'existing' | 'created'; passwordChangeRequired: true }> = [];

    for (let index = 0; index < accounts.length; index++) {
      const account = accounts[index];
      const password = passwords[index] as string;
      const existing = existingUsers[index];
      const app_metadata = {
        ...(existing?.app_metadata || {}),
        app_role: account.role,
        display_name: account.name,
        must_change_password: true,
      };

      if (existing) {
        const { error } = await admin.auth.admin.updateUserById(existing.id, {
          password,
          email_confirm: true,
          app_metadata,
        });
        if (error) throw error;
        results.push({ role: account.role, accountStatus: 'existing', passwordChangeRequired: true });
      } else {
        const { error } = await admin.auth.admin.createUser({
          email: account.email,
          password,
          email_confirm: true,
          app_metadata,
        });
        if (error) throw error;
        results.push({ role: account.role, accountStatus: 'created', passwordChangeRequired: true });
      }
    }

    // Passwords and emails are never returned or logged by this function.
    return new Response(JSON.stringify({ ok: true, accounts: results }), {
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  } catch (_error) {
    return json({ error: 'Private account provisioning failed. Check the Auth user records before retrying.' }, 500);
  }
});
