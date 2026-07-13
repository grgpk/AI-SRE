"""OAuth/OIDC provider registry.

Month 1 ships GitHub. Providers are registered behind a small interface so
additional OIDC providers (Google, Okta, ...) can be added without touching the
route handlers. Authlib's Starlette integration handles the redirect/state/token
exchange; a normalized ``fetch_profile`` maps each provider's user payload to our
common shape.
"""
from __future__ import annotations

from dataclasses import dataclass

from authlib.integrations.starlette_client import OAuth, StarletteOAuth2App

from app.config import settings

oauth = OAuth()


@dataclass
class NormalizedProfile:
    provider: str
    provider_user_id: str
    email: str | None
    display_name: str | None
    avatar_url: str | None


if settings.github_oauth_configured:
    oauth.register(
        name="github",
        client_id=settings.github_client_id,
        client_secret=settings.github_client_secret,
        access_token_url="https://github.com/login/oauth/access_token",
        authorize_url="https://github.com/login/oauth/authorize",
        api_base_url="https://api.github.com/",
        client_kwargs={"scope": "read:user user:email"},
    )


async def fetch_github_profile(client: StarletteOAuth2App, token: dict) -> NormalizedProfile:
    resp = await client.get("user", token=token)
    resp.raise_for_status()
    data = resp.json()

    email = data.get("email")
    if not email:
        emails_resp = await client.get("user/emails", token=token)
        if emails_resp.status_code == 200:
            emails = emails_resp.json()
            primary = next(
                (e for e in emails if e.get("primary") and e.get("verified")), None
            ) or next((e for e in emails if e.get("verified")), None)
            if primary:
                email = primary.get("email")

    return NormalizedProfile(
        provider="github",
        provider_user_id=str(data["id"]),
        email=email,
        display_name=data.get("name") or data.get("login"),
        avatar_url=data.get("avatar_url"),
    )


# provider name -> profile fetcher
PROFILE_FETCHERS = {"github": fetch_github_profile}
