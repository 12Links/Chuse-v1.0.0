import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

function sanitize(s) {
  return String(s || '').replace(/[<>]/g, '').trim();
}

function findProductsInJson(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) findProductsInJson(item, out);
    return out;
  }
  const name = sanitize(node.name || node.displayName || node.title || node.productName);
  const price = Number(
    node.price?.value ??
    node.prices?.currentPrice ??
    node.salePrice ??
    node.listPrice ??
    (typeof node.price === 'number' ? node.price : 0)
  );
  if (name.length > 3 && price > 1 && price < 20000) {
    out.push({
      sku: String(node.code || node.id || node.sku || name.toLowerCase()),
      name,
      category: 'Food Cupboard',
      price: Number(price.toFixed(2)),
      ean: /^\d{8,14}$/.test(String(node.ean || node.barcode || '')) ? String(node.ean || node.barcode) : '',
      onSpecial: Boolean(node.onPromotion || node.isSpecial),
      specialDetail: '',
      imageUrl: String(node.images?.[0]?.url || node.imageUrl || node.thumbnailUrl || '')
    });
  }
  for (const v of Object.values(node)) {
    if (v && typeof v === 'object') findProductsInJson(v, out);
  }
  return out;
}

(async () => {
  const browser = await chromium.launch({ executablePath: EDGE_PATH, headless: false });
  const context = await browser.newContext({
    geolocation: { latitude: -29.8505, longitude: 30.9355 }, // The Pavilion, Westville, Durban
    permissions: ['geolocation'],
    viewport: { width: 1366, height: 900 }
  });
  const page = await context.newPage();

  const checkersItems = [];
  const wooliesItems = [];
  let activeStore = 'checkers';

  page.on('response', async (res) => {
    const ct = res.headers()['content-type'] || '';
    if (!ct.includes('application/json')) return;
    try {
      const json = await res.json();
      const found = findProductsInJson(json);
      if (found.length > 0) {
        if (activeStore === 'checkers') checkersItems.push(...found);
        else wooliesItems.push(...found);
      }
    } catch {}
  });

  // 1. Sample Checkers Groceries (homepage handshake first)
  await page.goto('https://www.checkers.co.za/', { waitUntil: 'commit', timeout: 45000 });
  await page.waitForTimeout(3500);
  await page.goto('https://www.checkers.co.za/merchandised-page/groceries-68b04480dd8842bbbdbf24ce', {
    waitUntil: 'commit',
    timeout: 45000
  });
  await page.waitForTimeout(5000);

  // 2. Sample Woolworths Food
  activeStore = 'woolworths';
  await page.goto('https://www.woolworths.co.za/cat/Food/_/N-1z13sk5', {
    waitUntil: 'commit',
    timeout: 45000
  });
  await page.waitForTimeout(5000);

  await browser.close();

  const dedupe = (arr) => Array.from(new Map(arr.map((x) => [x.ean || x.name.toLowerCase(), x])).values());
  const cUnique = dedupe(checkersItems);
  const wUnique = dedupe(wooliesItems);

  fs.writeFileSync(path.join(process.cwd(), 'scripts', 'checkers_catalog.json'), JSON.stringify(cUnique, null, 2));
  fs.writeFileSync(path.join(process.cwd(), 'scripts', 'woolworths_catalog.json'), JSON.stringify(wUnique, null, 2));

  console.log(`Sampled Checkers items: ${cUnique.length} | Woolworths items: ${wUnique.length}`);
})();
