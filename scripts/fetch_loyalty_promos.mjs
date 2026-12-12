import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const BOXER_CACHE_PATH = path.join(process.cwd(), 'scripts', '.boxer_vision_cache.json');

function parseMultiBuy(text, fallbackUnitPrice) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  const m = clean.match(/(?:any\s*)?(\d+)\s*for\s*R?\s*(\d+(?:\.\d+)?)/i);
  if (m) {
    const qty = Number(m[1]);
    const total = Number(m[2]);
    if (qty > 0 && total > 0) {
      return {
        requiredQty: qty,
        bundlePrice: total,
        effectiveUnitPrice: Number((total / qty).toFixed(2)),
      };
    }
  }
  return {
    requiredQty: 1,
    bundlePrice: fallbackUnitPrice,
    effectiveUnitPrice: fallbackUnitPrice,
  };
}

/**
 * 1. BOXER (B-Rewards): Checks KZN specials PDF on boxer.co.za/specials.
 * Calls Gemini Vision ONLY when a new monthly/weekly leaflet PDF URL appears.
 */
export async function fetchBoxerLoyaltyDeals() {
  try {
    const html = await fetch('https://www.boxer.co.za/specials', {
      headers: { 'User-Agent': 'ChusePriceSync/1.0' },
    }).then((r) => r.text());

    const pdfUrls = [...html.matchAll(/href="(https?:\/\/[^"]+\.pdf)"/gi)].map((m) => m[1]);
    const kznPdf = pdfUrls.find((u) => /kzn|kwazulu/i.test(u)) || pdfUrls[0];
    if (!kznPdf) {
      console.log('[Boxer] No PDF leaflet link found on boxer.co.za/specials.');
      return [];
    }

    const hash = crypto.createHash('sha256').update(kznPdf).digest('hex');
    let cache = {};
    try {
      cache = JSON.parse(await fs.readFile(BOXER_CACHE_PATH, 'utf8'));
    } catch {}

    if (cache.hash === hash && Array.isArray(cache.deals)) {
      console.log(`[Boxer] Reusing ${cache.deals.length} cached Gemini Vision deals.`);
      return cache.deals;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.log('[Boxer] GEMINI_API_KEY not configured; returning cached deals.');
      return cache.deals || [];
    }

    console.log(`[Boxer] New KZN leaflet detected -> running Gemini Vision extraction: ${kznPdf}`);
    const pdfBuf = Buffer.from(await fetch(kznPdf).then((r) => r.arrayBuffer()));

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  inline_data: {
                    mime_type: 'application/pdf',
                    data: pdfBuf.toString('base64'),
                  },
                },
                {
                  text: `Extract every grocery special from this Boxer South Africa leaflet.
Return ONLY a JSON array of objects with fields:
- "match": string (brand + product + pack size, e.g. "Ace Super Maize Meal 10kg")
- "price": number (effective unit price in ZAR; if "2 for R50", return 25.00)
- "was": number or null (previous price if shown)
- "detail": string (exact promo description, e.g. "Boxer Rewards: 2 for R50" or "KZN Weekly Saver")
- "valid": string (YYYY-MM-DD expiry date)`,
                },
              ],
            },
          ],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );

    const payload = await res.json();
    const rawJson = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    const extracted = JSON.parse(rawJson);

    const deals = (Array.isArray(extracted) ? extracted : [])
      .filter((item) => item?.match && Number(item?.price) > 0)
      .map((item) => ({
        storeId: 'boxer',
        match: String(item.match).trim(),
        price: Number(item.price),
        was: Number(item.was) || undefined,
        badge: 'BOXER REWARDS',
        detail: String(item.detail || 'Boxer Rewards Club Special'),
        valid: String(item.valid || ''),
      }));

    await fs.writeFile(
      BOXER_CACHE_PATH,
      JSON.stringify({ hash, url: kznPdf, updatedAt: new Date().toISOString(), deals }, null, 2)
    );
    console.log(`[Boxer] Extracted ${deals.length} deals via Gemini Vision.`);
    return deals;
  } catch (err) {
    console.warn('[Boxer] Vision sync skipped:', err.message);
    return [];
  }
}

/**
 * 2. SHOPRITE & CHECKERS (Xtra Savings): Fetches live KZN promo & multi-buy JSON feeds.
 */
