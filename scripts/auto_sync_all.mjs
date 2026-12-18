import 'dotenv/config';
import { execSync } from 'child_process';

function runStep(label, command) {
  console.log(`\n=== ${label} ===`);
  execSync(command, { stdio: 'inherit', env: process.env });
}

// Merge latest retailer catalogs into master JSON targets
runStep('Merge All 7 Store Catalogs', 'node scripts/merge_store_catalogs.mjs');

// Rebuild public/catalogs/ shards & manifest.json so UI sees 100% of merged SKUs
runStep('Rebuild Category Shards', 'node scripts/normalize_categories.mjs');

// Optional: publish updated shards to Supabase Storage if env vars are present
const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
if (supabaseUrl && process.env.SUPABASE_SERVICE_ROLE_KEY) {
  runStep('Publish Live Shards to Supabase', 'node scripts/publish_live_catalog.mjs');
}
