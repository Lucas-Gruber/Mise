"""Config flow: Mise URL and a personal API token with the shopping:write scope."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import MiseApi, MiseAuthError, MiseError
from .const import CONF_TOKEN, CONF_URL, DOMAIN


async def _validate(hass, url: str, token: str) -> str | None:
    """Returns an error key, or None if the credentials work."""
    try:
        await MiseApi(async_get_clientsession(hass), url, token).lists()
    except MiseAuthError:
        return "invalid_auth"
    except MiseError:
        return "cannot_connect"
    return None


class MiseConfigFlow(ConfigFlow, domain=DOMAIN):
    """Handle a config flow for Mise."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            url = user_input[CONF_URL].strip().rstrip("/")
            if not url.startswith(("http://", "https://")):
                errors[CONF_URL] = "invalid_url"
            else:
                await self.async_set_unique_id(url.lower())
                self._abort_if_unique_id_configured()
                error = await _validate(self.hass, url, user_input[CONF_TOKEN])
                if error is None:
                    return self.async_create_entry(
                        title=url.split("://", 1)[1],
                        data={CONF_URL: url, CONF_TOKEN: user_input[CONF_TOKEN]},
                    )
                errors["base"] = error
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema(
                {vol.Required(CONF_URL): str, vol.Required(CONF_TOKEN): str}
            ),
            errors=errors,
        )

    async def async_step_reauth(self, entry_data: Mapping[str, Any]) -> ConfigFlowResult:
        return await self.async_step_reauth_confirm()

    async def async_step_reauth_confirm(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        entry = self._get_reauth_entry()
        if user_input is not None:
            error = await _validate(self.hass, entry.data[CONF_URL], user_input[CONF_TOKEN])
            if error is None:
                return self.async_update_reload_and_abort(
                    entry, data_updates={CONF_TOKEN: user_input[CONF_TOKEN]}
                )
            errors["base"] = error
        return self.async_show_form(
            step_id="reauth_confirm",
            data_schema=vol.Schema({vol.Required(CONF_TOKEN): str}),
            errors=errors,
        )
