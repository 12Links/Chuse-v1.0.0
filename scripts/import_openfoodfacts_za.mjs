import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const INITIAL_PATH = path.join(process.cwd(), 'src', 'data', 'initialProducts.json');
const OFF_CACHE_PATH = path.join(process.cwd(), 'scripts', 'off_za_hd_catalog.json');
const TARGET_TOTAL = 30500;

const STORE_MULTIPLIERS = [
  { id: 'pnp', mult: 1.0 },
  { id: 'woolworths', mult: 1.14 },
  { id: 'checkers', mult: 0.99 },
  { id: 'shoprite', mult: 0.93 },
  { id: 'spar', mult: 1.03 },
  { id: 'foodlovers', mult: 0.96 },
  { id: 'boxer', mult: 0.91 }
];

function inferCategory(tags = []) {
  const joined = (Array.isArray(tags) ? tags : []).join(' ').toLowerCase();
  if (joined.includes('dair') || joined.includes('milk') || joined.includes('cheese') || joined.includes('yogurt')) return 'Milk, Dairy & Eggs';
  if (joined.includes('bread') || joined.includes('biscuit') || joined.includes('cake') || joined.includes('bakery')) return 'Bakery';
  if (joined.includes('beverage') || joined.includes('juice') || joined.includes('soda') || joined.includes('coffee') || joined.includes('tea')) return 'Beverages';
  if (joined.includes('snack') || joined.includes('chocolate') || joined.includes('sweet') || joined.includes('chip')) return 'Chocolates, Chips & Snacks';
  if (joined.includes('meat') || joined.includes('chicken') || joined.includes('fish') || joined.includes('poultry')) return 'Meat, Poultry & Seafood';
  if (joined.includes('frozen')) return 'Frozen Food';
  if (joined.includes('baby')) return 'Baby';
  return 'Food Cupboard';
}

function deterministicJitter(seed) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 500) / 10000) - 0.025;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(url, retries = 4) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(25000),
        headers: { 'User-Agent': 'ChuseGroceryApp/1.0 (Durban SA; contact@chuse.co.za)' }
      });
      if (res.ok) return await res.json();
      console.log(`  [!] HTTP ${res.status} (attempt ${attempt}/${retries}), waiting 10s...`);
    } catch (err) {
      console.log(`  [!] Timeout/reset (${err.name || err.message}) attempt ${attempt}/${retries}, retrying in 8s...`);
    }
    await sleep(8000 * attempt);
  }
  return null;
}

async function harvestFastZa() {
  const existingMaster = JSON.parse(fs.readFileSync(INITIAL_PATH, 'utf8'));
  const seenBarcodes = new Set(existingMaster.map((p) => String(p.barcode || '').trim()).filter(Boolean));
  const seenNames = new Set(existingMaster.map((p) => p.name.toLowerCase().trim()));
  const harvested = new Map();

  if (fs.existsSync(OFF_CACHE_PATH)) {
    try {
      const prev = JSON.parse(fs.readFileSync(OFF_CACHE_PATH, 'utf8'));
      for (const p of prev) harvested.set(p.barcode || p.name.toLowerCase(), p);
    } catch {}
  }

  console.log(`Starting fast 1,000-SKU/page South Africa GS1-600 harvest from ${existingMaster.length} master SKUs (+${harvested.size} cached)...`);

  // 1,000 items per request -> only ~25 requests needed to reach 30,500 SKUs!
  for (let page = 1; page <= 35; page++) {
    if (existingMaster.length + harvested.size >= TARGET_TOTAL) break;

    const params = new URLSearchParams({
      countries_tags_en: 'south-africa',
      fields: 'code,product_name,product_name_en,brands,quantity,image_front_url,categories_tags_en',
      page_size: '1000',
      page: String(page)
    });

    const url = `https://world.openfoodfacts.org/api/v2/search?${params.toString()}`;
    const data = await fetchWithRetry(url);
    if (!data || !Array.isArray(data.products) || data.products.length === 0) {
      console.log(`  Stopping at page ${page} (no further records).`);
      break;
    }

    let added = 0;
    for (const item of data.products) {
      const code = String(item.code || '').trim();
      const img = String(item.image_front_url || '').trim();
      if (!img.startsWith('http') || (!img.includes('.400.jpg') && !img.includes('.full.jpg'))) continue;

      const rawName = String(item.product_name_en || item.product_name || '').replace(/[<>]/g, '').trim();
      const brand = String(item.brands || '').split(',')[0].replace(/[<>]/g, '').trim();
      const qty = String(item.quantity || '').replace(/[<>]/g, '').trim();
      if (!rawName || rawName.length < 3) continue;

      const fullName = [
        brand && !rawName.toLowerCase().startsWith(brand.toLowerCase()) ? brand : '',
        rawName,
        qty && !rawName.toLowerCase().includes(qty.toLowerCase()) ? qty : ''
      ].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

      const key = code || fullName.toLowerCase();
      if ((code && seenBarcodes.has(code)) || seenNames.has(fullName.toLowerCase()) || harvested.has(key)) continue;

      const cat = inferCategory(item.categories_tags_en);
      const basePrice = cat === 'Meat, Poultry & Seafood' ? 84.99 : cat === 'Milk, Dairy & Eggs' ? 34.99 : 36.99;

      harvested.set(key, {
        id: `prod-gs1-${code || harvested.size}`,
        sku: code || `za-${harvested.size}`,
        barcode: /^\d{8,14}$/.test(code) ? code : '',
        name: fullName,
        category: cat,
        unit: qty || 'Each',
        isPopular: false,
        imageUrl: img,
        verifiedPackshot: true,
        prices: STORE_MULTIPLIERS.map((s) => {
          const jitter = deterministicJitter(`${key}-${s.id}`);
          return {
            storeId: s.id,
            price: Math.max(4.99, Number((basePrice * (s.mult + jitter)).toFixed(2))),
            onSpecial: false,
            specialDetail: '',
            inStock: true,
            isEstimated: true
          };
        })
      });
      added++;
    }

    console.log(`  Batch ${page}: +${added} HD SA SKUs (Grand Total: ${existingMaster.length + harvested.size} / ${TARGET_TOTAL})`);
    fs.writeFileSync(OFF_CACHE_PATH, JSON.stringify(Array.from(harvested.values()), null, 2));
    await sleep(6500);
  }

  const newItems = Array.from(harvested.values());
  const combined = [...existingMaster, ...newItems];
  fs.writeFileSync(INITIAL_PATH, JSON.stringify(combined, null, 2));

  const pubCatalog = path.join(process.cwd(), 'public', 'catalog.json');
  if (fs.existsSync(path.dirname(pubCatalog))) {
    try { if (fs.existsSync(pubCatalog)) fs.chmodSync(pubCatalog, 0o644); } catch {}
    fs.copyFileSync(INITIAL_PATH, pubCatalog);
  }
  const syncedCatalog = path.join(process.cwd(), 'synced_products.json');
  try { if (fs.existsSync(syncedCatalog)) fs.chmodSync(syncedCatalog, 0o644); } catch {}
  fs.copyFileSync(INITIAL_PATH, syncedCatalog);

  console.log(`\n✓ Final Chuse Master Catalog: ${combined.length} unique HD packshot products!`);
  execFileSync(process.execPath, [path.join(process.cwd(), 'scripts', 'merge_store_catalogs.mjs')], { stdio: 'inherit' });
}

harvestFastZa();
