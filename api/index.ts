import express from "express";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";

dotenv.config();

// Optional Supabase Server / Admin client
const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY;

let supabase: any = null;
if (supabaseUrl && supabaseKey && !supabaseUrl.includes("placeholder-project")) {
  try {
    supabase = createClient(supabaseUrl, supabaseKey);
    console.log("[Supabase] Backend client connected successfully.");
  } catch (err: any) {
    console.warn("[Supabase] Backend initialization skipped:", err.message);
  }
} else {
  console.log("[Supabase] Running with local JSON database fallback.");
}

// Initialize Gemini API Client
const geminiApiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
let ai: GoogleGenAI | null = null;
if (geminiApiKey) {
  try {
    ai = new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    console.log("[Gemini API] Client initialized successfully.");
  } catch (err: any) {
    console.error("[Gemini API] Failed to initialize client:", err.message);
  }
} else {
  console.warn(
    "[Gemini API] GEMINI_API_KEY not found. Running in smart-fallback mode for AI Savings Wizard."
  );
}

// Fallback in-memory storage for serverless / stateless environments
const inMemoryUsers: Record<string, any> = {};
const inMemoryBaskets: Record<string, any> = {};

const USERS_FILE = path.join(process.cwd(), "local_users.json");
const BASKETS_FILE = path.join(process.cwd(), "local_baskets.json");

function readJsonFile(filePath: string, defaultValue: any): any {
  try {
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, "utf-8");
      return JSON.parse(data);
    }
  } catch (err: any) {
    // Ignore error in serverless read-only filesystem
  }
  return defaultValue;
}

function writeJsonFile(filePath: string, data: any): void {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
  } catch (err: any) {
    // Read-only filesystem in serverless lambdas is expected
  }
}

let usersDb = readJsonFile(USERS_FILE, inMemoryUsers);
let basketsDb = readJsonFile(BASKETS_FILE, inMemoryBaskets);

// Fallback South African staple products
const FALLBACK_PRODUCTS = [
  {
    id: "sku-milk-2l",
    name: "Clover Full Cream Fresh Milk 2L",
    category: "Dairy & Eggs",
    unit: "2L",
    isPopular: true,
    barcode: "6001299011113",
    imageUrl: "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400&auto=format&fit=crop&q=80",
    prices: [
      { storeId: "checkers", price: 34.99, onSpecial: true, specialDetail: "Xtra Savings", inStock: true },
      { storeId: "pnp", price: 36.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "woolworths", price: 39.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "shoprite", price: 33.99, onSpecial: true, specialDetail: "Lower Price", inStock: true },
      { storeId: "spar", price: 37.5, onSpecial: false, specialDetail: "", inStock: true }
    ]
  },
  {
    id: "sku-bread-white",
    name: "Albany Superior White Bread 700g",
    category: "Bakery",
    unit: "700g",
    isPopular: true,
    barcode: "6001248000144",
    imageUrl: "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=400&auto=format&fit=crop&q=80",
    prices: [
      { storeId: "checkers", price: 18.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "pnp", price: 18.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "woolworths", price: 21.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "shoprite", price: 17.99, onSpecial: true, specialDetail: "Everyday Low Price", inStock: true },
      { storeId: "spar", price: 19.5, onSpecial: false, specialDetail: "", inStock: true }
    ]
  },
  {
    id: "sku-eggs-18",
    name: "Large Eggs 18pk",
    category: "Dairy & Eggs",
    unit: "18pk",
    isPopular: true,
    barcode: "6001007012345",
    imageUrl: "https://images.unsplash.com/photo-1516448620398-c5f44bf9f441?w=400&auto=format&fit=crop&q=80",
    prices: [
      { storeId: "checkers", price: 54.99, onSpecial: true, specialDetail: "Buy 2 Save R10", inStock: true },
      { storeId: "pnp", price: 56.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "woolworths", price: 62.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "shoprite", price: 52.99, onSpecial: true, specialDetail: "Bulk Saver", inStock: true },
      { storeId: "spar", price: 58.0, onSpecial: false, specialDetail: "", inStock: true }
    ]
  }
];

// Product catalog database loading
const catalogCandidates = [
  path.join(process.cwd(), "synced_products.json"),
  path.join(process.cwd(), "src", "data", "initialProducts.json"),
];
let productsList: any[] = FALLBACK_PRODUCTS;
for (const candidate of catalogCandidates) {
  try {
    if (fs.existsSync(candidate)) {
      const data = fs.readFileSync(candidate, "utf-8");
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) {
        productsList = parsed;
        break;
      }
    }
  } catch {
    // Try next candidate
  }
}

