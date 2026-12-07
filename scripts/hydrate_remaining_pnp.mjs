import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SYNCED_PATH = path.join(process.cwd(), 'synced_products.json');
const INITIAL_PATH = path.join(process.cwd(), 'src', 'data', 'initialProducts.json');
const CACHE_PATH = path.join(process.cwd(), 'scripts', 'pnp_live_index.json');

const STOP_WORDS = new Set([
  'fresh', 'original', 'pure', 'super', 'premium', 'extra', 'grade', 'style',
  'flavoured', 'flavored', 'taste', 'recipe', 'traditional', 'classic', 'the',
  'and', 'with', 'in', 'of', 'for', 'pack', 'tray', 'brick', 'tub', 'canister',
  'bottle', 'can', 'tin', 'bag', 'box', 'loaf', 'slices', 'regular', 'smooth',
  'long', 'life', 'medium', 'fat', 'spread', 'margarine', 'parboiled', 'grain',
  'rich', 'no.1', 'no1', 'high', 'protein', 'shredded', 'brine', 'powder', 'sachet'
]);

const BRAND_ALIASES = {
  'coca-cola': ['coca', 'cola', 'coke'],
  'kelloggs': ['kellogg', 'kelloggs'],
  'pnps': ['pnp', 'pick'],
  'fresh': ['pnp', 'bakery'],
  'bakery': ['pnp', 'bakery'],
  'butchery': ['pnp', 'beef', 'chicken', 'pork', 'lamb'],
  'produce': ['pnp']
};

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
  const clean = (text || '').toLowerCase();
  const multi = clean.match(/\b(\d+\s*x\s*\d+(?:\.\d+)?\s*(?:kg|g|ml|l))\b/);
  if (multi) return multi[1].replace(/\s+/g, '');
  const single = clean.match(/\b(\d+(?:\.\d+)?\s*(?:kg|g|ml|l|pk|s))\b/);
  return single ? single[1].replace(/\s+/g, '') : '';
}

function scoreMatch(targetName, candidateName) {
  const tTokens = normalizeTokens(targetName);
  const cTokens = normalizeTokens(candidateName);
  if (!tTokens.length || !cTokens.length) return 0;

  const brand = tTokens[0];
  const aliases = BRAND_ALIASES[brand] || [brand];
  const hasBrand = aliases.some((a) => cTokens.includes(a));
  if (!hasBrand) return 0;

  const cSet = new Set(cTokens);
  let overlap = 0;
  for (const tok of tTokens) {
    if (cSet.has(tok) || (tok === brand && hasBrand)) overlap++;
  }

  const ratio = overlap / tTokens.length;
  if (overlap < 2 || ratio < 0.4) return 0;

  const tSize = extractSizeToken(targetName);
  const cSize = extractSizeToken(candidateName);
  let sizeAdjust = 0;
  if (tSize && cSize) {
    sizeAdjust = tSize === cSize ? 0.35 : -0.10;
  }

  return ratio + sizeAdjust;
}

async function main() {
  const existingIndex = fs.existsSync(CACHE_PATH)
    ? JSON.parse(fs.readFileSync(CACHE_PATH, 'utf-8'))
    : [];
  const harvested = new Map(existingIndex.map((item) => [item.name, item]));
  const products = JSON.parse(fs.readFileSync(SYNCED_PATH, 'utf-8'));

  const missingQueries = new Set();
  for (const p of products) {
    let best = 0;
    for (const cand of harvested.values()) {
      const s = scoreMatch(p.name, cand.name);
      if (s > best) best = s;
    }
    if (best < 0.55) {
      const toks = normalizeTokens(p.name);
      const qBrand = ['bakery', 'butchery', 'produce'].includes(toks[0]) ? 'pnp' : toks[0];
      if (toks.length >= 2) missingQueries.add(`${qBrand} ${toks[1]}`);
    }
  }

  const queries = Array.from(missingQueries);
  console.log(`Searching PnP for remaining ${queries.length} brand-item pairs...`);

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

  page.on('response', async (response) => {
    const url = response.url();
    if (url.includes('/products/search') && response.status() === 200) {
      try {
        const json = await response.json();
        for (const item of json.products || []) {
          const imgs = item.images || [];
          const bestImg =
            imgs.find((i) => i.format === 'product' || i.format === 'zoom')?.url ||
            imgs[0]?.url;
          if (item.name && bestImg) {
            const fullUrl = bestImg.startsWith('http') ? bestImg : `https://www.pnp.co.za${bestImg}`;
            harvested.set(item.name, { name: item.name, imageUrl: fullUrl });
          }
        }
      } catch (_) {}
    }
  });

  for (let i = 0; i < queries.length; i++) {
    const q = queries[i];
    try {
      await page.goto(`https://www.pnp.co.za/search/${encodeURIComponent(q)}`, {
        waitUntil: 'domcontentloaded',
        timeout: 20000
      });
      await page.waitForTimeout(2200);
    } catch (_) {}

    if ((i + 1) % 15 === 0 || i === queries.length - 1) {
      console.log(`  Progress: ${i + 1}/${queries.length} -> total PnP index: ${harvested.size}`);
    }
  }

  await browser.close();

  const fullIndex = Array.from(harvested.values());
  fs.writeFileSync(CACHE_PATH, JSON.stringify(fullIndex, null, 2));

  let matched = 0;
  for (const p of products) {
    let bestScore = 0;
    let bestCandidate = null;

    for (const cand of fullIndex) {
      const s = scoreMatch(p.name, cand.name);
      if (s > bestScore) {
        bestScore = s;
        bestCandidate = cand;
      }
    }

    if (bestCandidate && bestScore >= 0.55) {
      p.imageUrl = bestCandidate.imageUrl;
      p.verifiedPackshot = true;
      matched++;
    } else {
      delete p.verifiedPackshot;
    }
  }

  fs.writeFileSync(SYNCED_PATH, JSON.stringify(products, null, 2));
  fs.writeFileSync(INITIAL_PATH, JSON.stringify(products, null, 2));
  console.log(`\n✓ Final strictly matched total: ${matched} / ${products.length} products!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
