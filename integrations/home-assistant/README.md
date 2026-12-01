# Mise for Home Assistant

Shows your Mise shopping lists as **to-do lists** in Home Assistant: read, add, check off, rename,
add notes and delete items – also by voice ("Add 2 l oat milk to my shopping list") and in
automations. Changes sync both ways (polled every 30 seconds, own changes appear immediately).

Amounts typed in Home Assistant are recognised like in the Mise app: “500 g Mehl” becomes
_Mehl_ with 500 g, so equal ingredients from recipes are added up.

## Installation

The integration lives in this repository (`integrations/home-assistant`). It is not yet published
as a separate HACS repository.

1. Copy `custom_components/mise` into the `custom_components` folder of your Home Assistant
   configuration (e.g. `/config/custom_components/mise`).
2. Restart Home Assistant.
3. In Mise: **Profile → Integrations → API tokens → New token**, access _Lesen und schreiben_
   (read and write). Copy the token (`mise_pat_…`).
4. In Home Assistant: **Settings → Devices & services → Add integration → Mise**, enter the Mise
   address (e.g. `https://rezepte.example.org`) and the token.

Every Mise shopping list (including lists shared with you) becomes a to-do entity; new lists
appear automatically. If the token is revoked, Home Assistant asks for a new one.

## Bring!

Home Assistant's official Bring! integration also provides a to-do list. With an automation you
can, for example, copy new Mise items to Bring!. Mise itself does not talk to Bring! (there is no
official Bring! API); the shopping list page offers “send as text” instead.

## Development

```bash
python3.13 -m venv .venv && .venv/bin/pip install -r requirements-test.txt
.venv/bin/pytest
```

`tests/test_live.py` runs only against a real Mise server (`MISE_LIVE_URL`, `MISE_LIVE_TOKEN`).

Requires Home Assistant 2025.3 or newer (tested with 2026.2). License: see the repository's `LICENSE.md`.
