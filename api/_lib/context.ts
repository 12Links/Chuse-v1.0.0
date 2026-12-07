import express from "express";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";

dotenv.config();

// Canonical 7 South African Supermarkets (Exact Parity)
export const ALL_RETAILERS = [
  "woolworths",
  "checkers",
  "pnp",
  "shoprite",
  "spar",
  "foodlovers",
  "boxer",
] as const;

export type RetailerSlug = (typeof ALL_RETAILERS)[number];

export const STORES_MAP: Record<RetailerSlug, string> = {
  woolworths: "Woolworths",
  checkers: "Checkers",
  pnp: "Pick n Pay",
  shoprite: "Shoprite",
  spar: "SPAR",
  foodlovers: "Food Lover's Market",
  boxer: "Boxer Superstores",
};

export const DELIVERY_FEES_ZAR: Record<RetailerSlug, number> = {
  checkers: 35,
  pnp: 35,
  woolworths: 45,
  spar: 35,
  shoprite: 35,
  foodlovers: 40,
  boxer: 35,
};

export const LOYALTY_LABELS: Record<RetailerSlug, string> = {
  checkers: "Checkers Xtra Savings",
  pnp: "Smart Shopper",
  woolworths: "WRewards",
  spar: "SPAR Rewards",
  shoprite: "Shoprite Xtra Savings",
  foodlovers: "Fresh Society",
  boxer: "Boxer Rewards",
};

export const LOYALTY_DISCOUNTS: Record<RetailerSlug, number> = {
  checkers: 0.08,
  pnp: 0.07,
  woolworths: 0.08,
  shoprite: 0.06,
  spar: 0.06,
  foodlovers: 0.05,
  boxer: 0.05,
};

export const DEFAULT_LOYALTY_FLAGS: Record<RetailerSlug, boolean> = {
  checkers: false,
  pnp: false,
  woolworths: false,
  shoprite: false,
  spar: false,
  foodlovers: false,
  boxer: false,
};

export const DEFAULT_USER_PREFERENCES = {
  preferredStores: {
    woolworths: true,
    checkers: true,
    pnp: true,
    shoprite: true,
    foodlovers: true,
    boxer: true,
    spar: true,
  },
  notifyPriceDrops: true,
  prioritizeLoyaltySpecials: true,
};

// Supabase Server / Admin Client
const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY;

export let supabase: any = null;
if (supabaseUrl && supabaseKey && !supabaseUrl.includes("placeholder-project")) {
  try {
    supabase = createClient(supabaseUrl, supabaseKey);
    console.log("[Supabase] Backend client connected.");
  } catch (err: any) {
    console.warn("[Supabase] Backend initialization skipped:", err.message);
  }
}

// Gemini API Client
const geminiApiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
export let ai: GoogleGenAI | null = null;
if (geminiApiKey) {
  try {
    ai = new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: {
        headers: { "User-Agent": "aistudio-build" },
      },
    });
  } catch (err: any) {
    console.error("[Gemini API] Failed to initialize client:", err.message);
  }
}

// Local JSON Fallback Storage (Stateless Serverless Safe)
export const USERS_FILE = path.join(process.cwd(), "local_users.json");
export const BASKETS_FILE = path.join(process.cwd(), "local_baskets.json");
export const DISCREPANCIES_FILE = path.join(process.cwd(), "local_discrepancies.json");

export function readJsonFile<T>(filePath: string, defaultValue: T): T {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    }
  } catch {
    // Expected on read-only serverless filesystems
  }
  return defaultValue;
}

export function writeJsonFile(filePath: string, data: any): void {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
  } catch {
    // Expected on read-only serverless lambdas
  }
}

export const usersDb: Record<string, any> = readJsonFile(USERS_FILE, {});
export const basketsDb: Record<string, any> = readJsonFile(BASKETS_FILE, {});
export const discrepanciesDb: any[] = readJsonFile(DISCREPANCIES_FILE, []);

const FALLBACK_PRODUCTS = [
  {
    id: "sku-milk-2l",
    name: "Clover Full Cream Fresh Milk 2L",
    category: "Milk, Dairy & Eggs",
    unit: "2L",
    isPopular: true,
    barcode: "6001299011113",
    imageUrl:
      "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400&auto=format&fit=crop&q=80",
    prices: [
      { storeId: "checkers", price: 34.99, onSpecial: true, specialDetail: "Xtra Savings", inStock: true },
      { storeId: "pnp", price: 36.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "woolworths", price: 39.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "shoprite", price: 33.99, onSpecial: true, specialDetail: "Lower Price", inStock: true },
      { storeId: "spar", price: 37.5, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "foodlovers", price: 35.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "boxer", price: 32.99, onSpecial: true, specialDetail: "Combo Deal", inStock: true },
    ],
  },
  {
    id: "sku-bread-white",
    name: "Albany Superior White Bread 700g",
    category: "Bakery & Bread",
    unit: "700g",
    isPopular: true,
    barcode: "6001248000144",
    imageUrl:
      "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=400&auto=format&fit=crop&q=80",
    prices: [
      { storeId: "checkers", price: 18.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "pnp", price: 18.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "woolworths", price: 21.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "shoprite", price: 17.99, onSpecial: true, specialDetail: "Everyday Low Price", inStock: true },
      { storeId: "spar", price: 19.5, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "foodlovers", price: 18.49, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "boxer", price: 16.99, onSpecial: true, specialDetail: "Best Price", inStock: true },
    ],
  },
  {
    id: "sku-eggs-18",
    name: "Large Eggs 18pk",
    category: "Milk, Dairy & Eggs",
    unit: "18pk",
    isPopular: true,
    barcode: "6001007012345",
    imageUrl:
      "https://images.unsplash.com/photo-1516448620398-c5f44bf9f441?w=400&auto=format&fit=crop&q=80",
    prices: [
      { storeId: "checkers", price: 54.99, onSpecial: true, specialDetail: "Buy 2 Save R10", inStock: true },
      { storeId: "pnp", price: 56.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "woolworths", price: 62.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "shoprite", price: 52.99, onSpecial: true, specialDetail: "Bulk Saver", inStock: true },
      { storeId: "spar", price: 58.0, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "foodlovers", price: 55.99, onSpecial: false, specialDetail: "", inStock: true },
      { storeId: "boxer", price: 51.99, onSpecial: true, specialDetail: "Everyday Saver", inStock: true },
    ],
  },
];

