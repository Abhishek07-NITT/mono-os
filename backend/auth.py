import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from typing import Any, Dict, Optional

from fastapi import Depends, HTTPException, Request, Response
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from sqlalchemy.orm import Session

import models
from database import get_db

ALLOWED_EMAIL = "abhishekgowtam102007@gmail.com"
SESSION_COOKIE_NAME = "mono_session"
SESSION_TTL_SECONDS = 60 * 60 * 24 * 30  # 30 days


def get_google_client_id() -> str:
    return (os.environ.get("GOOGLE_CLIENT_ID") or "").strip()


def _get_or_create_session_secret(db: Session) -> str:
    env_secret = (os.environ.get("MONO_SESSION_SECRET") or "").strip()
    if env_secret:
        return env_secret
    row = (
        db.query(models.AppSetting)
        .filter(models.AppSetting.key == "session_secret")
        .first()
    )
    if row and row.value:
        return row.value
    secret = secrets.token_hex(32)
    db.add(models.AppSetting(key="session_secret", value=secret))
    db.commit()
    return secret


def _sign_session(payload: Dict[str, Any], secret: str) -> str:
    body = base64.urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":")).encode("utf-8")
    ).decode("ascii")
    sig = hmac.new(secret.encode("utf-8"), body.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{body}.{sig}"


def _verify_session(token: str, secret: str) -> Optional[Dict[str, Any]]:
    if not token or "." not in token:
        return None
    body, sig = token.rsplit(".", 1)
    expected = hmac.new(
        secret.encode("utf-8"), body.encode("ascii"), hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(sig, expected):
        return None
    try:
        padded = body + "=" * (-len(body) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if not isinstance(payload, dict):
            return None
        if payload.get("exp", 0) < time.time():
            return None
        if str(payload.get("email", "")).lower() != ALLOWED_EMAIL:
            return None
        return payload
    except Exception:
        return None


def verify_google_credential(credential: str) -> Dict[str, Any]:
    client_id = get_google_client_id()
    if not client_id:
        raise HTTPException(
            status_code=500,
            detail="GOOGLE_CLIENT_ID is not configured on the server.",
        )

    try:
        idinfo = id_token.verify_oauth2_token(
            credential, google_requests.Request(), client_id
        )
    except Exception as exc:
        raise HTTPException(
            status_code=401, detail=f"Invalid Google sign-in token: {exc}"
        )

    email = str(idinfo.get("email") or "").strip().lower()
    email_verified = bool(idinfo.get("email_verified"))

    if not email_verified:
        raise HTTPException(status_code=403, detail="Google email is not verified.")

    if email != ALLOWED_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Access denied. This workspace is restricted.",
        )

    return {
        "email": email,
        "name": str(idinfo.get("name") or email),
        "picture": str(idinfo.get("picture") or ""),
    }


def set_session_cookie(response: Response, user: Dict[str, Any], db: Session) -> None:
    secret = _get_or_create_session_secret(db)
    payload = {
        "email": user["email"],
        "name": user.get("name", user["email"]),
        "picture": user.get("picture", ""),
        "exp": int(time.time()) + SESSION_TTL_SECONDS,
    }
    signed = _sign_session(payload, secret)
    is_https = bool(os.environ.get("VERCEL") or os.environ.get("FORCE_SECURE_COOKIE"))
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=signed,
        httponly=True,
        secure=is_https,
        samesite="lax",
        max_age=SESSION_TTL_SECONDS,
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")


def get_current_user_optional(
    request: Request, db: Session = Depends(get_db)
) -> Optional[Dict[str, Any]]:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if not token:
        return None
    secret = _get_or_create_session_secret(db)
    return _verify_session(token, secret)


def require_auth(
    request: Request, db: Session = Depends(get_db)
) -> Dict[str, Any]:
    user = get_current_user_optional(request, db)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return user
