
// Rebuild public/catalogs/ shards & manifest.json so UI sees 100% of merged SKUs
runStep('Rebuild Category Shards', 'node scripts/normalize_categories.mjs');

// Optional: publish updated shards to Supabase Storage if env vars are present
if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
  runStep('Publish Live Shards to Supabase', 'node --env-file=.env scripts/publish_live_catalog.mjs');
}
