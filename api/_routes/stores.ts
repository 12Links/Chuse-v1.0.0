import express from "express";
import { asyncHandler } from "../_lib/http.js";
import { geocodeRateLimiter } from "../_lib/security.js";

const reverseGeoCache = new Map<
  string,
  { data: Record<string, any>; expiresAt: number }
>();
const inflightLookups = new Map<string, Promise<Record<string, any>>>();

const forwardGeoCache = new Map<
  string,
  { data: Record<string, any>; expiresAt: number }
>();
const inflightForward = new Map<string, Promise<Record<string, any>>>();

const nearbyStoresCache = new Map<
  string,
  { data: Record<string, any>; expiresAt: number }
>();
const inflightNearby = new Map<string, Promise<Record<string, any>>>();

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

type StoreId =
  | "checkers"
  | "woolworths"
  | "pnp"
  | "shoprite"
  | "foodlovers"
  | "boxer"
  | "spar";

const VALID_STORE_IDS = new Set<StoreId>([
  "checkers",
  "woolworths",
  "pnp",
  "shoprite",
  "foodlovers",
  "boxer",
  "spar",
]);

const CHAIN_SEARCH_QUERIES: Record<StoreId, string> = {
  checkers: "Checkers",
  pnp: "Pick n Pay",
  woolworths: "Woolworths",
  shoprite: "Shoprite",
  spar: "SPAR",
  foodlovers: "Food Lover's Market",
  boxer: "Boxer",
};

const CHAIN_DEFAULT_HOURS: Record<StoreId, { open: string; close: string }> = {
  checkers: { open: "08:00", close: "20:00" },
  pnp: { open: "08:00", close: "19:30" },
  woolworths: { open: "08:30", close: "19:30" },
  shoprite: { open: "08:00", close: "19:00" },
  spar: { open: "07:00", close: "20:00" },
  foodlovers: { open: "08:00", close: "19:00" },
  boxer: { open: "07:30", close: "18:30" },
};

const NON_GROCERY_RE =
  /\b(liquor|liquorshop|superliquor|tops\b|tops at|pharmacy|medirite|clothing|petshop|petshop science|little me|outdoor|financial|money market|mobile|furniture|build\b|hardware|eng[ei]n\s+garage)\b/i;

const WARD_NOISE_RE = /\bward\s+\d+\b/i;

function normalizeSaProvince(raw: string | undefined | null): string {
  if (!raw) return "";
  const cleaned = String(raw).trim().toLowerCase().replace(/\s+province$/, "");
  return SA_PROVINCE_NORMALIZE[cleaned] || String(raw).trim();
}

function parseCoordinate(raw: unknown): number {
  if (typeof raw !== "string" && typeof raw !== "number") return Number.NaN;
  const trimmed = String(raw).trim();
  if (!trimmed) return Number.NaN;
  return Number(trimmed);
}

function cleanPlaceLabel(val: unknown): string {
  const s = String(val || "").trim();
  if (!s || WARD_NOISE_RE.test(s)) return "";
  return s;
}

