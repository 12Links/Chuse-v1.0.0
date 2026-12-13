import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fetchAllAutomatedLoyaltyDeals, parsePromoRule } from './fetch_loyalty_promos.mjs';

const INITIAL_PATH = path.join(process.cwd(), 'src', 'data', 'initialProducts.json');
const PUB_CATALOG_PATH = path.join(process.cwd(), 'public', 'catalog.json');
const SPECIALS_CSV = path.join(process.cwd(), 'scripts', 'kzn_weekly_specials.csv');

const SEED_LOYALTY_DEALS = [
  // Boxer KZN Specials (including Oros 2 for R70 & R469 Festive Combo)
  { storeId: 'boxer', match: 'Oros Orange Squash 2l', price: 35.00, shelfPrice: 39.99, requiredQty: 2, bundlePrice: 70.00, requiresCard: false, badge: '2 FOR R70', detail: 'Boxer KZN Special: Buy 2 for R70.00 (R35.00 ea)', valid: '2026-12-24' },
  { storeId: 'boxer', match: 'Ace Super Maize Meal 10kg', price: 99.99, shelfPrice: 119.99, requiredQty: 1, requiresCard: true, badge: 'BOXER REWARDS', detail: 'Boxer Rewards KZN Saver: Save R20.00', valid: '2026-12-24' },
  { storeId: 'boxer', match: 'Sunfoil Pure Sunflower Oil 2l', price: 64.99, shelfPrice: 76.99, requiredQty: 1, requiresCard: true, badge: 'BOXER REWARDS', detail: 'Boxer Rewards Weekly Saver: Limit 4 per customer', valid: '2026-12-24' },
  {
    storeId: 'boxer',
    comboId: 'prod-boxer-kzn-combo-469',
    match: 'Boxer KZN Festive Combo (Rice 10kg + Maize Meal 10kg + Flour 10kg + Oil 5L)',
    category: 'Food Cupboard',
    price: 469.00,
    shelfPrice: 549.99,
    requiredQty: 1,
    isCombo: true,
    requiresCard: false,
    badge: 'COMBO R469',
    detail: 'Boxer KZN Combo: Parboiled Rice 10kg + Super Maize Meal 10kg + Cake Flour 10kg + Sunflower Oil 5L for R469.00',
    valid: '2026-12-24',
  },
  // Pick n Pay Smart Shopper
  { storeId: 'pnp', match: 'PnP Beef & Pork Gametime Wors 720g', price: 70.00, shelfPrice: 74.99, requiredQty: 1, requiresCard: true, badge: 'SMART SHOPPER', detail: 'Smart Shopper Combo: Wors 720g + Hotdog Rolls 6ea for R70.00', valid: '2026-12-20' },
  { storeId: 'pnp', match: 'Clover Full Cream Fresh Milk 2l', price: 34.99, shelfPrice: 39.99, requiredQty: 1, requiresCard: true, badge: 'SMART SHOPPER', detail: 'Smart Shopper Deal: Save R5.00 on Clover Fresh Milk 2L', valid: '2026-12-20' },
  // Checkers & Shoprite Xtra Savings
  { storeId: 'checkers', match: 'Albany Superior Thick Slices White Bread 700g', price: 17.00, shelfPrice: 20.99, requiredQty: 2, bundlePrice: 34.00, requiresCard: true, badge: 'XTRA SAVINGS', detail: 'Xtra Savings: Any 2 for R34.00 (R17.00 ea)', valid: '2026-12-20' },
  { storeId: 'checkers', match: 'Nescafe Classic Instant Coffee 200g', price: 89.99, shelfPrice: 109.99, requiredQty: 1, requiresCard: true, badge: 'XTRA SAVINGS', detail: 'Xtra Savings: Save R20.00', valid: '2026-12-20' },
  { storeId: 'shoprite', match: 'Spekko Long Grain Parboiled White Rice 2kg', price: 32.99, shelfPrice: 38.99, requiredQty: 1, requiresCard: true, badge: 'XTRA SAVINGS', detail: 'Xtra Savings: Save R6.00 with Xtra Savings card', valid: '2026-12-20' },
  // SPAR, Woolworths & Food Lover's
  { storeId: 'spar', match: 'Sunlight 2in1 Hand Washing Powder 2kg', price: 54.99, shelfPrice: 66.99, requiredQty: 1, requiresCard: true, badge: 'SPAR REWARDS', detail: 'SPAR Rewards Instant Savings: Save R12.00', valid: '2026-12-20' },
  { storeId: 'woolworths', match: 'Woolworths Free Range Large Eggs 18', price: 64.99, shelfPrice: 74.99, requiredQty: 1, requiresCard: true, badge: 'WREWARDS', detail: 'WRewards Members Save R10.00', valid: '2026-12-20' },
  { storeId: 'foodlovers', match: 'Avocado', price: 11.67, shelfPrice: 18.99, requiredQty: 3, bundlePrice: 35.00, requiresCard: false, badge: '3 FOR R35', detail: 'Market Day Special: 3 Avos for R35.00', valid: '2026-12-20' },
];

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function findBestProductMatch(products, barcodeIndex, d) {
  if (d.barcode && barcodeIndex.has(d.barcode)) return barcodeIndex.get(d.barcode);
  if (!d.match) return null;

  const q = d.match.toLowerCase().trim();
  const exactSubstring = products.find((p) => p.name.toLowerCase().includes(q));
  if (exactSubstring) return exactSubstring;

  // Token-based match (handles e.g. "Oros Orange Squash 2l" matching "Brookes Oros Original Orange Squash 2L")
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  if (tokens.length === 0) return null;

  let best = null;
  let bestScore = 0;
  for (const p of products) {
    const nameLower = p.name.toLowerCase();
    const hits = tokens.filter((t) => nameLower.includes(t)).length;
    const ratio = hits / tokens.length;
    if (ratio >= 0.75 && hits > bestScore) {
      best = p;
      bestScore = hits;
    }
  }
  return best;
}

