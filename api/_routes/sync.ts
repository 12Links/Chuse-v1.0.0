import type express from "express";
import {
  basketsDb,
  BASKETS_FILE,
  getCatalogCount,
  supabase,
  writeJsonFile,
} from "../_lib/context.js";
import { asyncHandler, withTimeout } from "../_lib/http.js";
import { authRateLimiter, requireAuth, sanitizePlainText } from "../_lib/security.js";

const MAX_BASKET_ITEMS = 200;
const SUPABASE_BASKET_TIMEOUT_MS = 4000;

function sanitizeBasketItems(raw: unknown): Array<{ productId: string; quantity: number }> | null {
  if (!Array.isArray(raw)) return null;
  if (raw.length > MAX_BASKET_ITEMS) return null;

  const merged = new Map<string, number>();
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const productId = sanitizePlainText((entry as any).productId, 120);
    const quantity = Math.floor(Number((entry as any).quantity));
    if (!productId || !Number.isFinite(quantity) || quantity < 1 || quantity > 99) {
      continue;
    }
    merged.set(productId, Math.min(99, (merged.get(productId) || 0) + quantity));
  }
  return Array.from(merged.entries()).map(([productId, quantity]) => ({ productId, quantity }));
}

export function registerSyncRoutes(app: express.Express): void {
  app.get("/api/sync/status", (_req, res) => {
    res.json({
      success: true,
      lastSyncTime: new Date().toISOString(),
      catalogSize: getCatalogCount(),
      syncLogs: [
        "Express BFF pricing API active.",
        "7 South African supermarkets indexed (Woolworths, Checkers, PnP, Shoprite, SPAR, Food Lover's, Boxer).",
        supabase
          ? "Supabase database client connected."
          : "Running with local JSON catalog fallback.",
      ],
      schedule: "0 2 * * * (Every day at 02:00 via GitHub Actions)",
      status: "Healthy",
      version: "5.1.0-node",
      backend: supabase ? "Supabase (PostgreSQL)" : "Local In-Memory Cache Engine",
      supabaseConnected: Boolean(supabase),
    });
  });

  app.get(
    "/api/v1/basket",
    authRateLimiter,
    requireAuth,
    asyncHandler(async (req, res) => {
      const { uid } = req.authUser!;
      if (supabase) {
        try {
          const { data, error }: any = await withTimeout(
            supabase.from("baskets").select("items, updated_at").eq("user_id", uid).maybeSingle(),
            SUPABASE_BASKET_TIMEOUT_MS,
            "Supabase basket read"
          );

          if (error) {
            console.warn("[Supabase] Get basket error:", error.message);
          } else if (data && Array.isArray(data.items)) {
            return res.json({ items: data.items, updated_at: data.updated_at });
          }
        } catch (err: any) {
          console.warn("[Supabase] Get basket fallback:", err?.message || err);
        }
      }

      const items = basketsDb[uid] || [];
      return res.json({ items });
    })
  );

  app.post(
    "/api/v1/basket/sync",
    authRateLimiter,
    requireAuth,
    asyncHandler(async (req, res) => {
      const { uid } = req.authUser!;
      const items = sanitizeBasketItems(req.body?.items ?? []);
      if (items === null) {
        return res.status(400).json({
          error: `items must be an array of at most ${MAX_BASKET_ITEMS} basket entries.`,
        });
      }

      basketsDb[uid] = items;
      writeJsonFile(BASKETS_FILE, basketsDb);

      let supabaseSynced = false;
      if (supabase) {
        try {
          const { error }: any = await withTimeout(
            supabase.from("baskets").upsert({
              user_id: uid,
              items,
              updated_at: new Date().toISOString(),
            }),
            SUPABASE_BASKET_TIMEOUT_MS,
            "Supabase basket upsert"
          );
          if (error) {
            console.warn("[Supabase] Basket sync error:", error.message);
          } else {
            supabaseSynced = true;
          }
        } catch (err: any) {
          console.warn("[Supabase] Basket sync fallback:", err?.message || err);
        }
      }

      return res.json({ status: "ok", items, supabaseSynced });
    })
  );
}
