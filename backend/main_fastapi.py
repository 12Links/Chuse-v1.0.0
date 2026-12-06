import os
import json
import math
import asyncio
from datetime import datetime, timezone
from typing import List, Dict, Optional, Any, Literal
from pathlib import Path

from fastapi import FastAPI, APIRouter, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dotenv import load_dotenv
import uvicorn

load_dotenv()

# Environment & External Client Setup (Non-blocking for Vercel Serverless)
from app.database import engine, Base  # noqa: F401
import app.models  # noqa: F401  # Register SQLAlchemy models
from app.routers.intelligence import router as intelligence_router

ROOT_DIR = Path(__file__).resolve().parent.parent
SYNCED_PRODUCTS_PATH = ROOT_DIR / "synced_products.json"

SUPABASE_URL = os.environ.get("SUPABASE_URL") or os.environ.get("VITE_SUPABASE_URL")
SUPABASE_KEY = (
    os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    or os.environ.get("SUPABASE_ANON_KEY")
    or os.environ.get("VITE_SUPABASE_ANON_KEY")
)
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")

supabase_client = None
if SUPABASE_URL and SUPABASE_KEY and "placeholder-project" not in SUPABASE_URL:
    try:
        from supabase import create_client
        supabase_client = create_client(SUPABASE_URL, SUPABASE_KEY)
    except Exception as exc:
        print(f"[FastAPI][Supabase] Non-blocking init warning: {exc}")

genai_client = None
if GEMINI_API_KEY:
    try:
        from google import genai
        genai_client = genai.Client(api_key=GEMINI_API_KEY)
    except Exception as exc:
        print(f"[FastAPI][Gemini] Non-blocking init warning: {exc}")

# ---------------------------------------------------------------------------
# Canonical 7 South African Supermarkets (Exact Parity)
# ---------------------------------------------------------------------------
RetailerSlug = Literal[
    "woolworths",
    "checkers",
    "pnp",
    "shoprite",
    "spar",
    "foodlovers",
    "boxer",
]

ALL_RETAILERS: List[RetailerSlug] = [
    "woolworths",
    "checkers",
    "pnp",
    "shoprite",
    "spar",
    "foodlovers",
    "boxer",
]

RETAILER_NAMES: Dict[str, str] = {
    "woolworths": "Woolworths",
    "checkers": "Checkers",
    "pnp": "Pick n Pay",
    "shoprite": "Shoprite",
    "spar": "SPAR",
    "foodlovers": "Food Lover's Market",
    "boxer": "Boxer Superstores",
}

# Standard delivery fees (ZAR) when pricingMode == 'DELIVERY_APP' (Sixty60, ASAP!, Woolies Dash, etc.)
DELIVERY_FEES_ZAR: Dict[str, float] = {
    "checkers": 35.0,
    "pnp": 35.0,
    "woolworths": 45.0,
    "shoprite": 35.0,
    "spar": 35.0,
    "foodlovers": 40.0,
    "boxer": 30.0,
}

# Default Loyalty Card member discount rate applied on non-promo items (or bonus member tier)
LOYALTY_MEMBER_DISCOUNT: Dict[str, float] = {
    "checkers": 0.08,    # Xtra Savings
    "pnp": 0.07,         # Smart Shopper
    "woolworths": 0.08,  # WRewards
    "shoprite": 0.06,    # Xtra Savings
    "spar": 0.06,        # SPAR Rewards
    "foodlovers": 0.05,  # Fresh Society
    "boxer": 0.05,       # Boxer Rewards
}