// Token helper to extract UID from Supabase / JWT token
function getUserIdFromRequest(req: express.Request): string {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.split(" ")[1];
    try {
      const parts = token.split(".");
      if (parts.length === 3) {
        const payload = JSON.parse(Buffer.from(parts[1], "base64").toString("utf-8"));
        return payload.sub || payload.id || payload.user_id || payload.uid || "mock-user-123";
      }
    } catch (e) {
      console.warn("[Auth] Token parsing failed, using fallback mock ID.");
    }
  }
  return "mock-user-123";
}

export const app = express();
app.use(express.json());

// Enable CORS for mobile apps (Capacitor https://localhost) and third-party consumers
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.header(
    "Access-Control-Allow-Headers",
    "Origin, X-Requested-With, Content-Type, Accept, Authorization"
  );
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});

// --- API Endpoints ---

// GET /api/products
app.get("/api/products", async (req, res) => {
  if (supabase) {
    try {
      const { data, error } = await supabase.from("products").select("*, prices(*)");
      if (!error && data && data.length > 0) {
        const formatted = data.map((d: any) => ({
          id: d.id,
          name: d.name,
          category: d.category || "Groceries",
          unit: d.unit || "1 Unit",
          isPopular: Boolean(d.is_popular),
          barcode: d.barcode || "",
          imageUrl:
            d.image_url ||
            "https://images.unsplash.com/photo-1542838132-92c53300491e?w=400&auto=format&fit=crop&q=80",
          prices: (d.prices || []).map((pr: any) => ({
            storeId: pr.store_id,
            price: Number(pr.price),
            onSpecial: Boolean(pr.on_special),
            specialDetail: pr.special_detail || "",
            inStock: true,
          })),
        }));
        return res.json(formatted);
      }
    } catch (err: any) {
      console.warn("[Supabase] Products query error, fallback to memory cache:", err.message);
    }
  }
  res.json(productsList);
});

// POST /api/products/search
app.post("/api/products/search", async (req, res) => {
  const query = (req.body.query || "").trim().toLowerCase();
  if (!query) {
    return res.json([]);
  }

  // 1. Try querying Supabase live database
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("products")
        .select("*, prices(*)")
        .or(`name.ilike.%${query}%,category.ilike.%${query}%,barcode.ilike.%${query}%`);
      if (!error && data && data.length > 0) {
        const formatted = data.map((d: any) => ({
          id: d.id,
          name: d.name,
          category: d.category || "Groceries",
          unit: d.unit || "1 Unit",
          isPopular: Boolean(d.is_popular),
          barcode: d.barcode || "",
          imageUrl:
            d.image_url ||
            "https://images.unsplash.com/photo-1542838132-92c53300491e?w=400&auto=format&fit=crop&q=80",
          prices: (d.prices || []).map((pr: any) => ({
            storeId: pr.store_id,
            price: Number(pr.price),
            onSpecial: Boolean(pr.on_special),
            specialDetail: pr.special_detail || "",
            inStock: true,
          })),
        }));
        return res.json(formatted);
      }
    } catch (err: any) {
      console.warn("[Search] Supabase live search error:", err.message);
    }
  }

  // 2. Multi-token fuzzy fallback on memory cache
  const tokens = query.split(/\s+/).filter(Boolean);
  const filtered = productsList.filter((p) => {
    const text = `${p.name} ${p.category} ${p.unit || ""} ${p.barcode || ""}`.toLowerCase();
    return tokens.every((t) => text.includes(t));
  });
  res.json(filtered);
});

// GET /api/autocomplete & /api/v1/autocomplete
app.get(["/api/autocomplete", "/api/v1/autocomplete"], (req, res) => {
  const q = ((req.query.q as string) || "").trim().toLowerCase();
  if (!q) {
    return res.json([]);
  }
  const tokens = q.split(/\s+/).filter(Boolean);
  const matchingNames = Array.from(
    new Set(
      productsList
        .filter((p) => {
          const text = `${p.name} ${p.category}`.toLowerCase();
          return tokens.every((t) => text.includes(t));
        })
        .map((p) => p.name)
    )
  ).slice(0, 10);
  res.json(matchingNames);
});