export async function fetchShopriteGroupDeals(domain = 'www.shoprite.co.za', storeId = 'shoprite') {
  try {
    const url = `https://${domain}/c-2256/All-Departments?q=%3Arelevance%3AbrowseAllStoresFacetOff%3AbrowseAllStoresFacetOff&pageSize=100`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const items = data?.results || [];

    const deals = [];
    for (const item of items) {
      if (!Array.isArray(item.promotions) || item.promotions.length === 0) continue;
      const promo = item.promotions[0];
      const promoText = promo.name || promo.description || 'Xtra Savings Deal';
      const basePrice = Number(item.price?.value || 0);
      if (!basePrice) continue;

      const parsed = parseMultiBuy(promoText, basePrice);
      deals.push({
        storeId,
        barcode: String(item.ean || item.code || '').trim(),
        match: String(item.name || '').trim(),
        price: parsed.effectiveUnitPrice,
        was: basePrice > parsed.effectiveUnitPrice ? basePrice : undefined,
        badge: 'XTRA SAVINGS',
        detail:
          parsed.requiredQty > 1
            ? `Xtra Savings: ${promoText} (R${parsed.effectiveUnitPrice.toFixed(2)} ea)`
            : `Xtra Savings: ${promoText}`,
        valid: promo.endDate ? String(promo.endDate).slice(0, 10) : '',
      });
    }
    console.log(`[${storeId}] Fetched ${deals.length} live Xtra Savings deals.`);
    return deals;
  } catch (err) {
    console.warn(`[${storeId}] Live feed skipped:`, err.message);
    return [];
  }
}

/**
 * 3. SPAR (SPAR Rewards): Fetches KZN regional & SPAR2U promotions.
 */
export async function fetchSparLoyaltyDeals() {
  try {
    const res = await fetch('https://www.spar.co.za/regional-specials/KZN', {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (!res.ok) return [];
    const html = await res.text();

    // Extract embedded JSON promo cards if present on KZN regional specials page
    const jsonMatch = html.match(/window\.__INITIAL_STATE__\s*=\s*(\{.+?\});/s);
    if (!jsonMatch) {
      console.log('[SPAR] KZN regional page checked (no embedded state JSON).');
      return [];
    }

    const state = JSON.parse(jsonMatch[1]);
    const rawPromos = state?.specials?.items || [];
    const deals = rawPromos
      .filter((p) => p?.title && Number(p?.price) > 0)
      .map((p) => {
        const basePrice = Number(p.price);
        const parsed = parseMultiBuy(p.promoText || p.title, basePrice);
        return {
          storeId: 'spar',
          barcode: String(p.gtin || p.barcode || '').trim(),
          match: String(p.title).trim(),
          price: parsed.effectiveUnitPrice,
          was: Number(p.wasPrice) > parsed.effectiveUnitPrice ? Number(p.wasPrice) : undefined,
          badge: 'SPAR REWARDS',
          detail: p.promoText ? `SPAR Rewards: ${p.promoText}` : 'SPAR Rewards KZN Special',
          valid: p.validTo ? String(p.validTo).slice(0, 10) : '',
        };
      });

    console.log(`[SPAR] Fetched ${deals.length} KZN SPAR Rewards deals.`);
    return deals;
  } catch (err) {
    console.warn('[SPAR] Live feed skipped:', err.message);
    return [];
  }
}

/**
 * 4. PICK N PAY (Smart Shopper): Fetches KZN Smart Shopper deals.
 */
export async function fetchPnpSmartShopperDeals() {
  try {
    const res = await fetch(
      'https://www.pnp.co.za/pnphybris/v2/pnp-spa/products/search?query=:relevance:allCategories:pnpbase:isOnPromotion:true&pageSize=100',
      {
        headers: {
          'User-Agent': 'Mozilla/5.0',
          Accept: 'application/json',
        },
      }
    );
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const products = data?.products || [];

    const deals = [];
    for (const item of products) {
      const promoText =
        item.potentialPromotions?.[0]?.description ||
        item.potentialPromotions?.[0]?.name ||
        '';
      const basePrice = Number(item.price?.value || 0);
      if (!basePrice || !promoText) continue;

      const parsed = parseMultiBuy(promoText, basePrice);
      deals.push({
        storeId: 'pnp',
        barcode: String(item.ean || item.code || '').trim(),
        match: String(item.name || '').trim(),
        price: parsed.effectiveUnitPrice,
        was: basePrice > parsed.effectiveUnitPrice ? basePrice : undefined,
        badge: 'SMART SHOPPER',
        detail:
          parsed.requiredQty > 1
            ? `Smart Shopper: ${promoText} (R${parsed.effectiveUnitPrice.toFixed(2)} ea)`
            : `Smart Shopper: ${promoText}`,
        valid: '',
      });
    }
    console.log(`[PnP] Fetched ${deals.length} Smart Shopper deals.`);
    return deals;
  } catch (err) {
    console.warn('[PnP] Live feed skipped:', err.message);
    return [];
  }
}

export async function fetchAllAutomatedLoyaltyDeals() {
  const [boxer, shoprite, checkers, spar, pnp] = await Promise.all([
    fetchBoxerLoyaltyDeals(),
    fetchShopriteGroupDeals('www.shoprite.co.za', 'shoprite'),
    fetchShopriteGroupDeals('www.checkers.co.za', 'checkers'),
    fetchSparLoyaltyDeals(),
    fetchPnpSmartShopperDeals(),
  ]);
  return [...boxer, ...shoprite, ...checkers, ...spar, ...pnp];
}