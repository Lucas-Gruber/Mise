"""Each Mise shopping list becomes a Home Assistant to-do list."""

from __future__ import annotations

from typing import Any
import uuid

from homeassistant.components.todo import (
    TodoItem,
    TodoItemStatus,
    TodoListEntity,
    TodoListEntityFeature,
)
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from . import MiseConfigEntry
from .const import DOMAIN
from .coordinator import MiseCoordinator

UNIT_LABELS = {
    "tsp": "TL",
    "tbsp": "EL",
    "piece": "Stk.",
    "pinch": "Prise",
    "clove": "Zehe",
    "can": "Dose",
    "pack": "Pck.",
    "bunch": "Bund",
}


def format_quantity(q: dict[str, Any] | None) -> str:
    """Compact amount like the Mise app ("2 l", "100–150 g", "nach Geschmack")."""
    if not q:
        return ""

    def num(v: float) -> str:
        return f"{v:g}".replace(".", ",")

    unit = q.get("unitText") or UNIT_LABELS.get(q.get("unit") or "", q.get("unit") or "")
    kind = q.get("kind")
    if kind == "exact" and q.get("value") is not None:
        amount = num(q["value"])
    elif kind == "range" and q.get("min") is not None and q.get("max") is not None:
        amount = f"{num(q['min'])}–{num(q['max'])}"
    elif kind == "to_taste":
        return "nach Geschmack"
    elif kind == "as_needed":
        return "nach Bedarf"
    else:
        amount = ""
    return f"{amount} {unit}".strip()


def summary_of(item: dict[str, Any]) -> str:
    """List entry text: "Hafermilch (2 l)"."""
    amount = format_quantity(item.get("quantity"))
    return f"{item['name']} ({amount})" if amount else item["name"]


async def async_setup_entry(
    hass: HomeAssistant,
    entry: MiseConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Create one entity per list and add lists created later in Mise."""
    coordinator = entry.runtime_data
    known: set[str] = set()

    @callback
    def add_new_lists() -> None:
        new = [lid for lid in coordinator.data if lid not in known]
        known.update(new)
        async_add_entities(MiseTodoList(coordinator, entry, lid) for lid in new)

    add_new_lists()
    entry.async_on_unload(coordinator.async_add_listener(add_new_lists))


class MiseTodoList(CoordinatorEntity[MiseCoordinator], TodoListEntity):
    """A Mise shopping list."""

    _attr_has_entity_name = True
    _attr_supported_features = (
        TodoListEntityFeature.CREATE_TODO_ITEM
        | TodoListEntityFeature.UPDATE_TODO_ITEM
        | TodoListEntityFeature.DELETE_TODO_ITEM
        | TodoListEntityFeature.SET_DESCRIPTION_ON_ITEM
    )

    def __init__(self, coordinator: MiseCoordinator, entry: MiseConfigEntry, list_id: str) -> None:
        super().__init__(coordinator)
        self._list_id = list_id
        self._attr_unique_id = f"{entry.unique_id or entry.entry_id}_{list_id}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.unique_id or entry.entry_id)},
            name=f"Mise ({entry.title})",
            manufacturer="Mise",
            configuration_url=coordinator.api._base,  # noqa: SLF001
        )

    @property
    def available(self) -> bool:
        return super().available and self._list_id in self.coordinator.data

    @property
    def name(self) -> str | None:
        current = self.coordinator.data.get(self._list_id)
        return current.name if current else None

    def _items(self) -> list[dict[str, Any]]:
        current = self.coordinator.data.get(self._list_id)
        return current.items if current else []

    @property
    def todo_items(self) -> list[TodoItem]:
        return [
            TodoItem(
                uid=item["id"],
                summary=summary_of(item),
                status=TodoItemStatus.COMPLETED if item["checked"] else TodoItemStatus.NEEDS_ACTION,
                description=item.get("note"),
            )
            for item in self._items()
        ]

    async def _apply(self, ops: list[dict[str, Any]]) -> None:
        await self.coordinator.api.ops(self._list_id, ops)
        # Refresh right away (async_request_refresh is debounced) so the change shows instantly.
        await self.coordinator.async_refresh()

    async def async_create_todo_item(self, item: TodoItem) -> None:
        entry: dict[str, Any] = {
            "id": str(uuid.uuid4()),
            "name": (item.summary or "").strip()[:200],
            "parse": True,
            "checked": item.status == TodoItemStatus.COMPLETED,
        }
        if item.description:
            entry["note"] = item.description[:300]
        await self._apply([{"type": "upsert", "item": entry}])

    async def async_update_todo_item(self, item: TodoItem) -> None:
        current = next((i for i in self._items() if i["id"] == item.uid), None)
        if current is None:
            return
        checked = item.status == TodoItemStatus.COMPLETED
        renamed = item.summary is not None and item.summary != summary_of(current)
        note_changed = (item.description or None) != (current.get("note") or None)
        if renamed or note_changed:
            entry: dict[str, Any] = {
                "id": current["id"],
                "name": (item.summary if renamed else current["name"]).strip()[:200],
                "checked": checked,
                "sortKey": current["sortKey"],
            }
            if renamed:
                entry["parse"] = True
            elif current.get("quantity"):
                entry["quantity"] = current["quantity"]
            if current.get("category"):
                entry["category"] = current["category"]
            if item.description:
                entry["note"] = item.description[:300]
            await self._apply([{"type": "upsert", "item": entry}])
        elif checked != current["checked"]:
            await self._apply([{"type": "check", "id": current["id"], "checked": checked}])

    async def async_delete_todo_items(self, uids: list[str]) -> None:
        await self._apply([{"type": "delete", "id": uid} for uid in uids])