// GET /api/search & /api/v1/search
app.get(["/api/search", "/api/v1/search"], (req, res) => {
  const q = ((req.query.q as string) || "").trim().toLowerCase();
  const limit = parseInt(req.query.limit as string) || 12;
  const offset = parseInt(req.query.offset as string) || 0;

  if (!q) {
    return res.json({ items: [], has_more: false, limit, offset });
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const filtered = productsList.filter((p) => {
    const text = `${p.name} ${p.category} ${p.unit || ""}`.toLowerCase();
    return tokens.every((t) => text.includes(t));
  });

  const sliced = filtered.slice(offset, offset + limit);
  res.json({
    items: sliced,
    has_more: filtered.length > offset + limit,
    limit,
    offset,
  });
});

// GET /api/products/:product_id
app.get(
  ["/products/:product_id", "/api/products/:product_id", "/api/v1/products/:product_id"],
  (req, res) => {
    const id = req.params.product_id;
    const product = productsList.find((p) => p.id === id);
    if (!product) {
      return res.status(404).json({ error: "Product not found" });
    }
    res.json(product);
  }
);

// GET /api/barcode/:code & /api/v1/barcode/:code (National GS1 EAN-13 South Africa lookup)
app.get(
  ["/api/barcode/:code", "/api/v1/barcode/:code"],
  async (req, res) => {
    const rawCode = (req.params.code || "").trim();
    if (!rawCode) {
      return res.status(400).json({ error: "Barcode parameter required" });
    }

    // 1. Query Supabase if active
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from("products")
          .select("*, prices(*)")
          .eq("barcode", rawCode)
          .maybeSingle();

        if (!error && data) {
          const formatted = {
            id: data.id,
            name: data.name,
            category: data.category || "Groceries",
            unit: data.unit || "1 Unit",
            isPopular: Boolean(data.is_popular),
            barcode: data.barcode || rawCode,
            imageUrl:
              data.image_url ||
              "https://images.unsplash.com/photo-1542838132-92c53300491e?w=400&auto=format&fit=crop&q=80",
            prices: (data.prices || []).map((pr: any) => ({
              storeId: pr.store_id,
              price: Number(pr.price),
              onSpecial: Boolean(pr.on_special),
              specialDetail: pr.special_detail || "",
              inStock: true,
            })),
          };
          return res.json(formatted);
        }
      } catch (err: any) {
        console.warn("[Barcode] Supabase barcode query error:", err.message);
      }
    }

    // 2. Query synced_products catalog
    const match = productsList.find(
      (p) =>
        p.barcode === rawCode ||
        (p.barcode && p.barcode.endsWith(rawCode)) ||
        p.id === rawCode
    );

    if (match) {
      return res.json(match);
    }

    // 3. Substring match fallback
    const partialMatch = productsList.find(
      (p) => p.barcode && p.barcode.includes(rawCode)
    );
    if (partialMatch) {
      return res.json(partialMatch);
    }

    return res.status(404).json({ error: "Product not found for barcode", barcode: rawCode });
  }
);

// GET /products/:product_id/compare-stores
app.get(
  [
    "/products/:product_id/compare-stores",
    "/api/products/:product_id/compare-stores",
    "/api/v1/products/:product_id/compare-stores",
  ],
  (req, res) => {
    const id = req.params.product_id;
    const product = productsList.find((p) => p.id === id);
    if (!product) {
      return res.status(404).json({ error: "Product not found" });
    }

    const storesMap: Record<string, string> = {
      woolworths: "Woolworths",
      checkers: "Checkers",
      pnp: "Pick n Pay",
      shoprite: "Shoprite",
      foodlovers: "Food Lover's Market",
      boxer: "Boxer Superstores",
      spar: "SPAR",
    };

    const compared = (product.prices || [])
      .map((priceInfo: any) => ({
        storeId: priceInfo.storeId,
        storeName: storesMap[priceInfo.storeId] || priceInfo.storeId,
        price: priceInfo.price,
        onSpecial: priceInfo.onSpecial || false,
        specialDetail: priceInfo.specialDetail || "",
        lastUpdated: priceInfo.lastUpdated || new Date().toISOString(),
      }))
      .sort((a: any, b: any) => a.price - b.price);

    res.json({
      productId: id,
      barcode: product.barcode || "",
      stores: compared,
    });
  }
);

