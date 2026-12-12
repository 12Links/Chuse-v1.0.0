-- ==============================================================================
-- CHUSE - ADMIN & CUSTOMER SUPPORT PORTAL SCHEMA
-- Creates admin allowlist (RBAC) and POPIA-compliant support audit logs.
-- Idempotent: safe to run via `supabase db push` or Supabase Dashboard SQL Editor.
-- ==============================================================================

-- 1. Admin users allowlist (strictly managed server-side / SQL Editor)
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'support' CHECK (role IN ('super_admin', 'admin', 'support')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- Admins can read only their own allowlist entry; no client-side INSERT/UPDATE/DELETE allowed
DROP POLICY IF EXISTS "Admins can read own role" ON public.admin_users;
CREATE POLICY "Admins can read own role"
  ON public.admin_users
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 2. Support & Admin Audit Logs (POPIA accountability trail)
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES auth.users(id),
  admin_email TEXT NOT NULL,
  target_user_id UUID,
  target_email TEXT,
  action TEXT NOT NULL,
  reason TEXT,
  changes JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at
  ON public.admin_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_target_user
  ON public.admin_audit_logs (target_user_id, created_at DESC);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- No direct client-side policies on admin_audit_logs; all access is mediated by the Admin API via service_role.

-- 3. Seed primary platform owner as super_admin (if account exists in auth.users)
INSERT INTO public.admin_users (user_id, email, role, is_active)
SELECT id, email, 'super_admin', TRUE
FROM auth.users
WHERE lower(email) = lower('jackympoka22@gmail.com')
ON CONFLICT (user_id) DO UPDATE
  SET email = EXCLUDED.email,
      role = 'super_admin',
      is_active = TRUE,
      updated_at = NOW();