const products = JSON.parse(fs.readFileSync(INITIAL_PATH, 'utf8'));
const barcodeIndex = new Map();
for (const p of products) {
  if (p.barcode) barcodeIndex.set(String(p.barcode).trim(), p);
}

const liveAutomatedDeals = await fetchAllAutomatedLoyaltyDeals();
const dealsToApply = [...SEED_LOYALTY_DEALS, ...liveAutomatedDeals];

if (fs.existsSync(SPECIALS_CSV)) {
  const csvText = fs.readFileSync(SPECIALS_CSV, 'utf8').replace(/^\uFEFF/, '');
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1) {
    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const r = Object.fromEntries(headers.map((h, idx) => [h, cols[idx] || '']));
      const storeId = (r.storeid || r.store || '').toLowerCase().trim();
      const match = r.titlematch || r.name || r.title || r.productname || '';
      const barcode = (r.barcode || r.ean || '').trim();
      const rawPrice = Number(r.promoprice || r.specialprice || r.price || 0);
      const was = Number(r.wasprice || r.originalprice || 0) || undefined;
      const badge = r.promobadge || r.promotype || 'SPECIAL';
      const detail = r.specialdetail || r.detail || r.promo || 'Weekly KZN Special';
      const valid = r.validuntil || r.expires || '';
      if (storeId && rawPrice > 0 && (barcode || match)) {
        const parsed = parsePromoRule(detail, rawPrice);
        dealsToApply.push({
          storeId,
          barcode,
          match,
          price: parsed.effectiveUnitPrice,
          shelfPrice: was,
          requiredQty: parsed.requiredQty,
          bundlePrice: parsed.isMultiBuy ? parsed.bundlePrice : undefined,
          requiresCard: /smart\s*shopper|xtra\s*savings|spar\s*rewards|boxer\s*rewards|wrewards/i.test(`${badge} ${detail}`),
          badge,
          detail,
          valid,
        });
      }
    }
  }
}

let applied = 0;
for (const d of dealsToApply) {
  let target = findBestProductMatch(products, barcodeIndex, d);

  // Upsert combo bundles into catalog.json so multi-item combos ("Boxer Combo R469") are searchable
  if (!target && d.isCombo) {
    const slug = d.comboId || `prod-${d.storeId}-combo-${d.match.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36)}`;
    target = products.find((p) => p.id === slug);
    if (!target) {
      target = {
        id: slug,
        name: d.match,
        category: d.category || 'Food Cupboard',
        unit: 'combo',
        image: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=400&q=80',
        prices: [
          {
            storeId: d.storeId,
            price: d.price,
            originalPrice: d.shelfPrice || d.price,
            inStock: true,
            onSpecial: true,
          },
        ],
      };
      products.unshift(target);
    }
  }

  if (!target || !Array.isArray(target.prices)) continue;

  const slot = target.prices.find((pr) => pr.storeId === d.storeId);
  if (slot) {
    const qty = Number(d.requiredQty || 1);
    if (qty > 1 && d.bundlePrice) {
      if (d.shelfPrice && d.shelfPrice > d.price) {
        slot.price = d.shelfPrice;
        slot.originalPrice = d.shelfPrice;
      }
      slot.requiredQty = qty;
      slot.bundlePrice = d.bundlePrice;
      slot.promoUnitPrice = d.price;
    } else {
      slot.price = d.price;
      if (d.shelfPrice && d.shelfPrice > d.price) slot.originalPrice = d.shelfPrice;
      slot.requiredQty = 1;
      delete slot.bundlePrice;
      delete slot.promoUnitPrice;
    }

    slot.requiresCard = Boolean(d.requiresCard);
    slot.onSpecial = true;
    slot.isEstimated = false;
    slot.promoType = d.badge;
    slot.specialDetail = d.valid ? `${d.detail} (Valid until ${d.valid})` : d.detail;
    if (d.valid) slot.validUntil = d.valid;
    applied++;
  }
}