// GET /api/sync/status
app.get("/api/sync/status", (req, res) => {
  res.json({
    success: true,
    lastSyncTime: new Date().toISOString(),
    syncLogs: [
      "System bootstrap: Express-based daily pricing engine active on Vercel.",
      "Successfully initialized memory cache for SA retail indexes.",
      supabase
        ? "Supabase database client connected."
        : "Running with local JSON database fallback.",
    ],
    schedule: "0 2 * * * (Every day at 2am via GitHub Actions)",
    status: "Healthy",
    version: "4.0.0-node",
    backend: supabase ? "Supabase (PostgreSQL)" : "Local In-Memory Cache Engine",
    supabaseConnected: Boolean(supabase),
  });
});

// POST /api/v1/auth/register
app.post("/api/v1/auth/register", async (req, res) => {
  const { uid, email, displayName, loyaltyCards, preferredStoreLocation } = req.body;
  if (!uid || !email) {
    return res.status(400).json({ error: "uid and email are required" });
  }

  const profile = {
    uid,
    email,
    displayName: displayName || email.split("@")[0],
    loyaltyCards: loyaltyCards || {
      checkers: false,
      pnp: false,
      woolworths: false,
      shoprite: false,
      spar: false,
    },
    preferredStoreLocation: preferredStoreLocation || "Gauteng",
  };

  usersDb[uid] = profile;
  writeJsonFile(USERS_FILE, usersDb);

  if (supabase) {
    try {
      await supabase.from("profiles").upsert({
        id: uid,
        email,
        display_name: profile.displayName,
        loyalty_cards: profile.loyaltyCards,
        preferred_store_location: profile.preferredStoreLocation,
        updated_at: new Date().toISOString(),
      });
    } catch (err: any) {
      console.warn("[Supabase] Failed to persist profile to database:", err.message);
    }
  }

  res.json({ status: "ok", user: profile });
});

// POST /api/v1/auth/sync-profile
app.post("/api/v1/auth/sync-profile", async (req, res) => {
  const uid = getUserIdFromRequest(req);
  let profile = usersDb[uid];

  if (supabase && (!profile || req.body?.email)) {
    try {
      const { data } = await supabase.from("profiles").select("*").eq("id", uid).single();
      if (data) {
        profile = {
          uid: data.id,
          email: data.email,
          displayName: data.display_name,
          avatarUrl: data.avatar_url,
          loyaltyCards: data.loyalty_cards || {
            checkers: false,
            pnp: false,
            woolworths: false,
            shoprite: false,
            spar: false,
          },
          preferredStoreLocation: data.preferred_store_location || "Gauteng",
        };
        usersDb[uid] = profile;
        writeJsonFile(USERS_FILE, usersDb);
      }
    } catch (e) {
      // fallback
    }
  }

  if (!profile) {
    profile = {
      uid,
      email: req.body?.email || `${uid}@example.com`,
      displayName: req.body?.displayName || `User-${uid.slice(0, 5)}`,
      loyaltyCards: { checkers: false, pnp: false, woolworths: false, shoprite: false, spar: false },
      preferredStoreLocation: "Gauteng",
    };
    usersDb[uid] = profile;
    writeJsonFile(USERS_FILE, usersDb);

    if (supabase) {
      try {
        await supabase.from("profiles").upsert({
          id: uid,
          email: profile.email,
          display_name: profile.displayName,
          loyalty_cards: profile.loyaltyCards,
          preferred_store_location: profile.preferredStoreLocation,
          updated_at: new Date().toISOString(),
        });
      } catch (e) {}
    }
  }
  res.json(profile);
});

// GET /api/v1/users/me
app.get("/api/v1/users/me", async (req, res) => {
  const uid = getUserIdFromRequest(req);
  let profile = usersDb[uid];

  if (supabase && !profile) {
    try {
      const { data } = await supabase.from("profiles").select("*").eq("id", uid).single();
      if (data) {
        profile = {
          uid: data.id,
          email: data.email,
          displayName: data.display_name,
          avatarUrl: data.avatar_url,
          loyaltyCards: data.loyalty_cards,
          preferredStoreLocation: data.preferred_store_location,
        };
        usersDb[uid] = profile;
        writeJsonFile(USERS_FILE, usersDb);
      }
    } catch (e) {}
  }

  if (!profile) {
    return res.status(404).json({ error: "UserProfile not found" });
  }
  res.json(profile);
});

