import express from "express";
import { getCatalogList, supabase } from "./_lib/context.js";
import {
  corsMiddleware,
  readRateLimiter,
  securityHeadersMiddleware,
} from "./_lib/security.js";
import { registerProductRoutes } from "./_routes/products.js";
import { registerStoreRoutes } from "./_routes/stores.js";
import { registerAuthRoutes } from "./_routes/auth.js";
import { registerLoyaltyRoutes } from "./_routes/loyalty.js";
import { registerSyncRoutes } from "./_routes/sync.js";
import { registerAlertRoutes } from "./_routes/alerts.js";
import { registerOptimizerRoutes } from "./_routes/optimizer.js";
import { registerIngestRoutes } from "./_routes/ingest.js";

export const app = express();

// Hide framework fingerprint and trust first reverse-proxy hop (Vercel)
app.disable("x-powered-by");
app.set("trust proxy", 1);

// Defense-in-depth HTTP security headers and strict CORS allowlist
app.use(securityHeadersMiddleware);
app.use(corsMiddleware);
app.use("/api/", readRateLimiter);
app.use(express.json({ limit: "1mb", strict: true }));

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "chuse-bff-api",
    timestamp: new Date().toISOString(),
    catalogCount: getCatalogList().length,
    supabaseConnected: Boolean(supabase),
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

// Catch malformed JSON payloads cleanly without leaking stack traces
app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
    return res.status(400).json({ error: "Malformed JSON payload." });
  }
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ error: "Request payload exceeds maximum allowed size." });
  }
  return next(err);
});

export default app;
