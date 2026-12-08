import crypto from "crypto";
import type express from "express";
import { ALL_RETAILERS, DEFAULT_LOYALTY_FLAGS, DEFAULT_USER_PREFERENCES, supabase } from "./context.js";

export interface AuthenticatedUser {
  uid: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

// ---------------------------------------------------------------------------
// Constant-time string comparison (length-hiding via SHA-256 digest)
// ---------------------------------------------------------------------------
export function timingSafeEqualStr(provided: string, expected: string): boolean {
  const a = crypto.createHash("sha256").update(String(provided)).digest();
  const b = crypto.createHash("sha256").update(String(expected)).digest();
  return crypto.timingSafeEqual(a, b);
}

// ---------------------------------------------------------------------------
// Keyed HMAC-SHA256 for loyalty credential hashing (prevents rainbow tables)
// ---------------------------------------------------------------------------
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString("hex");

function getLoyaltyHmacSecret(): string {
  return (
    process.env.LOYALTY_HASH_SECRET ||
    process.env.SUPABASE_JWT_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    EPHEMERAL_FALLBACK_SECRET
  );
}

export function hmacCredentialHash(retailerKey: string, digits: string): string {
  return crypto
    .createHmac("sha256", getLoyaltyHmacSecret())
    .update(`${retailerKey}:${digits}`)
    .digest("hex");
}

// ---------------------------------------------------------------------------
// Cryptographic Bearer Token Verification (Supabase Auth + HS256 JWT)
// ---------------------------------------------------------------------------
const verifiedTokenCache = new Map<string, { user: AuthenticatedUser; expiresAt: number }>();
const MAX_TOKEN_CACHE = 500;

function cacheVerifiedToken(tokenHash: string, user: AuthenticatedUser, ttlMs: number): void {
  if (verifiedTokenCache.size >= MAX_TOKEN_CACHE) {
    const oldest = verifiedTokenCache.keys().next().value;
    if (oldest) verifiedTokenCache.delete(oldest);
  }
  verifiedTokenCache.set(tokenHash, { user, expiresAt: Date.now() + ttlMs });
}

function base64UrlToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + "=".repeat(padLen), "base64");
}

function verifyHs256JwtLocally(token: string, secret: string): AuthenticatedUser | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(base64UrlToBuffer(parts[0]).toString("utf8"));
    if (header?.alg !== "HS256" || header?.typ?.toUpperCase() === "NONE") {
      return null;
    }

    const signingInput = `${parts[0]}.${parts[1]}`;
    const expectedSig = crypto.createHmac("sha256", secret).update(signingInput).digest();
    const providedSig = base64UrlToBuffer(parts[2]);

    if (expectedSig.length !== providedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

    const payload = JSON.parse(base64UrlToBuffer(parts[1]).toString("utf8"));
    const nowSec = Math.floor(Date.now() / 1000);

    if (typeof payload.exp === "number" && payload.exp <= nowSec) {
      return null;
    }
    if (typeof payload.nbf === "number" && payload.nbf > nowSec + 30) {
      return null;
    }

    const uid = String(payload.sub || "").trim();
    if (!uid || uid.length > 128) return null;

    return {
      uid,
      email: typeof payload.email === "string" ? payload.email.trim() : "",
    };
  } catch {
    return null;
  }
}

export async function verifyBearerToken(
  authHeader: string | undefined
): Promise<AuthenticatedUser | null> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token || token.length > 8192 || token.split(".").length !== 3) {
    return null;
  }

  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const cached = verifiedTokenCache.get(tokenHash);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user;
  }
  if (cached) {
    verifiedTokenCache.delete(tokenHash);
  }

  // 1. Authoritative verification against Supabase Auth (validates signature, expiry, revocation)
  if (supabase) {
    try {
      const { data, error } = await supabase.auth.getUser(token);
      if (!error && data?.user?.id) {
        const verified: AuthenticatedUser = {
          uid: String(data.user.id),
          email: String(data.user.email || "").trim(),
        };
        cacheVerifiedToken(tokenHash, verified, 60 * 1000);
        return verified;
      }
      // If Supabase rejected the token, do not accept it
      return null;
    } catch {
      // Fall through to local HS256 signature verification only if configured
    }
  }

  // 2. Cryptographic HS256 verification using SUPABASE_JWT_SECRET
  const jwtSecret = (process.env.SUPABASE_JWT_SECRET || "").trim();
  if (jwtSecret) {
    const verified = verifyHs256JwtLocally(token, jwtSecret);
    if (verified) {
      cacheVerifiedToken(tokenHash, verified, 30 * 1000);
      return verified;
    }
  }

  return null;
}

