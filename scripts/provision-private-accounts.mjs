import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(repoRoot, '.env.local');
const credentialPath = resolve(repoRoot, '.private-account-credentials.txt');

function readEnvFile(path) {
  const values = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = line.trim().match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) values[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
  return values;
}

function randomPassword() {
  return `${randomBytes(36).toString('base64url')}A7!`;
}

if (existsSync(credentialPath)) {
  throw new Error('Credential file already exists. Move it to a secure location before provisioning again.');
}
if (!existsSync(envPath)) throw new Error('Missing .env.local with Supabase URL and publishable/anon key.');

const env = readEnvFile(envPath);
const projectUrl = env.VITE_SUPABASE_URL;
const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY;
const secretFile = process.env.ACCOUNT_PROVISIONING_SECRET_FILE;
if (!projectUrl || !publishableKey || !secretFile || !existsSync(secretFile)) {
  throw new Error('Set ACCOUNT_PROVISIONING_SECRET_FILE to the protected one-time secret file and verify .env.local.');
}
const provisioningSecret = readFileSync(secretFile, 'utf8').trim();
if (provisioningSecret.length < 32) throw new Error('The one-time provisioning secret is invalid.');

const credentials = {
  createdAt: new Date().toISOString(),
  note: 'Private initial credentials. Sign in once and choose a new password immediately.',
  accounts: [
    { name: 'Husaina', email: 'husainalic53@gmail.com', role: 'owner', initialPassword: randomPassword() },
    { name: 'Mustafa Vakil', email: 'vmustf53@gmail.com', role: 'viewer', initialPassword: randomPassword() },
  ],
};

// Persist credentials with owner-only permissions before the request so a partial
// server update can always be safely recovered without printing passwords.
const fd = openSync(credentialPath, 'wx', 0o600);
try {
  writeFileSync(fd, `${JSON.stringify(credentials, null, 2)}\n`, 'utf8');
} finally {
  closeSync(fd);
}

try {
  const response = await fetch(`${projectUrl.replace(/\/$/, '')}/functions/v1/provision-accounts`, {
    method: 'POST',
    headers: {
      apikey: publishableKey,
      'Content-Type': 'application/json',
      'x-account-provisioning-secret': provisioningSecret,
    },
    body: JSON.stringify({
      ownerPassword: credentials.accounts[0].initialPassword,
      viewerPassword: credentials.accounts[1].initialPassword,
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok !== true || !Array.isArray(result.accounts) || result.accounts.length !== 2) {
    throw new Error('The server rejected provisioning. Check Auth records before retrying.');
  }
  const statuses = result.accounts.map(({ role, accountStatus }) => `${role}: ${accountStatus}`).join(', ');
  console.log(`Private accounts provisioned (${statuses}). Initial credentials are saved with mode 0600 in .private-account-credentials.txt.`);
} catch (error) {
  console.error('Provisioning failed. Credentials remain in the ignored owner-only file for safe recovery; inspect Supabase Auth before retrying.');
  process.exitCode = 1;
}
