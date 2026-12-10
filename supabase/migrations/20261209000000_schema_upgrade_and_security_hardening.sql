-- ==============================================================================
-- CHUSE - REMOTE SCHEMA UPGRADE & SECURITY HARDENING MIGRATION
-- Target project: zgvowdcsikvvpxdxfxyv
-- Idempotent: safe to run via `supabase db push` or Supabase Dashboard -> SQL Editor
-- ==============================================================================

-- 1. Upgrade columns for live stock, promo history, loyalty wallet, and user preferences
ALTER TABLE public.prices
  ADD COLUMN IF NOT EXISTS in_stock BOOLEAN DEFAULT true;

ALTER TABLE public.price_history
  ADD COLUMN IF NOT EXISTS on_special BOOLEAN DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_history_product_store_date
  ON public.price_history(product_id, store_id, recorded_at DESC);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS loyalty_card_details JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS preferences JSONB DEFAULT '{}'::jsonb;

-- 2. Tighten profiles UPDATE policy with explicit WITH CHECK
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- 3. Harden SECURITY DEFINER signup trigger (lock search_path & use opaque UUID avatar seed)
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

-- 4. Prevent user_id spoofing on price_discrepancies inserts
DROP POLICY IF EXISTS "Anyone can report a discrepancy" ON public.price_discrepancies;
DROP POLICY IF EXISTS "Anyone can report a discrepancy without spoofing user_id" ON public.price_discrepancies;
CREATE POLICY "Anyone can report a discrepancy without spoofing user_id"
  ON public.price_discrepancies FOR INSERT
  WITH CHECK (user_id IS NULL OR auth.uid() = user_id);

-- 5. Create avatars storage bucket with strict MIME/size limits & folder-scoped ownership RLS
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  524288,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public avatar read access" ON storage.objects;
CREATE POLICY "Public avatar read access"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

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

-- 6. Least-privilege grants for scraper_user (revoke PII tables, allow catalog tables only)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scraper_user') THEN
    REVOKE ALL ON public.profiles, public.baskets, public.shopping_lists FROM scraper_user;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO scraper_user;
    GRANT SELECT, INSERT, UPDATE ON public.stores, public.products, public.prices, public.price_history TO scraper_user;
  END IF;
END $$;