FALLBACK_CATALOG: List[Dict[str, Any]] = [
    {
        "id": "sku-milk-2l",
        "name": "Clover Full Cream Fresh Milk 2L",
        "category": "Dairy & Eggs",
        "unit": "2L",
        "isPopular": True,
        "barcode": "6001299011113",
        "prices": [
            {"storeId": "checkers", "price": 34.99, "onSpecial": True, "specialDetail": "Xtra Savings", "inStock": True},
            {"storeId": "pnp", "price": 36.99, "onSpecial": False, "specialDetail": "", "inStock": True},
            {"storeId": "woolworths", "price": 39.99, "onSpecial": False, "specialDetail": "", "inStock": True},
            {"storeId": "shoprite", "price": 33.99, "onSpecial": True, "specialDetail": "Lower Price", "inStock": True},
            {"storeId": "spar", "price": 37.50, "onSpecial": False, "specialDetail": "", "inStock": True},
            {"storeId": "foodlovers", "price": 35.99, "onSpecial": False, "specialDetail": "", "inStock": True},
            {"storeId": "boxer", "price": 32.99, "onSpecial": True, "specialDetail": "Combo Deal", "inStock": True},
        ],
    },
    {
        "id": "sku-bread-white",
        "name": "Albany Superior White Bread 700g",
        "category": "Bakery",
        "unit": "700g",
        "isPopular": True,
        "barcode": "6001248000144",
        "prices": [
            {"storeId": "checkers", "price": 18.99, "onSpecial": False, "specialDetail": "", "inStock": True},
            {"storeId": "pnp", "price": 18.99, "onSpecial": False, "specialDetail": "", "inStock": True},
            {"storeId": "woolworths", "price": 21.99, "onSpecial": False, "specialDetail": "", "inStock": True},
            {"storeId": "shoprite", "price": 17.99, "onSpecial": True, "specialDetail": "Everyday Low Price", "inStock": True},
            {"storeId": "spar", "price": 19.50, "onSpecial": False, "specialDetail": "", "inStock": True},
            {"storeId": "foodlovers", "price": 18.49, "onSpecial": False, "specialDetail": "", "inStock": True},
            {"storeId": "boxer", "price": 16.99, "onSpecial": True, "specialDetail": "Best Price", "inStock": True},
        ],
    },
    {
        "id": "sku-eggs-18",
        "name": "Large Eggs 18pk",
        "category": "Dairy & Eggs",
        "unit": "18pk",
        "isPopular": True,
        "barcode": "6001007012345",
        "prices": [
            {"storeId": "checkers", "price": 54.99, "onSpecial": True, "specialDetail": "Buy 2 Save R10", "inStock": True},
            {"storeId": "pnp", "price": 56.99, "onSpecial": False, "specialDetail": "", "inStock": True},
            {"storeId": "woolworths", "price": 62.99, "onSpecial": False, "specialDetail": "", "inStock": True},
            {"storeId": "shoprite", "price": 52.99, "onSpecial": True, "specialDetail": "Bulk Saver", "inStock": True},
            {"storeId": "spar", "price": 58.00, "onSpecial": False, "specialDetail": "", "inStock": True},
            {"storeId": "foodlovers", "price": 55.99, "onSpecial": False, "specialDetail": "", "inStock": True},
            {"storeId": "boxer", "price": 51.99, "onSpecial": True, "specialDetail": "Everyday Saver", "inStock": True},
        ],
    },
]


def load_catalog() -> List[Dict[str, Any]]:
    """Loads live products from Supabase with synced_products.json & fallback resilience."""
    if supabase_client is not None:
        try:
            resp = supabase_client.table("products").select("*, prices(*)").execute()
            rows = resp.data or []
            if rows:
                formatted: List[Dict[str, Any]] = []
                for row in rows:
                    prices_list = []
                    for pr in row.get("prices") or []:
                        sid = pr.get("store_id")
                        if sid in RETAILER_NAMES:
                            prices_list.append(
                                {
                                    "storeId": sid,
                                    "price": float(pr.get("price", 0)),
                                    "onSpecial": bool(pr.get("on_special", False)),
                                    "specialDetail": pr.get("special_detail") or "",
                                    "inStock": bool(pr.get("in_stock", True)),
                                }
                            )
                    if prices_list:
                        formatted.append(
                            {
                                "id": row["id"],
                                "name": row["name"],
                                "category": row.get("category") or "Groceries",
                                "unit": row.get("unit") or "1 Unit",
                                "isPopular": bool(row.get("is_popular", False)),
                                "barcode": row.get("barcode") or "",
                                "prices": prices_list,
                            }
                        )
                if formatted:
                    return formatted
        except Exception as exc:
            print(f"[FastAPI][Catalog] Supabase fallback triggered: {exc}")

    if SYNCED_PRODUCTS_PATH.exists():
        try:
            with open(SYNCED_PRODUCTS_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, list) and len(data) > 0:
                    return data
        except Exception as exc:
            print(f"[FastAPI][Catalog] synced_products.json read warning: {exc}")

    return FALLBACK_CATALOG


