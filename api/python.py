import os
import sys

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.join(CURRENT_DIR, "..", "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from main_fastapi import app, router_health  # noqa: E402


@app.get("/api/py")
def py_root():
    return {
        "service": "Chuse South African Retail Engine (FastAPI Serverless)",
        "status": "online",
        "version": "2.0.0",
        "endpoints": [
            "/api/py/health",
            "/api/py/ai-wizard",
            "/api/py/optimize",
        ],
        "docs": "/api/py/docs",
        "health": router_health(),
    }