export async function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const user = await verifyBearerToken(req.headers.authorization);
  if (!user) {
    res.status(401).json({ error: "Authentication required. Please sign in again." });
    return;
  }
  req.authUser = user;
  next();
}

export async function optionalAuth(
  req: express.Request,
  _res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const user = await verifyBearerToken(req.headers.authorization);
  if (user) {
    req.authUser = user;
  }
  next();
}

// ---------------------------------------------------------------------------
// Strict CORS Configuration (No wildcard *.vercel.app with credentials)
// ---------------------------------------------------------------------------
const STATIC_ALLOWED_ORIGINS = new Set<string>([
  "https://chuse-chi.vercel.app",
  "http://localhost:3000",
  "http://localhost:5173",
  "https://localhost",
  "capacitor://localhost",
]);

const PROJECT_PREVIEW_ORIGIN_RE =
  /^https:\/\/chuse-[a-z0-9-]+-12links\.vercel\.app$/i;

function getExtraAllowedOrigins(): Set<string> {
  const extra = new Set<string>();
  const envList = (process.env.CORS_ALLOWED_ORIGINS || "").trim();
  if (envList) {
    for (const entry of envList.split(",")) {
      const cleaned = entry.trim().replace(/\/+$/, "");
      if (cleaned) extra.add(cleaned);
    }
  }
  const vercelUrl = (process.env.VERCEL_URL || "").trim();
  if (vercelUrl) {
    extra.add(`https://${vercelUrl.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`);
  }
  return extra;
}

export function isAllowedOrigin(origin: string): boolean {
  const normalized = origin.trim().replace(/\/+$/, "");
  if (STATIC_ALLOWED_ORIGINS.has(normalized)) return true;
  if (PROJECT_PREVIEW_ORIGIN_RE.test(normalized)) return true;
  return getExtraAllowedOrigins().has(normalized);
}

export function corsMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const origin = req.headers.origin;
  res.setHeader("Vary", "Origin");

  if (origin) {
    if (isAllowedOrigin(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
    } else if (req.method === "OPTIONS") {
      res.status(403).json({ error: "Origin not allowed by CORS policy." });
      return;
    }
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-api-key");
  res.setHeader("Access-Control-Max-Age", "600");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
}

// ---------------------------------------------------------------------------
// Defense-in-Depth HTTP Security Headers
// ---------------------------------------------------------------------------
export function securityHeadersMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader(
    "Permissions-Policy",
    "geolocation=(self), camera=(self), microphone=(), payment=()"
  );
  res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");

  if (req.path.startsWith("/api/")) {
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
    res.setHeader("Cache-Control", "no-store");
  }
  next();
}

// ---------------------------------------------------------------------------
// Bounded In-Memory Rate Limiter (OOM-safe)
// ---------------------------------------------------------------------------
export function getClientIp(req: express.Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    // Use the leftmost client IP provided by Vercel/reverse proxy
    return forwarded.split(",")[0].trim().slice(0, 64);
  }
  return String(req.ip || req.socket?.remoteAddress || "unknown").slice(0, 64);
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message?: string;
  keyPrefix?: string;
}) {
  const {
    windowMs,
    maxRequests,
    message = "Too many requests. Please try again later.",
    keyPrefix = "rl",
  } = options;

  const store = new Map<string, { count: number; resetAt: number }>();
  const MAX_ENTRIES = 2000;

  return function rateLimitMiddleware(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ): void {
    const now = Date.now();
    const key = `${keyPrefix}:${req.authUser?.uid || getClientIp(req)}`;

    // Periodic eviction when map nears capacity
    if (store.size >= MAX_ENTRIES) {
      for (const [k, v] of store.entries()) {
        if (now > v.resetAt) store.delete(k);
        if (store.size < MAX_ENTRIES * 0.8) break;
      }
      if (store.size >= MAX_ENTRIES) {
        const oldest = store.keys().next().value;
        if (oldest) store.delete(oldest);
      }
    }

    const entry = store.get(key);
    if (!entry || now > entry.resetAt) {
      store.set(key, { count: 1, resetAt: now + windowMs });
      res.setHeader("X-RateLimit-Limit", String(maxRequests));
      res.setHeader("X-RateLimit-Remaining", String(Math.max(0, maxRequests - 1)));
      next();
      return;
    }

    if (entry.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      res.setHeader("X-RateLimit-Limit", String(maxRequests));
      res.setHeader("X-RateLimit-Remaining", "0");
      res.status(429).json({ error: message });
      return;
    }

    entry.count += 1;
    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader("X-RateLimit-Remaining", String(Math.max(0, maxRequests - entry.count)));
    next();
  };
}

export const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 40,
  keyPrefix: "auth",
  message: "Too many account requests. Please wait a few minutes.",
});

export const otpRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 8,
  keyPrefix: "otp",
  message: "Too many verification attempts. Please wait 15 minutes.",
});