# Pydantic Schemas (Aligned with src/types.ts & Integration Blueprint)

class CartItemInput(BaseModel):
    productId: str
    barcode: Optional[str] = None
    name: Optional[str] = None
    quantity: int = Field(default=1, ge=1)


class OptimizeRequest(BaseModel):
    items: List[CartItemInput] = Field(default_factory=list)
    basket: Optional[List[CartItemInput]] = None
    activeLoyaltyCards: Dict[str, bool] = Field(default_factory=dict)
    loyaltyCards: Optional[Dict[str, bool]] = None
    excludedStores: List[str] = Field(default_factory=list)
    excludedRetailers: Optional[List[str]] = None
    pricingMode: Literal["IN_STORE", "DELIVERY_APP"] = "IN_STORE"
    travelCostPerExtraStore: float = Field(default=15.0, ge=0.0)


class OptimizedLineItem(BaseModel):
    productId: str
    barcode: Optional[str] = None
    name: str
    quantity: int
    assignedStoreId: RetailerSlug
    unitPrice: float
    lineTotal: float
    savingsVsHighest: float
    isPromo: bool


class StoreAllocation(BaseModel):
    storeId: RetailerSlug
    items: List[OptimizedLineItem]
    storeSubtotal: float
    storeSavings: float


class MultiStorePlan(BaseModel):
    allocations: List[StoreAllocation]
    grandTotal: float
    netSavingsAfterTravel: float


class BestSingleStorePlan(BaseModel):
    storeId: RetailerSlug
    grandTotal: float
    missingItemsCount: int


class OptimizationResponse(BaseModel):
    multiStoreSplit: MultiStorePlan
    bestSingleStore: BestSingleStorePlan
    twoStoreSweetSpot: MultiStorePlan


class ChatTurn(BaseModel):
    role: str
    text: str


class AIWizardRequest(BaseModel):
    message: str
    currentCart: List[CartItemInput] = Field(default_factory=list)
    basket: Optional[List[CartItemInput]] = None
    budgetZar: Optional[float] = None
    userDietaryPreference: Optional[str] = "NONE"
    activeLoyaltyCards: Dict[str, bool] = Field(default_factory=dict)
    loyaltyCards: Optional[Dict[str, bool]] = None
    excludedStores: List[str] = Field(default_factory=list)
    province: Optional[str] = "KwaZulu-Natal"
    history: List[ChatTurn] = Field(default_factory=list)


class AIWizardResponse(BaseModel):
    text: str
    suggestedItems: List[OptimizedLineItem] = Field(default_factory=list)
    estimatedTotalZar: float = 0.0
    estimatedSavingsZar: float = 0.0
    recommendedRetailers: List[RetailerSlug] = Field(default_factory=list)


# Optimization Helper Engine

def effective_unit_price(
    price_entry: Dict[str, Any],
    loyalty_cards: Dict[str, bool],
) -> float:
    base_price = float(price_entry.get("price", 0.0))
    store_id = price_entry.get("storeId", "")
    on_special = bool(price_entry.get("onSpecial", False))

    if loyalty_cards.get(store_id, False) and not on_special:
        discount = LOYALTY_MEMBER_DISCOUNT.get(store_id, 0.05)
        return round(base_price * (1.0 - discount), 2)
    return round(base_price, 2)


