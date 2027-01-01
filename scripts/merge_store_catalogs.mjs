import fs from 'fs';
import path from 'path';

const INITIAL_PATH = path.join(process.cwd(), 'src', 'data', 'initialProducts.json');
const PUBLIC_CATALOG_PATH = path.join(process.cwd(), 'public', 'catalog.json');
const SYNCED_CATALOG_PATH = path.join(process.cwd(), 'synced_products.json');

const STORE_FILES = [
  { storeId: 'checkers', file: path.join(process.cwd(), 'scripts', 'checkers_catalog.json') },
  { storeId: 'woolworths', file: path.join(process.cwd(), 'scripts', 'woolworths_catalog.json') },
  { storeId: 'shoprite', file: path.join(process.cwd(), 'scripts', 'shoprite_catalog.json') },
  { storeId: 'spar', file: path.join(process.cwd(), 'scripts', 'spar_catalog.json') },
  { storeId: 'foodlovers', file: path.join(process.cwd(), 'scripts', 'foodlovers_catalog.json') },
  { storeId: 'boxer', file: path.join(process.cwd(), 'scripts', 'boxer_catalog.json') }
];

const FLYER_STORES = new Set(['boxer', 'spar', 'foodlovers']);
const STOP_WORDS = new Set(['the', 'and', 'with', 'for', 'pack', 'each', 'fresh', 'original', 'classic', 'assorted', 'select', 'value', 'all', 'variants']);
const STORE_BRAND_TOKENS = new Set(['pnp', 'pick', 'pay', 'no', 'name', 'noname', 'ritebrand', 'housebrand', 'simple', 'truth', 'woolworths', 'woolies', 'spar', 'food', 'lovers', 'market', 'youfirst', 'boxer', 'checkers', 'shoprite']);

/**
 * Checks if a specialDetail string contains an end date before today (SAST).
 * Handles formats like:
 *  - "Valid 14/12 - 27/12/2026"
 *  - "Valid until 27/12/2026"
 *  - "14/12/2026 - 27/12/2026"
 */
function isSpecialExpired(detailText, now = new Date()) {
  const text = String(detailText || '').trim();
  if (!text) return false;

  // Match all DD/MM/YYYY or DD/MM/YY dates in the string
  const matches = [...text.matchAll(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b/g)];
  if (matches.length === 0) return false;

  // Take the last date in the string (the end date of the promo range)
  const last = matches[matches.length - 1];
  const day = parseInt(last[1], 10);
  const month = parseInt(last[2], 10) - 1;
  let year = parseInt(last[3], 10);
  if (year < 100) year += 2000;

  // End of that promo day (23:59:59 local/UTC comparison)
  const endDate = new Date(year, month, day, 23, 59, 59, 999);
  if (Number.isNaN(endDate.getTime())) return false;

  return endDate.getTime() < now.getTime();
}

function sanitizeSpecial(rawOnSpecial, rawDetail, now) {
  const detailText = String(rawDetail || '').replace(/[<>]/g, '').trim();
  if (!rawOnSpecial) return { onSpecial: false, specialDetail: '', expired: false };
  if (isSpecialExpired(detailText, now)) {
    return { onSpecial: false, specialDetail: '', expired: true };
  }
  return { onSpecial: true, specialDetail: detailText, expired: false };
}

