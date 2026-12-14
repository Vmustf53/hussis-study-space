import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const env = Object.fromEntries(readFileSync(resolve(root, '.env.local'), 'utf8').split(/\r?\n/).flatMap((line) => {
  const match = line.trim().match(/^([A-Z0-9_]+)=(.*)$/);
  return match ? [[match[1], match[2].replace(/^['"]|['"]$/g, '')]] : [];
}));
const credentials = JSON.parse(readFileSync(resolve(root, '.private-account-credentials.txt'), 'utf8'));
const url = env.VITE_SUPABASE_URL;
const anonKey = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY;
const secretPath = process.env.ACCOUNT_PROVISIONING_SECRET_FILE;
if (!url || !anonKey || !secretPath) throw new Error('Required local Supabase settings are missing.');
const provisioningSecret = readFileSync(secretPath, 'utf8').trim();
const ownerDetails = credentials.accounts.find((item) => item.role === 'owner');
const viewerDetails = credentials.accounts.find((item) => item.role === 'viewer');
if (!ownerDetails || !viewerDetails) throw new Error('The private credential file has an invalid account list.');

function userClient() {
  return createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
}
function generatedPassword() {
  return `${randomBytes(36).toString('base64url')}B9!`;
}
async function provision(passwords) {
  const response = await fetch(`${url.replace(/\/$/, '')}/functions/v1/provision-accounts`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json', 'x-account-provisioning-secret': provisioningSecret },
    body: JSON.stringify(passwords),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok !== true) throw new Error('Could not restore the private initial account state.');
}
async function signIn(account, password) {
  const client = userClient();
  const { data, error } = await client.auth.signInWithPassword({ email: account.email, password });
  if (error || !data.user || !data.session) throw new Error(`Sign-in failed for the ${account.role} account.`);
  if (data.user.app_metadata?.app_role !== account.role) throw new Error(`The ${account.role} role claim is incorrect.`);
  if (!data.user.email_confirmed_at) throw new Error(`The ${account.role} account is not confirmed for password login.`);
  return { client, user: data.user };
}

let restoreNeeded = false;
let ownerCleanupClient = null;
let probeSubjectId = null;
let temporaryGrantId = null;
try {
  // Verify initial sign-in, password update, server-side flag clearing and logout for each role.
  for (const account of [ownerDetails, viewerDetails]) {
    const { client, user } = await signIn(account, account.initialPassword);
    if (user.app_metadata?.must_change_password !== true) throw new Error(`The ${account.role} account is missing its first-login password requirement.`);
    restoreNeeded = true;
    const changedPassword = generatedPassword();
    const { error: updateError } = await client.auth.updateUser({ password: changedPassword });
    if (updateError) throw new Error(`Password change failed for the ${account.role} account.`);
    const { error: completeError } = await client.functions.invoke('complete-password-setup', { body: {} });
    if (completeError) throw new Error(`First-login completion failed for the ${account.role} account.`);
    const { data: refreshed, error: refreshError } = await client.auth.refreshSession();
    if (refreshError || refreshed.user?.app_metadata?.must_change_password !== false) throw new Error(`First-login state did not clear for the ${account.role} account.`);
    await client.auth.signOut();

    const secondSession = await signIn(account, changedPassword);
    if (secondSession.user.app_metadata?.must_change_password !== false) throw new Error(`The ${account.role} session does not reflect the completed password change.`);
    await secondSession.client.auth.signOut();
  }
  await provision({ ownerPassword: ownerDetails.initialPassword, viewerPassword: viewerDetails.initialPassword });
  restoreNeeded = false;

  // RLS behavior is tested using role-bound user JWTs, never the service role.
  const ownerSession = await signIn(ownerDetails, ownerDetails.initialPassword);
  const viewerSession = await signIn(viewerDetails, viewerDetails.initialPassword);
  ownerCleanupClient = ownerSession.client;
  if (ownerSession.user.app_metadata?.must_change_password !== true || viewerSession.user.app_metadata?.must_change_password !== true) throw new Error('Initial password-change requirement was not restored.');
  const { data: createdProbe, error: createProbeError } = await ownerSession.client.from('subjects').insert({ owner_id: ownerSession.user.id, name: `Private RLS verification ${Date.now()}`, color: '#8f77d9', sort_order: 9999 }).select('id,owner_id,name,color').single();
  if (createProbeError || !createdProbe) throw new Error('Owner RLS insert permission check failed.');
  probeSubjectId = createdProbe.id;
  const ownerRows = [createdProbe];
  const { data: viewerRows, error: viewerReadError } = await viewerSession.client.from('subjects').select('id,owner_id,name,color').eq('owner_id', ownerSession.user.id).limit(2);
  if (viewerReadError || (viewerRows || []).length) throw new Error('Viewer can read owner table records through the direct API.');
  const { data: grants, error: grantsError } = await ownerSession.client.from('partner_access').select('id,invite_email,viewer_id,expires_at,accepted_at,revoked_at').eq('owner_id', ownerSession.user.id).is('revoked_at', null);
  if (grantsError) throw new Error('Could not inspect existing owner sharing grants.');
  const activeGrants = (grants || []).filter((grant) => !grant.expires_at || new Date(grant.expires_at).getTime() > Date.now());
  const acceptedGrant = activeGrants.find((grant) => grant.viewer_id === viewerSession.user.id && grant.accepted_at);
  const pendingGrant = activeGrants.find((grant) => grant.invite_email?.toLowerCase() === viewerDetails.email.toLowerCase() && !grant.accepted_at);
  let unsharedSummary = null;
  if (!acceptedGrant) {
    const { data, error } = await viewerSession.client.from('partner_progress_summary').select('*').eq('owner_id', ownerSession.user.id).maybeSingle();
    if (error || data) throw new Error('Viewer can see curated progress without an accepted share.');
    unsharedSummary = data;
  }

  const { error: insertError } = await viewerSession.client.from('subjects').insert({ owner_id: ownerSession.user.id, name: `Viewer probe ${Date.now()}`, color: '#000000', sort_order: 9999 });
  if (!insertError || !['42501', 'PGRST301'].includes(insertError.code)) throw new Error('Direct viewer INSERT was not rejected by row-level security.');

  {
    const probe = ownerRows[0];
    const { data: updateRows, error: updateError } = await viewerSession.client.from('subjects').update({ color: '#ffffff' }).eq('id', probe.id).select('id');
    if (updateError || (updateRows || []).length) throw new Error('Direct viewer UPDATE was not filtered by row-level security.');
    const { data: deleteRows, error: deleteError } = await viewerSession.client.from('subjects').delete().eq('id', probe.id).select('id');
    if (deleteError || (deleteRows || []).length) throw new Error('Direct viewer DELETE was not filtered by row-level security.');
    const { data: unchanged, error: unchangedError } = await ownerSession.client.from('subjects').select('id,owner_id,name,color').eq('id', probe.id).maybeSingle();
    if (unchangedError || unchanged?.color !== probe.color) throw new Error('Viewer API write attempts changed owner data.');
    const { data: ownerUpdateRows, error: ownerUpdateError } = await ownerSession.client.from('subjects').update({ color: '#9e88e6' }).eq('id', probe.id).select('id');
    if (ownerUpdateError || (ownerUpdateRows || []).length !== 1) throw new Error('Owner RLS update permission check failed.');
    const { data: ownerDeleteRows, error: ownerDeleteError } = await ownerSession.client.from('subjects').delete().eq('id', probe.id).select('id');
    if (ownerDeleteError || (ownerDeleteRows || []).length !== 1) throw new Error('Owner RLS delete permission check failed.');
    probeSubjectId = null;
    const { data: deletedProbe, error: verifyDeleteError } = await ownerSession.client.from('subjects').select('id').eq('id', probe.id).maybeSingle();
    if (verifyDeleteError || deletedProbe) throw new Error('The temporary owner test record was not cleaned up.');
  }

  // Existing grants are respected. If there is no accepted or pending grant, create and revoke a pending-only test invite.
  if (acceptedGrant) {
    const { error } = await viewerSession.client.from('partner_progress_summary').select('*').eq('owner_id', ownerSession.user.id).maybeSingle();
    if (error) throw new Error('Viewer could not read the active accepted share.');
    console.log('An existing accepted owner share was found; curated view access was exercised without changing it.');
  } else if (pendingGrant) {
    const { data: incoming, error } = await viewerSession.client.functions.invoke('partner-access', { body: { action: 'incoming' } });
    if (error || !(incoming?.invitations || []).some((item) => item.id === pendingGrant.id)) throw new Error('Viewer could not see the existing pending invitation.');
    const { data, error: viewError } = await viewerSession.client.from('partner_progress_summary').select('*').eq('owner_id', ownerSession.user.id).maybeSingle();
    if (viewError || data) throw new Error('Pending invitation exposed owner progress before acceptance.');
  } else {
    const { data: invitation, error: inviteError } = await ownerSession.client.functions.invoke('partner-access', { body: { action: 'invite', email: viewerDetails.email } });
    if (inviteError || !invitation?.invitation?.id) throw new Error('Could not create a pending sharing test invitation.');
    temporaryGrantId = invitation.invitation.id;
    const { data: incoming, error: incomingError } = await viewerSession.client.functions.invoke('partner-access', { body: { action: 'incoming' } });
    if (incomingError || !(incoming?.invitations || []).some((item) => item.id === invitation.invitation.id)) throw new Error('Viewer could not see the pending invitation.');
    const { data, error: viewError } = await viewerSession.client.from('partner_progress_summary').select('*').eq('owner_id', ownerSession.user.id).maybeSingle();
    if (viewError || data) throw new Error('Pending invitation exposed owner progress before acceptance.');
    const { data: revoked, error: revokeError } = await ownerSession.client.functions.invoke('partner-access', { body: { action: 'revoke', grantId: invitation.invitation.id } });
    if (revokeError || revoked?.ok !== true) throw new Error('Could not revoke the pending sharing test invitation.');
    temporaryGrantId = null;
  }

  await ownerSession.client.auth.signOut();
  await viewerSession.client.auth.signOut();
  console.log(`Verified immediate confirmed-password login, first-login password change, and logout for owner and viewer; owner CRUD passed on one temporary test row; viewer pre-share reads and direct API INSERT/UPDATE/DELETE were denied.`);
  console.log(acceptedGrant ? 'Viewer access matched an existing accepted owner share; it was left unchanged.' : 'Viewer saw no progress until acceptance; no active share was created by the verification.');
} finally {
  if (temporaryGrantId && ownerCleanupClient) {
    const { error } = await ownerCleanupClient.functions.invoke('partner-access', { body: { action: 'revoke', grantId: temporaryGrantId } });
    if (error) { console.error('Cleanup of the temporary pending invitation failed.'); process.exitCode = 1; }
  }
  if (probeSubjectId && ownerCleanupClient) {
    const { error } = await ownerCleanupClient.from('subjects').delete().eq('id', probeSubjectId);
    if (error) { console.error('Cleanup of the temporary owner verification row failed.'); process.exitCode = 1; }
  }
  if (restoreNeeded) {
    await provision({ ownerPassword: ownerDetails.initialPassword, viewerPassword: viewerDetails.initialPassword });
    console.log('Restored both accounts to their secure initial passwords with first-login change required.');
  }
}
