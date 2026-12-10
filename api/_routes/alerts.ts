import type express from "express";
import { getCatalogList, RetailerSlug, STORES_MAP } from "../_lib/context.js";
import {
  sanitizePlainText,
  sanitizeRetailerFlags,
  writeRateLimiter,
} from "../_lib/security.js";

export function registerAlertRoutes(app: express.Express): void {
  app.post("/api/v1/notifications/test-alert", writeRateLimiter, (req, res) => {
    const rawProvince = req.body?.province;
    const province = sanitizePlainText(rawProvince, 64) || "Gauteng";
    const loyaltyCards = sanitizeRetailerFlags(req.body?.loyaltyCards);
    const activeStores = Object.entries(loyaltyCards)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([k]) => k);

    const productsList = getCatalogList();
    let matchedProduct: any = null;
    let matchedPrice: any = null;

    for (const prod of productsList) {
      const promo = (prod.prices || []).find(
        (p: any) =>
          p.onSpecial &&
          p.inStock !== false &&
          (activeStores.length === 0 || activeStores.includes(p.storeId))
      );
      if (promo) {
        matchedProduct = prod;
        matchedPrice = promo;
        break;
      }
    }

    if (!matchedProduct && productsList.length > 0) {
      matchedProduct = productsList[0];
      matchedPrice = (matchedProduct.prices || [])[0];
    }

    const storeName = matchedPrice
      ? STORES_MAP[matchedPrice.storeId as RetailerSlug] || matchedPrice.storeId
      : "Checkers";
    const priceStr = matchedPrice ? `R${Number(matchedPrice.price).toFixed(2)}` : "R34.99";
    const specialTag = matchedPrice?.specialDetail ? ` (${matchedPrice.specialDetail})` : "";

    return res.json({
      status: "dispatched",
      timestamp: new Date().toISOString(),
      province,
      title: `chuse. Price Drop — ${province}`,
      body: `${matchedProduct?.name || "Clover Full Cream Milk 2L"} is now ${priceStr} at ${storeName}${specialTag}.`,
      storeId: matchedPrice?.storeId || "checkers",
      productId: matchedProduct?.id || "sku-milk-2l",
    });
  });
}
