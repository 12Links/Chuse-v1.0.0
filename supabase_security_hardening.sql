-- ==============================================================================
-- CHUSE - PRODUCTION SECURITY HARDENING MIGRATION
-- Run once in Supabase Dashboard -> SQL Editor to tighten live RLS, Storage & Roles
-- ==============================================================================

-- 1. Tighten profiles UPDATE policy with explicit WITH CHECK
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- 2. Harden SECURITY DEFINER trigger function (lock search_path & stop leaking hex email in avatar_url)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name, avatar_url, preferred_store_location)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'displayName', NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', 'https://api.dicebear.com/7.x/pixel-art/svg?seed=' || NEW.id::text),
    COALESCE(NEW.raw_user_meta_data->>'province', 'Gauteng')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 3. Prevent user_id spoofing on price_discrepancies inserts
DROP POLICY IF EXISTS "Anyone can report a discrepancy" ON public.price_discrepancies;
DROP POLICY IF EXISTS "Anyone can report a discrepancy without spoofing user_id" ON public.price_discrepancies;
CREATE POLICY "Anyone can report a discrepancy without spoofing user_id"
  ON public.price_discrepancies FOR INSERT
  WITH CHECK (user_id IS NULL OR auth.uid() = user_id);

-- 4. Lock down avatars storage bucket so users can only manage files in their own uid/ folder
DROP POLICY IF EXISTS "Authenticated users can upload avatars" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload own avatars" ON storage.objects;
CREATE POLICY "Authenticated users can upload own avatars"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Authenticated users can update own avatars" ON storage.objects;
CREATE POLICY "Authenticated users can update own avatars"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Authenticated users can delete own avatars" ON storage.objects;
CREATE POLICY "Authenticated users can delete own avatars"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 5. Restrict scraper_user role away from user PII tables (profiles, baskets, shopping_lists)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scraper_user') THEN
    REVOKE ALL ON public.profiles, public.baskets, public.shopping_lists FROM scraper_user;
    GRANT SELECT, INSERT, UPDATE ON public.stores, public.products, public.prices, public.price_history TO scraper_user;
  END IF;
END $$;

-- 6. REMINDER: If scraper_user was created using the old committed password, run:
--    ALTER ROLE scraper_user WITH PASSWORD '<NEW_STRONG_RANDOM_PASSWORD>';
