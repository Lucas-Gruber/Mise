"""Mise shopping lists as Home Assistant to-do lists."""

from __future__ import annotations

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import MiseApi
from .const import CONF_TOKEN, CONF_URL
from .coordinator import MiseCoordinator

PLATFORMS = [Platform.TODO]

type MiseConfigEntry = ConfigEntry[MiseCoordinator]


async def async_setup_entry(hass: HomeAssistant, entry: MiseConfigEntry) -> bool:
    """Set up Mise from a config entry."""
    api = MiseApi(async_get_clientsession(hass), entry.data[CONF_URL], entry.data[CONF_TOKEN])
    coordinator = MiseCoordinator(hass, entry, api)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: MiseConfigEntry) -> bool:
    """Unload a config entry."""
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
