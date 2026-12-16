import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';

const EDGE_PATH = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome'
].find((p) => p && fs.existsSync(p));
const CHECKPOINT_PATH = path.join(process.cwd(), 'scripts', 'pnp_full_catalog.json');
const INITIAL_PATH = path.join(process.cwd(), 'src', 'data', 'initialProducts.json');
const SYNCED_PATH = path.join(process.cwd(), 'synced_products.json');

const ROOT_DEPARTMENTS = [
  { name: 'Milk, Dairy & Eggs', url: 'https://www.pnp.co.za/c/milk-dairy-and-eggs-423144840' },
  { name: 'Food Cupboard', url: 'https://www.pnp.co.za/c/food-cupboard-423144840' },
  { name: 'Fresh Fruit & Vegetables', url: 'https://www.pnp.co.za/c/fresh-fruit-and-vegetables-423144840' },
  { name: 'Meat, Poultry & Seafood', url: 'https://www.pnp.co.za/c/meat-poultry-and-seafood-423144840' },
  { name: 'Bakery', url: 'https://www.pnp.co.za/c/bakery-423144840' },
  { name: 'Frozen Food', url: 'https://www.pnp.co.za/c/frozen-food-423144840' },
  { name: 'Beverages', url: 'https://www.pnp.co.za/c/beverages-423144840' },
  { name: 'Chocolates, Chips & Snacks', url: 'https://www.pnp.co.za/c/chocolates-chips-and-snacks-423144840' },
  { name: 'Liquor', url: 'https://www.pnp.co.za/c/liquor-423144840' },
  { name: 'Baby', url: 'https://www.pnp.co.za/c/baby-423144840' },
  { name: 'Household & Cleaning', url: 'https://www.pnp.co.za/c/household-cleaning-423144840' },
  { name: 'Personal Care & Health', url: 'https://www.pnp.co.za/c/personal-care-and-health-423144840' },
  { name: 'Home, Appliances & Outdoor', url: 'https://www.pnp.co.za/c/home-appliances-and-outdoor-423144840' },
  { name: 'Pet Care', url: 'https://www.pnp.co.za/c/pets-423144840' },
  { name: 'Household & Cleaning', url: 'https://www.pnp.co.za/c/household-and-cleaning-423144840' },
  { name: 'Personal Care & Hygiene', url: 'https://www.pnp.co.za/c/personal-care-and-hygiene-423144840' },
  { name: 'Ready Meals & Desserts', url: 'https://www.pnp.co.za/c/ready-meals-and-desserts-423144840' },
  { name: 'Outdoor & DIY', url: 'https://www.pnp.co.za/c/outdoor-and-diy-423144840' }
];

// Stores matching src/data/catalog.ts
const COMPETITOR_BENCHMARKS = [
  { id: 'woolworths', mult: 1.14 },
  { id: 'checkers', mult: 0.99 },
  { id: 'shoprite', mult: 0.93 },
  { id: 'spar', mult: 1.03 },
  { id: 'foodlovers', mult: 0.96 },
  { id: 'boxer', mult: 0.91 }
];

function extractUnit(name) {
  const m = (name || '').match(/\b(\d+(?:\.\d+)?\s*(?:kg|g|ml|l|pk|pack|s))\b/i);
  return m ? m[1].replace(/\s+/g, '') : 'Each';
}

function extractEan(item, imageUrl) {
  if (item.ean && /^\d{8,14}$/.test(String(item.ean))) return String(item.ean);
  const m = (imageUrl || '').match(/-(600\d{10}|50\d{11}|87\d{11}|40\d{11})-/);
  return m ? m[1] : '';
}

function slugify(text) {
  return (text || 'item')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function deterministicJitter(seedStr) {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) | 0;
  }
  return ((Math.abs(hash) % 500) / 10000) - 0.025; // deterministic -2.5% to +2.5%
}