def build_allocations_for_subset(
    requested_items: List[CartItemInput],
    catalog_map: Dict[str, Dict[str, Any]],
    allowed_stores: List[RetailerSlug],
    loyalty_cards: Dict[str, bool],
    pricing_mode: str,
    travel_cost_per_extra_store: float,
) -> MultiStorePlan:
    store_buckets: Dict[RetailerSlug, List[OptimizedLineItem]] = {}
    total_gross_savings = 0.0

    for req_item in requested_items:
        product = catalog_map.get(req_item.productId)
        if not product:
            continue

        valid_prices = [
            p
            for p in product.get("prices", [])
            if p.get("storeId") in allowed_stores and p.get("inStock", True)
        ]
        if not valid_prices:
            valid_prices = [
                p for p in product.get("prices", []) if p.get("storeId") in allowed_stores
            ]
        if not valid_prices:
            continue

        scored = [
            (effective_unit_price(p, loyalty_cards), p) for p in valid_prices
        ]
        scored.sort(key=lambda pair: pair[0])

        best_price, best_entry = scored[0]
        highest_price = max(pair[0] for pair in scored)

        assigned_store: RetailerSlug = best_entry["storeId"]
        qty = req_item.quantity
        line_total = round(best_price * qty, 2)
        savings_vs_highest = round(max(0.0, (highest_price - best_price) * qty), 2)
        total_gross_savings += savings_vs_highest

        line_item = OptimizedLineItem(
            productId=product["id"],
            barcode=product.get("barcode") or req_item.barcode,
            name=product["name"],
            quantity=qty,
            assignedStoreId=assigned_store,
            unitPrice=best_price,
            lineTotal=line_total,
            savingsVsHighest=savings_vs_highest,
            isPromo=bool(best_entry.get("onSpecial", False)),
        )
        store_buckets.setdefault(assigned_store, []).append(line_item)

    allocations: List[StoreAllocation] = []
    subtotal_all = 0.0
    delivery_or_travel_fees = 0.0

    for store_id, items_list in store_buckets.items():
        store_sub = round(sum(i.lineTotal for i in items_list), 2)
        store_sav = round(sum(i.savingsVsHighest for i in items_list), 2)
        subtotal_all += store_sub
        if pricing_mode == "DELIVERY_APP":
            delivery_or_travel_fees += DELIVERY_FEES_ZAR.get(store_id, 35.0)
        allocations.append(
            StoreAllocation(
                storeId=store_id,
                items=items_list,
                storeSubtotal=store_sub,
                storeSavings=store_sav,
            )
        )

    allocations.sort(key=lambda a: a.storeSubtotal, reverse=True)

    extra_stores = max(0, len(allocations) - 1)
    if pricing_mode == "IN_STORE":
        delivery_or_travel_fees = extra_stores * travel_cost_per_extra_store

    grand_total = round(subtotal_all + delivery_or_travel_fees, 2)
    net_savings = round(max(0.0, total_gross_savings - delivery_or_travel_fees), 2)

    return MultiStorePlan(
        allocations=allocations,
        grandTotal=grand_total,
        netSavingsAfterTravel=net_savings,
    )


# FastAPI Router (/api/py/*)

api_v1_router = APIRouter()


