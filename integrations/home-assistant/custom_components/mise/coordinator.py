"""Polls Mise for all shopping lists of the configured account."""

from __future__ import annotations

from dataclasses import dataclass
import logging
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryAuthFailed
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .api import MiseApi, MiseAuthError, MiseError
from .const import DOMAIN, SCAN_INTERVAL

_LOGGER = logging.getLogger(__name__)


@dataclass
class ShoppingList:
    """One Mise shopping list with its items."""

    id: str
    name: str
    items: list[dict[str, Any]]


class MiseCoordinator(DataUpdateCoordinator[dict[str, ShoppingList]]):
    """Keeps all lists fresh; entities read from `data`."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry, api: MiseApi) -> None:
        super().__init__(
            hass, _LOGGER, name=DOMAIN, update_interval=SCAN_INTERVAL, config_entry=entry
        )
        self.api = api

    async def _async_update_data(self) -> dict[str, ShoppingList]:
        try:
            result: dict[str, ShoppingList] = {}
            for summary in await self.api.lists():
                state = await self.api.state(summary["id"])
                items = [i for i in state["items"] if not i.get("deleted")]
                result[summary["id"]] = ShoppingList(summary["id"], summary["name"], items)
            return result
        except MiseAuthError as err:
            raise ConfigEntryAuthFailed("The Mise API token is no longer valid") from err
        except MiseError as err:
            raise UpdateFailed(f"Mise is not reachable: {err}") from err
