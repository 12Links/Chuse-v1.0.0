import type express from "express";
import {
  ALL_RETAILERS,
  getProductById,
  RetailerSlug,
  supabase,
  upsertCatalogProducts,
} from "../_lib/context.js";
import { asyncHandler, withTimeout } from "../_lib/http.js";
import {
  isSafeHttpsUrl,
  sanitizePlainText,
  timingSafeEqualStr,
  writeRateLimiter,
} from "../_lib/security.js";

export interface IngestPriceRecord {
  productId: string;
  barcode?: string;
  name?: string;
  category?: string;
  unit?: string;
  imageUrl?: string;
  storeId: RetailerSlug;
  branchId?: string;
  pricingMode?: "IN_STORE" | "DELIVERY_APP";
  priceZar: number;
  promoPriceZar?: number;
  onSpecial?: boolean;
  specialDetail?: string;
  inStock?: boolean;
  observedAt?: string;
}

export interface IngestBatchPayload {
  source: string;
  runId: string;
  observedAt?: string;
  items: IngestPriceRecord[];
}

const MAX_BATCH_SIZE = 500;
const VALID_RETAILER_SET = new Set<string>(ALL_RETAILERS);
const SUPABASE_INGEST_TIMEOUT_MS = 8000;

function verifyIngestApiKey(req: express.Request, res: express.Response): boolean {
  const configuredKey = (process.env.INGEST_API_KEY || "").trim();
  if (!configuredKey) {
    res.status(503).json({
      error: "Ingestion endpoint is disabled until INGEST_API_KEY is configured.",
    });
    return false;
  }

  const headerKey = String(req.headers["x-api-key"] || "").trim();
  const authHeader = String(req.headers.authorization || "").trim();
  const bearerKey = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const candidate = headerKey || bearerKey;

  if (!candidate || !timingSafeEqualStr(candidate, configuredKey)) {
    res.status(401).json({ error: "Invalid or missing ingestion API key." });
    return false;
  }
  return true;
}

