import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const STORE_ARG = (process.argv[2] || 'checkers').toLowerCase();

const STORE_CONFIGS = {
  checkers: {
    storeId: 'checkers',
    outFile: path.join(process.cwd(), 'scripts', 'checkers_catalog.json'),
    departments: [
      { name: 'Milk, Dairy & Eggs', url: 'https://www.checkers.co.za/c-2413/All-Departments/Food/Milk-Dairy-and-Eggs' },
      { name: 'Food Cupboard', url: 'https://www.checkers.co.za/c-2257/All-Departments/Food/Food-Cupboard' },
      { name: 'Fresh Fruit & Vegetables', url: 'https://www.checkers.co.za/c-2331/All-Departments/Food/Fresh-Fruit-and-Vegetables' },
      { name: 'Meat, Poultry & Seafood', url: 'https://www.checkers.co.za/c-2366/All-Departments/Food/Fresh-Meat-Poultry-and-Seafood' },
      { name: 'Bakery', url: 'https://www.checkers.co.za/c-2246/All-Departments/Food/Bakery' },
      { name: 'Frozen Food', url: 'https://www.checkers.co.za/c-2349/All-Departments/Food/Frozen-Food' },
      { name: 'Beverages', url: 'https://www.checkers.co.za/c-2279/All-Departments/Drinks' },
      { name: 'Household & Cleaning', url: 'https://www.checkers.co.za/c-2454/All-Departments/Household' },
      { name: 'Personal Care', url: 'https://www.checkers.co.za/c-2526/All-Departments/Health-and-Beauty' },
      { name: 'Baby', url: 'https://www.checkers.co.za/c-2222/All-Departments/Baby' },
      { name: 'Pet Care', url: 'https://www.checkers.co.za/c-2576/All-Departments/Pets' }
    ]
  },
  woolworths: {
    storeId: 'woolworths',
    outFile: path.join(process.cwd(), 'scripts', 'woolworths_catalog.json'),
    departments: [
      { name: 'Milk, Dairy & Eggs', url: 'https://www.woolworths.co.za/cat/Food/Milk-Dairy-Eggs/_/N-1z13s4u' },
      { name: 'Food Cupboard', url: 'https://www.woolworths.co.za/cat/Food/Food-Cupboard/_/N-1z13s54' },
      { name: 'Fresh Fruit & Vegetables', url: 'https://www.woolworths.co.za/cat/Food/Fruit-Vegetables-Salads/_/N-1z13s5c' },
      { name: 'Meat, Poultry & Seafood', url: 'https://www.woolworths.co.za/cat/Food/Meat-Poultry-Fish/_/N-1z13s52' },
      { name: 'Bakery', url: 'https://www.woolworths.co.za/cat/Food/Bakery/_/N-1z13s56' },
      { name: 'Frozen Food', url: 'https://www.woolworths.co.za/cat/Food/Frozen-Food/_/N-1z13s4w' },
      { name: 'Beverages', url: 'https://www.woolworths.co.za/cat/Food/Beverages-Juices/_/N-1z13s4y' },
      { name: 'Household & Cleaning', url: 'https://www.woolworths.co.za/cat/Food/Household/_/N-1z13s4q' }
    ]
  }
};

function sanitizeText(val) {
  return String(val || '').replace(/[<>]/g, '').trim();
}

function extractEan(obj, imgUrl) {
  const candidates = [obj?.ean, obj?.barcode, obj?.gtin, obj?.code];
  for (const c of candidates) {
    if (c && /^\d{8,14}$/.test(String(c))) return String(c);
  }
  const m = String(imgUrl || '').match(/\b(600\d{10}|50\d{11}|87\d{11}|40\d{11})\b/);
  return m ? m[1] : '';
}

function harvestFromJsonNode(node, defaultCategory, catalogMap) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const entry of node) harvestFromJsonNode(entry, defaultCategory, catalogMap);
    return;
  }

  const name = sanitizeText(node.name || node.title || node.displayName || node.productName);
  const rawPrice =
    node.price?.value ??
    node.price?.formattedValue?.replace(/[^0-9.]/g, '') ??
    node.prices?.currentPrice ??
    node.salePrice ??
    node.listPrice ??
    (typeof node.price === 'number' ? node.price : null);

  const price = Number(rawPrice);
  if (name && name.length > 3 && price > 1 && price < 50000) {
    const imgUrl =
      node.images?.[0]?.url ||
      node.image?.url ||
      node.imageUrl ||
      node.thumbnailUrl ||
      '';
    const ean = extractEan(node, imgUrl);
    const key = ean || name.toLowerCase();

    const promoRaw =
      node.potentialPromotions?.[0]?.description ||
      node.promotionText ||
      node.badgeText ||
      '';

    catalogMap.set(key, {
      sku: String(node.code || node.id || node.sku || key),
      name,
      category: defaultCategory,
      price: Number(price.toFixed(2)),
      ean,
      onSpecial: Boolean(promoRaw || node.onPromotion || node.isSpecial),
      specialDetail: sanitizeText(promoRaw),
      imageUrl: String(imgUrl || '')
    });
  }

  for (const val of Object.values(node)) {
    if (val && typeof val === 'object') {
      harvestFromJsonNode(val, defaultCategory, catalogMap);
    }
  }
}