export const avatarRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  keyPrefix: "avatar",
  message: "Too many avatar uploads. Please try again later.",
});

export const aiRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
  keyPrefix: "ai",
  message: "AI planner rate limit reached. Please wait a few minutes before asking again.",
});

export const writeRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
  keyPrefix: "write",
  message: "Too many submissions. Please slow down and try again shortly.",
});

export const geocodeRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 45,
  keyPrefix: "geo",
  message: "Location lookup rate limit exceeded. Please try again shortly.",
});

// ---------------------------------------------------------------------------
// Input Sanitizers & Anti-Injection Helpers
// ---------------------------------------------------------------------------

/**
 * Strips PostgREST `.or()` filter syntax characters (`,`, `(`, `)`, `.`, `*`, `%`, `_`, `\`, quotes)
 * to prevent PostgREST filter/logic injection.
 */
export function sanitizePostgrestTerm(raw: unknown, maxLength = 80): string {
  return String(raw ?? "")
    .replace(/[\x00-\x1F\x7F,().*%_\\'"`]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function sanitizePlainText(raw: unknown, maxLength = 120): string {
  return String(raw ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim()
    .slice(0, maxLength);
}

const PRIVATE_HOST_RE =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|::1|172\.(1[6-9]|2\d|3[01])\.)/i;

export function isSafeHttpsUrl(raw: unknown, maxLength = 512): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLength) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (!parsed.hostname || PRIVATE_HOST_RE.test(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

export function isSafeInlineImageDataUrl(raw: unknown, maxLength = 750_000): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (trimmed.length > maxLength) return false;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed);
}

const VALID_RETAILER_SET = new Set<string>(ALL_RETAILERS);

export function sanitizeRetailerFlags(
  raw: unknown,
  base: Record<string, boolean> = DEFAULT_LOYALTY_FLAGS
): Record<string, boolean> {
  const result: Record<string, boolean> = { ...DEFAULT_LOYALTY_FLAGS };
  for (const key of ALL_RETAILERS) {
    result[key] = Boolean(base[key]);
  }
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (VALID_RETAILER_SET.has(k)) {
        result[k] = Boolean(v);
      }
    }
  }
  return result;
}

export function sanitizePreferences(raw: unknown, existing: Record<string, any> = {}): Record<string, any> {
  const baseStores = {
    ...DEFAULT_USER_PREFERENCES.preferredStores,
    ...(existing?.preferredStores || {}),
  };

  const out: Record<string, any> = {
    ...DEFAULT_USER_PREFERENCES,
    preferredStores: sanitizeRetailerFlags(baseStores, DEFAULT_USER_PREFERENCES.preferredStores),
    notifyPriceDrops:
      typeof existing?.notifyPriceDrops === "boolean"
        ? existing.notifyPriceDrops
        : DEFAULT_USER_PREFERENCES.notifyPriceDrops,
    prioritizeLoyaltySpecials:
      typeof existing?.prioritizeLoyaltySpecials === "boolean"
        ? existing.prioritizeLoyaltySpecials
        : DEFAULT_USER_PREFERENCES.prioritizeLoyaltySpecials,
  };

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return out;
  }

  const input = raw as Record<string, unknown>;

  if (input.preferredStores && typeof input.preferredStores === "object") {
    out.preferredStores = sanitizeRetailerFlags(input.preferredStores, out.preferredStores);
  }
  if (typeof input.notifyPriceDrops === "boolean") {
    out.notifyPriceDrops = input.notifyPriceDrops;
  }
  if (typeof input.prioritizeLoyaltySpecials === "boolean") {
    out.prioritizeLoyaltySpecials = input.prioritizeLoyaltySpecials;
  }
  if (input.monthlyBudgetZar !== undefined) {
    const budget = Number(input.monthlyBudgetZar);
    if (Number.isFinite(budget) && budget >= 0 && budget <= 1_000_000) {
      out.monthlyBudgetZar = Math.round(budget);
    }
  }
  if (input.minDropAlertPercent !== undefined) {
    const pct = Number(input.minDropAlertPercent);
    if (Number.isFinite(pct) && pct >= 1 && pct <= 90) {
      out.minDropAlertPercent = Math.round(pct);
    }
  }
  if (input.householdSize !== undefined) {
    const size = Number(input.householdSize);
    if (Number.isFinite(size) && size >= 1 && size <= 30) {
      out.householdSize = Math.round(size);
    }
  }
  if (Array.isArray(input.dietaryTags)) {
    out.dietaryTags = input.dietaryTags
      .slice(0, 12)
      .map((t) => sanitizePlainText(t, 32))
      .filter(Boolean);
  }

  return out;
}

export function isProductionEnv(): boolean {
  return process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
}
