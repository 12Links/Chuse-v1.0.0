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

const TARGETS = [
  {
    storeId: 'spar',
    storeName: 'SPAR',
    landingUrl: 'https://my-catalogue.co.za/spar-specials',
    slugPrefix: '/spar-specials/',
    retailerRegex: /^(super\s*spar|kwik\s*spar|spar)$/i,
    outFile: path.join(process.cwd(), 'scripts', 'spar_catalog.json')
  },
  {
    storeId: 'foodlovers',
    storeName: "Food Lover's Market",
    landingUrl: 'https://my-catalogue.co.za/food-lovers-market-specials',
    slugPrefix: '/food-lovers-market-specials/',
    retailerRegex: /^food\s*lover'?s\s*market$/i,
    outFile: path.join(process.cwd(), 'scripts', 'foodlovers_catalog.json')
  }
];

function parsePromoUnitPrice(title, rawPrice) {
  const cleanTitle = String(title || '').replace(/\s+/g, ' ').trim();
  const basePrice = Number(rawPrice) || 0;
  if (basePrice <= 0) return null;

  const equatesMatch = cleanTitle.match(/equates\s+to\s+r?\s*(\d+(?:[.,]\d{1,2})?)/i);
  if (equatesMatch) {
    const unitPrice = parseFloat(equatesMatch[1].replace(',', '.'));
    if (unitPrice > 0) {
      return { price: unitPrice, bundlePrice: basePrice, note: `Bulk equated unit (Pack R${basePrice.toFixed(2)})` };
    }
  }

  const comboMatch = cleanTitle.match(/\b(\d+)\s*(?:for|x)\s*r?\s*(\d+(?:[.,]\d{1,2})?)\b/i);
  if (comboMatch) {
    const qty = parseInt(comboMatch[1], 10);
    const total = parseFloat(comboMatch[2].replace(',', '.'));
    if (qty >= 2 && qty <= 48 && Math.abs(total - basePrice) < 1) {
      return {
        price: Number((basePrice / qty).toFixed(2)),
        bundlePrice: basePrice,
        note: `${qty} for R${basePrice.toFixed(2)} (R${(basePrice / qty).toFixed(2)}/unit)`
      };
    }
  }

  return { price: basePrice, bundlePrice: null, note: null };
}

async function harvestRetailer(page, target) {
  console.log(`\n=== [${target.storeName.toUpperCase()}] Starting Brochure & Specials Harvest ===`);
  const productUrls = new Set();
  const imageBySlug = new Map();
  const harvested = new Map();

  await page.goto(target.landingUrl, { waitUntil: 'domcontentloaded', timeout: 35000 });
  await page.waitForTimeout(2500);

  const catalogueLinks = await page.evaluate((prefix) => {
    return Array.from(document.querySelectorAll(`a[href*="${prefix}"]`))
      .map(a => a.href.split('#')[0])
      .filter((v, i, arr) => v && arr.indexOf(v) === i);
  }, target.slugPrefix);

  console.log(`Found ${catalogueLinks.length} active ${target.storeName} catalogues.`);

  for (const catUrl of catalogueLinks) {
    try {
      await page.goto(catUrl, { waitUntil: 'domcontentloaded', timeout: 35000 });
      await page.waitForTimeout(2000);
      const stateItems = await page.evaluate(() => {
        const s = window.__INITIAL_STATE || {};
        const out = [];
        for (const items of Object.values(s.productsByPages || {})) {
          for (const it of items || []) {
            out.push({
              link: it.buttonLink || it.zoneLink || '',
              image: it.image ? (it.image.startsWith('http') ? it.image : `https://my-catalogue.co.za${it.image}`) : ''
            });
          }
        }
        return out;
      });
      for (const it of stateItems) {
        if (it.link && it.link.includes('/products/')) {
          productUrls.add(it.link);
          if (it.image && !imageBySlug.has(it.link)) imageBySlug.set(it.link, it.image);
        }
      }
      console.log(`  Catalogue ${catUrl.split('/').pop()}: +${stateItems.length} hotspot zones (${productUrls.size} unique categories)`);
    } catch (e) {
      console.log(`  [!] Skipped catalogue ${catUrl}:`, e.message);
    }
  }

  const slugList = Array.from(productUrls);
  console.log(`Extracting verified ${target.storeName} items across ${slugList.length} product categories...`);

  const regexSource = target.retailerRegex.source;
  const regexFlags = target.retailerRegex.flags;

  for (let i = 0; i < slugList.length; i++) {
    const pUrl = slugList[i];
    try {
      await page.goto(pUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await page.waitForTimeout(1000);

      const rows = await page.evaluate(({ rSrc, rFlags }) => {
        const rx = new RegExp(rSrc, rFlags);
        const results = [];
        const lines = (document.body.innerText || '').split('\n').map(l => l.trim()).filter(Boolean);
        for (let idx = 0; idx < lines.length; idx++) {
          if (rx.test(lines[idx])) {
            const dates = lines[idx + 1] || '';
            const priceLine = lines[idx + 2] || '';
            const titleLine = lines[idx + 3] || '';
            const m = priceLine.match(/R\s*(\d+(?:[.,]\d{1,2})?)/i);
            if (m && titleLine && !/show catalogue/i.test(titleLine)) {
              results.push({
                dates,
                price: parseFloat(m[1].replace(',', '.')),
                title: titleLine
              });
            }
          }
        }
        return results;
      }, { rSrc: regexSource, rFlags: regexFlags });

      for (const r of rows) {
        const parsed = parsePromoUnitPrice(r.title, r.price);
        if (!parsed) continue;
        const key = `${r.title.toLowerCase()}|${parsed.price}`;
        if (!harvested.has(key)) {
          harvested.set(key, {
            storeId: target.storeId,
            storeName: target.storeName,
            name: r.title,
            price: parsed.price,
            bundlePrice: parsed.bundlePrice,
            promoNote: parsed.note || `Valid ${r.dates}`,
            validDates: r.dates,
            category: decodeURIComponent(pUrl.split('/').pop() || 'Specials').replace(/-/g, ' '),
            image: imageBySlug.get(pUrl) || '',
            sourceUrl: pUrl,
            verifiedAt: new Date().toISOString()
          });
        }
      }

      if ((i + 1) % 15 === 0 || i === slugList.length - 1) {
        console.log(`  [${i + 1}/${slugList.length}] Harvested ${harvested.size} verified ${target.storeName} SKUs...`);
        fs.writeFileSync(target.outFile, JSON.stringify(Array.from(harvested.values()), null, 2));
      }
    } catch {}
  }

  const finalItems = Array.from(harvested.values());
  fs.writeFileSync(target.outFile, JSON.stringify(finalItems, null, 2));
  console.log(`✓ Saved ${finalItems.length} verified ${target.storeName} SKUs to ${target.outFile}`);
}

const browser = await chromium.launch({ ...(EDGE_PATH ? { executablePath: EDGE_PATH } : {}), headless: true });
try {
  const context = await browser.newContext({ locale: 'en-ZA' });
  const page = await context.newPage();

  for (const target of TARGETS) {
    await harvestRetailer(page, target);
  }
} finally {
  await browser.close();
}