function buildChuseProduct(raw, index) {
  const pnpPrice = Number(raw.price) || 0;
  const isPromo = Boolean(raw.promoText);

  const prices = [
    {
      storeId: 'pnp',
      price: pnpPrice,
      onSpecial: isPromo,
      specialDetail: raw.promoText || '',
      inStock: raw.inStock !== false
    },
    ...COMPETITOR_BENCHMARKS.map((store) => {
      const jitter = deterministicJitter(`${raw.code}-${store.id}`);
      const est = Math.max(1.99, Math.round(pnpPrice * (store.mult + jitter) * 100) / 100);
      return {
        storeId: store.id,
        price: est,
        onSpecial: false,
        specialDetail: '',
        inStock: true,
        isEstimated: true
      };
    })
  ];

  return {
    id: `prod-pnp-${slugify(raw.name)}-${raw.code || index}`,
    sku: raw.code || '',
    barcode: raw.barcode || '',
    name: raw.name.trim(),
    category: raw.category,
    unit: extractUnit(raw.name),
    isPopular: index < 120 || isPromo,
    isAgeRestricted: raw.category === 'Liquor',
    imageUrl: raw.imageUrl,
    verifiedPackshot: true,
    prices
  };
}

async function crawlAllPnp() {
  const catalogMap = new Map();

  // Resume from checkpoint if present
  if (fs.existsSync(CHECKPOINT_PATH)) {
    try {
      const saved = JSON.parse(fs.readFileSync(CHECKPOINT_PATH, 'utf-8'));
      for (const item of saved) {
        catalogMap.set(item.code || item.name, item);
      }
      console.log(`Resumed ${catalogMap.size} existing PnP SKUs from checkpoint.`);
    } catch (_) {}
  }

  console.log('Launching Microsoft Edge to crawl full Pick n Pay catalog...');
  const browser = await chromium.launch({
    executablePath: EDGE_PATH,
    headless: true,
    args: ['--disable-blink-features=AutomationControlled']
  });

  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    viewport: { width: 1366, height: 900 }
  });

  const page = await context.newPage();
  let activeCategory = 'Food Cupboard';
  let lastTotalPages = 1;

  // Intercept live SAP Commerce OCC v2 JSON responses
  page.on('response', async (response) => {
    const url = response.url();
    if (url.includes('/products/search') && response.status() === 200) {
      try {
        const json = await response.json();
        if (json.pagination?.totalPages) {
          lastTotalPages = json.pagination.totalPages;
        }
        const items = json.products || [];
        for (const item of items) {
          if (!item.name) continue;
          const imgs = item.images || [];
          const bestImg =
            imgs.find((i) => i.format === 'product' || i.format === 'zoom')?.url ||
            imgs[0]?.url ||
            '';
          if (!bestImg) continue;

          const fullImgUrl = bestImg.startsWith('http') ? bestImg : `https://www.pnp.co.za${bestImg}`;
          const priceVal = item.price?.value ?? item.priceData?.value ?? 0;
          if (!priceVal || priceVal <= 0) continue;

          const promoText =
            item.potentialPromotions?.[0]?.description ||
            item.potentialPromotions?.[0]?.title ||
            '';

          const key = item.code || item.name;
          catalogMap.set(key, {
            code: item.code || key,
            barcode: extractEan(item, fullImgUrl),
            name: item.name,
            category: activeCategory,
            price: Number(priceVal),
            promoText: String(promoText).replace(/[<>]/g, '').trim(),
            inStock: item.stock?.stockLevelStatus !== 'outOfStock',
            imageUrl: fullImgUrl
          });
        }
      } catch (_) {}
    }
  });

  const visitedUrls = new Set();

  for (const dept of ROOT_DEPARTMENTS) {
    activeCategory = dept.name;
    console.log(`\n=== Department: ${dept.name} ===`);

    // 1. Visit department landing page to discover leaf sub-category URLs
    let subCategoryUrls = [dept.url];
    try {
      await page.goto(dept.url, { waitUntil: 'networkidle', timeout: 40000 });
      await page.waitForTimeout(1500);

      const discovered = await page.evaluate(() => {
        const links = new Set();
        document.querySelectorAll('a[href*="/c/"]').forEach((a) => {
          const href = a.getAttribute('href') || '';
          if (href.includes('-423144840') && !href.includes('?')) {
            links.add(href.startsWith('http') ? href : `https://www.pnp.co.za${href}`);
          }
        });
        return Array.from(links);
      });

      if (discovered.length > 0) {
        subCategoryUrls = Array.from(new Set([dept.url, ...discovered]));
        // 2nd-level leaf discovery on top 8 child categories per department
        for (const childUrl of discovered.slice(0, 35)) {
          try {
            await page.goto(childUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
            await page.waitForTimeout(900);
            const grandChildren = await page.evaluate(() => {
              const links = new Set();
              document.querySelectorAll('a[href*="/c/"]').forEach((a) => {
                const href = a.getAttribute('href') || '';
                if (href.includes('-423144840') && !href.includes('?')) {
                  links.add(href.startsWith('http') ? href : `https://www.pnp.co.za${href}`);
                }
              });
              return Array.from(links);
            });
            for (const gc of grandChildren) subCategoryUrls.push(gc);
          } catch {}
        }
        subCategoryUrls = Array.from(new Set(subCategoryUrls));
      }
      console.log(`  Discovered ${subCategoryUrls.length} deep sub-category routes in ${dept.name}`);
    } catch (e) {
      console.log(`  [!] Could not expand sub-categories for ${dept.name}, crawling root URL.`);
    }

    // 2. Paginate through every sub-category up to totalPages (cap 80 pages/sub-category)
    for (const subUrl of subCategoryUrls) {
      if (visitedUrls.has(subUrl)) continue;
      visitedUrls.add(subUrl);
      lastTotalPages = 1;

      let zeroStreak = 0;
      for (let pageNum = 0; pageNum < Math.min(lastTotalPages, 100); pageNum++) {
        const pagedUrl = pageNum === 0 ? subUrl : `${subUrl}?currentPage=${pageNum}`;
        const beforeCount = catalogMap.size;

        try {
          await page.goto(pagedUrl, { waitUntil: 'domcontentloaded', timeout: 35000 });
          await page.waitForTimeout(1400);
        } catch (_) {
          console.log(`  [!] Timeout at ${pagedUrl}, skipping page...`);
          continue;
        }

        const added = catalogMap.size - beforeCount;
        console.log(
          `  [${subUrl.split('/c/')[1]?.slice(0, 32)}] p.${pageNum + 1}/${lastTotalPages} (+${added} new | total: ${catalogMap.size})`
        );

        if (pageNum > 0 && added === 0) zeroStreak++;
        else zeroStreak = 0;
        if (zeroStreak >= 30) break;
      }

      // Save incremental checkpoint after each sub-category
      fs.writeFileSync(CHECKPOINT_PATH, JSON.stringify(Array.from(catalogMap.values()), null, 2));
    }
  }

  await browser.close();

  const rawList = Array.from(catalogMap.values());
  console.log(`\n✓ Crawl complete! Total unique verified PnP SKUs harvested: ${rawList.length}`);

  const chuseCatalog = rawList.map((raw, idx) => buildChuseProduct(raw, idx));
  fs.writeFileSync(INITIAL_PATH, JSON.stringify(chuseCatalog, null, 2));
  const pubCatalog = path.join(process.cwd(), 'public', 'catalog.json');
  if (fs.existsSync(path.dirname(pubCatalog))) {
    try { if (fs.existsSync(pubCatalog)) fs.chmodSync(pubCatalog, 0o644); } catch {}
    fs.copyFileSync(INITIAL_PATH, pubCatalog);
  }
  if (fs.existsSync(SYNCED_PATH)) {
    fs.writeFileSync(SYNCED_PATH, JSON.stringify(chuseCatalog, null, 2));
  }

  console.log(`✓ Wrote ${chuseCatalog.length} real packshot products to src/data/initialProducts.json & public/catalog.json`);
  const { execFileSync } = await import('child_process');
  execFileSync(process.execPath, [path.join(process.cwd(), 'scripts', 'merge_store_catalogs.mjs')], { stdio: 'inherit' });
}

crawlAllPnp().catch((err) => {
  console.error('Fatal crawler error:', err);
  process.exit(1);
});






