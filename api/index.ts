import express from "express";
import { getCatalogList, supabase } from "./_lib/context.js";
import { registerProductRoutes } from "./_routes/products.js";
import { registerStoreRoutes } from "./_routes/stores.js";
import { registerAuthRoutes } from "./_routes/auth.js";
import { registerLoyaltyRoutes } from "./_routes/loyalty.js";
import { registerSyncRoutes } from "./_routes/sync.js";
import { registerAlertRoutes } from "./_routes/alerts.js";
import { registerOptimizerRoutes } from "./_routes/optimizer.js";
import { registerIngestRoutes } from "./_routes/ingest.js";

export const app = express();

const ALLOWED_ORIGINS = new Set([
  "https://chuse-chi.vercel.app",
  "http://localhost:3000",
  "http://localhost:5173",
  "https://localhost",
  "capacitor://localhost",
]);

// CORS configured for Web, Vercel previews, and Capacitor Android/iOS WebViews
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (!origin || ALLOWED_ORIGINS.has(origin) || origin.endsWith(".vercel.app")) {
    res.setHeader("Access-Control-Allow-Origin", origin || "*");
  }
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-api-key");
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  next();
});
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "chuse-bff-api",
    timestamp: new Date().toISOString(),
    catalogCount: getCatalogList().length,
    supabaseConnected: Boolean(supabase),
    routes: [
      "products",
      "stores",
      "auth",
      "loyalty",
      "sync",
      "alerts",
      "optimizer",
      "ingest",
    ],
  });
});

registerProductRoutes(app);
registerStoreRoutes(app);
registerAuthRoutes(app);
registerLoyaltyRoutes(app);
registerSyncRoutes(app);
registerAlertRoutes(app);
registerOptimizerRoutes(app);
registerIngestRoutes(app);

export default app;
