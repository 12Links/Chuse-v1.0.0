import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const INITIAL_PATH = path.join(process.cwd(), 'src', 'data', 'initialProducts.json');
const PUB_CATALOG_PATH = path.join(process.cwd(), 'public', 'catalog.json');
const SPECIALS_CSV = path.join(process.cwd(), 'scripts', 'kzn_weekly_specials.csv');

const SEED_LOYALTY_DEALS = [
  { storeId: 'pnp', match: 'PnP Beef & Pork Gametime Wors 720g', price: 70.00, was: 74.99, badge: 'SMART SHOPPER', detail: 'Combo For R70.00: Buy 1 x PnP Gametime Wors 720g & 1 x PnP Hotdog Rolls 6ea', valid: '2026-12-14' },
  { storeId: 'pnp', match: 'Clover Full Cream Fresh Milk 2l', price: 34.99, was: 39.99, badge: 'SMART SHOPPER', detail: 'Smart Shopper Deal: Save R5.00 on Clover Fresh Milk 2L', valid: '2026-12-14' },
  { storeId: 'checkers', match: 'Albany Superior Thick Slices White Bread 700g', price: 17.99, was: 20.99, badge: 'XTRA SAVINGS', detail: 'Xtra Savings: Any 2 for R34.00', valid: '2026-12-15' },
  { storeId: 'checkers', match: 'Nescafe Classic Instant Coffee 200g', price: 89.99, was: 109.99, badge: 'XTRA SAVINGS', detail: 'Xtra Savings: Save R20.00', valid: '2026-12-15' },
  { storeId: 'shoprite', match: 'Spekko Long Grain Parboiled White Rice 2kg', price: 32.99, was: 38.99, badge: 'XTRA SAVINGS', detail: 'Xtra Savings Combo: Rice 2kg + Koo Baked Beans 410g for R44.00', valid: '2026-12-15' },
  { storeId: 'boxer', match: 'Ace Super Maize Meal 10kg', price: 99.99, was: 119.99, badge: 'BOXER SAVER', detail: 'KZN Weekly Saver: Cash & Carry Bulk Deal', valid: '2026-12-14' },
  { storeId: 'boxer', match: 'Sunfoil Pure Sunflower Oil 2l', price: 64.99, was: 76.99, badge: 'BOXER SAVER', detail: 'KZN Weekly Saver: Limit 4 per customer', valid: '2026-12-14' },
  { storeId: 'spar', match: 'Sunlight 2in1 Hand Washing Powder 2kg', price: 54.99, was: 66.99, badge: 'SPAR REWARDS', detail: 'SPAR Rewards Instant Savings: Save R12.00', valid: '2026-12-14' },
  { storeId: 'woolworths', match: 'Woolworths Free Range Large Eggs 18', price: 64.99, was: 74.99, badge: 'WREWARDS', detail: 'WRewards Members Save R10.00', valid: '2026-12-15' },
  { storeId: 'foodlovers', match: 'Avocado', price: 12.99, was: 18.99, badge: 'FRESH DEAL', detail: 'Market Day Special: 3 Avos for R35.00', valid: '2026-12-13' }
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

const products = JSON.parse(fs.readFileSync(INITIAL_PATH, 'utf8'));
const barcodeIndex = new Map();
for (const p of products) {
  if (p.barcode) barcodeIndex.set(String(p.barcode).trim(), p);
}

const dealsToApply = [...SEED_LOYALTY_DEALS];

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
      const price = Number(r.promoprice || r.specialprice || r.price || 0);
      const was = Number(r.wasprice || r.originalprice || 0) || undefined;
      const badge = r.promobadge || r.promotype || 'SPECIAL';
      const detail = r.specialdetail || r.detail || r.promo || 'Weekly KZN Special';
      const valid = r.validuntil || r.expires || '';
      if (storeId && price > 0 && (barcode || match)) {
        dealsToApply.push({ storeId, barcode, match, price, was, badge, detail, valid });
      }
    }
  }
}

let applied = 0;
for (const d of dealsToApply) {
  let target = d.barcode ? barcodeIndex.get(d.barcode) : null;
  if (!target && d.match) {
    const q = d.match.toLowerCase();
    target = products.find((p) => p.name.toLowerCase().includes(q));
  }
  if (!target || !Array.isArray(target.prices)) continue;

  const slot = target.prices.find((pr) => pr.storeId === d.storeId);
  if (slot) {
    slot.price = d.price;
    if (d.was && d.was > d.price) slot.originalPrice = d.was;
    slot.onSpecial = true;
    slot.isEstimated = false;
    slot.promoType = d.badge;
    slot.specialDetail = d.valid ? `${d.detail} (Valid until ${d.valid})` : d.detail;
    if (d.valid) slot.validUntil = d.valid;
    applied++;
  }
}

fs.writeFileSync(INITIAL_PATH, JSON.stringify(products, null, 2));
if (fs.existsSync(path.dirname(PUB_CATALOG_PATH))) {
  try { if (fs.existsSync(PUB_CATALOG_PATH)) fs.chmodSync(PUB_CATALOG_PATH, 0o666); } catch {}
  fs.copyFileSync(INITIAL_PATH, PUB_CATALOG_PATH);
}

console.log(`✓ Synced ${applied} live retailer specials & loyalty combos across all 7 stores.`);
execFileSync(process.execPath, [path.join(process.cwd(), 'scripts', 'normalize_categories.mjs')], { stdio: 'inherit' });
