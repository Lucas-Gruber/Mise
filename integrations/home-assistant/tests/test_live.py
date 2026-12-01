"""Optional live test: real Home Assistant against a running Mise server.

Runs only with MISE_LIVE_URL and MISE_LIVE_TOKEN (API token with write access), e.g.
  MISE_LIVE_URL=http://127.0.0.1:3000 MISE_LIVE_TOKEN=mise_pat_… pytest tests/test_live.py
"""
import os
from urllib.parse import urlparse

import pytest
from homeassistant.components.todo import DOMAIN as TODO_DOMAIN
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import MockConfigEntry
from custom_components.mise.const import CONF_TOKEN, CONF_URL, DOMAIN

URL = os.environ.get("MISE_LIVE_URL", "")
TOKEN = os.environ.get("MISE_LIVE_TOKEN", "")

pytestmark = pytest.mark.skipif(not URL or not TOKEN, reason="MISE_LIVE_URL/MISE_LIVE_TOKEN not set")


@pytest.mark.allow_hosts([urlparse(URL).hostname or "127.0.0.1"])
async def test_live(hass: HomeAssistant, socket_enabled) -> None:
    entry = MockConfigEntry(domain=DOMAIN, unique_id=URL, title="local", data={CONF_URL: URL, CONF_TOKEN: TOKEN})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    entities = hass.states.async_entity_ids(TODO_DOMAIN)
    assert entities
    entity = entities[0]
    name = f"Live-Test {os.getpid()}"
    await hass.services.async_call(TODO_DOMAIN, "add_item", {"item": f"750 g {name}"}, target={"entity_id": entity}, blocking=True)
    await hass.async_block_till_done()
    res = await hass.services.async_call(TODO_DOMAIN, "get_items", {}, target={"entity_id": entity}, blocking=True, return_response=True)
    summaries = [i["summary"] for i in res[entity]["items"]]
    assert f"{name} (750 g)" in summaries
    await hass.services.async_call(TODO_DOMAIN, "update_item", {"item": f"{name} (750 g)", "status": "completed"}, target={"entity_id": entity}, blocking=True)
    await hass.async_block_till_done()
    res = await hass.services.async_call(TODO_DOMAIN, "get_items", {}, target={"entity_id": entity}, blocking=True, return_response=True)
    done = [i for i in res[entity]["items"] if i["summary"] == f"{name} (750 g)"]
    assert done and done[0]["status"] == "completed"
    await hass.services.async_call(TODO_DOMAIN, "remove_item", {"item": [f"{name} (750 g)"]}, target={"entity_id": entity}, blocking=True)
    await hass.async_block_till_done()
    res = await hass.services.async_call(TODO_DOMAIN, "get_items", {}, target={"entity_id": entity}, blocking=True, return_response=True)
    assert f"{name} (750 g)" not in [i["summary"] for i in res[entity]["items"]]
    await hass.config_entries.async_unload(entry.entry_id)
