import json
import os
from typing import Any, Dict, List, Optional

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(tags=["intelligence"])

ALL_STORE_IDS = [
    "checkers",
    "woolworths",
    "pnp",
    "shoprite",
    "spar",
    "foodlovers",
    "boxer",
]

STORE_NAMES: Dict[str, str] = {
    "checkers": "Checkers",
    "woolworths": "Woolworths",
    "pnp": "Pick n Pay",
    "shoprite": "Shoprite",
    "spar": "SPAR",
    "foodlovers": "Food Lover's Market",
    "boxer": "Boxer Superstores",
}

DELIVERY_FEES: Dict[str, float] = {
    "checkers": 35.0,
    "pnp": 35.0,
    "woolworths": 45.0,
    "spar": 35.0,
    "shoprite": 35.0,
    "foodlovers": 40.0,
    "boxer": 35.0,
}

LOYALTY_LABELS: Dict[str, str] = {
    "checkers": "Checkers Xtra Savings",
    "pnp": "Smart Shopper",
    "woolworths": "W-Rewards",
    "spar": "SPAR Rewards",
    "shoprite": "Shoprite Xtra Savings",
}

# Resolve catalog JSON once for fast serverless cold starts
_WORKSPACE_ROOT = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "..")
)
_CATALOG_CANDIDATES = [
    os.path.join(_WORKSPACE_ROOT, "synced_products.json"),
    os.path.join(_WORKSPACE_ROOT, "src", "data", "initialProducts.json"),
    os.path.join(os.getcwd(), "synced_products.json"),
    os.path.join(os.getcwd(), "src", "data", "initialProducts.json"),
]

_CATALOG_BY_ID: Dict[str, Dict[str, Any]] = {}


def _load_catalog_by_id() -> Dict[str, Dict[str, Any]]:
    global _CATALOG_BY_ID
    if _CATALOG_BY_ID:
        return _CATALOG_BY_ID

    for candidate in _CATALOG_CANDIDATES:
        if os.path.exists(candidate):
            try:
                with open(candidate, "r", encoding="utf-8") as f:
                    raw = json.load(f)
                if isinstance(raw, list) and raw:
                    _CATALOG_BY_ID = {
                        str(item["id"]): item
                        for item in raw
                        if isinstance(item, dict) and item.get("id")
                    }
                    return _CATALOG_BY_ID
            except Exception:
                continue
    return _CATALOG_BY_ID


class BasketPriceItem(BaseModel):
    storeId: str
    price: float
    onSpecial: Optional[bool] = False
    inStock: Optional[bool] = True


class BasketProductItem(BaseModel):
    productId: str
    name: str
    unit: Optional[str] = ""
    category: Optional[str] = ""
    quantity: int = 1
    prices: List[BasketPriceItem] = Field(default_factory=list)


class ChatHistoryItem(BaseModel):
    role: str
    text: str


class AIWizardRequest(BaseModel):
    message: str
    basket: List[BasketProductItem] = Field(default_factory=list)
    loyaltyCards: Dict[str, bool] = Field(default_factory=dict)
    province: str = "Gauteng"
    history: List[ChatHistoryItem] = Field(default_factory=list)


class OptimizeItem(BaseModel):
    productId: str
    quantity: int = 1


class OptimizeRequest(BaseModel):
    items: List[OptimizeItem] = Field(default_factory=list)
    excludedStores: List[str] = Field(default_factory=list)
    loyaltyCards: Dict[str, bool] = Field(default_factory=dict)
    includeDelivery: bool = False


def _effective_price(
    store_id: str,
    price: float,
    on_special: bool,
    in_stock: bool,
    loyalty_cards: Dict[str, bool],
) -> Optional[float]:
    if not in_stock or price <= 0:
        return None
    requires_card = (
        on_special
        and store_id in LOYALTY_LABELS
        and not bool(loyalty_cards.get(store_id, False))
    )
    return round(price * 1.05, 2) if requires_card else round(float(price), 2)