// PUT /api/v1/users/me
app.put("/api/v1/users/me", async (req, res) => {
  const uid = getUserIdFromRequest(req);
  let profile = usersDb[uid] || {
    uid,
    email: `${uid}@example.com`,
    displayName: "User",
    loyaltyCards: { checkers: false, pnp: false, woolworths: false, shoprite: false, spar: false },
    preferredStoreLocation: "Gauteng",
  };

  const { displayName, avatarUrl, loyaltyCards, preferredStoreLocation } = req.body;
  if (displayName !== undefined) profile.displayName = displayName;
  if (avatarUrl !== undefined) profile.avatarUrl = avatarUrl;
  if (loyaltyCards !== undefined) profile.loyaltyCards = loyaltyCards;
  if (preferredStoreLocation !== undefined) profile.preferredStoreLocation = preferredStoreLocation;

  usersDb[uid] = profile;
  writeJsonFile(USERS_FILE, usersDb);

  if (supabase) {
    try {
      await supabase.from("profiles").upsert({
        id: uid,
        email: profile.email,
        display_name: profile.displayName,
        avatar_url: profile.avatarUrl,
        loyalty_cards: profile.loyaltyCards,
        preferred_store_location: profile.preferredStoreLocation,
        updated_at: new Date().toISOString(),
      });
    } catch (err: any) {
      console.warn("[Supabase] Profile update sync failed:", err.message);
    }
  }

  res.json(profile);
});

// GET /api/v1/basket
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
  res.json({ items });
});

// POST /api/v1/basket/sync
app.post("/api/v1/basket/sync", async (req, res) => {
  const uid = getUserIdFromRequest(req);
  const items = req.body.items || [];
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

  res.json({ status: "ok", items });
});

const ALL_STORE_IDS = [
  "checkers",
  "woolworths",
  "pnp",
  "shoprite",
  "spar",
  "foodlovers",
  "boxer",
] as const;

const STORE_NAMES: Record<string, string> = {
  checkers: "Checkers",
  woolworths: "Woolworths",
  pnp: "Pick n Pay",
  shoprite: "Shoprite",
  spar: "SPAR",
  foodlovers: "Food Lover's Market",
  boxer: "Boxer Superstores",
};

const DELIVERY_FEES: Record<string, number> = {
  checkers: 35,
  pnp: 35,
  woolworths: 45,
  spar: 35,
  shoprite: 35,
  foodlovers: 40,
  boxer: 35,
};

const LOYALTY_LABELS: Record<string, string> = {
  checkers: "Checkers Xtra Savings",
  pnp: "Smart Shopper",
  woolworths: "W-Rewards",
  spar: "SPAR Rewards",
  shoprite: "Shoprite Xtra Savings",
};

function getEffectiveStorePrice(
  storeId: string,
  price: number,
  onSpecial: boolean,
  inStock: boolean,
  loyaltyCards: Record<string, boolean>
): number | null {
  if (!inStock || !Number.isFinite(price) || price <= 0) return null;
  const requiresCard = onSpecial && Boolean(LOYALTY_LABELS[storeId]) && !loyaltyCards[storeId];
  return Number((requiresCard ? price * 1.05 : price).toFixed(2));
}