// Catalog state with live in-memory cache (updatable by Go ingestion worker)
const catalogCandidates = [
  path.join(process.cwd(), "synced_products.json"),
  path.join(process.cwd(), "src", "data", "initialProducts.json"),
];

let cachedCatalog: any[] = FALLBACK_PRODUCTS;
let supabaseCatalogCache: { items: any[]; expiresAt: number } | null = null;

for (const candidate of catalogCandidates) {
  try {
    if (fs.existsSync(candidate)) {
      const parsed = JSON.parse(fs.readFileSync(candidate, "utf-8"));
      if (Array.isArray(parsed) && parsed.length > 0) {
        cachedCatalog = parsed;
        break;
      }
    }
  } catch {
    // Try next candidate
  }
}

export function getCatalogList(): any[] {
  return cachedCatalog;
}

export function upsertCatalogProducts(incoming: any[]): void {
  const byId = new Map<string, any>(cachedCatalog.map((p) => [String(p.id), p]));
  for (const item of incoming) {
    byId.set(String(item.id), item);
  }
  cachedCatalog = Array.from(byId.values());
  supabaseCatalogCache = null;
}

export function formatSupabaseProduct(d: any) {
  return {
    id: d.id,
    name: d.name,
    category: d.category || "Pantry Staples",
    unit: d.unit || "1 Unit",
    isPopular: Boolean(d.is_popular),
    isAgeRestricted: Boolean(d.is_age_restricted),
    barcode: d.barcode || "",
    imageUrl:
      d.image_url ||
      "https://images.unsplash.com/photo-1542838132-92c53300491e?w=400&auto=format&fit=crop&q=80",
    prices: (d.prices || []).map((pr: any) => ({
      storeId: pr.store_id,
      price: Number(pr.price),
      onSpecial: Boolean(pr.on_special),
      specialDetail: pr.special_detail || "",
      inStock: pr.in_stock !== undefined ? Boolean(pr.in_stock) : true,
    })),
  };
}

export async function loadActiveCatalog(): Promise<any[]> {
  if (supabase) {
    if (supabaseCatalogCache && supabaseCatalogCache.expiresAt > Date.now()) {
      return supabaseCatalogCache.items;
    }
    try {
      const { data, error } = await supabase.from("products").select("*, prices(*)");
      if (!error && Array.isArray(data) && data.length > 0) {
        const formatted = data.map(formatSupabaseProduct);
        supabaseCatalogCache = {
          items: formatted,
          expiresAt: Date.now() + 2 * 60 * 1000, // 2-minute serverless cache
        };
        return formatted;
      }
    } catch (err: any) {
      console.warn("[Supabase] Catalog query fallback:", err.message);
    }
  }
  return cachedCatalog;
}

export function getUserIdFromRequest(req: express.Request): string {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.split(" ")[1];
    try {
      const parts = token.split(".");
      if (parts.length === 3) {
        const payload = JSON.parse(Buffer.from(parts[1], "base64").toString("utf-8"));
        return payload.sub || payload.id || payload.user_id || payload.uid || "mock-user-123";
      }
    } catch {
      // Fallback to mock ID
    }
  }
  return "mock-user-123";
}

export function sanitizeCardNumber(raw: unknown): string {
  return String(raw || "")
    .replace(/[^0-9A-Za-z]/g, "")
    .slice(0, 24);
}

export function escapeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function unpackProfileRow(row: any) {
  const rawLoyalty = row.loyalty_cards || {};
  const flags: Record<string, boolean> = { ...DEFAULT_LOYALTY_FLAGS };
  for (const key of Object.keys(DEFAULT_LOYALTY_FLAGS)) {
    flags[key] = Boolean(rawLoyalty[key]);
  }
  return {
    uid: row.id,
    email: row.email,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    loyaltyCards: flags,
    loyaltyCardDetails: row.loyalty_card_details || rawLoyalty._details || {},
    preferences: {
      ...DEFAULT_USER_PREFERENCES,
      ...(rawLoyalty._preferences || {}),
      ...(row.preferences || {}),
    },
    preferredStoreLocation: row.preferred_store_location || "Gauteng",
  };
}

export function packLoyaltyJsonb(profile: any) {
  return {
    ...DEFAULT_LOYALTY_FLAGS,
    ...(profile.loyaltyCards || {}),
    _details: profile.loyaltyCardDetails || {},
    _preferences: { ...DEFAULT_USER_PREFERENCES, ...(profile.preferences || {}) },
  };
}
