import type express from "express";
import {
  basketsDb,
  BASKETS_FILE,
  getCatalogList,
  getUserIdFromRequest,
  supabase,
  writeJsonFile,
} from "../_lib/context.js";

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

  app.get("/api/v1/basket", async (req, res) => {
    const uid = getUserIdFromRequest(req);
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

  app.post("/api/v1/basket/sync", async (req, res) => {
    const uid = getUserIdFromRequest(req);
    const items = req.body?.items || [];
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
