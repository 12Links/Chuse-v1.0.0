import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const INPUT_FILE = process.argv[2];
if (!INPUT_FILE || !fs.existsSync(INPUT_FILE)) {
  console.error('Usage: node scripts/import_store_feed.mjs <path-to-csv-or-json>');
  process.exit(1);
}

const VALID_STORES = new Set(['pnp', 'checkers', 'woolworths', 'shoprite', 'spar', 'foodlovers', 'boxer']);

function sanitizeHttpsUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!/^https:\/\//i.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function loadRecords(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  if (filePath.toLowerCase().endsWith('.json')) {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : (parsed.products || parsed.items || []);
  }
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().trim());
  return lines.slice(1).map((line) => {
    const cols = parseCsvLine(line);
    const row = {};
    headers.forEach((h, idx) => { row[h] = cols[idx] ?? ''; });
    return row;
  });
}

const records = loadRecords(INPUT_FILE);
const byStore = new Map();

for (const r of records) {
  const storeId = String(r.storeid || r.store_id || r.store || '').toLowerCase().trim();
  if (!VALID_STORES.has(storeId)) continue;
  const name = String(r.name || r.title || r.product_name || '').replace(/[<>]/g, '').trim();
  const price = Number(String(r.price || r.sale_price || '').replace(/[^0-9.]/g, ''));
  if (!name || !(price > 0) || price > 50000) continue;

  const entry = {
    sku: String(r.sku || r.id || r.barcode || `${storeId}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`),
    name,
    category: String(r.category || 'Food Cupboard').replace(/[<>]/g, '').trim(),
    price: Number(price.toFixed(2)),
    ean: /^\d{8,14}$/.test(String(r.ean || r.barcode || '').trim()) ? String(r.ean || r.barcode).trim() : '',
    onSpecial: /^(true|1|yes|special|promo)$/i.test(String(r.onspecial || r.on_special || r.special || '')),
    specialDetail: String(r.specialdetail || r.special_detail || r.promo || '').replace(/[<>]/g, '').trim(),
    imageUrl: sanitizeHttpsUrl(r.imageurl || r.image_url || r.image || '')
  };

  if (!byStore.has(storeId)) byStore.set(storeId, []);
  byStore.get(storeId).push(entry);
}

for (const [storeId, items] of byStore.entries()) {
  const outPath = path.join(process.cwd(), 'scripts', `${storeId}_catalog.json`);
  let existing = [];
  if (fs.existsSync(outPath)) {
    try { existing = JSON.parse(fs.readFileSync(outPath, 'utf8')); } catch {}
  }
  const mergedMap = new Map(existing.map((x) => [x.ean || x.name.toLowerCase(), x]));
  for (const it of items) mergedMap.set(it.ean || it.name.toLowerCase(), it);
  fs.writeFileSync(outPath, JSON.stringify(Array.from(mergedMap.values()), null, 2));
  console.log(`Queued ${items.length} ${storeId.toUpperCase()} items -> ${outPath}`);
}

execFileSync(process.execPath, [path.join(process.cwd(), 'scripts', 'merge_store_catalogs.mjs')], {
  stdio: 'inherit'
});
