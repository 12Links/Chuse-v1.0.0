import os
import secrets
import time
from datetime import datetime, timezone
from typing import Any, Dict, Tuple

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import uvicorn

load_dotenv()

from app.routers.intelligence import ALL_STORE_IDS, router as intelligence_router

SUPABASE_URL = os.environ.get("SUPABASE_URL") or os.environ.get("VITE_SUPABASE_URL")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
IS_PROD = bool(
    os.environ.get("VERCEL")
    or os.environ.get("NODE_ENV") == "production"
    or os.environ.get("ENVIRONMENT") == "production"
)

# Bounded sliding-window rate limiter state
_RATE_BUCKETS: Dict[str, Tuple[int, float]] = {}
_MAX_RATE_BUCKETS = 2000


def _client_ip(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for", "")
    if xff:
        return xff.split(",")[0].strip()[:64]
    return (request.client.host if request.client else "unknown")[:64]


def _check_rate_limit(key: str, max_requests: int, window_sec: int) -> Tuple[bool, int]:
    now = time.monotonic()
    if len(_RATE_BUCKETS) >= _MAX_RATE_BUCKETS:
        expired = [k for k, (_, reset_at) in _RATE_BUCKETS.items() if now > reset_at]
        for k in expired[:500]:
            _RATE_BUCKETS.pop(k, None)
        if len(_RATE_BUCKETS) >= _MAX_RATE_BUCKETS:
            _RATE_BUCKETS.pop(next(iter(_RATE_BUCKETS)), None)

    count, reset_at = _RATE_BUCKETS.get(key, (0, 0.0))
    if now > reset_at:
        _RATE_BUCKETS[key] = (1, now + window_sec)
        return True, max_requests - 1
    if count >= max_requests:
        return False, 0
    _RATE_BUCKETS[key] = (count + 1, reset_at)
    return True, max(0, max_requests - (count + 1))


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
    docs_url=None if IS_PROD else "/docs",
    redoc_url=None if IS_PROD else "/redoc",
    openapi_url=None if IS_PROD else "/openapi.json",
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
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.middleware("http")
async def security_and_rate_limit_middleware(request: Request, call_next):
    req_id = (request.headers.get("x-request-id") or "").strip()[:64] or f"py_{secrets.token_hex(6)}"
    request.state.request_id = req_id
    path = request.url.path
    if request.method == "POST":
        ip = _client_ip(request)
        if path.endswith("/ai-wizard"):
            allowed, _ = _check_rate_limit(f"ai:{ip}", max_requests=25, window_sec=900)
            if not allowed:
                return JSONResponse(
                    status_code=429,
                    content={"detail": "AI planner rate limit reached. Please try again later.", "requestId": req_id},
                    headers={"X-Request-Id": req_id},
                )
        else:
            allowed, _ = _check_rate_limit(f"post:{ip}", max_requests=120, window_sec=900)
            if not allowed:
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many requests. Please try again later.", "requestId": req_id},
                    headers={"X-Request-Id": req_id},
                )

    try:
        response = await call_next(request)
    except Exception as exc:
        print(f"[FastAPI Error] {request.method} {path} ({req_id}): {type(exc).__name__}")
        return JSONResponse(
            status_code=500,
            content={"detail": "Internal server error. Please try again shortly.", "requestId": req_id},
            headers={"X-Request-Id": req_id},
        )

    response.headers["X-Request-Id"] = req_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains; preload"
    response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    response.headers["Cache-Control"] = "no-store"
    return response


# Single authoritative intelligence router mounted at root and /api/py (zero duplicate route collisions)
app.include_router(intelligence_router)
app.include_router(intelligence_router, prefix="/api/py")


@app.get("/")
def root():
    return {
        "service": "Chuse Data Intelligence Service (FastAPI)",
        "status": "online",
        "version": "3.0.0",
    }


@app.get("/health")
@app.get("/api/py/health")
def root_health():
    return router_health()


if __name__ == "__main__":
    port = int(os.environ.get("FASTAPI_PORT", os.environ.get("BACKEND_PORT", 8000)))
    print(f"Starting Chuse Python Intelligence service on port {port}...")
    uvicorn.run("main_fastapi:app", host="0.0.0.0", port=port, reload=False)