def _summarize_basket(
    basket: List[BasketProductItem], loyalty_cards: Dict[str, bool]
) -> Dict[str, Any]:
    if not basket:
        return {
            "itemCount": 0,
            "cheapestSingleStore": None,
            "splitTotal": 0.0,
            "splitSavings": 0.0,
            "splitStores": [],
        }

    single_totals: Dict[str, Dict[str, Any]] = {}
    for store_id in ALL_STORE_IDS:
        total = 0.0
        available = 0
        for item in basket:
            qty = max(1, item.quantity)
            match = next((p for p in item.prices if p.storeId == store_id), None)
            if match:
                eff = _effective_price(
                    store_id,
                    match.price,
                    bool(match.onSpecial),
                    match.inStock is not False,
                    loyalty_cards,
                )
                if eff is not None:
                    total += eff * qty
                    available += 1
        if available > 0:
            single_totals[store_id] = {
                "storeId": store_id,
                "storeName": STORE_NAMES.get(store_id, store_id),
                "total": round(total, 2),
                "availableCount": available,
                "missingCount": len(basket) - available,
            }

    best_single = None
    if single_totals:
        ranked = sorted(
            single_totals.values(),
            key=lambda s: (s["missingCount"], s["total"]),
        )
        best_single = ranked[0]

    split_total = 0.0
    split_stores_set = set()
    best_per_item: List[Dict[str, Any]] = []

    for item in basket:
        qty = max(1, item.quantity)
        candidates = []
        for pr in item.prices:
            eff = _effective_price(
                pr.storeId,
                pr.price,
                bool(pr.onSpecial),
                pr.inStock is not False,
                loyalty_cards,
            )
            if eff is not None:
                candidates.append((eff, pr.storeId, bool(pr.onSpecial)))
        if candidates:
            candidates.sort(key=lambda c: c[0])
            best_price, best_store, on_special = candidates[0]
            line_total = round(best_price * qty, 2)
            split_total += line_total
            split_stores_set.add(STORE_NAMES.get(best_store, best_store))
            best_per_item.append(
                {
                    "name": item.name,
                    "quantity": qty,
                    "store": STORE_NAMES.get(best_store, best_store),
                    "unitPrice": best_price,
                    "lineTotal": line_total,
                    "onSpecial": on_special,
                }
            )

    split_total = round(split_total, 2)
    split_savings = (
        round(max(0.0, best_single["total"] - split_total), 2)
        if best_single
        else 0.0
    )

    return {
        "itemCount": sum(max(1, i.quantity) for i in basket),
        "cheapestSingleStore": best_single,
        "splitTotal": split_total,
        "splitSavings": split_savings,
        "splitStores": sorted(split_stores_set),
        "bestPerItem": best_per_item[:8],
    }


def _build_smart_fallback_reply(
    payload: AIWizardRequest, summary: Dict[str, Any]
) -> str:
    lower_msg = payload.message.lower()
    active_cards = [
        LOYALTY_LABELS.get(k, k)
        for k, enabled in payload.loyaltyCards.items()
        if enabled
    ]
    cards_line = (
        f"Active loyalty cards factored in: **{', '.join(active_cards)}**."
        if active_cards
        else "Tip: Toggle your **Checkers Xtra Savings** or **Smart Shopper** cards in Settings to unlock member-only shelf specials."
    )

    best_single = summary.get("cheapestSingleStore")
    if best_single and summary["itemCount"] > 0:
        item_lines = "\n".join(
            f"- **{it['name']}** (x{it['quantity']}): **R{it['lineTotal']:.2f}** at **{it['store']}**"
            + (" *(On Special)*" if it["onSpecial"] else "")
            for it in summary.get("bestPerItem", [])[:5]
        )

        if "split" in lower_msg or "cheapest" in lower_msg or "optim" in lower_msg:
            return (
                f"**Howzit from {payload.province}!** Here is your sharpest basket breakdown in ZAR:\n\n"
                f"- **Best Single Store:** **{best_single['storeName']}** at **R{best_single['total']:.2f}**\n"
                f"- **Optimal Split Basket:** **R{summary['splitTotal']:.2f}** across **{', '.join(summary['splitStores'])}** "
                f"(saves **R{summary['splitSavings']:.2f}** vs. shopping at one store)\n\n"
                f"**Cheapest picks per item:**\n{item_lines}\n\n"
                f"{cards_line}"
            )

        if "swap" in lower_msg or "house" in lower_msg or "brand" in lower_msg:
            return (
                f"**Lekker!** Swapping branded items in your **{summary['itemCount']}-item** basket to SA house-brands can trim another **15%–22%** off your **R{best_single['total']:.2f}** total:\n\n"
                f"- **Checkers:** Swap to **Housebrand** or **Simple Truth** (especially on milk, pantry staples, and cereals)\n"
                f"- **Pick n Pay:** Look for **No Name** & **PnP Livewell** Smart Shopper combos\n"
                f"- **Shoprite / Boxer:** Bulk 2kg–10kg staples (maize meal, rice, cooking oil) usually beat smaller packs by 12%+\n\n"
                f"{cards_line}"
            )

        return (
            f"**Howzit!** Looking at your **{summary['itemCount']}-item** basket in **{payload.province}**:\n\n"
            f"- **Lowest single-store total:** **{best_single['storeName']}** at **R{best_single['total']:.2f}**\n"
            f"- **Multi-store split total:** **R{summary['splitTotal']:.2f}** (extra **R{summary['splitSavings']:.2f}** saved)\n\n"
            f"**Top picks from your basket:**\n{item_lines}\n\n"
            f"{cards_line}\n\n"
            f"Ask me to **split your basket**, suggest **house-brand swaps**, or plan a **budget meal** around these items!"
        )

    if "swap" in lower_msg or "house" in lower_msg:
        return (
            f"**Lekker!** House-brand swaps are the quickest way to beat food inflation in **{payload.province}** 🛒\n\n"
            f"- **Checkers Housebrand / Simple Truth** for dairy, oats, and tinned staples\n"
            f"- **PnP No Name** for sugar, flour, rice, and household cleaning\n"
            f"- **SPAR Brand** & **Boxer** bulk packs for maize meal and cooking oil\n\n"
            f"Add a few items to your basket and I'll calculate exact ZAR savings for your list!"
        )

    return (
        f"**Howzit!** I'm the **chuse. Saving Wizard** for **{payload.province}**.\n\n"
        f"Add a few everyday staples (like milk, bread, eggs, rice, or coffee) to your basket, and I'll compare **Checkers, Pick n Pay, Woolworths, Shoprite, SPAR, Food Lover's Market, and Boxer** to show you:\n"
        f"- Your cheapest single store vs. split-basket savings in **ZAR**\n"
        f"- Smart house-brand swaps & loyalty card deals\n"
        f"- Budget-friendly SA meal ideas using items on special\n\n"
        f"{cards_line}"
    )


