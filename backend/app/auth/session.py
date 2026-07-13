"""Signed session cookie (JWT) helpers.

The session is a stateless JWT stored in an httpOnly cookie. It carries only the
user id; everything else is looked up from the DB per request.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Request, Response

from app.config import settings

_ALGO = "HS256"


def issue_session(response: Response, user_id: int) -> None:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=settings.session_max_age)).timestamp()),
    }
    token = jwt.encode(payload, settings.session_secret, algorithm=_ALGO)
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        max_age=settings.session_max_age,
        httponly=True,
        samesite="lax",
        secure=settings.backend_url.startswith("https"),
        path="/",
    )


def clear_session(response: Response) -> None:
    response.delete_cookie(settings.session_cookie_name, path="/")


def read_session(request: Request) -> int | None:
    """Return the user id from a valid session cookie, or None."""
    token = request.cookies.get(settings.session_cookie_name)
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.session_secret, algorithms=[_ALGO])
        return int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
