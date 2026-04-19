from __future__ import annotations

from dataclasses import dataclass

import httpx
from fastapi import Depends, Header, HTTPException, status

from proteus_cv.config import get_settings


@dataclass
class AuthenticatedUser:
    id: str
    email: str | None = None
    auth_mode: str = "development"


async def _fetch_supabase_user(access_token: str) -> AuthenticatedUser:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase auth is not configured on the backend.",
        )

    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(
            f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
            headers={
                "Authorization": f"Bearer {access_token}",
                "apikey": settings.supabase_anon_key,
            },
        )
    if response.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Supabase token verification failed.",
        )
    payload = response.json()
    return AuthenticatedUser(id=payload["id"], email=payload.get("email"), auth_mode="supabase")


async def get_current_user(
    authorization: str | None = Header(default=None),
) -> AuthenticatedUser:
    settings = get_settings()
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ", 1)[1].strip()
        return await _fetch_supabase_user(token)

    if settings.allow_development_auth:
        return AuthenticatedUser(id=settings.default_user_id, auth_mode="development")

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authorization bearer token is required.",
    )


async def get_current_user_id(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> str:
    return current_user.id
