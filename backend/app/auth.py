import os
import httpx
import jwt
from jwt import InvalidTokenError
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

security = HTTPBearer(auto_error=False)


def _verify_via_supabase_api(token: str):
    supabase_url = (os.getenv("SUPABASE_URL") or os.getenv("VITE_SUPABASE_URL") or "").strip().rstrip("/")
    api_key = (
        os.getenv("SUPABASE_ANON_KEY")
        or os.getenv("VITE_SUPABASE_ANON_KEY")
        or os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        or ""
    ).strip()

    if not supabase_url or not api_key or "placeholder-project" in supabase_url:
        return None

    try:
        resp = httpx.get(
            f"{supabase_url}/auth/v1/user",
            headers={
                "Authorization": f"Bearer {token}",
                "apikey": api_key,
            },
            timeout=5.0,
        )
        if resp.status_code != 200:
            return None
        data = resp.json()
        uid = data.get("id")
        if not uid:
            return None
        return {
            "uid": str(uid),
            "email": data.get("email"),
            "metadata": data.get("user_metadata") or {},
        }
    except Exception:
        return None


def get_current_user(creds: HTTPAuthorizationCredentials = Depends(security)):
    """
    FastAPI dependency that cryptographically verifies Supabase Bearer JWTs.
    Rejects unsigned, forged, or expired tokens.
    """
    if not creds or not creds.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = creds.credentials.strip()
    if len(token) > 8192 or token.count(".") != 2:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # 1. Verify cryptographically with SUPABASE_JWT_SECRET (HS256, checks signature & exp)
    jwt_secret = (os.getenv("SUPABASE_JWT_SECRET") or "").strip()
    if jwt_secret:
        try:
            payload = jwt.decode(
                token,
                jwt_secret,
                algorithms=["HS256"],
                options={
                    "verify_signature": True,
                    "verify_exp": True,
                    "verify_nbf": True,
                    "verify_aud": False,
                },
            )
            uid = payload.get("sub")
            if not uid:
                raise InvalidTokenError("Missing subject claim")
            return {
                "uid": str(uid),
                "email": payload.get("email"),
                "metadata": payload.get("user_metadata") or {},
            }
        except InvalidTokenError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired authentication token.",
                headers={"WWW-Authenticate": "Bearer"},
            )

    # 2. Fallback: verify authoritatively against Supabase Auth /auth/v1/user
    verified = _verify_via_supabase_api(token)
    if verified:
        return verified

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or unverifiable authentication token.",
        headers={"WWW-Authenticate": "Bearer"},
    )