async function runCrawler() {
  const cfg = STORE_CONFIGS[STORE_ARG];
  if (!cfg) {
    console.error('Usage: node scripts/crawl_competitor.mjs <checkers|woolworths>');
    process.exit(1);
  }

  const catalogMap = new Map();
  if (fs.existsSync(cfg.outFile)) {
    try {
      const existing = JSON.parse(fs.readFileSync(cfg.outFile, 'utf8'));
      for (const item of existing) catalogMap.set(item.ean || item.name.toLowerCase(), item);
      console.log(`Loaded ${catalogMap.size} existing ${cfg.storeId} items from checkpoint.`);
    } catch {}
  }

  const browser = await chromium.launch({
    executablePath: EDGE_PATH,
    headless: true,
    args: ['--disable-blink-features=AutomationControlled']
  });

  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    viewport: { width: 1366, height: 900 }
  });

  const page = await context.newPage();
  let activeCategory = 'Food Cupboard';

  page.on('response', async (res) => {
    const ct = res.headers()['content-type'] || '';
    if (!ct.includes('application/json')) return;
    try {
      const json = await res.json();
      harvestFromJsonNode(json, activeCategory, catalogMap);
    } catch {}
  });

  for (const dept of cfg.departments) {
    activeCategory = dept.name;
    console.log(`\n=== [${cfg.storeId.toUpperCase()}] Crawling ${dept.name} ===`);

    for (let pageNum = 0; pageNum < 35; pageNum++) {
      const before = catalogMap.size;
      const pagedUrl =
        cfg.storeId === 'checkers'
          ? pageNum === 0 ? dept.url : `${dept.url}?q=%3Arelevance&page=${pageNum}`
          : pageNum === 0 ? dept.url : `${dept.url}?No=${pageNum * 24}`;

      try {
        await page.goto(pagedUrl, { waitUntil: 'networkidle', timeout: 35000 });
        await page.waitForTimeout(1200);

        // DOM fallback extraction for server-rendered product cards
        const domCards = await page.evaluate(() => {
          const cards = Array.from(
            document.querySelectorAll('[data-product-code], .item-product, .product-list__item, [class*="ProductCard"]')
          );
          return cards.map((el) => {
            const titleEl = el.querySelector('h3, h2, [class*="name"], [class*="title"], a[title]');
            const priceEl = el.querySelector('[class*="price"], .now, .special-price');
            const imgEl = el.querySelector('img');
            const name = (titleEl?.getAttribute('title') || titleEl?.textContent || '').trim();
            const priceMatch = (priceEl?.textContent || '').replace(/,/g, '').match(/R\s*(\d+(?:\.\d{1,2})?)/i);
            return {
              sku: el.getAttribute('data-product-code') || '',
              name,
              price: priceMatch ? Number(priceMatch[1]) : 0,
              imageUrl: imgEl?.getAttribute('src') || imgEl?.getAttribute('data-src') || ''
            };
          });
        });

        for (const c of domCards) {
          if (c.name && c.price > 1 && c.price < 50000) {
            const ean = extractEan(c, c.imageUrl);
            const key = ean || c.name.toLowerCase();
            if (!catalogMap.has(key)) {
              catalogMap.set(key, {
                sku: c.sku || key,
                name: sanitizeText(c.name),
                category: activeCategory,
                price: Number(c.price.toFixed(2)),
                ean,
                onSpecial: false,
                specialDetail: '',
                imageUrl: c.imageUrl
              });
            }
          }
        }
      } catch {
        console.log(`  [!] Timeout on page ${pageNum + 1}, moving to next department.`);
        break;
      }

      const added = catalogMap.size - before;
      console.log(`  Page ${pageNum + 1}: +${added} items (Total ${cfg.storeId}: ${catalogMap.size})`);
      if (pageNum > 0 && added === 0) break;
    }

    fs.writeFileSync(cfg.outFile, JSON.stringify(Array.from(catalogMap.values()), null, 2));
  }

  await browser.close();
  console.log(`\n✓ Saved ${catalogMap.size} verified ${cfg.storeId} SKUs to ${cfg.outFile}`);
}

runCrawler().catch((err) => {
  console.error('Crawler error:', err);
  process.exit(1);
});