export function registerIngestRoutes(app: express.Express): void {
  app.get("/api/internal/ingest-prices/schema", (_req, res) => {
    res.json({
      contractVersion: "1.0.0",
      endpoint: "POST /api/internal/ingest-prices",
      auth: "Header x-api-key: <INGEST_API_KEY> or Authorization: Bearer <INGEST_API_KEY>",
      maxBatchSize: MAX_BATCH_SIZE,
      supportedRetailers: ALL_RETAILERS,
      payloadExample: {
        source: "go-price-worker",
        runId: "run-2026-12-06T02:00:00Z",
        observedAt: new Date().toISOString(),
        items: [
          {
            productId: "sku-milk-2l",
            barcode: "6001299011113",
            name: "Clover Full Cream Fresh Milk 2L",
            category: "Milk, Dairy & Eggs",
            unit: "2L",
            storeId: "checkers",
            branchId: "checkers-menlyn-maine",
            pricingMode: "IN_STORE",
            priceZar: 34.99,
            onSpecial: true,
            specialDetail: "Xtra Savings",
            inStock: true,
          },
        ],
      },
    });
  });

  app.post(
    "/api/internal/ingest-prices",
    writeRateLimiter,
    asyncHandler(async (req, res) => {
      if (!verifyIngestApiKey(req, res)) return;

      const body = req.body as Partial<IngestBatchPayload>;
      if (!body || typeof body !== "object") {
        return res.status(400).json({ error: "Expected JSON object body." });
      }
      if (!body.source || !body.runId || !Array.isArray(body.items)) {
        return res.status(400).json({
          error: "Fields `source`, `runId`, and `items[]` are required.",
        });
      }
      if (body.items.length === 0 || body.items.length > MAX_BATCH_SIZE) {
        return res.status(400).json({
          error: `items length must be between 1 and ${MAX_BATCH_SIZE}.`,
        });
      }

      const batchTimestamp = body.observedAt || new Date().toISOString();
      const errors: Array<{ index: number; error: string }> = [];
      const accepted: IngestPriceRecord[] = [];

      body.items.forEach((raw, index) => {
        if (!raw || typeof raw !== "object") {
          errors.push({ index, error: "Item must be an object." });
          return;
        }
        const productId = sanitizePlainText(raw.productId, 120);
        if (!productId) {
          errors.push({ index, error: "productId is required." });
          return;
        }
        const storeId = String(raw.storeId || "").trim().toLowerCase() as RetailerSlug;
        if (!VALID_RETAILER_SET.has(storeId)) {
          errors.push({
            index,
            error: `storeId must be one of: ${ALL_RETAILERS.join(", ")}`,
          });
          return;
        }
        const priceZar = Number(raw.priceZar);
        if (!Number.isFinite(priceZar) || priceZar <= 0 || priceZar > 50000) {
          errors.push({ index, error: "priceZar must be a positive number <= 50000." });
          return;
        }

        const safeImageUrl =
          raw.imageUrl && isSafeHttpsUrl(raw.imageUrl, 512) ? raw.imageUrl.trim() : undefined;

        accepted.push({
          ...raw,
          productId,
          storeId,
          name: raw.name ? sanitizePlainText(raw.name, 160) : undefined,
          category: raw.category ? sanitizePlainText(raw.category, 80) : undefined,
          unit: raw.unit ? sanitizePlainText(raw.unit, 40) : undefined,
          barcode: raw.barcode ? sanitizePlainText(raw.barcode, 32) : undefined,
          imageUrl: safeImageUrl,
          specialDetail: raw.specialDetail ? sanitizePlainText(raw.specialDetail, 120) : "",
          priceZar: Number(priceZar.toFixed(2)),
          onSpecial: Boolean(raw.onSpecial),
          inStock: raw.inStock !== false,
          observedAt: raw.observedAt || batchTimestamp,
        });
      });

      if (accepted.length === 0) {
        return res.status(422).json({
          status: "rejected",
          runId: body.runId,
          acceptedCount: 0,
          rejectedCount: errors.length,
          errors,
        });
      }

      // 1. Merge only touched SKUs via O(1) lookup (no 15,154-item deep clone!)
      const touchedMap = new Map<string, any>();

      for (const rec of accepted) {
        let existing = touchedMap.get(rec.productId);
        if (!existing) {
          const fromCatalog = getProductById(rec.productId);
          existing = fromCatalog
            ? { ...fromCatalog, prices: [...(fromCatalog.prices || [])] }
            : {
                id: rec.productId,
                name: rec.name || rec.productId,
                category: rec.category || "Pantry Staples",
                unit: rec.unit || "1 Unit",
                barcode: rec.barcode || "",
                imageUrl: rec.imageUrl || "",
                verifiedPackshot: Boolean(rec.imageUrl),
                isPopular: false,
                isAgeRestricted: rec.category === "Liquor",
                prices: [],
              };
          touchedMap.set(rec.productId, existing);
        }

        if (rec.name) existing.name = rec.name;
        if (rec.category) {
          existing.category = rec.category;
          existing.isAgeRestricted = rec.category === "Liquor";
        }
        if (rec.unit) existing.unit = rec.unit;
        if (rec.barcode) existing.barcode = rec.barcode;
        if (rec.imageUrl) {
          existing.imageUrl = rec.imageUrl;
          existing.verifiedPackshot = true;
        }

        const nextPriceObj = {
          storeId: rec.storeId,
          price: rec.priceZar,
          onSpecial: Boolean(rec.onSpecial),
          specialDetail: rec.specialDetail || "",
          inStock: rec.inStock !== false,
        };
        const idx = existing.prices.findIndex((p: any) => p.storeId === rec.storeId);
        if (idx >= 0) {
          existing.prices[idx] = nextPriceObj;
        } else {
          existing.prices.push(nextPriceObj);
        }
      }

      const touchedProducts = Array.from(touchedMap.values());
      upsertCatalogProducts(touchedProducts);

      // 2. Persist deduplicated batch to Supabase and check explicit { error } on every step
      let supabaseSynced = false;
      if (supabase) {
        try {
          const productRows = touchedProducts.map((p) => ({
            id: p.id,
            name: p.name,
            category: p.category,
            unit: p.unit,
            barcode: p.barcode || null,
            image_url: p.imageUrl || null,
            is_age_restricted: Boolean(p.isAgeRestricted),
          }));

          const { error: prodErr }: any = await withTimeout(
            supabase.from("products").upsert(productRows, { onConflict: "id" }),
            SUPABASE_INGEST_TIMEOUT_MS,
            "Supabase ingest products"
          );
          if (prodErr) {
            throw new Error(`products upsert failed: ${prodErr.message}`);
          }

          // Deduplicate (product_id, store_id) so Postgres ON CONFLICT never collides within one batch
          const dedupedPrices = new Map<string, any>();
          for (const rec of accepted) {
            dedupedPrices.set(`${rec.productId}:${rec.storeId}`, {
              product_id: rec.productId,
              store_id: rec.storeId,
              price: rec.priceZar,
              on_special: Boolean(rec.onSpecial),
              special_detail: rec.specialDetail || "",
              in_stock: rec.inStock !== false,
              last_updated: rec.observedAt || batchTimestamp,
            });
          }

          const { error: priceErr }: any = await withTimeout(
            supabase
              .from("prices")
              .upsert(Array.from(dedupedPrices.values()), { onConflict: "product_id,store_id" }),
            SUPABASE_INGEST_TIMEOUT_MS,
            "Supabase ingest prices"
          );
          if (priceErr) {
            throw new Error(`prices upsert failed: ${priceErr.message}`);
          }

          const historyRows = accepted.map((rec) => ({
            product_id: rec.productId,
            store_id: rec.storeId,
            price: rec.priceZar,
            on_special: Boolean(rec.onSpecial),
            recorded_at: rec.observedAt || batchTimestamp,
          }));
          const { error: histErr }: any = await withTimeout(
            supabase.from("price_history").insert(historyRows),
            SUPABASE_INGEST_TIMEOUT_MS,
            "Supabase ingest price_history"
          );
          if (histErr) {
            console.warn("[Ingest] price_history insert warning:", histErr.message);
          }

          supabaseSynced = true;
        } catch (err: any) {
          console.warn("[Ingest] Supabase persistence error:", err?.message || err);
        }
      }

      return res.status(200).json({
        status: errors.length > 0 ? "partial" : "ok",
        source: body.source,
        runId: body.runId,
        receivedAt: new Date().toISOString(),
        acceptedCount: accepted.length,
        rejectedCount: errors.length,
        supabaseSynced,
        errors: errors.slice(0, 25),
      });
    })
  );
}
