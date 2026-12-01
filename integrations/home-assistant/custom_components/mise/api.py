"""Small client for the Mise REST API (shopping lists only)."""

from __future__ import annotations

from typing import Any

import aiohttp


class MiseError(Exception):
    """Mise could not be reached or returned an error."""


class MiseAuthError(MiseError):
    """The API token is invalid, expired or lacks the shopping:write scope."""


class MiseApi:
    """Talks to /api/v1/shopping-lists with a personal API token (mise_pat_…)."""

    def __init__(self, session: aiohttp.ClientSession, url: str, token: str) -> None:
        self._session = session
        self._base = url.rstrip("/")
        self._headers = {"Authorization": f"Bearer {token}", "Accept": "application/json"}

    async def _request(self, method: str, path: str, json: Any = None) -> Any:
        try:
            async with self._session.request(
                method,
                f"{self._base}{path}",
                json=json,
                headers=self._headers,
                timeout=aiohttp.ClientTimeout(total=15),
            ) as resp:
                if resp.status in (401, 403):
                    raise MiseAuthError(f"HTTP {resp.status}")
                if resp.status >= 400:
                    raise MiseError(f"HTTP {resp.status}")
                if resp.status == 204:
                    return None
                return await resp.json()
        except (aiohttp.ClientError, TimeoutError) as err:
            raise MiseError(str(err)) from err

    async def lists(self) -> list[dict[str, Any]]:
        """All shopping lists of the token's user."""
        data = await self._request("GET", "/api/v1/shopping-lists")
        return data["items"]

    async def state(self, list_id: str) -> dict[str, Any]:
        """Complete state of one list (open and checked items)."""
        return await self._request("GET", f"/api/v1/shopping-lists/{list_id}")

    async def ops(self, list_id: str, ops: list[dict[str, Any]]) -> dict[str, Any]:
        """Applies item operations (upsert, check, delete) in order."""
        return await self._request(
            "POST", f"/api/v1/shopping-lists/{list_id}/ops", json={"ops": ops}
        )
