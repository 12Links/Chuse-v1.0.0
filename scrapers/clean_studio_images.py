#!/usr/bin/env python3
"""
Purges crowdsourced OpenFoodFacts hand/aisle photos and upgrades every SKU
in synced_products.json & src/data/initialProducts.json to clean studio packshots.
"""
import json
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
FILES = [ROOT / "synced_products.json", ROOT / "src" / "data" / "initialProducts.json"]

KEYWORD_STUDIO_IMAGES = [
    (("milk", "amasi", "yoghurt", "cream"), "https://images.unsplash.com/photo-1563636619-e9143da7973b?w=500&auto=format&fit=crop&q=85"),
    (("egg",), "https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?w=500&auto=format&fit=crop&q=85"),
    (("butter", "margarine", "cheddar", "cheese"), "https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?w=500&auto=format&fit=crop&q=85"),
    (("bread", "roll", "wrap", "croissant", "muffin"), "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=500&auto=format&fit=crop&q=85"),
    (("maize", "flour", "rice", "oats", "sugar", "pasta"), "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=500&auto=format&fit=crop&q=85"),
    (("oil", "sauce", "mayonnaise", "chutney", "jam", "peanut"), "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=500&auto=format&fit=crop&q=85"),
    (("bean", "pilchard", "tin", "can"), "https://images.unsplash.com/photo-1534483509719-3feaee7c30da?w=500&auto=format&fit=crop&q=85"),
    (("cereal", "weet", "flakes"), "https://images.unsplash.com/photo-1521483451569-e33803c0330c?w=500&auto=format&fit=crop&q=85"),
    (("chicken", "beef", "mince", "boerewors", "bacon", "pork", "vienna", "polony"), "https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?w=500&auto=format&fit=crop&q=85"),
    (("banana", "apple", "orange", "avocado", "potato", "tomato", "onion", "carrot", "butternut"), "https://images.unsplash.com/photo-1610832958506-aa56368176cf?w=500&auto=format&fit=crop&q=85"),
    (("tea", "coffee", "rooibos"), "https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=500&auto=format&fit=crop&q=85"),
    (("cola", "juice", "water", "oros", "drink"), "https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=500&auto=format&fit=crop&q=85"),
    (("chip", "simba", "chocolate", "biscuit", "rusk", "biltong"), "https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=85"),
    (("washing", "dishwash", "bleach", "softener", "soap", "detergent"), "https://images.unsplash.com/photo-1585421514738-01798e348b17?w=500&auto=format&fit=crop&q=85"),
    (("toilet", "paper", "bag", "napp"), "https://images.unsplash.com/photo-1584556812952-905ffd0c611a?w=500&auto=format&fit=crop&q=85"),
    (("toothpaste", "lotion", "deodorant", "shampoo"), "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=500&auto=format&fit=crop&q=85"),
]

AISLE_FALLBACK_IMAGES = {
    "Milk, Dairy & Eggs": "https://images.unsplash.com/photo-1563636619-e9143da7973b?w=500&auto=format&fit=crop&q=85",
    "Bakery & Bread": "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=500&auto=format&fit=crop&q=85",
    "Pantry Staples": "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=500&auto=format&fit=crop&q=85",
    "Breakfast & Cereals": "https://images.unsplash.com/photo-1521483451569-e33803c0330c?w=500&auto=format&fit=crop&q=85",
    "Fresh Produce": "https://images.unsplash.com/photo-1610832958506-aa56368176cf?w=500&auto=format&fit=crop&q=85",
    "Meat & Poultry": "https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?w=500&auto=format&fit=crop&q=85",
    "Beverages": "https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=500&auto=format&fit=crop&q=85",
    "Snacks & Treats": "https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=85",
    "Household & Cleaning": "https://images.unsplash.com/photo-1585421514738-01798e348b17?w=500&auto=format&fit=crop&q=85",
    "Personal Care": "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=500&auto=format&fit=crop&q=85",
}

def pick_clean_studio_image(name: str, category: str) -> str:
    lower = name.lower()
    for keywords, url in KEYWORD_STUDIO_IMAGES:
        if any(k in lower for k in keywords):
            return url
    return AISLE_FALLBACK_IMAGES.get(category, "https://images.unsplash.com/photo-1542838132-92c53300491e?w=500&auto=format&fit=crop&q=85")

def is_crowdsourced_or_invalid(url: str) -> bool:
    if not url:
        return True
    if "placeholder" in url.lower():
        return True
    host = (urlparse(url).hostname or "").lower()
    return host == "openfoodfacts.org" or host.endswith(".openfoodfacts.org")

def main():
    base_data = json.loads(FILES[0].read_text(encoding="utf-8"))
    cleaned_count = 0
    for item in base_data:
        img = (item.get("imageUrl") or "").strip()
        if is_crowdsourced_or_invalid(img):
            item["imageUrl"] = pick_clean_studio_image(item.get("name", ""), item.get("category", ""))
            cleaned_count += 1

    serialized = json.dumps(base_data, indent=2, ensure_ascii=False) + "\n"
    for f in FILES:
        f.write_text(serialized, encoding="utf-8")
    print(f"Upgraded {cleaned_count} crowdsourced photos to clean studio packshots across {len(base_data)} products.")

if __name__ == "__main__":
    main()
