-- Seed primary Chuse support admin (info@12links.co.za) as super_admin
INSERT INTO public.admin_users (user_id, email, role, is_active)
SELECT id, email, 'super_admin', TRUE
FROM auth.users
WHERE lower(email) = lower('info@12links.co.za')
ON CONFLICT (user_id) DO UPDATE
  SET email = EXCLUDED.email,
      role = 'super_admin',
      is_active = TRUE,
      updated_at = NOW();
