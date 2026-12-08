import express from "express";
import { geocodeRateLimiter } from "../_lib/security.js";

const reverseGeoCache = new Map<
  string,
  { data: Record<string, any>; expiresAt: number }
>();

const SA_PROVINCE_NORMALIZE: Record<string, string> = {
  gauteng: "Gauteng",
  "kwazulu-natal": "KwaZulu-Natal",
  "kwazulu natal": "KwaZulu-Natal",
  "western cape": "Western Cape",
  "eastern cape": "Eastern Cape",
  "free state": "Free State",
  limpopo: "Limpopo",
  mpumalanga: "Mpumalanga",
  "north west": "North West",
  "northern cape": "Northern Cape",
};

function normalizeSaProvince(raw: string | undefined | null): string {
  if (!raw) return "";
  const cleaned = String(raw).trim().toLowerCase().replace(/\s+province$/, "");
  return SA_PROVINCE_NORMALIZE[cleaned] || String(raw).trim();
}

export function registerStoreRoutes(app: express.Express): void {
  app.get("/api/location/reverse", geocodeRateLimiter, async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return res.status(400).json({ ok: false, error: "Invalid lat/lng coordinates." });
    }

    const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
    const cached = reverseGeoCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json(cached.data);
    }

    try {
      const nominatimUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat.toFixed(6)
      )}&lon=${encodeURIComponent(lng.toFixed(6))}&zoom=18&addressdetails=1&accept-language=en`;

      const resp = await fetch(nominatimUrl, {
        headers: {
          "User-Agent": "ChuseSA-LocationEngine/1.0 (https://chuse-chi.vercel.app)",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(4000),
      });

      if (!resp.ok) {
        return res.json({ ok: false, source: "unavailable" });
      }

      const raw: any = await resp.json();
      const addr = raw?.address || {};

      const road = addr.road || addr.pedestrian || addr.residential || addr.footway || "";
      const houseNo = addr.house_number || "";
      const street = [houseNo, road].filter(Boolean).join(" ").trim();

      const suburb =
        addr.suburb ||
        addr.neighbourhood ||
        addr.quarter ||
        addr.residential ||
        addr.village ||
        addr.town ||
        addr.city_district ||
        addr.city ||
        "";

      const city =
        addr.city ||
        addr.town ||
        addr.municipality ||
        addr.county ||
        addr.state_district ||
        suburb;

      const province = normalizeSaProvince(addr.state || addr.region || "");
      const postalCode = String(addr.postcode || "").trim();
      const countryCode = String(addr.country_code || "").toLowerCase();

      const displayParts = [street, suburb, city].filter(Boolean);
      const uniqueParts = displayParts.filter(
        (part, idx) =>
          displayParts.findIndex((p) => p.toLowerCase() === part.toLowerCase()) === idx
      );

      const payload = {
        ok: Boolean(suburb || city),
        suburb: suburb || city,
        street,
        city,
        province,
        postalCode,
        countryCode,
        displayAddress: uniqueParts.slice(0, 2).join(", ") || raw?.display_name || "",
        source: "nominatim",
      };

      if (reverseGeoCache.size > 500) {
        const oldestKey = reverseGeoCache.keys().next().value;
        if (oldestKey) reverseGeoCache.delete(oldestKey);
      }
      reverseGeoCache.set(cacheKey, {
        data: payload,
        expiresAt: Date.now() + 60 * 60 * 1000,
      });

      return res.json(payload);
    } catch (err: any) {
      console.warn("[Location] Reverse geocode fallback:", err?.message || err);
      return res.json({ ok: false, source: "fallback" });
    }
  });
}