@api_v1_router.post("/optimize", response_model=OptimizationResponse)
def optimize_basket(payload: OptimizeRequest) -> OptimizationResponse:
    items = payload.items or payload.basket or []
    loyalty = payload.activeLoyaltyCards or payload.loyaltyCards or {}
    excluded_raw = set(payload.excludedStores or payload.excludedRetailers or [])

    allowed_stores: List[RetailerSlug] = [
        s for s in ALL_RETAILERS if s not in excluded_raw
    ]
    if not allowed_stores:
        allowed_stores = list(ALL_RETAILERS)

    if not items:
        default_store = allowed_stores[0]
        empty_plan = MultiStorePlan(allocations=[], grandTotal=0.0, netSavingsAfterTravel=0.0)
        return OptimizationResponse(
            multiStoreSplit=empty_plan,
            bestSingleStore=BestSingleStorePlan(
                storeId=default_store, grandTotal=0.0, missingItemsCount=0
            ),
            twoStoreSweetSpot=empty_plan,
        )

    catalog = load_catalog()
    catalog_map = {p["id"]: p for p in catalog}

    # 1. Full Multi-Store Split across all allowed stores
    multi_split = build_allocations_for_subset(
        requested_items=items,
        catalog_map=catalog_map,
        allowed_stores=allowed_stores,
        loyalty_cards=loyalty,
        pricing_mode=payload.pricingMode,
        travel_cost_per_extra_store=payload.travelCostPerExtraStore,
    )

    # 2. Best Single-Store Trip
    best_single: Optional[BestSingleStorePlan] = None
    best_single_score = float("inf")

    for store_id in allowed_stores:
        store_total = 0.0
        missing_count = 0
        for req_item in items:
            product = catalog_map.get(req_item.productId)
            if not product:
                missing_count += 1
                continue
            match = next(
                (
                    p
                    for p in product.get("prices", [])
                    if p.get("storeId") == store_id and p.get("inStock", True)
                ),
                None,
            )
            if not match:
                missing_count += 1
            else:
                store_total += effective_unit_price(match, loyalty) * req_item.quantity

        if payload.pricingMode == "DELIVERY_APP" and store_total > 0:
            store_total += DELIVERY_FEES_ZAR.get(store_id, 35.0)

        store_total = round(store_total, 2)
        ranking_score = store_total + (missing_count * 10000.0)
        if ranking_score < best_single_score:
            best_single_score = ranking_score
            best_single = BestSingleStorePlan(
                storeId=store_id,
                grandTotal=store_total,
                missingItemsCount=missing_count,
            )

    if best_single is None:
        best_single = BestSingleStorePlan(
            storeId=allowed_stores[0], grandTotal=0.0, missingItemsCount=len(items)
        )

    # 3. Optimal 2-Store Sweet Spot
    if len(allowed_stores) <= 2:
        two_store_best = multi_split
    else:
        two_store_best = multi_split
        best_two_total = float("inf")
        for i in range(len(allowed_stores)):
            for j in range(i + 1, len(allowed_stores)):
                pair: List[RetailerSlug] = [allowed_stores[i], allowed_stores[j]]
                candidate = build_allocations_for_subset(
                    requested_items=items,
                    catalog_map=catalog_map,
                    allowed_stores=pair,
                    loyalty_cards=loyalty,
                    pricing_mode=payload.pricingMode,
                    travel_cost_per_extra_store=payload.travelCostPerExtraStore,
                )
                covered_items = sum(
                    item.quantity
                    for alloc in candidate.allocations
                    for item in alloc.items
                )
                if covered_items > 0 and candidate.grandTotal < best_two_total:
                    best_two_total = candidate.grandTotal
                    two_store_best = candidate

    return OptimizationResponse(
        multiStoreSplit=multi_split,
        bestSingleStore=best_single,
        twoStoreSweetSpot=two_store_best,
    )


