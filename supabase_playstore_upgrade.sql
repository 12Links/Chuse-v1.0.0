-- ==============================================================================
-- CHUSE - PLAY STORE & 7-RETAILER SCRAPER SCHEMA UPGRADE (R0 Free Tier Safe)
-- Run once in Supabase Dashboard -> SQL Editor
-- ==============================================================================

-- 1. Ensure prices table tracks live stock availability
ALTER TABLE public.prices
  ADD COLUMN IF NOT EXISTS in_stock BOOLEAN DEFAULT true;

-- 2. Ensure price_history tracks promotional state for Buy / Fair / Wait signals
ALTER TABLE public.price_history
  ADD COLUMN IF NOT EXISTS on_special BOOLEAN DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_history_product_store_date
  ON public.price_history(product_id, store_id, recorded_at DESC);

-- 3. Ensure profiles table stores verified Till Barcode Wallet cards & user preferences
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS loyalty_card_details JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS preferences JSONB DEFAULT '{}'::jsonb;

-- 4. Grant scraper_user / service_role full upsert privileges for daily price sync
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scraper_user') THEN
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO scraper_user;
    GRANT SELECT, INSERT, UPDATE ON public.products, public.prices, public.price_history, public.stores TO scraper_user;
  END IF;
END $$;

-- 5. Public storage bucket for user profile avatars (256x256 WebP)
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public avatar read access" ON storage.objects;
CREATE POLICY "Public avatar read access"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "Authenticated users can upload avatars" ON storage.objects;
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
