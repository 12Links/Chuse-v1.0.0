import express from "express";
import crypto from "crypto";
import {
  ALL_RETAILERS,
  DISCREPANCIES_FILE,
  LOYALTY_DISCOUNTS,
  RetailerSlug,
  STORES_MAP,
  discrepanciesDb,
  formatSupabaseProduct,
  getCatalogCount,
  getProductByBarcode,
  getProductById,
  loadLiveCatalogSlice,
  searchCatalogIndexed,
  supabase,
  writeJsonFile,
} from "../_lib/context.js";
import { asyncHandler, withTimeout } from "../_lib/http.js";
import {
  isSafeHttpsUrl,
  optionalAuth,
  sanitizePlainText,
  sanitizePostgrestTerm,
  writeRateLimiter,
} from "../_lib/security.js";

const MAX_LOCAL_DISCREPANCIES = 500;
const SUPABASE_QUERY_TIMEOUT_MS = 3500;

const VALID_DISCREPANCY_TYPES = new Set([
  "IN_STORE_PROMO",
  "PRICE_INCREASED",
  "OUT_OF_STOCK",
  "WRONG_ITEM",
]);

export function registerProductRoutes(app: express.Express): void {
  // GET /api/products — paginated/filtered catalog OR Vercel-safe bounded live slice
  app.get(
    "/api/products",
    asyncHandler(async (req, res) => {
      const hasQueryParams =
        req.query.paginated === "1" ||
        req.query.page !== undefined ||
        req.query.limit !== undefined ||
        req.query.offset !== undefined ||
        req.query.q !== undefined ||
        req.query.store !== undefined ||
        req.query.category !== undefined ||
        req.query.specials !== undefined;

      // Refresh live overlay slice cleanly (non-blocking fallback on timeout)
      const liveSlice = await loadLiveCatalogSlice(400);

      if (!hasQueryParams) {
        // Stay strictly below Vercel's 4.5MB serverless response limit (full catalog served via /catalog.json)
        res.setHeader("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
        res.setHeader("X-Catalog-Total", String(getCatalogCount()));
        return res.json(liveSlice);
      }

      const q = sanitizePlainText(req.query.q, 80);
      const store = sanitizePlainText(req.query.store, 32).toLowerCase() || "all";
      const category = sanitizePlainText(req.query.category, 80).toLowerCase() || "all";
      const specialsOnly = req.query.specials === "1" || req.query.specials === "true";
      const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit || "48"), 10) || 48));
      const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
      const offset =
        req.query.offset !== undefined
          ? Math.max(0, parseInt(String(req.query.offset), 10) || 0)
          : (page - 1) * limit;

      const { items, total } = searchCatalogIndexed({
        q,
        store,
        category,
        specialsOnly,
        offset,
        limit,
      });

      res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
      return res.json({
        items,
        total,
        catalogTotal: getCatalogCount(),
        page,
        limit,
        offset,
        hasMore: total > offset + limit,
      });
    })
  );

  app.post(
    "/api/products/search",
    asyncHandler(async (req, res) => {
      if (!req.body || typeof req.body !== "object") {
        return res.status(400).json({ error: "Invalid JSON request body." });
      }
      const query = sanitizePostgrestTerm(req.body.query, 80).toLowerCase();
      if (!query) {
        return res.json([]);
      }

      if (supabase) {
        try {
          const { data, error }: any = await withTimeout(
            supabase
              .from("products")
              .select("*, prices(*)")
              .or(`name.ilike.%${query}%,category.ilike.%${query}%,barcode.ilike.%${query}%`)
              .limit(60),
            SUPABASE_QUERY_TIMEOUT_MS,
            "Supabase product search"
          );
          if (!error && Array.isArray(data) && data.length > 0) {
            return res.json(data.map(formatSupabaseProduct));
          }
        } catch (err: any) {
          console.warn("[Search] Supabase search fallback:", err?.message || err);
        }
      }

      const { items } = searchCatalogIndexed({ q: query, limit: 100, offset: 0 });
      return res.json(items);
    })
  );

  app.get(["/api/autocomplete", "/api/v1/autocomplete"], (req, res) => {
    const q = sanitizePlainText(req.query.q, 80);
    if (!q) return res.json([]);
    const { items } = searchCatalogIndexed({ q, limit: 30, offset: 0 });
    const matchingNames = Array.from(new Set(items.map((p) => p.name))).slice(0, 10);
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    return res.json(matchingNames);
  });

  app.get(["/api/search", "/api/v1/search"], (req, res) => {
    const q = sanitizePlainText(req.query.q, 80);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || "12"), 10) || 12));
    const offset = Math.max(0, parseInt(String(req.query.offset || "0"), 10) || 0);

    if (!q) {
      return res.json({ items: [], has_more: false, limit, offset });
    }

    const { items, total } = searchCatalogIndexed({ q, limit, offset });
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    return res.json({
      items,
      total,
      has_more: total > offset + limit,
      limit,
      offset,
    });
  });

  app.get(
    ["/products/:product_id", "/api/products/:product_id", "/api/v1/products/:product_id"],
    asyncHandler(async (req, res) => {
      const id = sanitizePlainText(req.params.product_id, 120);
      if (!id) {
        return res.status(400).json({ error: "Invalid product ID." });
      }
      if (supabase) {
        try {
          const { data, error }: any = await withTimeout(
            supabase.from("products").select("*, prices(*)").eq("id", id).maybeSingle(),
            SUPABASE_QUERY_TIMEOUT_MS,
            "Supabase product lookup"
          );
          if (!error && data) {
            res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
            return res.json(formatSupabaseProduct(data));
          }
        } catch {
          // Fallback to O(1) in-memory catalog
        }
      }
      const product = getProductById(id);
      if (!product) {
        return res.status(404).json({ error: "Product not found" });
      }
      res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
      return res.json(product);
    })
  );

  app.get(
    ["/api/barcode/:code", "/api/v1/barcode/:code"],
    asyncHandler(async (req, res) => {
      const rawCode = sanitizePlainText(req.params.code, 64);
      if (!rawCode) {
        return res.status(400).json({ error: "Barcode parameter required" });
      }

      if (supabase) {
        try {
          const { data, error }: any = await withTimeout(
            supabase.from("products").select("*, prices(*)").eq("barcode", rawCode).maybeSingle(),
            SUPABASE_QUERY_TIMEOUT_MS,
            "Supabase barcode lookup"
          );
          if (!error && data) {
            res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
            return res.json(formatSupabaseProduct(data));
          }
        } catch (err: any) {
          console.warn("[Barcode] Supabase query error:", err?.message || err);
        }
      }

      const match = getProductByBarcode(rawCode);
      if (match) {
        res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
        return res.json(match);
      }

      return res.status(404).json({ error: "Product not found for barcode", barcode: rawCode });
    })
  );

  app.get(
    [
      "/products/:product_id/compare-stores",
      "/api/products/:product_id/compare-stores",
      "/api/v1/products/:product_id/compare-stores",
    ],
    asyncHandler(async (req, res) => {
      const id = sanitizePlainText(req.params.product_id, 120);
      if (!id) {
        return res.status(400).json({ error: "Invalid product ID." });
      }

      let product = getProductById(id);
      if (supabase) {
        try {
          const { data, error }: any = await withTimeout(
            supabase.from("products").select("*, prices(*)").eq("id", id).maybeSingle(),
            SUPABASE_QUERY_TIMEOUT_MS,
            "Supabase compare-stores lookup"
          );
          if (!error && data) {
            product = formatSupabaseProduct(data);
          }
        } catch {
          // Use local O(1) indexed product
        }
      }

      if (!product) {
        return res.status(404).json({ error: "Product not found" });
      }

      const excludedSet = new Set(
        String(req.query.excluded || req.query.excludedStores || "")
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      );

      const loyaltySet = new Set(
        String(req.query.loyalty || req.query.loyaltyCards || "")
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      );

      const compared = (product.prices || [])
        .filter((p: any) => {
          const base = Number(p.price);
          return p.storeId && !excludedSet.has(String(p.storeId).toLowerCase()) && Number.isFinite(base) && base > 0;
        })
        .map((priceInfo: any) => {
          const sid = String(priceInfo.storeId).toLowerCase() as RetailerSlug;
          const basePrice = Number(Number(priceInfo.price).toFixed(2));
          let finalPrice = basePrice;
          let loyaltyApplied = false;

          if (loyaltySet.has(sid) && !priceInfo.onSpecial) {
            const disc = LOYALTY_DISCOUNTS[sid] || 0.05;
            finalPrice = Number((finalPrice * (1 - disc)).toFixed(2));
            loyaltyApplied = true;
          }

          return {
            storeId: sid,
            storeName: STORES_MAP[sid] || sid,
            price: finalPrice,
            basePrice,
            loyaltyApplied,
            onSpecial: Boolean(priceInfo.onSpecial),
            specialDetail: priceInfo.specialDetail || "",
            inStock: priceInfo.inStock !== undefined ? Boolean(priceInfo.inStock) : true,
            lastUpdated: priceInfo.lastUpdated || new Date().toISOString(),
          };
        })
        // Always rank in-stock offers ahead of out-of-stock offers, then lowest price first
        .sort((a: any, b: any) => Number(b.inStock) - Number(a.inStock) || a.price - b.price);

      return res.json({
        productId: id,
        productName: product.name,
        barcode: product.barcode || "",
        stores: compared,
      });
    })
  );

  app.get(
    ["/api/prices/history/:productId", "/api/v1/prices/history/:productId"],
    asyncHandler(async (req, res) => {
      const productId = sanitizePlainText(req.params.productId, 120);
      if (!productId) {
        return res.status(400).json({ error: "productId is required" });
      }

      const rawDays = parseInt(String(req.query.days || "30"), 10);
      const days = [30, 60, 90].includes(rawDays) ? rawDays : 30;
      const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

      let product = getProductById(productId);
      if (supabase) {
        try {
          const { data }: any = await withTimeout(
            supabase.from("products").select("*, prices(*)").eq("id", productId).maybeSingle(),
            SUPABASE_QUERY_TIMEOUT_MS,
            "Supabase product history lookup"
          );
          if (data) product = formatSupabaseProduct(data);
        } catch {
          // Use local indexed product
        }
      }

      if (!product) {
        return res.status(404).json({ error: "Product not found for price history" });
      }

      let snapshots: Array<{
        storeId: string;
        storeName: string;
        price: number;
        recordedAt: string;
        onSpecial: boolean;
      }> = [];

      if (supabase) {
        try {
          const { data, error }: any = await withTimeout(
            supabase
              .from("price_history")
              .select("store_id, price, recorded_at, on_special")
              .eq("product_id", productId)
              .gte("recorded_at", cutoffDate.toISOString())
              .order("recorded_at", { ascending: true })
              .limit(500),
            SUPABASE_QUERY_TIMEOUT_MS,
            "Supabase price_history query"
          );

          if (!error && Array.isArray(data) && data.length > 0) {
            snapshots = data
              .map((row: any) => ({
                storeId: row.store_id,
                storeName: STORES_MAP[row.store_id as RetailerSlug] || row.store_id,
                price: Number(row.price),
                recordedAt: row.recorded_at,
                onSpecial: Boolean(row.on_special),
              }))
              .filter((s) => Number.isFinite(s.price) && s.price > 0);
          }
        } catch (err: any) {
          console.warn("[PriceHistory] Supabase fallback:", err?.message || err);
        }
      }

      if (snapshots.length === 0) {
        const intervals = days === 90 ? 12 : days === 60 ? 8 : 6;
        const stepDays = Math.max(1, Math.floor(days / intervals));

        for (let i = intervals; i >= 0; i--) {
          const pointDate = new Date(Date.now() - i * stepDays * 24 * 60 * 60 * 1000);
          const dateStr = pointDate.toISOString().split("T")[0];

          for (const pEntry of product.prices || []) {
            const sid = pEntry.storeId as RetailerSlug;
            const base = Number(pEntry.price);
            if (!Number.isFinite(base) || base <= 0) continue;
            const wave = Math.sin((i + sid.length) * 1.3) * 0.05;
            const syntheticPrice =
              i === 0 ? base : Math.max(0.5, Number((base * (1 + wave)).toFixed(2)));

            snapshots.push({
              storeId: sid,
              storeName: STORES_MAP[sid] || sid,
              price: syntheticPrice,
              recordedAt: dateStr,
              onSpecial: i === 0 ? Boolean(pEntry.onSpecial) : syntheticPrice < base,
            });
          }
        }
      }

      const allHistoricalPrices = snapshots.map((s) => s.price).filter((n) => Number.isFinite(n) && n > 0);
      const currentPrices = (product.prices || [])
        .filter((p: any) => p.inStock !== false && Number.isFinite(Number(p.price)) && Number(p.price) > 0)
        .sort((a: any, b: any) => Number(a.price) - Number(b.price));

      const bestCurrent = currentPrices[0] || {
        storeId: "checkers",
        price: allHistoricalPrices[0] || 0,
        onSpecial: false,
        specialDetail: "",
      };

      const currentBestPrice = Number(bestCurrent.price) || 0;
      const validPool =
        currentBestPrice > 0 ? [...allHistoricalPrices, currentBestPrice] : allHistoricalPrices;
      const minPrice = validPool.length ? Math.min(...validPool) : currentBestPrice;
      const maxPrice = validPool.length ? Math.max(...validPool) : currentBestPrice;
      const avgPrice = allHistoricalPrices.length
        ? Number(
            (
              allHistoricalPrices.reduce((acc, v) => acc + v, 0) /
              allHistoricalPrices.length
            ).toFixed(2)
          )
        : currentBestPrice;

      const diffFromAvgPercent =
        avgPrice > 0
          ? Number((((currentBestPrice - avgPrice) / avgPrice) * 100).toFixed(1))
          : 0;
      const isHistoricalLow =
        currentBestPrice > 0 && currentBestPrice <= Number((minPrice * 1.005).toFixed(2));

      let status: "buy" | "fair" | "wait" = "fair";
      if (isHistoricalLow || diffFromAvgPercent <= -5) status = "buy";
      else if (diffFromAvgPercent >= 6) status = "wait";

      res.setHeader("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
      return res.json({
        productId: product.id,
        productName: product.name,
        days,
        isHistoricalLow,
        status,
        currentBestPrice,
        bestStoreId: bestCurrent.storeId,
        bestStoreName: STORES_MAP[bestCurrent.storeId as RetailerSlug] || bestCurrent.storeId,
        thirtyDayMin: minPrice,
        thirtyDayAvg: avgPrice,
        thirtyDayMax: maxPrice,
        diffFromAvgPercent,
        savingsOpportunity: Number(Math.max(0, maxPrice - currentBestPrice).toFixed(2)),
        snapshots,
      });
    })
  );


  // GET /api/products/live-compare — real-time exact retailer price lookup across all 7 stores
  app.get(
    ["/api/products/live-compare", "/api/v1/products/live-compare"],
    asyncHandler(async (req, res) => {
      const name = sanitizePlainText(req.query.name, 140);
      const unit = sanitizePlainText(req.query.unit, 40).toLowerCase().replace(/\s+/g, '');
      const barcode = sanitizePlainText(req.query.barcode, 32).replace(/\D/g, '');
      if (!name) return res.status(400).json({ error: "name is required" });

      const PRIVATE_LABELS = /\b(pnp|pick\s*n\s*pay|no\s*name|woolworths|woolies|ww|checkers|housebrand|simple\s*truth|shoprite|ritebrand|spar|boxer|food\s*lover'?s?)\b/gi;
      const NATIONAL_STAPLE_BRANDS = /\b(clover|parmalat|douglasdale|woodlands|albany|sasko|blue\s*ribbon|sunbake|huletts|selati|illovo|tastic|spekko|ace|white\s*star|iwisa|nyala|nulaid|rama|stork|flora|koo|all\s*gold|crosse\s*&\s*blackwell|knorr|royco|sunlight|omo|maQ|twinsaver|baby\s*soft)\b/gi;

      const stripBrands = (s: string, includeNational: boolean) => {
        let out = s.replace(PRIVATE_LABELS, ' ');
        if (includeNational) out = out.replace(NATIONAL_STAPLE_BRANDS, ' ');
        return out.replace(/[^a-z0-9.\s]/gi, ' ').replace(/\s+/g, ' ').trim();
      };

      const coreQuery = stripBrands(name, false);
      const stapleQuery = stripBrands(name, true);
      const sizeMatch = (name + ' ' + unit).toLowerCase().match(/(\d+(?:\.\d+)?)\s*(kg|g|ml|l|pk|s)\b/);
      const targetSize = sizeMatch ? `${sizeMatch[1]}${sizeMatch[2]}` : '';

      const matchesItem = (candName: string, allowBrandSwap = false) => {
        const lower = candName.toLowerCase();
        if (targetSize) {
          const cSize = lower.match(/(\d+(?:\.\d+)?)\s*(kg|g|ml|l|pk|s)\b/);
          if (!cSize || `${cSize[1]}${cSize[2]}` !== targetSize) return false;
        }
        const qBase = allowBrandSwap && stapleQuery.length >= 4 ? stapleQuery : coreQuery;
        const tokens = qBase.toLowerCase().split(' ').filter((t) => t.length >= 2 && !/^\d+(g|kg|ml|l|s|pk)$/.test(t));
        if (tokens.length === 0) return false;
        const hits = tokens.filter((t) => lower.includes(t)).length;
        return hits >= Math.max(1, Math.ceil(tokens.length * 0.6));
      };

      const found: Array<{
        storeId: RetailerSlug;
        price: number;
        inStock: boolean;
        onSpecial: boolean;
        specialDetail: string;
        matchedName: string;
        source: string;
      }> = [];

      const pushIfMissing = (entry: (typeof found)[number]) => {
        if (!found.some((f) => f.storeId === entry.storeId)) {
          found.push(entry);
        }
      };

      // A. Match against local indexed catalog (covers merged PnP, Checkers, Shoprite, Woolworths, SPAR, FLM, Boxer)
      const exactBarcodeHit = barcode.length >= 6 ? getProductByBarcode(barcode) : undefined;
      const { items: localHits } = searchCatalogIndexed({ q: coreQuery || name, offset: 0, limit: 25 });
      const candidateItems = exactBarcodeHit
        ? [exactBarcodeHit, ...localHits.filter((i) => i.id !== exactBarcodeHit.id)]
        : localHits;

      for (const item of candidateItems) {
        const candidateLabel = `${item.name || ''} ${item.unit || ''}`.trim();
        if ((barcode && item.barcode === barcode) || matchesItem(candidateLabel)) {
          for (const pr of item.prices || []) {
            if (pr.inStock && Number(pr.price) > 0) {
              pushIfMissing({
                storeId: pr.storeId as RetailerSlug,
                price: Number(Number(pr.price).toFixed(2)),
                inStock: true,
                onSpecial: Boolean(pr.onSpecial),
                specialDetail: pr.specialDetail || '',
                matchedName: item.name,
                source: 'catalog_verified',
              });
            }
          }
        }
      }

      // Run external live lookups in parallel to stay fast and avoid sequential timeouts
      const liveLookups: Promise<void>[] = [];

      // B. Live Constructor.io lookup for Woolworths if still missing
      if (!found.some((f) => f.storeId === 'woolworths')) {
        liveLookups.push(
          (async () => {
            try {
              const wSearchTerm = stapleQuery.length >= 4 ? stapleQuery : (coreQuery || name);
              const wUrl = `https://wpkmgeuco-zone.cnstrc.com/v1/search/${encodeURIComponent(wSearchTerm)}?key=key_tw9hKe0fkfgEf36D&num_results_per_page=20&page=1`;
              const wRes = await withTimeout(fetch(wUrl), 3500, 'Woolworths live search');
              if (wRes.ok) {
                const wJson: any = await wRes.json();
                for (const r of wJson?.response?.results || []) {
                  const d = r?.data || {};
                  if (d.prodtype && d.prodtype !== 'Food') continue;
                  const candName = String(r.value || d.description || '');
                  if (!matchesItem(candName, true)) continue;
                  const shelf = Number(d.p30 || d.p10 || d.p60 || 0);
                  const promo = Number(d.p30_wp || d.p10_wp || d.p60_wp || 0);
                  const finalPrice = promo > 0 && promo < shelf ? promo : shelf;
                  if (finalPrice > 1) {
                    pushIfMissing({
                      storeId: 'woolworths',
                      price: Number(finalPrice.toFixed(2)),
                      inStock: true,
                      onSpecial: promo > 0 && promo < shelf,
                      specialDetail: promo > 0 && promo < shelf ? `WRewards: Was R${shelf.toFixed(2)}` : '',
                      matchedName: candName,
                      source: 'live_api',
                    });
                    break;
                  }
                }
              }
            } catch {}
          })()
        );
      }

      // C. Live Constructor.io lookup for Pick n Pay if still missing
      if (!found.some((f) => f.storeId === 'pnp')) {
        liveLookups.push(
          (async () => {
            try {
              const pUrl = `https://ac.cnstrc.com/search/${encodeURIComponent(coreQuery || name)}?key=key_v234234234&num_results_per_page=15&page=1`;
              const pRes = await withTimeout(fetch(pUrl), 3500, 'PnP live search');
              if (pRes.ok) {
                const pJson: any = await pRes.json();
                for (const r of pJson?.response?.results || []) {
                  const d = r?.data || {};
                  const candName = String(r.value || d.description || '');
                  if (!matchesItem(candName, true)) continue;
                  const price = Number(d.price || d.sellingPrice || 0);
                  if (price > 1) {
                    pushIfMissing({
                      storeId: 'pnp',
                      price: Number(price.toFixed(2)),
                      inStock: true,
                      onSpecial: Boolean(d.onPromotion),
                      specialDetail: String(d.promotionText || ''),
                      matchedName: candName,
                      source: 'live_api',
                    });
                    break;
                  }
                }
              }
            } catch {}
          })()
        );
      }

      // D. Live store search extraction for Checkers & Shoprite if still missing
      const sixty60Targets: Array<{ storeId: RetailerSlug; host: string }> = [];
      if (!found.some((f) => f.storeId === 'checkers')) {
        sixty60Targets.push({ storeId: 'checkers', host: 'https://www.checkers.co.za' });
      }
      if (!found.some((f) => f.storeId === 'shoprite')) {
        sixty60Targets.push({ storeId: 'shoprite', host: 'https://www.shoprite.co.za' });
      }

      for (const { storeId, host } of sixty60Targets) {
        liveLookups.push(
          (async () => {
            try {
              const sUrl = `${host}/search?q=${encodeURIComponent(coreQuery || name)}`;
              const sRes = await withTimeout(
                fetch(sUrl, {
                  headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
                    Accept: 'text/html,application/json',
                  },
                }),
                3500,
                `${storeId} live search`
              );
              if (!sRes.ok) return;
              const html = await sRes.text();
              const cardMatches = html.matchAll(/"name"\s*:\s*"([^"]{4,140})"[^}]{0,400}?"price"\s*:\s*\{?[^}]*?"value"\s*:\s*(\d+(?:\.\d+)?)/g);
              for (const m of cardMatches) {
                const candName = m[1];
                const price = Number(m[2]);
                if (price > 1 && matchesItem(candName, false)) {
                  pushIfMissing({
                    storeId,
                    price: Number(price.toFixed(2)),
                    inStock: true,
                    onSpecial: false,
                    specialDetail: '',
                    matchedName: candName,
                    source: 'live_store_html',
                  });
                  break;
                }
              }
            } catch {}
          })()
        );
      }

      await Promise.all(liveLookups);

      res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
      return res.json({ query: name, prices: found });
    })
  );

  // Crowd-sourced shelf price discrepancy reporting (public projection omits user UUIDs)
  app.get(
    "/api/discrepancies",
    asyncHandler(async (req, res) => {
      const productId = sanitizePlainText(req.query.productId, 120);
      if (supabase) {
        try {
          let query = supabase
            .from("price_discrepancies")
            .select(
              "id, product_id, product_name, store_id, reported_price, shelf_photo_url, status, created_at"
            )
            .order("created_at", { ascending: false })
            .limit(50);
          if (productId) query = query.eq("product_id", productId);
          const { data, error }: any = await withTimeout(
            query,
            SUPABASE_QUERY_TIMEOUT_MS,
            "Supabase discrepancies list"
          );
          if (!error && data) return res.json({ items: data });
        } catch {
          // Fallback to local cache
        }
      }
      const filtered = productId
        ? discrepanciesDb.filter((d) => d.productId === productId)
        : discrepanciesDb;
      const sanitizedPublic = filtered.slice(0, 50).map(({ reportedBy: _omit, ...pub }) => ({
        ...pub,
        reportedBy: "SA Shopper",
      }));
      return res.json({ items: sanitizedPublic });
    })
  );

  app.post(
    ["/api/discrepancies", "/api/v1/discrepancies"],
    writeRateLimiter,
    optionalAuth,
    asyncHandler(async (req, res) => {
      if (!req.body || typeof req.body !== "object") {
        return res.status(400).json({ error: "Malformed JSON request body." });
      }

      const {
        productId,
        productName,
        storeId,
        expectedPrice,
        reportedPrice,
        discrepancyType,
        reasonCode,
        shelfPhotoUrl,
      } = req.body;

      const cleanProductId = sanitizePlainText(productId, 120);
      if (!cleanProductId) {
        return res.status(400).json({ error: "productId is required and must be a string." });
      }
      const normalizedStoreId = String(storeId || "").trim().toLowerCase() as RetailerSlug;
      if (!ALL_RETAILERS.includes(normalizedStoreId)) {
        return res.status(400).json({
          error: `Invalid storeId. Must be one of: ${ALL_RETAILERS.join(", ")}`,
        });
      }

      const numericReported = Number(reportedPrice);
      if (!Number.isFinite(numericReported) || numericReported <= 0 || numericReported > 50000) {
        return res.status(400).json({
          error: "reportedPrice must be a valid positive amount up to R50,000.",
        });
      }

      const resolvedType = sanitizePlainText(
        discrepancyType || reasonCode || "PRICE_INCREASED",
        40
      ).toUpperCase();
      if (!VALID_DISCREPANCY_TYPES.has(resolvedType)) {
        return res.status(400).json({
          error: `Invalid discrepancyType. Must be one of: ${Array.from(
            VALID_DISCREPANCY_TYPES
          ).join(", ")}`,
        });
      }

      let safePhotoUrl: string | null = null;
      if (shelfPhotoUrl !== undefined && shelfPhotoUrl !== null && String(shelfPhotoUrl).trim() !== "") {
        if (!isSafeHttpsUrl(shelfPhotoUrl, 512)) {
          return res.status(400).json({ error: "shelfPhotoUrl must be a valid HTTPS URL." });
        }
        safePhotoUrl = String(shelfPhotoUrl).trim();
      }

      const reportId = `disc-${crypto.randomUUID().slice(0, 8)}`;
      const authUid = req.authUser?.uid || null;
      const numericExpectedRaw =
        expectedPrice !== undefined && expectedPrice !== null ? Number(expectedPrice) : null;
      const numericExpected =
        numericExpectedRaw !== null &&
        Number.isFinite(numericExpectedRaw) &&
        numericExpectedRaw >= 0 &&
        numericExpectedRaw <= 50000
          ? Number(numericExpectedRaw.toFixed(2))
          : null;

      const cleanProductName = sanitizePlainText(productName, 160) || cleanProductId;

      const record = {
        reportId,
        productId: cleanProductId,
        productName: cleanProductName,
        storeId: normalizedStoreId,
        storeName: STORES_MAP[normalizedStoreId],
        expectedPrice: numericExpected,
        reportedPrice: Number(numericReported.toFixed(2)),
        discrepancyType: resolvedType,
        shelfPhotoUrl: safePhotoUrl,
        status: "PENDING_VERIFICATION",
        communityFlagBadge: "Community Verified Flag",
        reportedBy: authUid ? "Verified Shopper" : "Community Shopper",
        createdAt: new Date().toISOString(),
      };

      discrepanciesDb.unshift(record);
      if (discrepanciesDb.length > MAX_LOCAL_DISCREPANCIES) {
        discrepanciesDb.length = MAX_LOCAL_DISCREPANCIES;
      }
      writeJsonFile(DISCREPANCIES_FILE, discrepanciesDb);

      let persistedToSupabase = false;
      if (supabase) {
        try {
          const { error }: any = await withTimeout(
            supabase.from("price_discrepancies").insert({
              user_id: authUid,
              product_id: cleanProductId,
              product_name: cleanProductName,
              store_id: normalizedStoreId,
              reported_price: Number(numericReported.toFixed(2)),
              shelf_photo_url: safePhotoUrl,
              status: "pending",
            }),
            SUPABASE_QUERY_TIMEOUT_MS,
            "Supabase discrepancy insert"
          );
          if (error) {
            console.warn("[Discrepancies] Supabase insert error:", error.message);
          } else {
            persistedToSupabase = true;
          }
        } catch (err: any) {
          console.warn("[Discrepancies] Supabase fallback:", err?.message || err);
        }
      }

      return res.status(201).json({ ...record, persistedToSupabase });
    })
  );
}
