"""Shared fixtures: a fake Mise API on https://mise.test."""

from __future__ import annotations

from typing import Any

import pytest

from pytest_homeassistant_custom_component.test_util.aiohttp import AiohttpClientMocker

URL = "https://mise.test"
TOKEN = "mise_pat_test"
LIST_ID = "0190a3c4-0000-7000-8000-000000000001"


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    """Load custom_components/mise."""
    yield


def item(**over: Any) -> dict[str, Any]:
    base = {
        "id": "0190a3c4-0000-7000-8000-0000000000aa",
        "name": "Hafermilch",
        "quantity": {"kind": "exact", "value": 2, "unit": "l"},
        "category": "dairy",
        "note": None,
        "checked": False,
        "sortKey": "a0",
        "sources": [],
        "deleted": False,
        "changeSeq": 1,
    }
    return {**base, **over}


@pytest.fixture
def mise_api(aioclient_mock: AiohttpClientMocker):
    """Registers list endpoints; returns a function to replace the list items."""

    def register(items: list[dict[str, Any]]) -> None:
        aioclient_mock.clear_requests()
        aioclient_mock.get(
            f"{URL}/api/v1/shopping-lists",
            json={"items": [{"id": LIST_ID, "name": "Wocheneinkauf", "role": "owner",
                             "shared": False, "openCount": 1, "changeSeq": 1}]},
        )
        aioclient_mock.get(
            f"{URL}/api/v1/shopping-lists/{LIST_ID}",
            json={"list": {}, "items": items, "changeSeq": 1, "full": True},
        )
        aioclient_mock.post(
            f"{URL}/api/v1/shopping-lists/{LIST_ID}/ops",
            json={"list": {}, "items": [], "changeSeq": 2, "full": False},
        )

    return register