function summarizeAiBasket(basket: any[], loyaltyCards: Record<string, boolean>) {
  if (!Array.isArray(basket) || basket.length === 0) {
    return {
      itemCount: 0,
      cheapestSingleStore: null as null | {
        storeId: string;
        storeName: string;
        total: number;
        availableCount: number;
        missingCount: number;
      },
      splitTotal: 0,
      splitSavings: 0,
      splitStores: [] as string[],
      bestPerItem: [] as Array<{
        name: string;
        quantity: number;
        store: string;
        unitPrice: number;
        lineTotal: number;
        onSpecial: boolean;
      }>,
    };
  }

  const singleTotals: Array<{
    storeId: string;
    storeName: string;
    total: number;
    availableCount: number;
    missingCount: number;
  }> = [];

  for (const storeId of ALL_STORE_IDS) {
    let total = 0;
    let availableCount = 0;
    for (const item of basket) {
      const qty = Math.max(1, Number(item?.quantity) || 1);
      const match = (item?.prices || []).find((p: any) => p.storeId === storeId);
      const eff = match
        ? getEffectiveStorePrice(
            storeId,
            Number(match.price),
            Boolean(match.onSpecial),
            match.inStock !== false,
            loyaltyCards
          )
        : null;
      if (eff !== null) {
        total += eff * qty;
        availableCount++;
      }
    }
    if (availableCount > 0) {
      singleTotals.push({
        storeId,
        storeName: STORE_NAMES[storeId] || storeId,
        total: Number(total.toFixed(2)),
        availableCount,
        missingCount: basket.length - availableCount,
      });
    }
  }

  singleTotals.sort((a, b) => a.missingCount - b.missingCount || a.total - b.total);
  const cheapestSingleStore = singleTotals[0] || null;

  let splitTotal = 0;
  const splitStoresSet = new Set<string>();
  const bestPerItem: Array<{
    name: string;
    quantity: number;
    store: string;
    unitPrice: number;
    lineTotal: number;
    onSpecial: boolean;
  }> = [];

  for (const item of basket) {
    const qty = Math.max(1, Number(item?.quantity) || 1);
    const candidates = (item?.prices || [])
      .map((pr: any) => ({
        storeId: pr.storeId,
        onSpecial: Boolean(pr.onSpecial),
        eff: getEffectiveStorePrice(
          pr.storeId,
          Number(pr.price),
          Boolean(pr.onSpecial),
          pr.inStock !== false,
          loyaltyCards
        ),
      }))
      .filter((c: any) => c.eff !== null)
      .sort((a: any, b: any) => a.eff - b.eff);

    if (candidates.length > 0) {
      const best = candidates[0];
      const lineTotal = Number((best.eff * qty).toFixed(2));
      splitTotal += lineTotal;
      const storeLabel = STORE_NAMES[best.storeId] || best.storeId;
      splitStoresSet.add(storeLabel);
      bestPerItem.push({
        name: item.name || item.productId,
        quantity: qty,
        store: storeLabel,
        unitPrice: best.eff,
        lineTotal,
        onSpecial: best.onSpecial,
      });
    }
  }

  splitTotal = Number(splitTotal.toFixed(2));
  const splitSavings = cheapestSingleStore
    ? Number(Math.max(0, cheapestSingleStore.total - splitTotal).toFixed(2))
    : 0;

  return {
    itemCount: basket.reduce((sum, i) => sum + Math.max(1, Number(i?.quantity) || 1), 0),
    cheapestSingleStore,
    splitTotal,
    splitSavings,
    splitStores: Array.from(splitStoresSet).sort(),
    bestPerItem: bestPerItem.slice(0, 8),
  };
}

function buildSmartAiFallback(
  message: string,
  province: string,
  loyaltyCards: Record<string, boolean>,
  summary: ReturnType<typeof summarizeAiBasket>
): string {
  const lowerMsg = message.toLowerCase();
  const activeCards = Object.entries(loyaltyCards || {})
    .filter(([, enabled]) => Boolean(enabled))
    .map(([k]) => LOYALTY_LABELS[k] || k);

  const cardsLine =
    activeCards.length > 0
      ? `Active loyalty cards factored in: **${activeCards.join(", ")}**.`
      : "Tip: Enable your **Checkers Xtra Savings** or **Smart Shopper** cards in Settings to unlock member-only shelf specials.";

  if (summary.cheapestSingleStore && summary.itemCount > 0) {
    const itemLines = summary.bestPerItem
      .slice(0, 5)
      .map(
        (it) =>
          `- **${it.name}** (x${it.quantity}): **R${it.lineTotal.toFixed(2)}** at **${it.store}**${
            it.onSpecial ? " *(On Special)*" : ""
          }`
      )
      .join("\n");

    if (lowerMsg.includes("split") || lowerMsg.includes("cheapest") || lowerMsg.includes("optim")) {
      return `**Howzit from ${province}!** Here is your sharpest basket breakdown in ZAR:\n\n- **Best Single Store:** **${summary.cheapestSingleStore.storeName}** at **R${summary.cheapestSingleStore.total.toFixed(2)}**\n- **Optimal Split Basket:** **R${summary.splitTotal.toFixed(2)}** across **${summary.splitStores.join(", ")}** (saves **R${summary.splitSavings.toFixed(2)}** vs. one store)\n\n**Cheapest picks per item:**\n${itemLines}\n\n${cardsLine}`;
    }

    if (lowerMsg.includes("swap") || lowerMsg.includes("house") || lowerMsg.includes("brand")) {
      return `**Lekker!** Swapping branded items in your **${summary.itemCount}-item** basket to SA house-brands can trim another **15%–22%** off your **R${summary.cheapestSingleStore.total.toFixed(2)}** total:\n\n- **Checkers:** Swap to **Housebrand** or **Simple Truth**\n- **Pick n Pay:** Look for **No Name** & **Smart Shopper** specials\n- **Shoprite / Boxer:** Bulk 2kg–10kg staples usually beat smaller packs by 12%+\n\n${cardsLine}`;
    }

    return `**Howzit!** Looking at your **${summary.itemCount}-item** basket in **${province}**:\n\n- **Lowest single-store total:** **${summary.cheapestSingleStore.storeName}** at **R${summary.cheapestSingleStore.total.toFixed(2)}**\n- **Multi-store split total:** **R${summary.splitTotal.toFixed(2)}** (extra **R${summary.splitSavings.toFixed(2)}** saved)\n\n**Top picks from your basket:**\n${itemLines}\n\n${cardsLine}`;
  }

  if (lowerMsg.includes("swap") || lowerMsg.includes("house")) {
    return `**Lekker!** Swapping to house-brands is the fastest way to save in **${province}**! 🛒\n\n- **Checkers House Brand** or **Simple Truth**\n- **PnP No Name** or **Smart Shopper** specials\n- **SPAR Brand** & **Boxer** bulk alternatives\n\nAdd a few items to your basket and I'll calculate exact ZAR savings for your list!`;
  }

  return `**Howzit!** I am the **chuse. Saving Wizard** for **${province}**!\n\nI can help you optimize your grocery budget across **Checkers, Pick n Pay, Woolworths, Shoprite, SPAR, Food Lover's Market, and Boxer**. Add staples like bread, milk, or eggs to your basket and ask me to **split my basket** or **suggest brand swaps**!`;
}

