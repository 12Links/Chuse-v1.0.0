-- ==============================================================================
-- CHUSE - PRODUCT AGE-RESTRICTION FLAG & HARDENED SHELF-PROOFS STORAGE BUCKET
-- ==============================================================================

-- 1. Support 18+ Liquor age-gating flag on public.products
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS is_age_restricted BOOLEAN DEFAULT false;

-- 2. Create shelf-proofs storage bucket with strict raster-only MIME & 5MB size limit (blocks SVG XSS)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'shelf-proofs',
  'shelf-proofs',
  true,
  5242880,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public shelf proof read access" ON storage.objects;
CREATE POLICY "Public shelf proof read access"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'shelf-proofs');

DROP POLICY IF EXISTS "Authenticated users can upload shelf proofs" ON storage.objects;
CREATE POLICY "Authenticated users can upload shelf proofs"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'shelf-proofs'
    AND (storage.foldername(name))[1] = 'discrepancies'
  );

DROP POLICY IF EXISTS "Users can delete own shelf proofs" ON storage.objects;
CREATE POLICY "Users can delete own shelf proofs"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'shelf-proofs'
    AND owner = auth.uid()
  );