@api_v1_router.post("/ai-wizard", response_model=AIWizardResponse)
async def ai_savings_wizard(payload: AIWizardRequest) -> AIWizardResponse:
    message = (payload.message or "").strip()
    if not message:
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    cart = payload.currentCart or payload.basket or []
    loyalty = payload.activeLoyaltyCards or payload.loyaltyCards or {}
    excluded = set(payload.excludedStores or [])
    allowed_stores: List[RetailerSlug] = [s for s in ALL_RETAILERS if s not in excluded] or list(ALL_RETAILERS)

    catalog = load_catalog()
    catalog_map = {p["id"]: p for p in catalog}

    grounded_skus = []
    for prod in catalog[:45]:
        valid = [
            p for p in prod.get("prices", [])
            if p.get("storeId") in allowed_stores and p.get("inStock", True)
        ]
        if not valid:
            continue
        sorted_p = sorted(valid, key=lambda x: effective_unit_price(x, loyalty))
        best = sorted_p[0]
        worst = sorted_p[-1]
        grounded_skus.append(
            {
                "productId": prod["id"],
                "name": prod["name"],
                "category": prod.get("category", "Groceries"),
                "bestStoreId": best["storeId"],
                "bestPriceZar": effective_unit_price(best, loyalty),
                "highestPriceZar": effective_unit_price(worst, loyalty),
                "isPromo": bool(best.get("onSpecial", False)),
            }
        )

    def build_fallback_response() -> AIWizardResponse:
        budget = payload.budgetZar or 500.0
        running_total = 0.0
        running_savings = 0.0
        picked: List[OptimizedLineItem] = []
        stores_used = set()

        for sku in grounded_skus:
            price = sku["bestPriceZar"]
            if running_total + price <= budget and len(picked) < 8:
                sav = round(max(0.0, sku["highestPriceZar"] - price), 2)
                picked.append(
                    OptimizedLineItem(
                        productId=sku["productId"],
                        name=sku["name"],
                        quantity=1,
                        assignedStoreId=sku["bestStoreId"],
                        unitPrice=price,
                        lineTotal=price,
                        savingsVsHighest=sav,
                        isPromo=sku["isPromo"],
                    )
                )
                running_total = round(running_total + price, 2)
                running_savings = round(running_savings + sav, 2)
                stores_used.add(sku["bestStoreId"])

        store_labels = ", ".join(RETAILER_NAMES[s] for s in stores_used) or "Checkers & Shoprite"
        reply = (
            f"**Howzit!** Based on live South African prices across all 7 chains "
            f"(including Boxer & Food Lover's Market), I put together a smart ZAR basket "
            f"totaling **R{running_total:.2f}** across **{store_labels}** — saving you "
            f"**R{running_savings:.2f}** compared to paying top shelf prices!"
        )
        return AIWizardResponse(
            text=reply,
            suggestedItems=picked,
            estimatedTotalZar=running_total,
            estimatedSavingsZar=running_savings,
            recommendedRetailers=list(stores_used),
        )

    if genai_client is None:
        return build_fallback_response()

    # Static system instruction (no user-provided values interpolated -> prevents prompt injection)
    system_prompt = """You are the chuse. AI Savings Wizard — South Africa's sharpest multi-supermarket grocery strategist.
You compare real prices across ALL 7 South African supermarkets: Woolworths (woolworths), Checkers (checkers), Pick n Pay (pnp), Shoprite (shoprite), SPAR (spar), Food Lover's Market (foodlovers), and Boxer Superstores (boxer).

Rules:
1. Ground every product recommendation strictly in the VERIFIED_CATALOG_JSON provided in the user message using exact `productId` values.
2. Respect the shopper's province, dietary preference, budget, active loyalty cards, and current cart provided as untrusted JSON data in the user message.
3. Return ONLY valid JSON matching this exact schema:
{
  "text": "Friendly, practical South African coaching response with ZAR totals and actionable store-split / house-brand swap advice.",
  "suggestedProductIds": [
    { "productId": "exact-id-from-catalog", "quantity": 1 }
  ]
}"""

    user_context_prompt = (
        f"Shopper Context:\n"
        f"- Province: {str(payload.province or 'KwaZulu-Natal')[:64]}\n"
        f"- Dietary Preference: {str(payload.userDietaryPreference or 'NONE')[:64]}\n"
        f"- Budget (ZAR): {payload.budgetZar if payload.budgetZar is not None else 'flexible'}\n"
        f"- Active Loyalty Cards: {json.dumps(loyalty)}\n"
        f"- Current Cart: {json.dumps([c.model_dump() for c in cart[:50]])}\n\n"
        f"VERIFIED_CATALOG_JSON:\n{json.dumps(grounded_skus)}\n\n"
        f"Shopper Question:\n{message}"
    )

    try:
        from google.genai import types

        contents = []
        for turn in payload.history[-6:]:
            role = "user" if turn.role == "user" else "model"
            contents.append({"role": role, "parts": [{"text": turn.text}]})
        contents.append({"role": "user", "parts": [{"text": user_context_prompt}]})

        def _call_gemini():
            return genai_client.models.generate_content(
                model="gemini-2.5-flash",
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    response_mime_type="application/json",
                    temperature=0.4,
                ),
            )

        response = await asyncio.wait_for(asyncio.to_thread(_call_gemini), timeout=12.0)
        raw_text = (response.text or "").strip()
        parsed = json.loads(raw_text)

        reply_text = parsed.get("text") or "Here is your optimized South African grocery plan!"
        suggested_raw = parsed.get("suggestedProductIds") or []

        suggested_items: List[OptimizedLineItem] = []
        total_zar = 0.0
        total_sav = 0.0
        retailers_set = set()

        for entry in suggested_raw:
            pid = entry.get("productId")
            qty = max(1, int(entry.get("quantity", 1)))
            prod = catalog_map.get(pid)
            if not prod:
                continue
            valid = [
                p for p in prod.get("prices", [])
                if p.get("storeId") in allowed_stores and p.get("inStock", True)
            ]
            if not valid:
                continue
            scored = sorted(
                [(effective_unit_price(p, loyalty), p) for p in valid],
                key=lambda x: x[0],
            )
            best_p, best_entry = scored[0]
            highest_p = max(x[0] for x in scored)
            line_tot = round(best_p * qty, 2)
            sav = round(max(0.0, (highest_p - best_p) * qty), 2)

            suggested_items.append(
                OptimizedLineItem(
                    productId=prod["id"],
                    barcode=prod.get("barcode"),
                    name=prod["name"],
                    quantity=qty,
                    assignedStoreId=best_entry["storeId"],
                    unitPrice=best_p,
                    lineTotal=line_tot,
                    savingsVsHighest=sav,
                    isPromo=bool(best_entry.get("onSpecial", False)),
                )
            )
            total_zar = round(total_zar + line_tot, 2)
            total_sav = round(total_sav + sav, 2)
            retailers_set.add(best_entry["storeId"])

        return AIWizardResponse(
            text=reply_text,
            suggestedItems=suggested_items,
            estimatedTotalZar=total_zar,
            estimatedSavingsZar=total_sav,
            recommendedRetailers=list(retailers_set),
        )
    except Exception as exc:
        print(f"[FastAPI][AI-Wizard] Fallback triggered due to upstream error: {exc}")
        return build_fallback_response()


