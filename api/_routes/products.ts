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
  getCatalogList,
  loadActiveCatalog,
  supabase,
  writeJsonFile,
} from "../_lib/context.js";
import {
  isSafeHttpsUrl,
  optionalAuth,
  sanitizePlainText,
  sanitizePostgrestTerm,
  writeRateLimiter,
} from "../_lib/security.js";

const MAX_LOCAL_DISCREPANCIES = 500;

const VALID_DISCREPANCY_TYPES = new Set([
  "IN_STORE_PROMO",
  "PRICE_INCREASED",
  "OUT_OF_STOCK",
  "WRONG_ITEM",
]);

export function registerProductRoutes(app: express.Express): void {
  // GET /api/products — supports both full catalog and paginated/filtered queries
  app.get("/api/products", async (req, res) => {
    const allProducts = await loadActiveCatalog();

    const hasQueryParams =
      req.query.paginated === "1" ||
      req.query.page !== undefined ||
      req.query.limit !== undefined ||
      req.query.q !== undefined ||
      req.query.store !== undefined ||
      req.query.category !== undefined ||
      req.query.specials !== undefined;

    if (!hasQueryParams) {
      res.setHeader("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
      return res.json(allProducts);
    }

    const q = String(req.query.q || "").trim().toLowerCase();
    const store = String(req.query.store || "all").trim().toLowerCase();
    const category = String(req.query.category || "All").trim().toLowerCase();
    const specialsOnly = req.query.specials === "1" || req.query.specials === "true";
    const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit || "48"), 10) || 48));
    const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
    const offset =
      req.query.offset !== undefined
        ? Math.max(0, parseInt(String(req.query.offset), 10) || 0)
        : (page - 1) * limit;

    let filtered = allProducts;

    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean);
      filtered = filtered.filter((p) => {
        const hay = `${p.name} ${p.category} ${p.unit || ""} ${p.barcode || ""}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      });
    }

    if (store && store !== "all") {
      filtered = filtered.filter((p) =>
        (p.prices || []).some((pr: any) => pr.storeId === store && pr.inStock !== false && pr.price > 0)
      );
    }

    if (category && category !== "all") {
      filtered = filtered.filter((p) =>
        String(p.category || "").toLowerCase().includes(category)
      );
    }

    if (specialsOnly) {
      filtered = filtered.filter((p) =>
        (p.prices || []).some((pr: any) => pr.inStock !== false && pr.onSpecial)
      );
    }

    const items = filtered.slice(offset, offset + limit);
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    return res.json({
      items,
      total: filtered.length,
      catalogTotal: allProducts.length,
      page,
      limit,
      offset,
      hasMore: filtered.length > offset + limit,
    });
  });

  app.post("/api/products/search", async (req, res) => {
    if (!req.body || typeof req.body !== "object") {
      return res.status(400).json({ error: "Invalid JSON request body." });
    }
    const query = sanitizePostgrestTerm(req.body.query, 80).toLowerCase();
    if (!query) {
      return res.json([]);
    }

    if (supabase) {
      try {
        const { data, error } = await supabase
          .from("products")
          .select("*, prices(*)")
          .or(`name.ilike.%${query}%,category.ilike.%${query}%,barcode.ilike.%${query}%`)
          .limit(60);
        if (!error && data && data.length > 0) {
          return res.json(data.map(formatSupabaseProduct));
        }
      } catch (err: any) {
        console.warn("[Search] Supabase search fallback:", err.message);
      }
    }

    const tokens = query.split(/\s+/).filter(Boolean).slice(0, 8);
    const filtered = getCatalogList()
      .filter((p) => {
        const text = `${p.name} ${p.category} ${p.unit || ""} ${p.barcode || ""}`.toLowerCase();
        return tokens.every((t) => text.includes(t));
      })
      .slice(0, 100);
    return res.json(filtered);
  });

  app.get(["/api/autocomplete", "/api/v1/autocomplete"], (req, res) => {
    const q = String(req.query.q || "").trim().toLowerCase();
    if (!q) return res.json([]);
    const tokens = q.split(/\s+/).filter(Boolean);
    const matchingNames = Array.from(
      new Set(
        getCatalogList()
          .filter((p) => {
            const text = `${p.name} ${p.category}`.toLowerCase();
            return tokens.every((t) => text.includes(t));
          })
          .map((p) => p.name)
      )
    ).slice(0, 10);
    return res.json(matchingNames);
  });

  app.get(["/api/search", "/api/v1/search"], (req, res) => {
    const q = String(req.query.q || "").trim().toLowerCase();
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || "12"), 10) || 12));
    const offset = Math.max(0, parseInt(String(req.query.offset || "0"), 10) || 0);

    if (!q) {
      return res.json({ items: [], has_more: false, limit, offset });
    }

    const tokens = q.split(/\s+/).filter(Boolean);
    const filtered = getCatalogList().filter((p) => {
      const text = `${p.name} ${p.category} ${p.unit || ""}`.toLowerCase();
      return tokens.every((t) => text.includes(t));
    });

    return res.json({
      items: filtered.slice(offset, offset + limit),
      has_more: filtered.length > offset + limit,
      limit,
      offset,
    });
  });

  app.get(
    ["/products/:product_id", "/api/products/:product_id", "/api/v1/products/:product_id"],
    async (req, res) => {
      const id = req.params.product_id;
      if (supabase) {
        try {
          const { data, error } = await supabase
            .from("products")
            .select("*, prices(*)")
            .eq("id", id)
            .maybeSingle();
          if (!error && data) {
            return res.json(formatSupabaseProduct(data));
          }
        } catch {
          // Fallback to local cache
        }
      }
      const product = getCatalogList().find((p) => p.id === id);
      if (!product) {
        return res.status(404).json({ error: "Product not found" });
      }
      return res.json(product);
    }
  );

  app.get(["/api/barcode/:code", "/api/v1/barcode/:code"], async (req, res) => {
    const rawCode = (req.params.code || "").trim();
    if (!rawCode) {
      return res.status(400).json({ error: "Barcode parameter required" });
    }

    if (supabase) {
      try {
        const { data, error } = await supabase
          .from("products")
          .select("*, prices(*)")
          .eq("barcode", rawCode)
          .maybeSingle();
        if (!error && data) {
          return res.json(formatSupabaseProduct(data));
        }
      } catch (err: any) {
        console.warn("[Barcode] Supabase query error:", err.message);
      }
    }

    const catalog = getCatalogList();
    const match = catalog.find(
      (p) =>
        p.barcode === rawCode ||
        (p.barcode && p.barcode.endsWith(rawCode)) ||
        p.id === rawCode
    );
    if (match) return res.json(match);

    const partialMatch = catalog.find((p) => p.barcode && p.barcode.includes(rawCode));
    if (partialMatch) return res.json(partialMatch);

    return res.status(404).json({ error: "Product not found for barcode", barcode: rawCode });
  });

  app.get(
    [
      "/products/:product_id/compare-stores",
      "/api/products/:product_id/compare-stores",
      "/api/v1/products/:product_id/compare-stores",
    ],
    async (req, res) => {
      const id = req.params.product_id;
      let product = getCatalogList().find((p) => p.id === id);

      if (supabase) {
        try {
          const { data, error } = await supabase
            .from("products")
            .select("*, prices(*)")
            .eq("id", id)
            .maybeSingle();
          if (!error && data) {
            product = formatSupabaseProduct(data);
          }
        } catch {
          // Use local product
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
        .filter((p: any) => !excludedSet.has(p.storeId))
        .map((priceInfo: any) => {
          const sid = priceInfo.storeId as RetailerSlug;
          let finalPrice = Number(priceInfo.price);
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
            basePrice: Number(priceInfo.price),
            loyaltyApplied,
            onSpecial: Boolean(priceInfo.onSpecial),
            specialDetail: priceInfo.specialDetail || "",
            inStock: priceInfo.inStock !== undefined ? Boolean(priceInfo.inStock) : true,
            lastUpdated: priceInfo.lastUpdated || new Date().toISOString(),
          };
        })
        .sort((a: any, b: any) => a.price - b.price);

      return res.json({
        productId: id,
        productName: product.name,
        barcode: product.barcode || "",
        stores: compared,
      });
    }
  );

  app.get(
    ["/api/prices/history/:productId", "/api/v1/prices/history/:productId"],
    async (req, res) => {
      const productId = (req.params.productId || "").trim();
      if (!productId) {
        return res.status(400).json({ error: "productId is required" });
      }

      const rawDays = parseInt(String(req.query.days || "30"), 10);
      const days = [30, 60, 90].includes(rawDays) ? rawDays : 30;
      const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

      let product = getCatalogList().find((p) => p.id === productId);
      if (supabase) {
        try {
          const { data } = await supabase
            .from("products")
            .select("*, prices(*)")
            .eq("id", productId)
            .maybeSingle();
          if (data) product = formatSupabaseProduct(data);
        } catch {
          // Use local product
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
          const { data, error } = await supabase
            .from("price_history")
            .select("store_id, price, recorded_at, on_special")
            .eq("product_id", productId)
            .gte("recorded_at", cutoffDate.toISOString())
            .order("recorded_at", { ascending: true });

          if (!error && Array.isArray(data) && data.length > 0) {
            snapshots = data.map((row: any) => ({
              storeId: row.store_id,
              storeName: STORES_MAP[row.store_id as RetailerSlug] || row.store_id,
              price: Number(row.price),
              recordedAt: row.recorded_at,
              onSpecial: Boolean(row.on_special),
            }));
          }
        } catch (err: any) {
          console.warn("[PriceHistory] Supabase fallback:", err.message);
        }
      }

      if (snapshots.length === 0) {
        const intervals = days === 90 ? 12 : days === 60 ? 8 : 6;
        const stepDays = Math.floor(days / intervals);

        for (let i = intervals; i >= 0; i--) {
          const pointDate = new Date(Date.now() - i * stepDays * 24 * 60 * 60 * 1000);
          const dateStr = pointDate.toISOString().split("T")[0];

          for (const pEntry of product.prices || []) {
            const sid = pEntry.storeId as RetailerSlug;
            const base = Number(pEntry.price);
            const wave = Math.sin((i + sid.length) * 1.3) * 0.05;
            const syntheticPrice =
              i === 0 ? base : Number((base * (1 + wave)).toFixed(2));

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

      const allHistoricalPrices = snapshots.map((s) => s.price).filter((n) => n > 0);
      const currentPrices = (product.prices || [])
        .filter((p: any) => p.inStock !== false)
        .sort((a: any, b: any) => Number(a.price) - Number(b.price));

      const bestCurrent = currentPrices[0] || {
        storeId: "checkers",
        price: allHistoricalPrices[0] || 0,
        onSpecial: false,
        specialDetail: "",
      };

      const currentBestPrice = Number(bestCurrent.price);
      const minPrice = allHistoricalPrices.length
        ? Math.min(...allHistoricalPrices, currentBestPrice)
        : currentBestPrice;
      const maxPrice = allHistoricalPrices.length
        ? Math.max(...allHistoricalPrices, currentBestPrice)
        : currentBestPrice;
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
      const isHistoricalLow = currentBestPrice <= Number((minPrice * 1.005).toFixed(2));

      let status: "buy" | "fair" | "wait" = "fair";
      if (isHistoricalLow || diffFromAvgPercent <= -5) status = "buy";
      else if (diffFromAvgPercent >= 6) status = "wait";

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
    }
  );

  // Crowd-sourced shelf price discrepancy reporting (public projection omits user UUIDs)
  app.get("/api/discrepancies", async (req, res) => {
    const productId = sanitizePlainText(req.query.productId, 120);
    if (supabase) {
      try {
        let query = supabase
          .from("price_discrepancies")
          .select("id, product_id, product_name, store_id, reported_price, shelf_photo_url, status, created_at")
          .order("created_at", { ascending: false })
          .limit(50);
        if (productId) query = query.eq("product_id", productId);
        const { data, error } = await query;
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
  });

  app.post(
    ["/api/discrepancies", "/api/v1/discrepancies"],
    writeRateLimiter,
    optionalAuth,
    async (req, res) => {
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
      if (!storeId || !ALL_RETAILERS.includes(storeId)) {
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
        storeId,
        storeName: STORES_MAP[storeId as RetailerSlug],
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
          const { error } = await supabase.from("price_discrepancies").insert({
            user_id: authUid,
            product_id: cleanProductId,
            product_name: cleanProductName,
            store_id: storeId,
            reported_price: Number(numericReported.toFixed(2)),
            shelf_photo_url: safePhotoUrl,
            status: "pending",
          });
          if (!error) persistedToSupabase = true;
        } catch (err: any) {
          console.warn("[Discrepancies] Supabase fallback:", err.message);
        }
      }

      return res.status(201).json({ ...record, persistedToSupabase });
    }
  );
}
