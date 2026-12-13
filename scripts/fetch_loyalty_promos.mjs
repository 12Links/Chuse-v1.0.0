import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
const LEAFLET_CACHE_PATH = path.join(process.cwd(), "scripts", ".leaflet_vision_cache.json");
const JUNK_PDF_RE = /terms|conditions|t-?and-?c|tcs|privacy|policy|credit|competition|disclaimer|application|popia|paia|manual/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function parsePromoRule(text, shelfPrice) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  const m = clean.match(/(?:buy\s+|any\s+)?(\d+)\s*for\s*R?\s*(\d+(?:\.\d+)?)/i);
  if (m && Number(m[1]) >= 2 && Number(m[2]) > 0) {
    const q = Number(m[1]), b = Number(m[2]);
    return { isMultiBuy: true, requiredQty: q, bundlePrice: Number(b.toFixed(2)), effectiveUnitPrice: Number((b / q).toFixed(2)), label: `${q} for R${b.toFixed(2)}` };
  }
  return { isMultiBuy: false, requiredQty: 1, bundlePrice: shelfPrice, effectiveUnitPrice: shelfPrice, label: clean };
}
async function callGeminiExtraction(parts, storeId, badge) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || parts.length === 0) return [];
  const promptText = "Extract EVERY South African supermarket special, multi-buy deal (Buy 2 for R70), loyalty deal (Smart Shopper, Xtra Savings, WRewards, SPAR Rewards, Boxer Rewards), and combo deal. Return ONLY a JSON array of objects with keys: match (string), shelfPrice (number), promoText (string), promoPrice (number), isCombo (boolean), requiresCard (boolean), valid (string).";
  const models = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-flash-latest"];
  let payload = null;
  for (const modelName of models) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [...parts, { text: promptText }] }], generationConfig: { responseMimeType: "application/json" } }),
      });
      if (res.ok) { payload = await res.json(); break; }
      if (res.status === 503 || res.status === 429) { await sleep(2500 * attempt); continue; }
      break;
    }
    if (payload) break;
  }
  if (!payload) return [];
  const raw = (payload?.candidates?.[0]?.content?.parts?.[0]?.text || "[]")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.warn(`[${storeId}] Failed to parse Gemini JSON payload; skipping.`);
    return [];
  }
  const items = Array.isArray(parsed) ? parsed : (parsed?.deals || parsed?.specials || []);
  return items.filter((i) => i?.match && Number(i?.promoPrice) > 0).map((i) => {
    const r = parsePromoRule(i.promoText, Number(i.promoPrice));
    return { storeId, match: String(i.match).trim(), price: r.effectiveUnitPrice, shelfPrice: Number(i.shelfPrice) > r.effectiveUnitPrice ? Number(i.shelfPrice) : undefined, requiredQty: r.requiredQty, bundlePrice: r.isMultiBuy ? r.bundlePrice : undefined, isCombo: Boolean(i.isCombo), requiresCard: Boolean(i.requiresCard), badge: i.isCombo ? "COMBO DEAL" : r.isMultiBuy ? r.label.toUpperCase() : badge, detail: `${badge}: ${i.promoText || r.label}`, valid: String(i.valid || "") };
  });
}
const RETAILER_TARGETS = [
  { storeId: "boxer", badge: "BOXER SPECIAL", urls: ["https://www.guzzle.co.za/catalogues/boxer-superstores", "https://www.boxer.co.za/specials"] },
  { storeId: "spar", badge: "SPAR REWARDS", urls: ["https://www.spar.co.za/specials", "https://www.guzzle.co.za/catalogues/spar"] },
  { storeId: "pnp", badge: "SMART SHOPPER", urls: ["https://www.guzzle.co.za/catalogues/pick-n-pay", "https://www.pnp.co.za/specials"] },
  { storeId: "checkers", badge: "XTRA SAVINGS", urls: ["https://www.guzzle.co.za/checkers", "https://www.guzzle.co.za/catalogues/checkers"] },
  { storeId: "shoprite", badge: "XTRA SAVINGS", urls: ["https://www.guzzle.co.za/shoprite", "https://www.guzzle.co.za/catalogues/shoprite"] },
  { storeId: "woolworths", badge: "WREWARDS", urls: ["https://www.guzzle.co.za/woolworths", "https://www.guzzle.co.za/catalogues/woolworths"] },
  { storeId: "foodlovers", badge: "FRESH DEAL", urls: ["https://www.guzzle.co.za/catalogues/food-lovers-market", "https://foodloversmarket.co.za/specials/"] },
];
export async function fetchAllAutomatedLoyaltyDeals() {
  const apiKey = process.env.GEMINI_API_KEY;
  let cache = {}; try { cache = JSON.parse(await fs.readFile(LEAFLET_CACHE_PATH, "utf8")); } catch {}
  if (!apiKey) return Object.values(cache).flatMap((e) => e?.deals || []);
  let browser;
  try { const { chromium } = await import("playwright"); browser = await chromium.launch({ headless: true }); } catch { return Object.values(cache).flatMap((e) => e?.deals || []); }
  const all = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1080 } });
    for (const target of RETAILER_TARGETS) {
      const pdfUrls = new Set(), promoTexts = [], screenshots = [];
      for (const url of target.urls) {
        const page = await context.newPage();
        try {
          await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
          await page.waitForTimeout(2000);
          for (let s = 0; s < 4; s++) { await page.evaluate(() => window.scrollBy(0, window.innerHeight * 0.9)); await page.waitForTimeout(500); }
          const links = await page.$$eval("a[href]", (as) => as.map((a) => a.href).filter((h) => /\.pdf(\?|$)/i.test(h)));
          for (const l of links) if (!JUNK_PDF_RE.test(l)) pdfUrls.add(l);
          const txt = await page.evaluate(() => document.body?.innerText || "");
          if (txt && txt.length > 300) promoTexts.push(`--- ${url} ---\n${txt.slice(0, 22000)}`);
          if (screenshots.length < 2) {
            const shot = await page.screenshot({ type: "jpeg", quality: 75, fullPage: true });
            if (shot.byteLength < 4 * 1024 * 1024) screenshots.push({ inline_data: { mime_type: "image/jpeg", data: shot.toString("base64") } });
          }
        } catch {} finally { await page.close(); }
      }
      const uniquePdfs = [...pdfUrls].slice(0, 3);
      const hash = crypto.createHash("sha256").update(`${uniquePdfs.join("|")}::${promoTexts.join("|").slice(0, 2500)}` || target.storeId).digest("hex");
      if (cache[target.storeId]?.hash === hash && cache[target.storeId]?.deals?.length > 0) { console.log(`[${target.storeId}] Reusing ${cache[target.storeId].deals.length} cached deals.`); all.push(...cache[target.storeId].deals); continue; }
      const parts = [];
      for (const pUrl of uniquePdfs) { try { const r = await fetch(pUrl); if (r.ok) { const b = Buffer.from(await r.arrayBuffer()); if (b.byteLength > 20000 && b.byteLength < 18 * 1024 * 1024) parts.push({ inline_data: { mime_type: "application/pdf", data: b.toString("base64") } }); } } catch {} }
      parts.push(...screenshots);
      if (promoTexts.length > 0) parts.push({ text: promoTexts.join("\n\n").slice(0, 32000) });
      console.log(`[${target.storeId}] Extracting nationwide deals via Gemini Vision (${uniquePdfs.length} PDFs, ${screenshots.length} captures)...`);
      const deals = await callGeminiExtraction(parts, target.storeId, target.badge);
      if (deals.length > 0) { console.log(`[${target.storeId}] Extracted ${deals.length} deals.`); cache[target.storeId] = { hash, updatedAt: new Date().toISOString(), deals }; await fs.writeFile(LEAFLET_CACHE_PATH, JSON.stringify(cache, null, 2)); all.push(...deals); }
      else if (cache[target.storeId]?.deals?.length > 0) { console.log(`[${target.storeId}] Retaining ${cache[target.storeId].deals.length} last-good deals.`); all.push(...cache[target.storeId].deals); }
      else { console.log(`[${target.storeId}] Extracted 0 deals.`); }
    }
  } finally { await browser.close(); }
  return all;
}