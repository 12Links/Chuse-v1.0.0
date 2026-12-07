import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SYNCED_PATH = path.join(process.cwd(), 'synced_products.json');
const INITIAL_PATH = path.join(process.cwd(), 'src', 'data', 'initialProducts.json');
const CACHE_PATH = path.join(process.cwd(), 'scripts', 'pnp_live_index.json');

const CATEGORY_URLS = [
  'https://www.pnp.co.za/c/milk-dairy-and-eggs-423144840',
  'https://www.pnp.co.za/c/food-cupboard-423144840',
  'https://www.pnp.co.za/c/chocolates-chips-and-snacks-423144840',
  'https://www.pnp.co.za/c/fresh-fruit-and-vegetables-423144840',
  'https://www.pnp.co.za/c/meat-poultry-and-seafood-423144840',
  'https://www.pnp.co.za/c/bakery-423144840',
  'https://www.pnp.co.za/c/frozen-food-423144840',
  'https://www.pnp.co.za/c/beverages-423144840',
  'https://www.pnp.co.za/c/baby-423144840',
  'https://www.pnp.co.za/c/household-and-cleaning-423144840',
  'https://www.pnp.co.za/c/personal-care-423144840'
];

const STOP_WORDS = new Set([
  'fresh', 'original', 'pure', 'super', 'premium', 'extra', 'grade', 'style',
  'flavoured', 'flavored', 'taste', 'recipe', 'traditional', 'classic', 'the',
  'and', 'with', 'in', 'of', 'for', 'pack', 'tray', 'brick', 'tub', 'canister',
  'bottle', 'can', 'tin', 'bag', 'box', 'loaf', 'slices', 'regular', 'smooth'
]);

function normalizeTokens(text) {
  return (text || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9.]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

function extractSizeToken(text) {
  const m = (text || '').toLowerCase().match(/\b(\d+(?:\.\d+)?\s*(?:kg|g|ml|l|pk|s))\b/);
  return m ? m[1].replace(/\s+/g, '') : '';
}

function scoreMatch(targetName, candidateName) {
  const tTokens = normalizeTokens(targetName);
  const cTokens = normalizeTokens(candidateName);
  if (!tTokens.length || !cTokens.length) return 0;

  const brand = tTokens[0];
  if (!cTokens.includes(brand)) return 0;

  const cSet = new Set(cTokens);
  let overlap = 0;
  for (const tok of tTokens) {
    if (cSet.has(tok)) overlap++;
  }

  const ratio = overlap / tTokens.length;
  if (overlap < 2 || ratio < 0.5) return 0;

  const tSize = extractSizeToken(targetName);
  const cSize = extractSizeToken(candidateName);
  const sizeBonus = tSize && cSize && tSize === cSize ? 0.35 : 0;

  return ratio + sizeBonus;
}

async function harvestPnpCatalog() {
  console.log('Launching headless Microsoft Edge to capture live Pick n Pay catalog responses...');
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
  const harvested = new Map();

  // Intercept PnP's own Angular product search JSON responses automatically
  page.on('response', async (response) => {
    const url = response.url();
    if (url.includes('/products/search') && response.status() === 200) {
      try {
        const json = await response.json();
        const items = json.products || [];
        for (const item of items) {
          const imgs = item.images || [];
          const bestImg =
            imgs.find((i) => i.format === 'product' || i.format === 'zoom')?.url ||
            imgs[0]?.url;
          if (item.name && bestImg) {
            const fullUrl = bestImg.startsWith('http') ? bestImg : `https://www.pnp.co.za${bestImg}`;
            harvested.set(item.code || item.name, { name: item.name, imageUrl: fullUrl });
          }
        }
      } catch (_) {}
    }
  });

  for (const baseUrl of CATEGORY_URLS) {
    for (let pageNum = 0; pageNum < 4; pageNum++) {
      const targetUrl = pageNum === 0 ? baseUrl : `${baseUrl}?currentPage=${pageNum}`;
      try {
        await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 35000 });
        await page.waitForTimeout(1200);

        // Also harvest rendered product card DOM images as backup
        const domCards = await page.evaluate(() => {
          const results = [];
          document.querySelectorAll('a, div, article').forEach((el) => {
            const img = el.querySelector('img[src*="pnp.co.za"], img[src*="cdn-prd"]');
            if (!img) return;
            const alt = (img.getAttribute('alt') || '').trim();
            const src = img.getAttribute('src') || '';
            if (alt.length > 4 && src.startsWith('http')) {
              results.push({ name: alt, imageUrl: src });
            }
          });
          return results;
        });

        for (const card of domCards) {
          if (!harvested.has(card.name)) {
            harvested.set(card.name, card);
          }
        }
      } catch (e) {
        console.log(`  [!] Timeout on ${targetUrl}, continuing...`);
      }
      console.log(`  [${baseUrl.split('/c/')[1]}] p.${pageNum + 1} -> index size: ${harvested.size}`);
    }
  }

  await browser.close();
  const list = Array.from(harvested.values());
  fs.writeFileSync(CACHE_PATH, JSON.stringify(list, null, 2));
  return list;
}

async function main() {
  const pnpIndex = await harvestPnpCatalog();
  console.log(`\nHarvested ${pnpIndex.length} real Pick n Pay SKUs.`);

  const products = JSON.parse(fs.readFileSync(SYNCED_PATH, 'utf-8'));
  let matched = 0;

  for (const p of products) {
    let bestScore = 0;
    let bestCandidate = null;

    for (const cand of pnpIndex) {
      const s = scoreMatch(p.name, cand.name);
      if (s > bestScore) {
        bestScore = s;
        bestCandidate = cand;
      }
    }

    if (bestCandidate && bestScore >= 0.65) {
      p.imageUrl = bestCandidate.imageUrl;
      p.verifiedPackshot = true;
      matched++;
      if (matched <= 15) {
        console.log(`  ✓ ${p.name}  ==>  ${bestCandidate.name}`);
      }
    } else {
      delete p.verifiedPackshot;
    }
  }

  fs.writeFileSync(SYNCED_PATH, JSON.stringify(products, null, 2));
  fs.writeFileSync(INITIAL_PATH, JSON.stringify(products, null, 2));
  console.log(`\n✓ Strictly matched ${matched} / ${products.length} products with real SA retail packshots!`);
}

main().catch((err) => {
  console.error('Hydration failed:', err);
  process.exit(1);
});