async def _call_gemini(
    api_key: str,
    system_instruction: str,
    contents: List[Dict[str, Any]],
) -> Optional[str]:
    models_to_try = ["gemini-2.5-flash", "gemini-2.0-flash"]
    headers = {"Content-Type": "application/json", "User-Agent": "chuse-ai-wizard/1.0"}
    body = {
        "system_instruction": {"parts": [{"text": system_instruction}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.6, "maxOutputTokens": 900},
    }

    async with httpx.AsyncClient(timeout=20.0) as client:
        for model in models_to_try:
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{model}:generateContent?key={api_key}"
            )
            try:
                resp = await client.post(url, json=body, headers=headers)
                if resp.status_code != 200:
                    continue
                data = resp.json()
                candidates = data.get("candidates") or []
                if not candidates:
                    continue
                parts = candidates[0].get("content", {}).get("parts") or []
                text = "".join(
                    p.get("text", "") for p in parts if isinstance(p, dict)
                ).strip()
                if text:
                    return text
            except Exception:
                continue
    return None


@router.post("/ai-wizard")
async def ai_wizard(payload: AIWizardRequest):
    """Gemini-powered South African grocery savings coach with deterministic ZAR fallback."""
    message = (payload.message or "").strip()
    if not message:
        raise HTTPException(status_code=400, detail="Missing message parameter")

    summary = _summarize_basket(payload.basket, payload.loyaltyCards)
    api_key = (
        os.getenv("GEMINI_API_KEY")
        or os.getenv("GOOGLE_API_KEY")
        or ""
    ).strip()

    if api_key:
        active_cards = [
            LOYALTY_LABELS.get(k, k)
            for k, enabled in payload.loyaltyCards.items()
            if enabled
        ]
        system_instruction = (
            "You are the chuse. Saving Wizard — a sharp, friendly South African grocery budget coach.\n"
            "You compare prices in South African Rand (ZAR / R) across Checkers, Pick n Pay, Woolworths, "
            "Shoprite, SPAR, Food Lover's Market, and Boxer Superstores.\n"
            f"Shopper Province/Region: {payload.province}\n"
            f"Active Loyalty Cards: {', '.join(active_cards) if active_cards else 'None enabled'}\n"
            "Use natural, helpful South African phrasing ('Howzit', 'lekker', 'R') without overdoing slang. "
            "Always cite real Rand amounts from the basket data provided below when available, and format responses cleanly with markdown bullets.\n\n"
            f"Computed Basket Summary:\n{json.dumps(summary, indent=2)}\n\n"
            f"Current Basket Items:\n{json.dumps([b.model_dump() for b in payload.basket], indent=2)}"
        )

        contents: List[Dict[str, Any]] = []
        for h in payload.history[-10:]:
            role = "user" if h.role == "user" else "model"
            if h.text and h.text.strip():
                contents.append({"role": role, "parts": [{"text": h.text.strip()}]})
        contents.append({"role": "user", "parts": [{"text": message}]})

        ai_text = await _call_gemini(api_key, system_instruction, contents)
        if ai_text:
            return {
                "reply": ai_text,
                "text": ai_text,
                "source": "gemini",
                "basketSummary": summary,
            }

    fallback_reply = _build_smart_fallback_reply(payload, summary)
    return {
        "reply": fallback_reply,
        "text": fallback_reply,
        "source": "smart-fallback",
        "basketSummary": summary,
    }


