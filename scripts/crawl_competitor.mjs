import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';

const STORE_ARG = (process.argv[2] || 'all').toLowerCase();

function resolveBrowserExecutable() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome'
  ].filter(Boolean);
  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  return undefined;
}

const BASE_SEARCH_FEEDS = [
  { name: 'Milk, Dairy & Eggs', terms: ['milk', 'fresh milk', 'long life milk', 'eggs', 'butter', 'margarine', 'cheese', 'cheddar', 'gouda', 'yoghurt', 'cream', 'maas'] },
  { name: 'Pantry Staples', terms: ['maize meal', 'sugar', 'sunflower oil', 'cooking oil', 'rice', 'flour', 'pasta', 'spaghetti', 'macaroni', 'baked beans', 'pilchards', 'tuna', 'peanut butter', 'jam', 'tomato sauce', 'mayonnaise', 'chutney', 'salt', 'spices', 'soup', 'stock cubes', 'oats', 'cereal', 'corn flakes', 'weet-bix', 'biscuits'] },
  { name: 'Bakery & Bread', terms: ['bread', 'brown bread', 'white bread', 'rolls', 'wraps', 'muffins', 'rusks'] },
  { name: 'Meat & Poultry', terms: ['chicken', 'braai pack', 'chicken breasts', 'beef mince', 'boerewors', 'steak', 'pork', 'bacon', 'polony', 'viennas', 'russian', 'burger patties', 'fish'] },
  { name: 'Fresh Produce', terms: ['potatoes', 'onions', 'tomatoes', 'bananas', 'apples', 'oranges', 'avocado', 'carrots', 'cabbage', 'spinach', 'lettuce', 'peppers', 'mushrooms'] },
  { name: 'Beverages', terms: ['coffee', 'ricoffy', 'nescafe', 'tea', 'rooibos', 'five roses', 'coca cola', 'soft drink', 'juice', 'oros', 'water', 'energy drink', 'milkshake'] },
  { name: 'Frozen Foods', terms: ['frozen chips', 'frozen vegetables', 'peas', 'ice cream', 'frozen pizza', 'fish fingers', 'chicken nuggets'] },
  { name: 'Snacks & Confectionery', terms: ['chips', 'simba', 'lays', 'chocolate', 'cadbury', 'sweets', 'nuts', 'biltong', 'popcorn'] },
  { name: 'Household & Cleaning', terms: ['washing powder', 'omo', 'sunlight', 'dishwashing', 'toilet paper', 'bleach', 'domestos', 'handy andy', 'fabric softener', 'sta-soft', 'refuse bags', 'insecticide', 'doom'] },
  { name: 'Personal Care', terms: ['soap', 'body wash', 'toothpaste', 'colgate', 'deodorant', 'roll on', 'shampoo', 'lotion', 'vaseline', 'sanitary pads', 'razor'] },
  { name: 'Baby Care', terms: ['nappies', 'pampers', 'huggies', 'baby wipes', 'purity', 'baby formula'] }
];

