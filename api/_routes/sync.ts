import type express from "express";
import {
  basketsDb,
  BASKETS_FILE,
  getCatalogList,
  supabase,
  writeJsonFile,
} from "../_lib/context.js";
import { authRateLimiter, requireAuth, sanitizePlainText } from "../_lib/security.js";

const MAX_BASKET_ITEMS = 200;

function sanitizeBasketItems(raw: unknown): Array<{ productId: string; quantity: number }> | null {
  if (!Array.isArray(raw)) return null;
  if (raw.length > MAX_BASKET_ITEMS) return null;

  const cleaned: Array<{ productId: string; quantity: number }> = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const productId = sanitizePlainText((entry as any).productId, 120);
    const quantity = Math.floor(Number((entry as any).quantity));
    if (!productId || !Number.isFinite(quantity) || quantity < 1 || quantity > 99) {
      continue;
    }
    cleaned.push({ productId, quantity });
  }
  return cleaned;
}

export function registerSyncRoutes(app: express.Express): void {
  app.get("/api/sync/status", (_req, res) => {
    res.json({
      success: true,
      lastSyncTime: new Date().toISOString(),
      catalogSize: getCatalogList().length,
      syncLogs: [
        "Express BFF pricing API active.",
        "7 South African supermarkets indexed (Woolworths, Checkers, PnP, Shoprite, SPAR, Food Lover's, Boxer).",
        supabase
          ? "Supabase database client connected."
          : "Running with local JSON catalog fallback.",
      ],
      schedule: "0 2 * * * (Every day at 02:00 via GitHub Actions)",
      status: "Healthy",
      version: "5.0.0-node",
      backend: supabase ? "Supabase (PostgreSQL)" : "Local In-Memory Cache Engine",
      supabaseConnected: Boolean(supabase),
    });
  });

  app.get("/api/v1/basket", authRateLimiter, requireAuth, async (req, res) => {
    const { uid } = req.authUser!;
    if (supabase) {
      try {
        const { data } = await supabase
          .from("baskets")
          .select("items, updated_at")
          .eq("user_id", uid)
          .maybeSingle();

        if (data && Array.isArray(data.items)) {
          return res.json({ items: data.items, updated_at: data.updated_at });
        }
      } catch (err: any) {
        console.warn("[Supabase] Get basket failed:", err.message);
      }
    }

    const items = basketsDb[uid] || [];
    return res.json({ items });
  });

  app.post("/api/v1/basket/sync", authRateLimiter, requireAuth, async (req, res) => {
    const { uid } = req.authUser!;
    const items = sanitizeBasketItems(req.body?.items ?? []);
    if (items === null) {
      return res.status(400).json({
        error: `items must be an array of at most ${MAX_BASKET_ITEMS} basket entries.`,
      });
    }

    basketsDb[uid] = items;
    writeJsonFile(BASKETS_FILE, basketsDb);

    if (supabase) {
      try {
        await supabase.from("baskets").upsert({
          user_id: uid,
          items,
          updated_at: new Date().toISOString(),
        });
      } catch (err: any) {
        console.warn("[Supabase] Basket sync failed:", err.message);
      }
    }

    return res.json({ status: "ok", items });
  });
}
