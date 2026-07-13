"""Authentication routes: OAuth login/callback, session inspection, logout."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import get_current_user
from app.auth.oauth import PROFILE_FETCHERS, oauth
from app.auth.session import clear_session, issue_session
from app.config import settings
from app.db import get_db
from app.models import User
from app.schemas import UserOut

router = APIRouter(prefix="/auth", tags=["auth"])

DEFAULT_PROVIDER = "github"


@router.get("/login")
async def login(request: Request, provider: str = DEFAULT_PROVIDER):
    client = oauth.create_client(provider)
    if client is None:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            f"OAuth provider '{provider}' is not configured. "
            "Set GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET.",
        )
    redirect_uri = f"{settings.backend_url}/auth/callback"
    return await client.authorize_redirect(request, redirect_uri)


@router.get("/callback")
async def callback(
    request: Request,
    provider: str = DEFAULT_PROVIDER,
    db: AsyncSession = Depends(get_db),
):
    client = oauth.create_client(provider)
    if client is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Provider not configured")

    token = await client.authorize_access_token(request)
    profile = await PROFILE_FETCHERS[provider](client, token)

    result = await db.execute(
        select(User).where(
            User.provider == profile.provider,
            User.provider_user_id == profile.provider_user_id,
        )
    )
    user = result.scalar_one_or_none()
    if user is None:
        user = User(provider=profile.provider, provider_user_id=profile.provider_user_id)
        db.add(user)
    # Refresh mutable profile fields on every login.
    user.email = profile.email
    user.display_name = profile.display_name
    user.avatar_url = profile.avatar_url
    await db.commit()
    await db.refresh(user)

    response = RedirectResponse(url=settings.frontend_url)
    issue_session(response, user.id)
    return response


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)) -> User:
    return user


@router.post("/logout")
async def logout(response: Response):
    clear_session(response)
    return {"ok": True}
