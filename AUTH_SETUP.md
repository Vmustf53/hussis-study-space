# Private account setup

Hussi’s Study Space uses Supabase email/password sign-in for two private accounts. Public sign-ups and email-based verification or recovery are not part of this setup. Keep the service-role key and the one-time provisioning secret on a trusted machine only.

## Supabase Auth settings

In the existing project, open **Authentication → Sign In / Providers → Email** and:

1. Turn **Confirm email** off so these provisioned accounts can sign in immediately.
2. Keep **Allow new users to sign up** off in **Authentication → Settings**.
3. Keep email/password sign-in enabled. The app itself offers only password sign-in and sign-out; it has no public registration or email recovery flow.

The app uses trusted `app_metadata.app_role` claims. Migration `005_server_assigned_account_roles.sql` protects owner tables with RLS and exposes curated progress only after an active viewer grant is accepted.

## Securely provision the two accounts

The `provision-accounts` Edge Function is restricted to the exact owner and viewer emails. It checks both Auth records before writing, assigns the roles server-side, sets `email_confirm: true`, and requires a password change on first sign-in. It never returns or logs passwords and does not send email.

1. From a trusted local terminal, create a high-entropy one-time `ACCOUNT_PROVISIONING_SECRET` and set it as an Edge Function secret. Keep the secret outside the repository, Vercel, Git, and chat.
2. Make sure `.env.local` contains the Supabase project URL and publishable/anon key.
3. Run `node scripts/provision-private-accounts.mjs`. The script generates two random initial passwords, sends them over HTTPS to the server-side Admin API function, and writes them to `.private-account-credentials.txt` with owner-only file permissions. The file is ignored by Git. Do not paste its contents into chat or commit it.
4. Sign in once with each initial password. The app requires each account to choose a new password. The password change updates `app_metadata.must_change_password` server-side through `complete-password-setup`.
5. Remove the one-time function secret after successful provisioning.

The script is idempotent by email: an existing matching account is updated rather than duplicated. It intentionally sets new passwords for both configured accounts.

## Sharing and permissions

Husaina’s owner role is used for all private-table RLS policies. Mustafa’s viewer role is read-only at the database layer. He sees no owner data until Husaina creates an invitation and he accepts it while signed in to the matching account. The share can be revoked at any time. Creating an invitation does not send email.

Use separate authenticated sessions to verify access. The viewer token must fail direct writes to owner tables as well as remain unable to read the curated partner views before acceptance. Do not use the service-role key for access tests because it bypasses RLS.
