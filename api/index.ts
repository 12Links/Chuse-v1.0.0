import express from "express";
import { getCatalogCount, supabase } from "./_lib/context.js";
import {
  apiNotFoundHandler,
  asyncHandler,
  globalErrorHandler,
  requestIdMiddleware,
  withTimeout,
} from "./_lib/http.js";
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
import { registerSupportRoutes } from "./_routes/support.js";

export const app = express();

// Hide framework fingerprint and trust first reverse-proxy hop (Vercel)
app.disable("x-powered-by");
app.set("trust proxy", 1);

// Correlation ID, defense-in-depth HTTP security headers, strict CORS, and rate limiting
app.use(requestIdMiddleware);
app.use(securityHeadersMiddleware);
app.use(corsMiddleware);
app.use("/api/", readRateLimiter);
app.use(express.json({ limit: "1mb", strict: true }));

app.get(
  "/api/health",
  asyncHandler(async (req, res) => {
    let supabaseReachable: boolean | undefined;
    if (req.query.deep === "1" && supabase) {
      try {
        const { error }: any = await withTimeout(
          supabase.from("stores").select("id", { count: "exact", head: true }),
          2500,
          "Supabase health ping"
        );
        supabaseReachable = !error;
      } catch {
        supabaseReachable = false;
      }
    }

    res.json({
      status: supabaseReachable === false ? "degraded" : "ok",
      service: "chuse-bff-api",
      timestamp: new Date().toISOString(),
      uptimeSec: Math.round(process.uptime()),
      catalogCount: getCatalogCount(),
      supabaseConnected: Boolean(supabase),
      ...(supabaseReachable !== undefined ? { supabaseReachable } : {}),
      requestId: req.requestId,
    });
  })
);

registerProductRoutes(app);
registerStoreRoutes(app);
registerAuthRoutes(app);
registerLoyaltyRoutes(app);
registerSyncRoutes(app);
registerAlertRoutes(app);
registerOptimizerRoutes(app);
registerIngestRoutes(app);
registerSupportRoutes(app);

// Catch unknown /api/* routes cleanly as JSON (never fall through to HTML)
app.use("/api", apiNotFoundHandler);

// Global error handler (malformed JSON, oversized payload, unhandled async rejections)
app.use(globalErrorHandler);

export default app;
