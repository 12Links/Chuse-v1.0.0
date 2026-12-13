import crypto from "crypto";
import fs from "fs";
import http from "http";
import path from "path";

async function main() {
  // Run in isolated offline test mode so tests never mutate production Supabase data
  process.env.SUPABASE_JWT_SECRET = "test-super-secret-jwt-key-for-chuse-backend-suite";
  process.env.INGEST_API_KEY = "test-ingest-api-key-for-chuse-backend-suite";
  process.env.NODE_ENV = "production";
  process.env.VERCEL = "1";
  process.env.SUPABASE_URL = "";
  process.env.VITE_SUPABASE_URL = "";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "";
  process.env.GEMINI_API_KEY = "";

  const { app } = await import("../api/index.js");
  const { getCatalogList } = await import("../api/_lib/context.js");
  const { sanitizePostgrestTerm } = await import("../api/_lib/security.js");

  function signJwt(payload: Record<string, any>, secret: string, alg = "HS256"): string {
    const header = Buffer.from(JSON.stringify({ alg, typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const sig = crypto.createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
    return `${header}.${body}.${sig}`;
  }

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const port = (server.address() as any).port;
  const base = `http://127.0.0.1:${port}`;

  let passed = 0;
  let failed = 0;
  function assert(cond: boolean, label: string, detail?: any) {
    if (cond) {
      console.log(`PASS: ${label}`);
      passed++;
    } else {
      console.error(`FAIL: ${label}`, detail ?? "");
      failed++;
    }
  }

  try {
    const catalog = getCatalogList();
    const sampleProduct = catalog.find((p) => p.barcode && p.barcode.length >= 8 && p.prices?.length >= 2) || catalog[0];

    // 1. Health, Request-ID & Security Headers
    const healthRes = await fetch(`${base}/api/health`);
    const healthJson: any = await healthRes.json();
    assert(healthRes.status === 200 && healthJson.status === "ok", "GET /api/health returns 200 ok");
    assert(Boolean(healthRes.headers.get("x-request-id")), "X-Request-Id header is attached");
    assert(healthRes.headers.get("x-powered-by") === null, "X-Powered-By header is stripped");
    assert(healthRes.headers.get("x-content-type-options") === "nosniff", "X-Content-Type-Options: nosniff");
    assert(healthRes.headers.get("x-frame-options") === "DENY", "X-Frame-Options: DENY");
    assert(healthJson.catalogCount === catalog.length, "Health reports exact catalogCount");

    // 2. Unknown API route & Malformed JSON
    const notFoundRes = await fetch(`${base}/api/non-existent-route`);
    const notFoundJson: any = await notFoundRes.json();
    assert(notFoundRes.status === 404 && Boolean(notFoundJson.requestId), "Unknown /api/* returns structured JSON 404");

    const badJsonRes = await fetch(`${base}/api/products/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json",
    });
    assert(badJsonRes.status === 400, "Malformed JSON returns clean 400");

    // 3. Vercel-safe GET /api/products payload size (< 4.5MB) & fast indexed search
    const prodRes = await fetch(`${base}/api/products`);
    const prodBuf = Buffer.from(await prodRes.arrayBuffer());
    assert(prodRes.status === 200, "GET /api/products returns 200");
    assert(
      prodBuf.length < 4 * 1024 * 1024,
      `Unpaginated GET /api/products stays below Vercel 4.5MB limit (${(prodBuf.length / 1024).toFixed(1)} KB)`
    );
    assert(
      Number(prodRes.headers.get("x-catalog-total")) === catalog.length,
      "X-Catalog-Total header exposes full catalog count"
    );

    const t0 = Date.now();
    const pagedRes = await fetch(`${base}/api/products?paginated=1&q=milk&limit=10`);
    const pagedMs = Date.now() - t0;
    const pagedJson: any = await pagedRes.json();
    assert(
      pagedRes.status === 200 && Array.isArray(pagedJson.items) && pagedJson.items.length <= 10 && pagedJson.catalogTotal === catalog.length,
      `Paginated indexed search works (${pagedMs}ms, matched ${pagedJson.total})`
    );

    // 4. Barcode lookup rejects short noise (< 6 chars) and resolves real barcodes in O(1)
    const shortBarcodeRes = await fetch(`${base}/api/barcode/1`);
    assert(shortBarcodeRes.status === 404, "Short 1-char barcode does not false-match random SKU");

    if (sampleProduct?.barcode) {
      const realBarcodeRes = await fetch(`${base}/api/barcode/${encodeURIComponent(sampleProduct.barcode)}`);
      const realBarcodeJson: any = await realBarcodeRes.json();
      assert(realBarcodeRes.status === 200 && realBarcodeJson.id === sampleProduct.id, "Real barcode resolves to exact SKU");
    }

    // 5. Optimizer duplicate consolidation + case-insensitive excludedStores
    const optDupRes = await fetch(`${base}/api/optimize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [
          { productId: sampleProduct.id, quantity: 1 },
          { productId: sampleProduct.id, quantity: 2 },
        ],
        excludedStores: ["Checkers"],
      }),
    });
    const optSingleRes = await fetch(`${base}/api/optimize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{ productId: sampleProduct.id, quantity: 3 }],
        excludedStores: ["checkers"],
      }),
    });
    const optDup: any = await optDupRes.json();
    const optSingle: any = await optSingleRes.json();
    assert(
      optDupRes.status === 200 &&
        optDup.splitStoreBest?.total === optSingle.splitStoreBest?.total &&
        optDup.splitStoreBest?.allocations?.length === 1 &&
        optDup.splitStoreBest?.allocations?.[0]?.quantity === 3 &&
        optDup.splitStoreBest?.allocations?.[0]?.storeId !== "checkers",
      "Optimizer consolidates duplicate SKUs and handles case-insensitive excludedStores"
    );

    // 6. Reverse geocode, forward search & nearby stores reject invalid params
    const emptyGeoRes = await fetch(`${base}/api/location/reverse?lat=&lng=`);
    assert(emptyGeoRes.status === 400, "Empty lat/lng rejected with 400 (no 0,0 coercion)");

    const badNearbyRes = await fetch(`${base}/api/stores/nearby?lat=&lng=`);
    assert(badNearbyRes.status === 400, "GET /api/stores/nearby rejects empty lat/lng with 400");

    const shortSearchRes = await fetch(`${base}/api/location/search?q=a`);
    assert(shortSearchRes.status === 400, "GET /api/location/search rejects 1-char query with 400");

    // 7. Ingest endpoint handles duplicate (productId, storeId) cleanly and updates O(1) index
    const unauthIngest = await fetch(`${base}/api/internal/ingest-prices`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: "test", runId: "r1", items: [] }),
    });
    assert(unauthIngest.status === 401, "Unauthenticated /api/internal/ingest-prices rejected with 401");

    const ingestRes = await fetch(`${base}/api/internal/ingest-prices`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.INGEST_API_KEY!,
      },
      body: JSON.stringify({
        source: "reliability-test",
        runId: "run-test-1",
        items: [
          { productId: "sku-reliability-test", name: "Test Milk 1L", storeId: "checkers", priceZar: 24.99 },
          { productId: "sku-reliability-test", name: "Test Milk 1L", storeId: "checkers", priceZar: 22.99 },
          { productId: "sku-reliability-test", name: "Test Milk 1L", storeId: "pnp", priceZar: 25.5 },
        ],
      }),
    });
    const ingestJson: any = await ingestRes.json();
    assert(ingestRes.status === 200 && ingestJson.acceptedCount === 3, "Ingest accepts valid batch with duplicate store rows");

    const lookupNew = await fetch(`${base}/api/products/sku-reliability-test/compare-stores`);
    const lookupNewJson: any = await lookupNew.json();
    assert(
      lookupNew.status === 200 &&
        lookupNewJson.stores?.length === 2 &&
        lookupNewJson.stores[0].storeId === "checkers" &&
        lookupNewJson.stores[0].price === 22.99,
      "Ingested SKU immediately queryable via O(1) index and sorted cheapest-first"
    );

    // 8. CORS, JWT Security, Magic Bytes, PostgREST Injection, Prod OTP Protection
    const evilPreflight = await fetch(`${base}/api/health`, {
      method: "OPTIONS",
      headers: { Origin: "https://evil-attacker.vercel.app" },
    });
    assert(evilPreflight.status === 403, "Evil *.vercel.app preflight rejected with 403");

    const goodPreflight = await fetch(`${base}/api/health`, {
      method: "OPTIONS",
      headers: { Origin: "https://chuse-chi.vercel.app" },
    });
    assert(
      goodPreflight.status === 204 &&
        goodPreflight.headers.get("access-control-allow-origin") === "https://chuse-chi.vercel.app",
      "Trusted production origin preflight succeeds"
    );

    const forgedJwt = signJwt({ sub: "victim-uuid", exp: Math.floor(Date.now() / 1000) + 3600 }, "wrong-secret");
    assert(
      (await fetch(`${base}/api/v1/users/me`, { headers: { Authorization: `Bearer ${forgedJwt}` } })).status === 401,
      "Forged JWT rejected with 401"
    );

    const expiredJwt = signJwt(
      { sub: "user-1", email: "u@chuse.co.za", exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.SUPABASE_JWT_SECRET!
    );
    assert(
      (await fetch(`${base}/api/v1/basket`, { headers: { Authorization: `Bearer ${expiredJwt}` } })).status === 401,
      "Expired JWT rejected with 401"
    );

    const validJwt = signJwt(
      { sub: "real-user-42", email: "real@chuse.co.za", exp: Math.floor(Date.now() / 1000) + 3600 },
      process.env.SUPABASE_JWT_SECRET!
    );

    const regRes = await fetch(`${base}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${validJwt}` },
      body: JSON.stringify({ uid: "spoofed-victim", email: "spoofed@evil.com", displayName: "Real User" }),
    });
    const regJson: any = await regRes.json();
    assert(
      regRes.status === 200 && regJson.user?.uid === "real-user-42" && regJson.user?.email === "real@chuse.co.za",
      "Register binds strictly to verified JWT sub & email"
    );

    const spoofVerifyRes = await fetch(`${base}/api/v1/users/me`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${validJwt}` },
      body: JSON.stringify({
        loyaltyCardDetails: {
          checkers: { maskedLast4: "1234", verified: true, verificationStatus: "verified" },
        },
      }),
    });
    const spoofVerifyJson: any = await spoofVerifyRes.json();
    assert(
      spoofVerifyRes.status === 200 && spoofVerifyJson.loyaltyCardDetails?.checkers?.verified === false,
      "PUT /api/v1/users/me blocks self-verifying loyalty cards"
    );

    const fakePng = `data:image/png;base64,${Buffer.from("<script>alert(1)</script>").toString("base64")}`;
    assert(
      (
        await fetch(`${base}/api/v1/users/me/avatar`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${validJwt}` },
          body: JSON.stringify({ imageDataUrl: fakePng }),
        })
      ).status === 400,
      "Fake PNG avatar rejected by magic-byte check"
    );

    const cleaned = sanitizePostgrestTerm("milk%,id.eq.1),name.ilike.%hack");
    assert(
      !cleaned.includes(",") && !cleaned.includes("(") && !cleaned.includes("%") && !cleaned.includes("."),
      "PostgREST filter metacharacters stripped"
    );

    const aiFallbackRes = await fetch(`${base}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "help me split my basket", province: "KwaZulu-Natal" }),
    });
    const aiFallbackJson: any = await aiFallbackRes.json();
    assert(
      aiFallbackRes.status === 200 && aiFallbackJson.source === "deterministic-fallback" && Boolean(aiFallbackJson.reply),
      "AI planner degrades cleanly to deterministic fallback without Gemini key"
    );

    console.log(`\nBackend Reliability & Security Suite: ${passed} passed, ${failed} failed`);
    process.exitCode = failed > 0 ? 1 : 0;
  } finally {
    server.close();
    // Ensure no local test files are left behind
    for (const f of ["local_users.json", "local_baskets.json", "local_discrepancies.json"]) {
      const p = path.join(process.cwd(), f);
      if (fs.existsSync(p)) {
        try { fs.unlinkSync(p); } catch {}
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