// POST /api/py/optimize & /api/optimize (local dev + Express parity with FastAPI)
app.post(["/api/py/optimize", "/api/optimize"], (req, res) => {
  const {
    items = [],
    excludedStores = [],
    loyaltyCards = {},
    includeDelivery = false,
  } = req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    return res.json({ singleStoreBest: null, splitStoreBest: null });
  }

  const excludedSet = new Set<string>(excludedStores);
  const allowedStores = ALL_STORE_IDS.filter((s) => !excludedSet.has(s));
  if (allowedStores.length === 0) {
    return res.json({ singleStoreBest: null, splitStoreBest: null });
  }

  const productById = new Map<string, any>(productsList.map((p) => [String(p.id), p]));
  const hydrated = items
    .map((it: any) => ({
      product: productById.get(String(it.productId)),
      quantity: Math.max(1, Number(it.quantity) || 1),
    }))
    .filter((entry: any) => Boolean(entry.product));

  if (hydrated.length === 0) {
    return res.json({ singleStoreBest: null, splitStoreBest: null });
  }

  const singleCandidates: Array<{ storeId: string; total: number; missingItems: string[] }> = [];
  for (const storeId of allowedStores) {
    let subtotal = 0;
    let availableCount = 0;
    const missingItems: string[] = [];

    for (const { product, quantity } of hydrated) {
      const match = (product.prices || []).find((p: any) => p.storeId === storeId);
      const eff = match
        ? getEffectiveStorePrice(
            storeId,
            Number(match.price),
            Boolean(match.onSpecial),
            match.inStock !== false,
            loyaltyCards
          )
        : null;
      if (eff !== null) {
        subtotal += eff * quantity;
        availableCount++;
      } else {
        missingItems.push(String(product.name || product.id));
      }
    }

    if (availableCount === 0) continue;
    const deliveryFee = includeDelivery ? DELIVERY_FEES[storeId] || 35 : 0;
    singleCandidates.push({
      storeId,
      total: Number((subtotal + deliveryFee).toFixed(2)),
      missingItems,
    });
  }

  singleCandidates.sort((a, b) => a.missingItems.length - b.missingItems.length || a.total - b.total);
  const singleStoreBest = singleCandidates[0] || null;

  const allocations: any[] = [];
  let splitSubtotal = 0;
  const usedStores = new Set<string>();

  for (const { product, quantity } of hydrated) {
    const validOptions = (product.prices || [])
      .filter((p: any) => p.storeId && !excludedSet.has(p.storeId))
      .map((p: any) => ({
        storeId: p.storeId,
        onSpecial: Boolean(p.onSpecial),
        unitPrice: getEffectiveStorePrice(
          p.storeId,
          Number(p.price),
          Boolean(p.onSpecial),
          p.inStock !== false,
          loyaltyCards
        ),
      }))
      .filter((opt: any) => opt.unitPrice !== null)
      .sort((a: any, b: any) => a.unitPrice - b.unitPrice);

    if (validOptions.length > 0) {
      const best = validOptions[0];
      const lineTotal = Number((best.unitPrice * quantity).toFixed(2));
      splitSubtotal += lineTotal;
      usedStores.add(best.storeId);
      allocations.push({
        productId: String(product.id),
        productName: String(product.name),
        quantity,
        storeId: best.storeId,
        unitPrice: best.unitPrice,
        lineTotal,
        onSpecial: best.onSpecial,
      });
    }
  }

  const splitDelivery = includeDelivery
    ? Array.from(usedStores).reduce((sum, sId) => sum + (DELIVERY_FEES[sId] || 35), 0)
    : 0;
  const splitTotal = Number((splitSubtotal + splitDelivery).toFixed(2));
  const savingsVsSingleStore = singleStoreBest
    ? Number(Math.max(0, singleStoreBest.total - splitTotal).toFixed(2))
    : 0;

  return res.json({
    singleStoreBest,
    splitStoreBest:
      allocations.length > 0
        ? {
            total: splitTotal,
            savingsVsSingleStore,
            allocations,
          }
        : null,
  });
});

