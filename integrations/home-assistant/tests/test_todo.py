"""To-do platform tests: items from Mise, and writes back to Mise."""

from __future__ import annotations

import json

import pytest

from homeassistant.components.todo import DOMAIN as TODO_DOMAIN
from homeassistant.core import HomeAssistant

from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.mise.const import CONF_TOKEN, CONF_URL, DOMAIN
from custom_components.mise.todo import format_quantity

from .conftest import LIST_ID, TOKEN, URL, item

ENTITY = "todo.mise_mise_test_wocheneinkauf"


@pytest.fixture
async def setup(hass: HomeAssistant, mise_api):
    mise_api([item(), item(id="0190a3c4-0000-7000-8000-0000000000bb", name="Brot",
                          quantity=None, checked=True, note="vom Bäcker")])
    entry = MockConfigEntry(
        domain=DOMAIN, unique_id=URL, title="mise.test", data={CONF_URL: URL, CONF_TOKEN: TOKEN}
    )
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


def last_ops(aioclient_mock) -> list[dict]:
    calls = [c for c in aioclient_mock.mock_calls if str(c[1]).endswith("/ops")]
    return calls[-1][2]["ops"]


async def test_lists_become_todo_entities(hass: HomeAssistant, setup) -> None:
    state = hass.states.get(ENTITY)
    assert state is not None, hass.states.async_entity_ids(TODO_DOMAIN)
    assert state.state == "1"  # open items
    result = await hass.services.async_call(
        TODO_DOMAIN, "get_items", {}, target={"entity_id": ENTITY}, blocking=True,
        return_response=True,
    )
    items = result[ENTITY]["items"]
    assert [(i["summary"], i["status"]) for i in items] == [
        ("Hafermilch (2 l)", "needs_action"),
        ("Brot", "completed"),
    ]
    assert items[1]["description"] == "vom Bäcker"


async def test_add_item_lets_mise_parse_the_amount(
    hass: HomeAssistant, setup, aioclient_mock
) -> None:
    await hass.services.async_call(
        TODO_DOMAIN, "add_item", {"item": "500 g Mehl"}, target={"entity_id": ENTITY},
        blocking=True,
    )
    [op] = last_ops(aioclient_mock)
    assert op["type"] == "upsert"
    assert op["item"]["name"] == "500 g Mehl"
    assert op["item"]["parse"] is True
    assert op["item"]["checked"] is False


async def test_check_off_and_delete(hass: HomeAssistant, setup, aioclient_mock) -> None:
    await hass.services.async_call(
        TODO_DOMAIN, "update_item", {"item": "Hafermilch (2 l)", "status": "completed"},
        target={"entity_id": ENTITY}, blocking=True,
    )
    assert last_ops(aioclient_mock) == [
        {"type": "check", "id": "0190a3c4-0000-7000-8000-0000000000aa", "checked": True}
    ]
    await hass.services.async_call(
        TODO_DOMAIN, "remove_item", {"item": ["Brot"]}, target={"entity_id": ENTITY},
        blocking=True,
    )
    assert last_ops(aioclient_mock) == [
        {"type": "delete", "id": "0190a3c4-0000-7000-8000-0000000000bb"}
    ]


async def test_rename_and_note_keep_other_fields(
    hass: HomeAssistant, setup, aioclient_mock
) -> None:
    await hass.services.async_call(
        TODO_DOMAIN, "update_item", {"item": "Hafermilch (2 l)", "description": "Bio"},
        target={"entity_id": ENTITY}, blocking=True,
    )
    [op] = last_ops(aioclient_mock)
    assert op["item"] == {
        "id": "0190a3c4-0000-7000-8000-0000000000aa",
        "name": "Hafermilch",
        "checked": False,
        "sortKey": "a0",
        "quantity": {"kind": "exact", "value": 2, "unit": "l"},
        "category": "dairy",
        "note": "Bio",
    }
    await hass.services.async_call(
        TODO_DOMAIN, "update_item", {"item": "Hafermilch (2 l)", "rename": "3 l Hafermilch"},
        target={"entity_id": ENTITY}, blocking=True,
    )
    [op] = last_ops(aioclient_mock)
    assert op["item"]["name"] == "3 l Hafermilch"
    assert op["item"]["parse"] is True
    assert "quantity" not in op["item"]


async def test_auth_failure_starts_reauth(hass: HomeAssistant, aioclient_mock) -> None:
    aioclient_mock.get(f"{URL}/api/v1/shopping-lists", status=401)
    entry = MockConfigEntry(
        domain=DOMAIN, unique_id=URL, title="mise.test", data={CONF_URL: URL, CONF_TOKEN: TOKEN}
    )
    entry.add_to_hass(hass)
    assert not await hass.config_entries.async_setup(entry.entry_id)
    flows = hass.config_entries.flow.async_progress()
    assert any(f["context"]["source"] == "reauth" for f in flows)


def test_format_quantity() -> None:
    assert format_quantity({"kind": "exact", "value": 1.5, "unit": "kg"}) == "1,5 kg"
    assert format_quantity({"kind": "range", "min": 100, "max": 150, "unit": "g"}) == "100–150 g"
    assert format_quantity({"kind": "exact", "value": 2, "unit": "tbsp"}) == "2 EL"
    assert format_quantity({"kind": "to_taste"}) == "nach Geschmack"
    assert format_quantity(None) == ""
