import fs from 'fs';
import path from 'path';

const INITIAL_PATH = path.join(process.cwd(), 'src', 'data', 'initialProducts.json');
const PUBLIC_CATALOG_PATH = path.join(process.cwd(), 'public', 'catalog.json');

const STORE_FILES = [
  { storeId: 'checkers', file: path.join(process.cwd(), 'scripts', 'checkers_catalog.json') },
  { storeId: 'woolworths', file: path.join(process.cwd(), 'scripts', 'woolworths_catalog.json') },
  { storeId: 'shoprite', file: path.join(process.cwd(), 'scripts', 'shoprite_catalog.json') },
  { storeId: 'spar', file: path.join(process.cwd(), 'scripts', 'spar_catalog.json') },
  { storeId: 'foodlovers', file: path.join(process.cwd(), 'scripts', 'foodlovers_catalog.json') },
  { storeId: 'boxer', file: path.join(process.cwd(), 'scripts', 'boxer_catalog.json') }
];

const STOP_WORDS = new Set(['the', 'and', 'with', 'for', 'pack', 'each', 'fresh', 'original', 'classic']);

function normalizeSignature(name) {
  const clean = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const sizeMatch = clean.match(/\b(\d+(?:\.\d+)?\s*(?:kg|g|ml|l|pk|s))\b/);
  const size = sizeMatch ? sizeMatch[1].replace(/\s+/g, '') : '';
  const tokens = clean
    .split(' ')
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t) && t !== size)
    .sort();
  return { size, tokens, key: `${tokens.join('|')}::${size}` };
}

function tokenSimilarity(sigA, sigB) {
  if (sigA.size && sigB.size && sigA.size !== sigB.size) return 0;
  if (!sigA.tokens.length || !sigB.tokens.length) return 0;
  const setB = new Set(sigB.tokens);
  let overlap = 0;
  for (const t of sigA.tokens) if (setB.has(t)) overlap++;
  return overlap / Math.max(sigA.tokens.length, sigB.tokens.length);
}

function mergeCatalogs() {
  const master = JSON.parse(fs.readFileSync(INITIAL_PATH, 'utf8'));
  console.log(`Loaded ${master.length} master SKUs from initialProducts.json`);

  const byEan = new Map();
  const bySigKey = new Map();
  const masterSigs = [];

  master.forEach((prod, idx) => {
    if (prod.barcode) byEan.set(String(prod.barcode).trim(), idx);
    const sig = normalizeSignature(prod.name);
    bySigKey.set(sig.key, idx);
    masterSigs.push({ idx, sig });
  });

  for (const { storeId, file } of STORE_FILES) {
    if (!fs.existsSync(file)) continue;
    const incoming = JSON.parse(fs.readFileSync(file, 'utf8'));
    let eanMatches = 0;
    let fuzzyMatches = 0;
    let exclusivesAdded = 0;

    for (const item of incoming) {
      let targetIdx = -1;

      // 1. Exact EAN-13 barcode match
      if (item.ean && byEan.has(String(item.ean).trim())) {
        targetIdx = byEan.get(String(item.ean).trim());
        eanMatches++;
      } else {
        // 2. Exact normalized signature or high-confidence brand+size overlap
        const sig = normalizeSignature(item.name);
        if (bySigKey.has(sig.key)) {
          targetIdx = bySigKey.get(sig.key);
          fuzzyMatches++;
        } else {
          let bestScore = 0;
          let bestIdx = -1;
          for (const m of masterSigs) {
            const score = tokenSimilarity(sig, m.sig);
            if (score > bestScore) {
              bestScore = score;
              bestIdx = m.idx;
            }
          }
          if (bestScore >= 0.68) {
            targetIdx = bestIdx;
            fuzzyMatches++;
          }
        }
      }

      if (targetIdx >= 0) {
        // Update existing master card's price slot in-place (NO duplicate card!)
        const prod = master[targetIdx];
        const priceIdx = prod.prices.findIndex((p) => p.storeId === storeId);
        const liveEntry = {
          storeId,
          price: Number(item.price),
          onSpecial: Boolean(item.onSpecial),
          specialDetail: item.specialDetail || '',
          inStock: true,
          isEstimated: false
        };
        if (priceIdx >= 0) prod.prices[priceIdx] = liveEntry;
        else prod.prices.push(liveEntry);

        if (!prod.barcode && item.ean) {
          prod.barcode = item.ean;
          byEan.set(item.ean, targetIdx);
        }
      } else if (item.name && item.price > 0) {
        // 3. True store-exclusive item (no duplicate overlap with PnP)
        const newIdx = master.length;
        const newProd = {
          id: `sku-${storeId}-${item.sku || newIdx}`,
          name: item.name,
          category: item.category || 'Food Cupboard',
          unit: normalizeSignature(item.name).size || 'Each',
          isPopular: false,
          barcode: item.ean || '',
          imageUrl: item.imageUrl,
          verifiedPackshot: true,
          prices: [
            {
              storeId,
              price: Number(item.price),
              onSpecial: Boolean(item.onSpecial),
              specialDetail: item.specialDetail || '',
              inStock: true,
              isEstimated: false
            }
          ]
        };
        master.push(newProd);
        const sig = normalizeSignature(newProd.name);
        if (newProd.barcode) byEan.set(newProd.barcode, newIdx);
        bySigKey.set(sig.key, newIdx);
        masterSigs.push({ idx: newIdx, sig });
        exclusivesAdded++;
      }
    }

    console.log(
      `✓ [${storeId.toUpperCase()}] Merged ${incoming.length} items -> ${eanMatches} EAN matches, ${fuzzyMatches} title/size matches, +${exclusivesAdded} store exclusives`
    );
  }

  const serialized = JSON.stringify(master, null, 2);
  fs.writeFileSync(`${INITIAL_PATH}.tmp`, serialized);
  fs.renameSync(`${INITIAL_PATH}.tmp`, INITIAL_PATH);
  if (fs.existsSync(path.dirname(PUBLIC_CATALOG_PATH))) {
    try { if (fs.existsSync(PUBLIC_CATALOG_PATH)) fs.chmodSync(PUBLIC_CATALOG_PATH, 0o666); } catch {}
    fs.copyFileSync(INITIAL_PATH, PUBLIC_CATALOG_PATH);
    try { if (fs.existsSync(`${PUBLIC_CATALOG_PATH}.tmp`)) fs.unlinkSync(`${PUBLIC_CATALOG_PATH}.tmp`); } catch {}
  }
  console.log(`\n✓ Final Deduplicated Master Catalog: ${master.length} unique products written.`);
}

mergeCatalogs();




