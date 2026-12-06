import os
from datetime import datetime, timezone
from typing import Any, Dict

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

load_dotenv()

from app.routers.intelligence import ALL_STORE_IDS, router as intelligence_router

SUPABASE_URL = os.environ.get("SUPABASE_URL") or os.environ.get("VITE_SUPABASE_URL")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")


def router_health() -> Dict[str, Any]:
    return {
        "status": "healthy",
        "service": "chuse-python-intelligence",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "supabaseConfigured": bool(SUPABASE_URL and "placeholder-project" not in SUPABASE_URL),
        "geminiConfigured": bool(GEMINI_API_KEY),
        "retailersSupported": ALL_STORE_IDS,
    }


app = FastAPI(
    title="Chuse Data Intelligence Service",
    description="Python data engineering, fuzzy SKU matching, and price-timing service for South African grocery retail.",
    version="3.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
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

# Single authoritative intelligence router mounted at root and /api/py (zero duplicate route collisions)
app.include_router(intelligence_router)
app.include_router(intelligence_router, prefix="/api/py")


@app.get("/")
def root():
    return {
        "service": "Chuse Data Intelligence Service (FastAPI)",
        "status": "online",
        "version": "3.0.0",
        "endpoints": [
            "/api/py/health",
            "/api/py/optimize",
            "/api/py/ai-wizard",
            "/api/py/sku/fuzzy-match",
            "/api/py/price-timing/{product_id}",
        ],
    }


@app.get("/health")
@app.get("/api/py/health")
def root_health():
    return router_health()


if __name__ == "__main__":
    port = int(os.environ.get("FASTAPI_PORT", os.environ.get("BACKEND_PORT", 8000)))
    print(f"Starting Chuse Python Intelligence service on port {port}...")
    uvicorn.run("main_fastapi:app", host="0.0.0.0", port=port, reload=False)