function sanitizeHttpsImageUrl(raw) {
  const trimmed = String(raw || '').trim();
  const upgraded = trimmed.replace(/^http:\/\//i, 'https://');
  if (!/^https:\/\//i.test(upgraded)) return '';
  try {
    const parsed = new URL(upgraded);
    return parsed.protocol === 'https:' ? parsed.href : '';
  } catch { return ''; }
}

function normalizeSignature(name, stripStoreBrand = false) {
  const clean = String(name || '').toLowerCase()
    .replace(/pick\s*n\s*pay/g, 'pnp').replace(/no\s*name/g, 'noname')
    .replace(/food\s*lover'?s(?:\s*market)?/g, 'foodlovers')
    .replace(/\buht\b/g, 'long life').replace(/\blonglife\b/g, 'long life')
    .replace(/[^a-z0-9.\s]/g, ' ').replace(/\s+/g, ' ').trim();

  const multiMatch = clean.match(/\b(\d+)\s*x\s*(\d+(?:\.\d+)?)\s*(kg|g|ml|l|pk|s)\b/);
  const singleMatch = clean.match(/\b(\d+(?:\.\d+)?)\s*(kg|g|ml|l|pk|pack|s)\b/);
  let size = '';
  if (multiMatch) size = `${multiMatch[1]}x${multiMatch[2]}${multiMatch[3]}`;
  else if (singleMatch) size = `${singleMatch[1]}${singleMatch[2] === 'pack' || singleMatch[2] === 'pk' ? 's' : singleMatch[2]}`;

  const withoutPack = clean
    .replace(/\b\d+\s*x\s*\d+(?:\.\d+)?\s*(?:kg|g|ml|l|pk|s)\b/g, ' ')
    .replace(/\b\d+(?:\.\d+)?\s*(?:kg|g|ml|l|pk|pack|s)\b/g, ' ');

  const tokens = withoutPack.split(' ').map(t => t.trim())
    .filter(t => t.length > 1 && !STOP_WORDS.has(t) && (!stripStoreBrand || !STORE_BRAND_TOKENS.has(t)))
    .sort();
  return { size, tokens, key: `${tokens.join('|')}::${size}` };
}

function tokenSimilarity(sigA, sigB) {
  if (!sigA.size || sigA.size !== sigB.size || !sigA.tokens.length || !sigB.tokens.length) return 0;
  const setB = new Set(sigB.tokens);
  let overlap = 0;
  for (const t of sigA.tokens) if (setB.has(t)) overlap++;
  return overlap / Math.max(sigA.tokens.length, sigB.tokens.length);
}

function medianPrice(prod) {
  const vals = (prod.prices || []).map(p => Number(p.price)).filter(n => n > 0).sort((a, b) => a - b);
  return vals.length ? vals[Math.floor(vals.length / 2)] : 0;
}

function copyAtomic(src, dest) {
  if (!fs.existsSync(path.dirname(dest))) return;
  try { if (fs.existsSync(dest)) fs.chmodSync(dest, 0o644); } catch {}
  const tmp = `${dest}.tmp`;
  fs.writeFileSync(tmp, fs.readFileSync(src));
  try { fs.unlinkSync(dest); } catch {}
  fs.renameSync(tmp, dest);
}

function upsertPrice(prod, liveEntry, nowIso) {
  const idx = prod.prices.findIndex(p => p.storeId === liveEntry.storeId);
  if (idx >= 0) {
    const prev = prod.prices[idx];
    const priceChanged = Number(prev.price) !== Number(liveEntry.price);
    prod.prices[idx] = {
      ...liveEntry,
      lastCheckedAt: nowIso,
      priceUpdatedAt: priceChanged ? nowIso : (prev.priceUpdatedAt || nowIso)
    };
  } else {
    prod.prices.push({
      ...liveEntry,
      lastCheckedAt: nowIso,
      priceUpdatedAt: nowIso
    });
  }
}

function mergeCatalogs() {
  const now = new Date();
  const nowIso = now.toISOString();
  const rawMaster = JSON.parse(fs.readFileSync(INITIAL_PATH, 'utf8'));
  const master = [], byEan = new Map(), bySigKey = new Map(), byGenericKey = new Map(), masterSigs = [];
  let consolidatedExisting = 0;
  let expiredMasterSpecials = 0;

  for (const rawProd of rawMaster) {
    const validPrices = (rawProd.prices || [])
      .filter(p => !p.isEstimated && Number(p.price) > 0)
      .map(p => {
        const cleaned = sanitizeSpecial(p.onSpecial, p.specialDetail, now);
        if (cleaned.expired) expiredMasterSpecials++;
        return {
          ...p,
          onSpecial: cleaned.onSpecial,
          specialDetail: cleaned.specialDetail,
          lastCheckedAt: p.lastCheckedAt || nowIso,
          priceUpdatedAt: p.priceUpdatedAt || p.lastCheckedAt || nowIso
        };
      });

    if (!validPrices.length) continue;
    const ean = String(rawProd.barcode || '').trim();
    const exactSig = normalizeSignature(rawProd.name, false);
    const genericSig = normalizeSignature(rawProd.name, true);

    let targetIdx = -1;
    if (ean && byEan.has(ean)) targetIdx = byEan.get(ean);
    else if (exactSig.tokens.length > 0 && bySigKey.has(exactSig.key)) targetIdx = bySigKey.get(exactSig.key);
    else if (genericSig.tokens.length >= 2 && genericSig.size && byGenericKey.has(genericSig.key)) targetIdx = byGenericKey.get(genericSig.key);

    if (targetIdx >= 0) {
      const existing = master[targetIdx];
      for (const vp of validPrices) upsertPrice(existing, vp, nowIso);
      if (!existing.barcode && ean) { existing.barcode = ean; byEan.set(ean, targetIdx); }
      if (!existing.imageUrl) {
        const safeImg = sanitizeHttpsImageUrl(rawProd.imageUrl);
        if (safeImg) { existing.imageUrl = safeImg; existing.verifiedPackshot = true; }
      }
      consolidatedExisting++;
      continue;
    }

    const safeImg = sanitizeHttpsImageUrl(rawProd.imageUrl);
    const newIdx = master.length;
    master.push({ ...rawProd, barcode: ean, imageUrl: safeImg, verifiedPackshot: Boolean(safeImg), prices: validPrices });
    if (ean) byEan.set(ean, newIdx);
    if (exactSig.tokens.length > 0) bySigKey.set(exactSig.key, newIdx);
    if (genericSig.tokens.length >= 2 && genericSig.size && !byGenericKey.has(genericSig.key)) byGenericKey.set(genericSig.key, newIdx);
    masterSigs.push({ idx: newIdx, exactSig, genericSig, tokenSet: new Set(exactSig.tokens) });
  }

  console.log(`Loaded ${master.length} unique products (consolidated ${consolidatedExisting} duplicates, stripped ${expiredMasterSpecials} expired specials from master)`);

  for (const { storeId, file } of STORE_FILES) {
    if (!fs.existsSync(file)) continue;
    const incoming = JSON.parse(fs.readFileSync(file, 'utf8'));
    const isFlyerStore = FLYER_STORES.has(storeId);
    let eanMatches = 0, fuzzyMatches = 0, storeBrandMatches = 0, flyerMatches = 0, exclusivesAdded = 0, expiredCount = 0;

    for (const item of incoming) {
      let targetIdx = -1;
      const ean = String(item.ean || '').trim();
      const itemPrice = Number(item.price) || 0;
      const exactSig = normalizeSignature(item.name, false);
      const genericSig = normalizeSignature(item.name, true);
      const rawIsSpecial = isFlyerStore ? true : Boolean(item.onSpecial);
      const rawDetailText = String(item.specialDetail || item.promoNote || '');
      const { onSpecial: isSpecial, specialDetail: detailText, expired } = sanitizeSpecial(rawIsSpecial, rawDetailText, now);
      if (expired) expiredCount++;

      const rawImg = item.imageUrl || item.image || '';

      if (ean && byEan.has(ean)) { targetIdx = byEan.get(ean); eanMatches++; }
      else if (exactSig.tokens.length > 0 && bySigKey.has(exactSig.key)) { targetIdx = bySigKey.get(exactSig.key); fuzzyMatches++; }
      else if (genericSig.tokens.length >= 2 && genericSig.size && byGenericKey.has(genericSig.key)) { targetIdx = byGenericKey.get(genericSig.key); storeBrandMatches++; }
      else if (exactSig.tokens.length >= 3 && exactSig.size) {
        let bestScore = 0, bestIdx = -1;
        for (const m of masterSigs) {
          const score = tokenSimilarity(exactSig, m.exactSig);
          if (score > bestScore) { bestScore = score; bestIdx = m.idx; }
        }
        if (bestScore >= 0.85) { targetIdx = bestIdx; fuzzyMatches++; }
      } else if (isFlyerStore && !exactSig.size && exactSig.tokens.length >= 2 && itemPrice > 0) {
        let bestCandidate = -1, bestRank = -1;
        for (const m of masterSigs) {
          if (m.exactSig.tokens.length < exactSig.tokens.length) continue;
          if (!exactSig.tokens.every(t => m.tokenSet.has(t))) continue;
          const existingMed = medianPrice(master[m.idx]);
          if (existingMed <= 0 || itemPrice / existingMed < 0.45 || itemPrice / existingMed > 1.75) continue;
          const rank = (exactSig.tokens.length / m.exactSig.tokens.length) * 10 + (master[m.idx].prices?.length || 1);
          if (rank > bestRank) { bestRank = rank; bestCandidate = m.idx; }
        }
        if (bestCandidate >= 0) { targetIdx = bestCandidate; flyerMatches++; }
      }

      if (targetIdx >= 0) {
        const prod = master[targetIdx];
        upsertPrice(prod, { storeId, price: itemPrice, onSpecial: isSpecial, specialDetail: detailText, inStock: true, isEstimated: false }, nowIso);
        if (!prod.barcode && ean) { prod.barcode = ean; byEan.set(ean, targetIdx); }
        if (!prod.imageUrl) {
          const safeImg = sanitizeHttpsImageUrl(rawImg);
          if (safeImg) { prod.imageUrl = safeImg; prod.verifiedPackshot = true; }
        }
      } else if (item.name && itemPrice > 0) {
        const newIdx = master.length;
        const safeImg = sanitizeHttpsImageUrl(rawImg);
        const category = String(item.category || 'Pantry Staples').trim();
        master.push({
          id: `sku-${storeId}-${item.sku || newIdx}`, name: String(item.name).replace(/[<>]/g, '').trim(),
          category, unit: exactSig.size || 'Each', isPopular: false, isAgeRestricted: category.toLowerCase() === 'liquor',
          barcode: ean, imageUrl: safeImg, verifiedPackshot: Boolean(safeImg),
          prices: [{ storeId, price: itemPrice, onSpecial: isSpecial, specialDetail: detailText, inStock: true, isEstimated: false, lastCheckedAt: nowIso, priceUpdatedAt: nowIso }]
        });
        if (ean) byEan.set(ean, newIdx);
        if (exactSig.tokens.length > 0) bySigKey.set(exactSig.key, newIdx);
        if (genericSig.tokens.length >= 2 && genericSig.size && !byGenericKey.has(genericSig.key)) byGenericKey.set(genericSig.key, newIdx);
        masterSigs.push({ idx: newIdx, exactSig, genericSig, tokenSet: new Set(exactSig.tokens) });
        exclusivesAdded++;
      }
    }
    console.log(`✓ [${storeId.toUpperCase()}] Merged ${incoming.length} items -> ${eanMatches} EAN, ${fuzzyMatches} exact title/size, ${storeBrandMatches} store-brand, ${flyerMatches} flyer-matched, +${exclusivesAdded} exclusives, ${expiredCount} expired specials cleared`);
  }

  master.sort((a, b) => ((b.prices?.length || 0) - (a.prices?.length || 0)) || (Number(Boolean(b.isPopular)) - Number(Boolean(a.isPopular))));
  fs.writeFileSync(`${INITIAL_PATH}.tmp`, JSON.stringify(master, null, 2));
  fs.renameSync(`${INITIAL_PATH}.tmp`, INITIAL_PATH);
  copyAtomic(INITIAL_PATH, PUBLIC_CATALOG_PATH);
  copyAtomic(INITIAL_PATH, SYNCED_CATALOG_PATH);

  const multiCount = master.filter(p => (p.prices?.length || 0) > 1).length;
  const activeSpecials = master.reduce((sum, p) => sum + (p.prices || []).filter(pr => pr.onSpecial).length, 0);
  console.log(`\n✓ Final Master Catalog: ${master.length} unique products (${multiCount} multi-store, ${activeSpecials} active non-expired specials) synced at ${nowIso}.`);
}

mergeCatalogs();