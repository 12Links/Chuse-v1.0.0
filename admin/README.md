# Chuse Admin — Customer Support Portal

Standalone internal administration & customer support portal for Chuse. Kept in its own `admin/` workspace so zero admin code is ever bundled into the consumer web app or Android APK.

## Features
- **Passwordless Admin RBAC**: Sign in with a 6-digit email one-time code (defaults to `info@12links.co.za`); every API request is verified server-side against `public.admin_users`.
- **Password Reset**: Send standard Supabase password-reset emails or generate one-time recovery links for customers.
- **Login Assistance**: Manually confirm unverified emails, generate one-time magic sign-in links, or force sign-out stuck sessions across devices.
- **Locked Personal Detail Edits**: Update primary email (synced across `auth.users`, `public.profiles`, and `public.user_saved_products`), phone number, display name, province, loyalty card verification overrides, and account suspension status.
- **POPIA Audit Trail**: Every admin action is recorded in `public.admin_audit_logs` with actor, target, reason, and before/after changes.

## Local Development
```bash
cd admin
npm install
npm run dev
# Opens on http://localhost:4000 (automatically falls back to root ../.env)
```

## Deploying Separately on Vercel
1. Create a new Vercel project linked to this same GitHub repository.
2. Set **Root Directory** to `admin`.
3. Add environment variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `CUSTOMER_APP_URL=https://chuse-chi.vercel.app`
4. Deploy — admin portal gets its own isolated domain (e.g. `admin.chuse.co.za`).

## Adding More Support Admins
Run in Supabase SQL Editor (replace the email with an existing Chuse user):
```sql
INSERT INTO public.admin_users (user_id, email, role, is_active)
SELECT id, email, 'support', TRUE
FROM auth.users
WHERE lower(email) = lower('teammate@example.com')
ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role, is_active = TRUE;
```
