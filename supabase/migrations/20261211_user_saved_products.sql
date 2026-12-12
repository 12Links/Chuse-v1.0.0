-- Saved / favourite products per user for automated daily price-drop emails
CREATE TABLE IF NOT EXISTS public.user_saved_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT,
  last_known_price NUMERIC(10, 2),
  target_price NUMERIC(10, 2),
  email_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_notified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_user_saved_products_alerts
  ON public.user_saved_products (email_alerts_enabled)
  WHERE email_alerts_enabled = TRUE;

ALTER TABLE public.user_saved_products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own saved products" ON public.user_saved_products;
CREATE POLICY "Users manage own saved products"
  ON public.user_saved_products
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