function pickSuburbFromAddress(addr: Record<string, any>): string {
  const candidates = [
    addr.suburb,
    addr.neighbourhood,
    addr.quarter,
    addr.residential,
    addr.village,
    addr.town,
    addr.city_district,
    addr.city,
  ];
  for (const c of candidates) {
    const clean = cleanPlaceLabel(c);
    if (clean) return clean;
  }
  return String(addr.city || addr.town || addr.suburb || "").trim();
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function classifyOsmChain(
  name: string,
  brand: string,
  operator: string
): StoreId | null {
  const combined = `${name} ${brand} ${operator}`.trim();
  if (!combined || NON_GROCERY_RE.test(combined)) return null;

  if (/\bcheckers\b/i.test(combined)) return "checkers";
  if (/\b(pick\s*['’`]?n['’`]?\s*pay|pick\s+n\s+pay|pnp)\b/i.test(combined)) return "pnp";
  if (/\bwoolworths\b/i.test(combined)) return "woolworths";
  if (/\bshoprite\b/i.test(combined)) return "shoprite";
  if (/\b(food\s*lover'?s|fruit\s*&?\s*veg\s*city)\b/i.test(combined)) return "foodlovers";
  if (/\bboxer\b/i.test(combined)) return "boxer";
  if (/\b(superspar|kwikspar|spar)\b/i.test(combined)) return "spar";
  return null;
}

function parseOsmTradingHours(
  rawHours: string | undefined,
  storeId: StoreId
): { open: string; close: string; raw?: string } {
  const fallback = CHAIN_DEFAULT_HOURS[storeId];
  const raw = String(rawHours || "").trim();
  if (!raw) return fallback;
  if (/^24\/7$/i.test(raw)) {
    return { open: "00:00", close: "23:59", raw: "24/7" };
  }
  const match = raw.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
  if (match) {
    const pad = (t: string) => {
      const [h, m] = t.split(":");
      return `${h.padStart(2, "0")}:${m}`;
    };
    return { open: pad(match[1]), close: pad(match[2]), raw };
  }
  return { ...fallback, raw };
}

function buildDisplayBranchName(
  rawName: string,
  storeId: StoreId,
  suburb: string,
  road: string,
  city: string
): string {
  const cleanRaw = rawName.trim();
  const isBareBrand =
    /^(checkers|pick\s*n\s*pay|pnp|woolworths(\s+food)?|shoprite|super\s*spar|kwik\s*spar|spar|boxer(\s+superstores?)?|food\s*lover'?s(\s+market)?)$/i.test(
      cleanRaw
    );
  const qualifier = suburb || road || city;
  if (!cleanRaw) {
    return qualifier
      ? `${CHAIN_SEARCH_QUERIES[storeId]} ${qualifier}`
      : CHAIN_SEARCH_QUERIES[storeId];
  }
  if (isBareBrand && qualifier) {
    return `${cleanRaw} ${qualifier}`;
  }
  return cleanRaw;
}

export function registerStoreRoutes(app: express.Express): void {
  app.get(
    "/api/location/reverse",
    geocodeRateLimiter,
    asyncHandler(async (req, res) => {
      const lat = parseCoordinate(req.query.lat);
      const lng = parseCoordinate(req.query.lng);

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
        res.setHeader("Cache-Control", "public, max-age=1800");
        return res.json(cached.data);
      }

      let lookupPromise = inflightLookups.get(cacheKey);
      if (!lookupPromise) {
        lookupPromise = (async () => {
          try {
            const nominatimUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
              lat.toFixed(6)
            )}&lon=${encodeURIComponent(lng.toFixed(6))}&zoom=18&addressdetails=1&accept-language=en`;

            const resp = await fetch(nominatimUrl, {
              headers: {
                "User-Agent": "ChuseSA-LocationEngine/1.0 (https://chuse-chi.vercel.app)",
                Accept: "application/json",
              },
              signal: AbortSignal.timeout(4500),
            });

            if (!resp.ok) {
              return { ok: false, source: "unavailable" };
            }

            const raw: any = await resp.json();
            const addr = raw?.address || {};

            const road = addr.road || addr.pedestrian || addr.residential || addr.footway || "";
            const houseNo = addr.house_number || "";
            const street = [houseNo, road].filter(Boolean).join(" ").trim();

            const suburb = pickSuburbFromAddress(addr);
            const city =
              cleanPlaceLabel(addr.city) ||
              cleanPlaceLabel(addr.town) ||
              cleanPlaceLabel(addr.municipality) ||
              cleanPlaceLabel(addr.county) ||
              cleanPlaceLabel(addr.state_district) ||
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
            return payload;
          } catch (err: any) {
            console.warn("[Location] Reverse geocode fallback:", err?.message || err);
            return { ok: false, source: "fallback" };
          }
        })().finally(() => {
          inflightLookups.delete(cacheKey);
        });
        inflightLookups.set(cacheKey, lookupPromise);
      }

      const result = await lookupPromise;
      if (result.ok) {
        res.setHeader("Cache-Control", "public, max-age=1800");
      }
      return res.json(result);
    })
  );

  // Forward geocode any South African suburb, township, street, or postal code
  app.get(
    "/api/location/search",
    geocodeRateLimiter,
    asyncHandler(async (req, res) => {
      const q = String(req.query.q || "").trim();
      if (q.length < 2 || q.length > 120) {
        return res
          .status(400)
          .json({ ok: false, error: "Query must be between 2 and 120 characters." });
      }

      const limit = Math.min(8, Math.max(1, Number(req.query.limit) || 5));
      const cacheKey = `${q.toLowerCase()}::${limit}`;
      const cached = forwardGeoCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.setHeader("Cache-Control", "public, max-age=1800");
        return res.json(cached.data);
      }

      let lookupPromise = inflightForward.get(cacheKey);
      if (!lookupPromise) {
        lookupPromise = (async () => {
          try {
            const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
              q
            )}&countrycodes=za&limit=${limit}&addressdetails=1&accept-language=en`;

            const resp = await fetch(url, {
              headers: {
                "User-Agent": "ChuseSA-LocationEngine/1.0 (https://chuse-chi.vercel.app)",
                Accept: "application/json",
              },
              signal: AbortSignal.timeout(5000),
            });

            if (!resp.ok) {
              return { ok: false, results: [] };
            }

            const raw: any[] = await resp.json();
            const results = (Array.isArray(raw) ? raw : [])
              .map((item) => {
                const lat = Number(item.lat);
                const lng = Number(item.lon);
                if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
                const addr = item.address || {};
                const suburb = pickSuburbFromAddress(addr) || String(item.name || q).trim();
                const city =
                  cleanPlaceLabel(addr.city) ||
                  cleanPlaceLabel(addr.town) ||
                  cleanPlaceLabel(addr.municipality) ||
                  cleanPlaceLabel(addr.county) ||
                  suburb;
                const province = normalizeSaProvince(addr.state || addr.region || "");
                const postalCode = String(addr.postcode || "").trim();
                return {
                  suburb,
                  postalCode,
                  province: province || "Gauteng",
                  hub: city || suburb,
                  lat,
                  lng,
                  displayAddress: String(item.display_name || `${suburb}, ${city}`),
                };
              })
              .filter(Boolean);

            const payload = { ok: results.length > 0, results };
            if (forwardGeoCache.size > 400) {
              const oldestKey = forwardGeoCache.keys().next().value;
              if (oldestKey) forwardGeoCache.delete(oldestKey);
            }
            forwardGeoCache.set(cacheKey, {
              data: payload,
              expiresAt: Date.now() + 60 * 60 * 1000,
            });
            return payload;
          } catch (err: any) {
            console.warn("[Location] Forward geocode fallback:", err?.message || err);
            return { ok: false, results: [] };
          }
        })().finally(() => {
          inflightForward.delete(cacheKey);
        });
        inflightForward.set(cacheKey, lookupPromise);
      }

      const result = await lookupPromise;
      if (result.ok) {
        res.setHeader("Cache-Control", "public, max-age=1800");
      }
      return res.json(result);
    })
  );

  // Live real-world South African supermarket branch lookup near exact GPS coordinates
  app.get(
    "/api/stores/nearby",
    geocodeRateLimiter,
    asyncHandler(async (req, res) => {
      const lat = parseCoordinate(req.query.lat);
      const lng = parseCoordinate(req.query.lng);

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

      const rawRadius = Number(req.query.radiusKm);
      const radiusKm = Number.isFinite(rawRadius)
        ? Math.min(100, Math.max(1, rawRadius))
        : 15;
      const rawStoreId = String(req.query.storeId || "all").trim().toLowerCase();
      const storeFilter: StoreId | "all" =
        rawStoreId !== "all" && VALID_STORE_IDS.has(rawStoreId as StoreId)
          ? (rawStoreId as StoreId)
          : "all";

      // Bucket radius so nearby requests share cache cleanly
      const radiusBucket = radiusKm <= 10 ? 10 : radiusKm <= 25 ? 25 : radiusKm <= 50 ? 50 : 100;
      const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}::${radiusBucket}::${storeFilter}`;
      const cached = nearbyStoresCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.setHeader("Cache-Control", "public, max-age=900");
        return res.json(cached.data);
      }

      let lookupPromise = inflightNearby.get(cacheKey);
      if (!lookupPromise) {
        lookupPromise = (async () => {
          try {
            const dLat = radiusBucket / 111.32;
            const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
            const dLng = radiusBucket / (111.32 * cosLat);
            const left = (lng - dLng).toFixed(5);
            const right = (lng + dLng).toFixed(5);
            const top = (lat + dLat).toFixed(5);
            const bottom = (lat - dLat).toFixed(5);
            const viewbox = `${left},${top},${right},${bottom}`;

            const queryTerm =
              storeFilter === "all" ? "supermarket" : CHAIN_SEARCH_QUERIES[storeFilter];
            const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
              queryTerm
            )}&countrycodes=za&viewbox=${encodeURIComponent(
              viewbox
            )}&bounded=1&limit=50&addressdetails=1&extratags=1&accept-language=en`;

            const resp = await fetch(nominatimUrl, {
              headers: {
                "User-Agent": "ChuseSA-LocationEngine/1.0 (https://chuse-chi.vercel.app)",
                Accept: "application/json",
              },
              signal: AbortSignal.timeout(6500),
            });

            if (!resp.ok) {
              return { ok: false, branches: [], source: "unavailable" };
            }

            const raw: any[] = await resp.json();
            const candidates: any[] = [];

            for (const item of Array.isArray(raw) ? raw : []) {
              const bLat = Number(item.lat);
              const bLng = Number(item.lon);
              if (!Number.isFinite(bLat) || !Number.isFinite(bLng)) continue;

              const extra = item.extratags || {};
              const storeId = classifyOsmChain(
                String(item.name || ""),
                String(extra.brand || ""),
                String(extra.operator || "")
              );
              if (!storeId) continue;
              if (storeFilter !== "all" && storeId !== storeFilter) continue;

              const distKm = haversineKm(lat, lng, bLat, bLng);
              if (distKm > radiusBucket + 2) continue;

              const addr = item.address || {};
              const road = String(addr.road || addr.pedestrian || addr.retail || "").trim();
              const houseNo = String(addr.house_number || "").trim();
              const street = [houseNo, road].filter(Boolean).join(" ").trim();
              const suburb = pickSuburbFromAddress(addr);
              const city =
                cleanPlaceLabel(addr.city) ||
                cleanPlaceLabel(addr.town) ||
                cleanPlaceLabel(addr.municipality) ||
                suburb ||
                "South Africa";
              const province = normalizeSaProvince(addr.state || addr.region || "") || "Gauteng";
              const postalCode = String(addr.postcode || "").trim();
              const mall = String(addr.mall || addr.retail || addr.building || "").trim();

              const addressParts = [street, suburb, city, postalCode].filter(Boolean);
              const uniqueAddr = addressParts.filter(
                (part, idx) =>
                  addressParts.findIndex((p) => p.toLowerCase() === part.toLowerCase()) === idx
              );

              const hours = parseOsmTradingHours(extra.opening_hours, storeId);
              const phone = String(extra.phone || extra["contact:phone"] || "").trim();
              const displayName = buildDisplayBranchName(
                String(item.name || ""),
                storeId,
                suburb,
                road,
                city
              );

              candidates.push({
                id: `osm-${storeId}-${item.osm_type || "n"}-${item.osm_id || item.place_id}`,
                storeId,
                name: displayName,
                mallOrCenter: mall || suburb || city,
                suburb: suburb || city,
                city,
                province,
                postalCode,
                address: uniqueAddr.join(", ") || String(item.display_name || ""),
                coordinates: { lat: bLat, lng: bLng },
                tradingHours: { open: hours.open, close: hours.close },
                openingHoursRaw: hours.raw,
                phone,
                hasSixty60: storeId === "checkers",
                hasAsap: storeId === "pnp",
                isLiveOsm: true,
                _distKm: distKm,
              });
            }

            // Sort closest first and deduplicate same-chain OSM nodes/ways within 150m
            candidates.sort((a, b) => a._distKm - b._distKm);
            const deduped: any[] = [];
            for (const c of candidates) {
              const dup = deduped.some(
                (existing) =>
                  existing.storeId === c.storeId &&
                  haversineKm(
                    existing.coordinates.lat,
                    existing.coordinates.lng,
                    c.coordinates.lat,
                    c.coordinates.lng
                  ) < 0.15
              );
              if (!dup) {
                const { _distKm, ...cleanBranch } = c;
                deduped.push(cleanBranch);
              }
            }

            const payload = {
              ok: true,
              source: "openstreetmap",
              count: deduped.length,
              branches: deduped,
            };

            if (nearbyStoresCache.size > 300) {
              const oldestKey = nearbyStoresCache.keys().next().value;
              if (oldestKey) nearbyStoresCache.delete(oldestKey);
            }
            nearbyStoresCache.set(cacheKey, {
              data: payload,
              expiresAt: Date.now() + 30 * 60 * 1000,
            });
            return payload;
          } catch (err: any) {
            console.warn("[Stores] Nearby OSM lookup failed:", err?.message || err);
            return { ok: false, branches: [], source: "fallback" };
          }
        })().finally(() => {
          inflightNearby.delete(cacheKey);
        });
        inflightNearby.set(cacheKey, lookupPromise);
      }

      const result = await lookupPromise;
      if (result.ok) {
        res.setHeader("Cache-Control", "public, max-age=900");
      }
      return res.json(result);
    })
  );
}