function buildCatalogDrivenFeeds() {
  const feeds = [...BASE_SEARCH_FEEDS];
  try {
    const catPath = path.join(process.cwd(), 'public', 'catalog.json');
    if (fs.existsSync(catPath)) {
      const catalog = JSON.parse(fs.readFileSync(catPath, 'utf8'));
      const freq = new Map();
      for (const item of catalog) {
        if ((item.prices || []).length > 1) continue; // prioritize single-store PnP items needing competitor prices
        const cleaned = String(item.name || '')
          .replace(/\b(pnp|pick\s*n\s*pay|no\s*name)\b/gi, ' ')
          .replace(/\b\d+(?:\.\d+)?\s*(?:g|kg|ml|l|s|pk|pack)\b/gi, ' ')
          .replace(/[^a-z\s]/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .toLowerCase();
        const words = cleaned.split(' ').filter((w) => w.length >= 3);
        if (words.length >= 2) {
          const phrase = words.slice(0, 3).join(' ');
          freq.set(phrase, (freq.get(phrase) || 0) + 1);
        }
      }
      const topCatalogTerms = Array.from(freq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 500)
        .map(([phrase]) => phrase);
      if (topCatalogTerms.length > 0) {
        feeds.push({ name: 'Catalog Priority Match', terms: topCatalogTerms });
      }
    }
  } catch {}
  return feeds;
}

const SIXTY60_SEARCH_FEEDS = buildCatalogDrivenFeeds();

const STORE_CONFIGS = {
  shoprite: {
    storeId: 'shoprite',
    outFile: path.join(process.cwd(), 'scripts', 'shoprite_catalog.json'),
    mode: 'sixty60',
    baseUrl: 'https://www.shoprite.co.za',
    seedUrls: [
      { name: 'Pantry Staples', url: 'https://www.shoprite.co.za/c-2256/All-Departments' },
      { name: 'Pantry Staples', url: 'https://www.shoprite.co.za/c-2413/All-Departments/Food' },
      { name: 'Milk, Dairy & Eggs', url: 'https://www.shoprite.co.za/c-2459/All-Departments/Food/Milk-Dairy-and-Eggs' },
      { name: 'Meat & Poultry', url: 'https://www.shoprite.co.za/c-2481/All-Departments/Food/Meat-and-Poultry' },
      { name: 'Bakery & Bread', url: 'https://www.shoprite.co.za/c-2445/All-Departments/Food/Bakery' },
      { name: 'Beverages', url: 'https://www.shoprite.co.za/c-2512/All-Departments/Drinks' },
      { name: 'Household & Cleaning', url: 'https://www.shoprite.co.za/c-2561/All-Departments/Household' },
      { name: 'Personal Care', url: 'https://www.shoprite.co.za/c-2603/All-Departments/Health-and-Beauty' },
      { name: 'Baby Care', url: 'https://www.shoprite.co.za/c-2639/All-Departments/Baby' },
      { name: 'Pantry Staples', url: 'https://www.shoprite.co.za/merchandised-page/on-promotion-6a672b1ab70c21dab0b902f1' }
    ]
  },
  checkers: {
    storeId: 'checkers',
    outFile: path.join(process.cwd(), 'scripts', 'checkers_catalog.json'),
    mode: 'sixty60',
    baseUrl: 'https://www.checkers.co.za',
    seedUrls: [
      { name: 'Pantry Staples', url: 'https://www.checkers.co.za/c-2256/All-Departments' },
      { name: 'Pantry Staples', url: 'https://www.checkers.co.za/c-2413/All-Departments/Food' },
      { name: 'Milk, Dairy & Eggs', url: 'https://www.checkers.co.za/c-2459/All-Departments/Food/Milk-Dairy-and-Eggs' },
      { name: 'Meat & Poultry', url: 'https://www.checkers.co.za/c-2481/All-Departments/Food/Meat-and-Poultry' },
      { name: 'Bakery & Bread', url: 'https://www.checkers.co.za/c-2445/All-Departments/Food/Bakery' },
      { name: 'Beverages', url: 'https://www.checkers.co.za/c-2512/All-Departments/Drinks' },
      { name: 'Household & Cleaning', url: 'https://www.checkers.co.za/c-2561/All-Departments/Household' },
      { name: 'Personal Care', url: 'https://www.checkers.co.za/c-2603/All-Departments/Health-and-Beauty' },
      { name: 'Baby Care', url: 'https://www.checkers.co.za/c-2639/All-Departments/Baby' },
      { name: 'Pantry Staples', url: 'https://www.checkers.co.za/merchandised-page/on-promotion-6a672b1ab70c21dab0b902f1' }
    ]
  },
  foodlovers: {
    storeId: 'foodlovers',
    outFile: path.join(process.cwd(), 'scripts', 'foodlovers_catalog.json'),
    mode: 'flm_specials',
    urls: [
      'https://foodloversmarket.co.za/all-specials/',
      'https://foodloversmarket.co.za/specials-kwazulu-natal/',
      'https://foodloversmarket.co.za/specials-gauteng/',
      'https://foodloversmarket.co.za/specials-western-cape/',
      'https://foodloversmarket.co.za/specials-eastern-cape/'
    ]
  },
  boxer: {
    storeId: 'boxer',
    outFile: path.join(process.cwd(), 'scripts', 'boxer_catalog.json'),
    mode: 'spar_specials',
    urls: [
      'https://www.boxer.co.za/promotions',
      'https://www.boxer.co.za/promotions/kwazulu-natal',
      'https://www.boxer.co.za/promotions/gauteng',
      'https://www.boxer.co.za/promotions/eastern-cape'
    ]
  },
  spar: {
    storeId: 'spar',
    outFile: path.join(process.cwd(), 'scripts', 'spar_catalog.json'),
    mode: 'spar_specials',
    urls: [
      'https://www.spar.co.za/Specials',
      'https://www.spar.co.za/Specials/KwaZulu-Natal',
      'https://www.spar.co.za/Specials/Gauteng',
      'https://www.spar.co.za/Specials/Western-Cape'
    ]
  },
  woolworths: {
    storeId: 'woolworths',
    outFile: path.join(process.cwd(), 'scripts', 'woolworths_catalog.json'),
    mode: 'constructor',
    apiKey: 'key_tw9hKe0fkfgEf36D',
    endpoint: 'https://wpkmgeuco-zone.cnstrc.com/v1/search'
  }
};

function sanitizeText(val) {
  return String(val || '').replace(/[<>]/g, '').trim();
}

function extractEan(obj, imgUrl) {
  const candidates = [
    obj?.ean,
    obj?.barcode,
    obj?.gtin,
    obj?.primaryBarcode,
    ...(Array.isArray(obj?.barcodes) ? obj.barcodes : []),
    obj?.code
  ];
  for (const c of candidates) {
    const digits = String(c || '').replace(/\D/g, '');
    if (/^\d{8,14}$/.test(digits)) return digits;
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
    node.pricing?.price ??
    node.pricing?.sellingPrice ??
    node.sellingPrice ??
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
      (Array.isArray(node.media) ? node.media[0]?.url : '') ||
      '';
    const ean = extractEan(node, imgUrl);
    const key = ean || name.toLowerCase();

    const promoRaw =
      node.potentialPromotions?.[0]?.description ||
      node.promotionText ||
      node.badgeText ||
      node.dealText ||
      '';

    catalogMap.set(key, {
      sku: String(node.code || node.id || node._id || node.sku || key),
      name,
      category: defaultCategory,
      price: Number(price.toFixed(2)),
      ean,
      onSpecial: Boolean(promoRaw || node.onPromotion || node.isSpecial || node.isOnPromo),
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

async function scrollAndLoadMore(page) {
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => window.scrollBy(0, document.body.scrollHeight));
    await page.waitForTimeout(1000);
    const clicked = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button, a'));
      const more = btns.find((b) => /load more|show more|view more|next/i.test((b.textContent || '').trim()));
      if (more && !more.disabled) {
        more.click();
        return true;
      }
      return false;
    });
    if (clicked) await page.waitForTimeout(1600);
    else break;
  }
}

async function searchViaUiBox(page, term) {
  const input = page.locator('input[type="search"], input[placeholder*="Search" i], input[aria-label*="Search" i]').first();
  if ((await input.count()) === 0) return false;
  await input.click({ timeout: 5000 });
  await input.fill('');
  await input.type(term, { delay: 45 });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2400);
  await scrollAndLoadMore(page);
  return true;
}