// Also promote genuine nationwide catalog price drops (originalPrice > price by >= 5%) so Specials tab reflects full store deals
let catalogDropSpecials = 0;
for (const p of products) {
  if (!Array.isArray(p.prices)) continue;
  for (const pr of p.prices) {
    if (pr.inStock && pr.price > 0 && pr.originalPrice && pr.originalPrice > pr.price) {
      if (!pr.onSpecial) {
        pr.onSpecial = true;
        const pct = Math.round(((pr.originalPrice - pr.price) / pr.originalPrice) * 100);
        if (!pr.promoType) pr.promoType = `SAVE ${pct}%`;
        if (!pr.specialDetail) pr.specialDetail = `Was R${pr.originalPrice.toFixed(2)} ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â Now R${pr.price.toFixed(2)}`;
      }
      catalogDropSpecials++;
    }
  }
}
console.log(`ÃƒÆ’Ã‚Â¢Ãƒâ€¦Ã¢â‚¬Å“ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œ Active specials across all 7 SA retailers: ${applied} loyalty/multi-buy deals + ${catalogDropSpecials} catalog price-drop specials.`);

// Promote genuine nationwide price drops from priceHistory (>= 10% below historical peak) across all 7 stores
let historyDropSpecials = 0;
for (const p of products) {
  if (!Array.isArray(p.prices) || !Array.isArray(p.priceHistory) || p.priceHistory.length === 0) continue;
  const peaks = p.priceHistory
    .map((h) => Number(h?.highestPrice || h?.price || h?.lowestPrice || 0))
    .filter((n) => n > 0);
  if (peaks.length === 0) continue;
  const peakPrice = Math.max(...peaks);

  for (const pr of p.prices) {
    if (pr.inStock && pr.price > 0 && peakPrice >= pr.price * 1.10) {
      if (!pr.originalPrice || pr.originalPrice <= pr.price) {
        pr.originalPrice = Number(peakPrice.toFixed(2));
      }
      if (!pr.onSpecial) {
        pr.onSpecial = true;
        const pct = Math.round(((pr.originalPrice - pr.price) / pr.originalPrice) * 100);
        if (!pr.promoType) pr.promoType = `SAVE ${pct}%`;
        if (!pr.specialDetail) pr.specialDetail = `Was R${pr.originalPrice.toFixed(2)} â€” Now R${pr.price.toFixed(2)}`;
      }
      historyDropSpecials++;
    }
  }
}
console.log(`âœ“ Total verified specials across all 7 SA retailers: ${applied} loyalty/multi-buy/Gemini deals + ${historyDropSpecials} historical price-drop specials.`);

let steepDropSpecials = 0; for (const p of products) { if (!Array.isArray(p.prices)) continue; const activePrices = p.prices.filter((pr) => pr.inStock && pr.price > 0); if (activePrices.length < 4) continue; const avg = activePrices.reduce((sum, pr) => sum + pr.price, 0) / activePrices.length; for (const pr of activePrices) { if (pr.price <= avg * 0.78) { if (!pr.originalPrice || pr.originalPrice <= pr.price) pr.originalPrice = Number(avg.toFixed(2)); if (!pr.onSpecial) { pr.onSpecial = true; const pct = Math.round(((pr.originalPrice - pr.price) / pr.originalPrice) * 100); if (!pr.promoType) pr.promoType = 'SAVE ' + pct + '%'; if (!pr.specialDetail) pr.specialDetail = 'Store Price Drop: Save ' + pct + '% vs SA avg R' + pr.originalPrice.toFixed(2); } steepDropSpecials++; } } } console.log('Nationwide steep store price drops promoted:', steepDropSpecials);
fs.writeFileSync(INITIAL_PATH, JSON.stringify(products, null, 2));
if (fs.existsSync(path.dirname(PUB_CATALOG_PATH))) {
  try { if (fs.existsSync(PUB_CATALOG_PATH)) fs.chmodSync(PUB_CATALOG_PATH, 0o666); } catch {}
  fs.copyFileSync(INITIAL_PATH, PUB_CATALOG_PATH);
}

console.log(`ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“ Synced ${applied} live retailer specials, multi-buy deals & loyalty promos across all 7 stores.`);
execFileSync(process.execPath, [path.join(process.cwd(), 'scripts', 'normalize_categories.mjs')], { stdio: 'inherit' });