@router.post("/optimize")
def optimize_basket(payload: OptimizeRequest):
    """Deterministic multi-supermarket single-store vs split-basket optimizer."""
    if not payload.items:
        return {"singleStoreBest": None, "splitStoreBest": None}

    catalog = _load_catalog_by_id()
    excluded = set(payload.excludedStores or [])
    allowed_stores = [s for s in ALL_STORE_IDS if s not in excluded]
    if not allowed_stores:
        return {"singleStoreBest": None, "splitStoreBest": None}

    hydrated = []
    for item in payload.items:
        prod = catalog.get(item.productId)
        if prod:
            hydrated.append((prod, max(1, int(item.quantity or 1))))

    if not hydrated:
        return {"singleStoreBest": None, "splitStoreBest": None}

    # 1. Evaluate every allowed store as a single-store trip
    store_candidates = []
    for store_id in allowed_stores:
        subtotal = 0.0
        missing_items: List[str] = []
        available_count = 0

        for prod, qty in hydrated:
            prices = prod.get("prices") or []
            match = next((p for p in prices if p.get("storeId") == store_id), None)
            eff = None
            if match:
                eff = _effective_price(
                    store_id,
                    float(match.get("price") or 0),
                    bool(match.get("onSpecial", False)),
                    match.get("inStock", True) is not False,
                    payload.loyaltyCards,
                )
            if eff is not None:
                subtotal += eff * qty
                available_count += 1
            else:
                missing_items.append(str(prod.get("name") or prod.get("id")))

        if available_count == 0:
            continue

        delivery_fee = (
            DELIVERY_FEES.get(store_id, 35.0) if payload.includeDelivery else 0.0
        )
        total = round(subtotal + delivery_fee, 2)
        store_candidates.append(
            {
                "storeId": store_id,
                "total": total,
                "missingItems": missing_items,
            }
        )

    single_store_best = None
    if store_candidates:
        store_candidates.sort(key=lambda c: (len(c["missingItems"]), c["total"]))
        single_store_best = store_candidates[0]

    # 2. Evaluate optimal multi-store split allocation
    allocations: List[Dict[str, Any]] = []
    split_subtotal = 0.0
    used_stores = set()

    for prod, qty in hydrated:
        best_opt = None
        for pr in prod.get("prices") or []:
            s_id = pr.get("storeId")
            if not s_id or s_id in excluded:
                continue
            eff = _effective_price(
                s_id,
                float(pr.get("price") or 0),
                bool(pr.get("onSpecial", False)),
                pr.get("inStock", True) is not False,
                payload.loyaltyCards,
            )
            if eff is None:
                continue
            if best_opt is None or eff < best_opt["unitPrice"]:
                best_opt = {
                    "storeId": s_id,
                    "unitPrice": eff,
                    "onSpecial": bool(pr.get("onSpecial", False)),
                }

        if best_opt:
            line_total = round(best_opt["unitPrice"] * qty, 2)
            split_subtotal += line_total
            used_stores.add(best_opt["storeId"])
            allocations.append(
                {
                    "productId": str(prod.get("id")),
                    "productName": str(prod.get("name")),
                    "quantity": qty,
                    "storeId": best_opt["storeId"],
                    "unitPrice": best_opt["unitPrice"],
                    "lineTotal": line_total,
                    "onSpecial": best_opt["onSpecial"],
                }
            )

    split_delivery = (
        sum(DELIVERY_FEES.get(s_id, 35.0) for s_id in used_stores)
        if payload.includeDelivery
        else 0.0
    )
    split_total = round(split_subtotal + split_delivery, 2)
    savings_vs_single = (
        round(max(0.0, single_store_best["total"] - split_total), 2)
        if single_store_best
        else 0.0
    )

    split_store_best = (
        {
            "total": split_total,
            "savingsVsSingleStore": savings_vs_single,
            "allocations": allocations,
        }
        if allocations
        else None
    )

    return {
        "singleStoreBest": single_store_best,
        "splitStoreBest": split_store_best,
    }