// POST /api/ai/chat, /api/ai/wizard & /api/py/ai-wizard
app.post(["/api/ai/chat", "/api/ai/wizard", "/api/py/ai-wizard"], async (req, res) => {
  const {
    message,
    basket = [],
    loyaltyCards = {},
    province = "Gauteng",
    history = [],
  } = req.body || {};

  if (!message || !String(message).trim()) {
    return res.status(400).json({ error: "Missing message parameter" });
  }

  const cleanMessage = String(message).trim();
  const summary = summarizeAiBasket(basket, loyaltyCards);

  if (ai) {
    try {
      const activeCards = Object.entries(loyaltyCards || {})
        .filter(([, enabled]) => Boolean(enabled))
        .map(([k]) => LOYALTY_LABELS[k] || k);

      const systemInstruction = `You are the chuse. Saving Wizard! 🌟
You are a personalized, Gemini-powered South African grocery budget coach and retail strategist.
You compare prices in South African Rand (ZAR / R) across Woolworths, Checkers, Pick n Pay, Shoprite, SPAR, Food Lover's Market, and Boxer.
Shopper Province/Region: ${province}
Active Loyalty Cards: ${activeCards.length > 0 ? activeCards.join(", ") : "None enabled"}

When answering, use friendly, practical South African phrasing ("Howzit!", "lekker", "R") where natural.
Always cite real Rand amounts from the basket summary below when available, and format tips cleanly with markdown bullets.

Computed Basket Summary:
${JSON.stringify(summary, null, 2)}

Current Shopping Basket Context:
${JSON.stringify(basket || [], null, 2)}
`;

      const contents = [
        ...(Array.isArray(history) ? history : [])
          .slice(-10)
          .filter((h: any) => h?.text && String(h.text).trim())
          .map((h: any) => ({
            role: h.role === "user" ? "user" : "model",
            parts: [{ text: String(h.text).trim() }],
          })),
        {
          role: "user",
          parts: [{ text: cleanMessage }],
        },
      ];

      let generatedText = "";
      for (const modelName of ["gemini-2.5-flash", "gemini-2.0-flash"]) {
        try {
          const aiResponse = await ai.models.generateContent({
            model: modelName,
            contents,
            config: { systemInstruction },
          });
          if (aiResponse.text && aiResponse.text.trim()) {
            generatedText = aiResponse.text.trim();
            break;
          }
        } catch (modelErr: any) {
          console.warn(`[Gemini API] ${modelName} failed:`, modelErr.message);
        }
      }

      if (generatedText) {
        return res.json({
          reply: generatedText,
          text: generatedText,
          source: "gemini",
          basketSummary: summary,
        });
      }
    } catch (err: any) {
      console.error("[Gemini API Error]", err.message);
    }
  }

  const fallbackText = buildSmartAiFallback(cleanMessage, province, loyaltyCards, summary);
  return res.json({
    reply: fallbackText,
    text: fallbackText,
    source: "smart-fallback",
    basketSummary: summary,
  });
});

export default app;