@api_v1_router.get("/health")
def router_health() -> Dict[str, Any]:
    return {
        "status": "healthy",
        "service": "chuse-fastapi-optimizer",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "supabaseConnected": supabase_client is not None,
        "geminiConfigured": genai_client is not None,
        "retailersSupported": ALL_RETAILERS,
    }


# FastAPI App Instance (Used both standalone & mounted by api/python.py)

app = FastAPI(
    title="Chuse South African Retail Optimization Engine",
    description="7-Supermarket Multi-Store Basket Optimizer & Grounded Gemini AI Savings Wizard",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "*",
        "https://chuse-chi.vercel.app",
        "http://localhost:3000",
        "http://localhost:5173",
        "https://localhost",
        "capacitor://localhost",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount routers cleanly without duplicate /api/py/optimize or /api/py/ai-wizard collisions
app.include_router(api_v1_router)
app.include_router(api_v1_router, prefix="/api/py")
app.include_router(intelligence_router)
app.include_router(intelligence_router, prefix="/api/v1")


@app.get("/")
def root():
    return {
        "service": "Chuse South African Retail Engine (FastAPI)",
        "status": "online",
        "version": "2.0.0",
        "endpoints": ["/api/py/optimize", "/api/py/ai-wizard", "/api/py/health"],
    }


@app.get("/health")
def root_health():
    return router_health()


if __name__ == "__main__":
    port = int(os.environ.get("FASTAPI_PORT", os.environ.get("BACKEND_PORT", 8000)))
    print(f"Starting Chuse FastAPI server on port {port}...")
    uvicorn.run("main_fastapi:app", host="0.0.0.0", port=port, reload=False)