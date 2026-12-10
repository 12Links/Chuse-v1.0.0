import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey || supabaseUrl.includes('placeholder-project')) {
  console.error('[!] Error: Supabase credentials not found in environment.');
  console.error(
    '    Please set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or VITE_SUPABASE_ANON_KEY) in your .env file.'
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const PRODUCT_BATCH_SIZE = 500;
const PRICE_BATCH_SIZE = 1000;

async function upsertInBatches(table, rows, onConflict, batchSize) {
  let completed = 0;
  for (let i = 0; i < rows.length; i += batchSize) {
    const chunk = rows.slice(i, i + batchSize);
    const { error } = await supabase.from(table).upsert(chunk, { onConflict });
    if (error) {
      throw new Error(`Failed to upsert ${table} batch ${i}-${i + chunk.length}: ${error.message}`);
    }
    completed += chunk.length;
    if (completed % (batchSize * 5) === 0 || completed === rows.length) {
      console.log(`  [${table}] ${completed}/${rows.length} rows synced`);
    }
  }
  return completed;
}

async function seed() {
  console.log('Seeding Supabase database with South African retail catalog...');

  const productsPath = path.join(process.cwd(), 'synced_products.json');
  if (!fs.existsSync(productsPath)) {
    console.error(`[!] Error: ${productsPath} not found.`);
    process.exit(1);
  }

  const raw = fs.readFileSync(productsPath, 'utf-8');
  const products = JSON.parse(raw);

  // Deduplicate products by ID so ON CONFLICT never collides inside a single batch
  const productMap = new Map();
  for (const p of products) {
    if (!p?.id || !p?.name) continue;
    productMap.set(String(p.id), {
      id: String(p.id),
      name: String(p.name),
      category: p.category || 'Groceries',
      unit: p.unit || '1 Unit',
      barcode: p.barcode || null,
      image_url: p.imageUrl || null,
      is_popular: Boolean(p.isPopular),
      is_age_restricted: Boolean(p.isAgeRestricted),
    });
  }
  const productsToUpsert = Array.from(productMap.values());
  console.log(`Found ${productsToUpsert.length} unique products to seed.`);

  await upsertInBatches('products', productsToUpsert, 'id', PRODUCT_BATCH_SIZE);
  console.log(`✓ Synced ${productsToUpsert.length} products into public.products.`);

  // Deduplicate prices by (product_id, store_id)
  const priceMap = new Map();
  const nowIso = new Date().toISOString();
  for (const p of products) {
    if (!p?.id || !Array.isArray(p.prices)) continue;
    for (const pr of p.prices) {
      if (pr?.storeId && pr.price != null && Number.isFinite(Number(pr.price))) {
        const key = `${p.id}:${pr.storeId}`;
        priceMap.set(key, {
          product_id: String(p.id),
          store_id: String(pr.storeId),
          price: Number(Number(pr.price).toFixed(2)),
          on_special: Boolean(pr.onSpecial),
          special_detail: pr.specialDetail || '',
          in_stock: pr.inStock !== undefined ? Boolean(pr.inStock) : true,
          last_updated: nowIso,
        });
      }
    }
  }
  const pricesToUpsert = Array.from(priceMap.values());
  console.log(`Found ${pricesToUpsert.length} unique store price points to seed.`);

  if (pricesToUpsert.length > 0) {
    await upsertInBatches('prices', pricesToUpsert, 'product_id,store_id', PRICE_BATCH_SIZE);
    console.log(`✓ Synced ${pricesToUpsert.length} price records into public.prices.`);
  }

  console.log('Supabase catalog sync complete!');
}

seed().catch((err) => {
  console.error('[!] Seeding failed:', err.message || err);
  process.exit(1);
});