async function runCrawler() {
  const targets = STORE_ARG === 'all' ? Object.keys(STORE_CONFIGS) : [STORE_ARG];
  const executablePath = resolveBrowserExecutable();

  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: process.env.CI === 'true' || process.env.HEADLESS === '1',
    args: ['--disable-blink-features=AutomationControlled']
  });

  const context = await browser.newContext({
    locale: 'en-ZA',
    timezoneId: 'Africa/Johannesburg',
    geolocation: { latitude: -29.8505, longitude: 30.9355 },
    permissions: ['geolocation'],
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    viewport: { width: 1366, height: 900 }
  });

  const page = await context.newPage();

  for (const storeKey of targets) {
    const cfg = STORE_CONFIGS[storeKey];
    if (!cfg) continue;

    const catalogMap = new Map();
    if (fs.existsSync(cfg.outFile)) {
      try {
        const existing = JSON.parse(fs.readFileSync(cfg.outFile, 'utf8'));
        for (const item of existing) catalogMap.set(item.ean || item.name.toLowerCase(), item);
        console.log(`Loaded ${catalogMap.size} existing ${cfg.storeId} items from checkpoint.`);
      } catch {}
    }

    let activeCategory = 'Pantry Staples';
    const onResponse = async (res) => {
      const ct = res.headers()['content-type'] || '';
      if (!ct.includes('application/json')) return;
      try {
        const json = await res.json();
        harvestFromJsonNode(json, activeCategory, catalogMap);
      } catch {}
    };
    page.on('response', onResponse);

    try {
    if (cfg.mode === 'flm_specials') {
      for (const targetUrl of (cfg.urls || [cfg.url])) {
      console.log(`\n=== [FOOD LOVERS] Scraping live specials from ${targetUrl} ===`);
      try {
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(4000);
      for (let i = 0; i < 8; i++) {
        await page.evaluate(() => window.scrollBy(0, 900));
        await page.waitForTimeout(500);
      }
      const rawCards = await page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll('article, .jet-listing-grid__item, [class*="special"], [class*="product"], div')) {
          const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
          if (/Valid from/i.test(txt) && /R\d+/.test(txt) && txt.length > 25 && txt.length < 240) {
            const img = el.querySelector('img')?.src || '';
            out.push({ txt, img });
          }
        }
        const seen = new Set();
        return out.filter((x) => {
          if (seen.has(x.txt)) return false;
          seen.add(x.txt);
          return true;
        });
      });

      for (const card of rawCards) {
        const beforeValid = card.txt.split(/Valid from/i)[0].trim();
        let price = 0;
        let detail = '';
        let titleRaw = '';

        const multiMatch = beforeValid.match(/^(.*?)\s+Any\s+(\d+)\s+for\s*R\s*(\d+(?:\.\d{2})?)$/i);
        const eachMatch = beforeValid.match(/^(.*?)\s+R\s*(\d+(?:\.\d{1,2})?)\s*each$/i);

        if (multiMatch) {
          titleRaw = multiMatch[1];
          const qty = Number(multiMatch[2]);
          const bundleTotal = Number(multiMatch[3]);
          price = Number((bundleTotal / qty).toFixed(2));
          detail = `Any ${qty} for R${bundleTotal.toFixed(0)}`;
        } else if (eachMatch) {
          titleRaw = eachMatch[1];
          const rawDigits = eachMatch[2];
          price = rawDigits.includes('.')
            ? Number(rawDigits)
            : Number((Number(rawDigits) / 100).toFixed(2));
          detail = 'Weekly Special';
        } else {
          continue;
        }

        const cleanTitle = sanitizeText(titleRaw);
        if (!cleanTitle || price <= 1) continue;
        const key = cleanTitle.toLowerCase();
        catalogMap.set(key, {
          sku: `flm-${key.replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`,
          name: cleanTitle,
          category: 'Pantry Staples',
          price,
          ean: '',
          onSpecial: true,
          specialDetail: detail,
          imageUrl: card.img || ''
        });
      }
      } catch (e) { console.log('  [!] FLM page skipped:', e.message); }
      }
      fs.writeFileSync(cfg.outFile, JSON.stringify(Array.from(catalogMap.values()), null, 2));
      console.log(`✓ Saved ${catalogMap.size} verified Food Lover's special SKUs to ${cfg.outFile}`);
      continue;
    }

    if (cfg.mode === 'spar_specials') {
      for (const targetUrl of (cfg.urls || [cfg.url])) {
      console.log(`\n=== [${cfg.storeId.toUpperCase()}] Scraping live specials from ${targetUrl} ===`);
      try {
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(4000);
      // Scroll down to trigger lazy-loaded promo cards
      for (let i = 0; i < 6; i++) {
        await page.evaluate(() => window.scrollBy(0, 900));
        await page.waitForTimeout(600);
      }
      const rawCards = await page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll('article, li, div')) {
          const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
          if (/R\s*\d+\.\d{2}/.test(txt) && txt.length > 15 && txt.length < 180 && el.children.length >= 2 && el.children.length <= 6) {
            const parts = Array.from(el.children)
              .map((c) => (c.textContent || '').replace(/\s+/g, ' ').trim())
              .filter(Boolean);
            const hasRewards = Boolean(el.querySelector('img[src*="rewards"]'));
            if (parts.length >= 2) out.push({ parts, hasRewards });
          }
        }
        return out;
      });

      for (const card of rawCards) {
        const joined = card.parts.join(' | ');
        if (/school shoes|ts and cs|valid from/i.test(joined)) continue;
        const pricePart = card.parts.find((x) => /R\s*\d+\.\d{2}/.test(x) && !/^save\s*R/i.test(x));
        const savePart = card.parts.find((x) => /^save\s*R/i.test(x)) || '';
        const titlePart = card.parts.find((x) => x !== pricePart && x !== savePart && x.length > 3);
        if (!pricePart || !titlePart) continue;

        const priceMatch = pricePart.match(/R\s*(\d+(?:\.\d{2})?)/);
        if (!priceMatch) continue;
        let price = Number(priceMatch[1]);
        const multiBuy = pricePart.match(/buy\s*(?:any\s*)?(\d+)\s*for/i);
        const rewardsLabel = cfg.storeId === 'spar' ? 'SPAR Rewards' : 'Boxer Rewards';
        let detail = '';
        if (multiBuy && Number(multiBuy[1]) > 1) {
          const qty = Number(multiBuy[1]);
          detail = `${card.hasRewards ? `${rewardsLabel}: ` : ''}Buy Any ${qty} for R${price.toFixed(2)}`;
          price = Number((price / qty).toFixed(2));
        } else if (savePart || card.hasRewards) {
          detail = `${card.hasRewards ? `${rewardsLabel} ` : ''}${savePart}`.trim();
        }

        // Separate glued pack sizes like "Milk2 L" -> "Milk 2L", "Cheese850 g" -> "Cheese 850g"
        const cleanTitle = sanitizeText(
          titlePart
            .replace(/([a-zA-Z)])(\d+(?:\.\d+)?\s*(?:kg|g|ml|l|pk|s)\b)/gi, '$1 $2')
            .replace(/(\d+(?:\.\d+)?)\s+(kg|g|ml|l)\b/gi, '$1$2')
        );
        if (!cleanTitle || price <= 1) continue;
        const key = cleanTitle.toLowerCase();
        catalogMap.set(key, {
          sku: `${cfg.storeId}-${key.replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`,
          name: cleanTitle,
          category: 'Pantry Staples',
          price,
          ean: '',
          onSpecial: true,
          specialDetail: detail,
          imageUrl: ''
        });
      }
      } catch (e) { console.log(`  [!] ${cfg.storeId} page skipped:`, e.message); }
      }
      fs.writeFileSync(cfg.outFile, JSON.stringify(Array.from(catalogMap.values()), null, 2));
      console.log(`✓ Saved ${catalogMap.size} verified ${cfg.storeId.toUpperCase()} special SKUs to ${cfg.outFile}`);
      continue;
    }

    if (cfg.mode === 'constructor') {
      for (const feed of SIXTY60_SEARCH_FEEDS) {
        console.log(`\n=== [WOOLWORTHS] Aisle: ${feed.name} ===`);
        for (const term of feed.terms) {
          const before = catalogMap.size;
          for (let pageNum = 1; pageNum <= 15; pageNum++) {
            const url = `${cfg.endpoint}/${encodeURIComponent(term)}?key=${cfg.apiKey}&num_results_per_page=100&page=${pageNum}`;
            try {
              const res = await fetch(url);
              const json = await res.json();
              const results = json?.response?.results || [];
              if (results.length === 0) break;
              for (const r of results) {
              const d = r?.data || {};
              if (d.prodtype && d.prodtype !== 'Food') continue;
              const name = sanitizeText(r.value || d.description);
              const shelfPrice = Number(d.p30 || d.p10 || d.p60 || 0);
              const promoPrice = Number(d.p30_wp || d.p10_wp || d.p60_wp || 0);
              const finalPrice = promoPrice > 0 && promoPrice < shelfPrice ? promoPrice : shelfPrice;
              if (!name || finalPrice <= 1) continue;
              const key = name.toLowerCase();
              catalogMap.set(key, {
                sku: String(d.id || key),
                name: /^woolworths\b/i.test(name) ? name : `Woolworths ${name}`,
                category: feed.name,
                price: Number(finalPrice.toFixed(2)),
                ean: '',
                onSpecial: promoPrice > 0 && promoPrice < shelfPrice,
                specialDetail: promoPrice > 0 && promoPrice < shelfPrice ? `WRewards: Was R${shelfPrice.toFixed(2)}` : '',
                imageUrl: String(d.image_url || '')
              });
              }
              if (results.length < 100) break;
            } catch (err) {
              console.log(`  [!] Error on '${term}' p${pageNum}: ${err.message}`);
              break;
            }
          }
          console.log(`  Query '${term}': +${catalogMap.size - before} items (Total woolworths: ${catalogMap.size})`);
        }
        fs.writeFileSync(cfg.outFile, JSON.stringify(Array.from(catalogMap.values()), null, 2));
      }
      console.log(`\n✓ Saved ${catalogMap.size} verified woolworths SKUs to ${cfg.outFile}`);
      continue;
    }

    if (cfg.mode === 'sixty60') {
      await page.goto(cfg.baseUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(3500);

      for (const seed of cfg.seedUrls) {
        activeCategory = seed.name;
        for (let p = 0; p < 25; p++) {
          const before = catalogMap.size;
          const pagedUrl = p === 0 ? seed.url : `${seed.url}?q=%3Arelevance&page=${p}`;
          try {
            await page.goto(pagedUrl, { waitUntil: 'domcontentloaded', timeout: 35000 });
            await page.waitForTimeout(2200);
            await scrollAndLoadMore(page);
            const added = catalogMap.size - before;
            console.log(`[${cfg.storeId.toUpperCase()}] ${seed.url.split('/').pop()} p${p + 1}: +${added} items (Total: ${catalogMap.size})`);
            if (p > 0 && added === 0) break;
          } catch {
            break;
          }
        }
        fs.writeFileSync(cfg.outFile, JSON.stringify(Array.from(catalogMap.values()), null, 2));
      }

      for (const feed of SIXTY60_SEARCH_FEEDS) {
        activeCategory = feed.name;
        console.log(`\n=== [${cfg.storeId.toUpperCase()}] Aisle: ${feed.name} ===`);
        for (const term of feed.terms) {
          const before = catalogMap.size;
          try {
            const usedBox = await searchViaUiBox(page, term);
            if (!usedBox) {
              await page.goto(`${cfg.baseUrl}/search?q=${encodeURIComponent(term)}`, { waitUntil: 'domcontentloaded', timeout: 35000 });
              await page.waitForTimeout(2000);
            }
          } catch {
            console.log(`  [!] Timeout on '${term}', continuing...`);
          }
          console.log(`  Search '${term}': +${catalogMap.size - before} items (Total ${cfg.storeId}: ${catalogMap.size})`);
          fs.writeFileSync(cfg.outFile, JSON.stringify(Array.from(catalogMap.values()), null, 2));
        }
      }
    } else {
      for (const dept of cfg.departments) {
        activeCategory = dept.name;
        console.log(`\n=== [${cfg.storeId.toUpperCase()}] Crawling ${dept.name} ===`);
        for (let pageNum = 0; pageNum < 15; pageNum++) {
          const before = catalogMap.size;
          const pagedUrl = pageNum === 0 ? dept.url : `${dept.url}?No=${pageNum * 24}`;
          try {
            await page.goto(pagedUrl, { waitUntil: 'domcontentloaded', timeout: 35000 });
            await page.waitForTimeout(2200);
            await scrollAndLoadMore(page);
          } catch {
            break;
          }
          const added = catalogMap.size - before;
          console.log(`  Page ${pageNum + 1}: +${added} items (Total ${cfg.storeId}: ${catalogMap.size})`);
          if (pageNum > 0 && added === 0) break;
        }
        fs.writeFileSync(cfg.outFile, JSON.stringify(Array.from(catalogMap.values()), null, 2));
      }
    }

      console.log(`\n✓ Saved ${catalogMap.size} verified ${cfg.storeId} SKUs to ${cfg.outFile}`);
    } finally {
      page.off('response', onResponse);
    }
  }

  await browser.close();
}

runCrawler().catch((err) => {
  console.error('Crawler error:', err);
  process.exit(1);
});
