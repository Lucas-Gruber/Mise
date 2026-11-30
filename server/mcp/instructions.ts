/** Server instructions shown to MCP clients such as ChatGPT. */
export const MCP_INSTRUCTIONS = `Mise is the user's personal recipe library with cookbooks.
Typical flow to save a recipe from a video, image or description:
1. Call get_recipe_schema once and follow its guide.
2. Optionally call search_recipes to avoid duplicates and list_cookbooks to pick a cookbook.
3. Build a structured recipe document and call validate_recipe; fix all errors.
4. Call create_recipe with an idempotencyKey (and cookbookId if the user named a cookbook).
5. Tell the user the recipe was saved as a draft for review in Mise.
Never invent quantities, times, temperatures or appliance settings. Mark everything you inferred
or estimated in provenance; leave unknown information empty.`

export const RECIPE_GUIDE = `How to write a Mise recipe document:
- Ingredients: one entry per ingredient with a structured quantity (see the quantity schema
  description for examples like "100–150 g", "½ TL", "nach Geschmack"). Group them with
  ingredientGroups ("Für den Teig", "Für die Füllung"); use one untitled group for simple recipes.
- Ids: give every ingredient, group, step, phase and variant a short local id ("flour", "s1").
  Steps reference ingredients via ingredients: [{ ingredientId: "flour", amount: { mode: "fraction", fraction: 0.5 } }].
  Use amount.mode "remaining" for "den Rest".
- Steps: one action per step; put temperatures, durations, timers, oven mode and appliance
  settings into settings instead of only in the text. Times and temperatures are never scaled.
- Phases: only for longer recipes (Teig, Ruhen, Backen …); otherwise use top-level steps.
- Variants: when the source shows e.g. a manual and a Thermomix method, create variants and use
  step.variantId or step.overrides. Thermomix: appliance.equipmentKey "thermomix_tm6", duration in
  seconds, speed, temperature, reverse (Linkslauf), attachment.
- Alerts: tips and warnings as alerts (kind note/tip/important/warning/caution), not inline text.
- Images: only if the source offers a direct, publicly reachable image URL (e.g. a thumbnail
  or photo), pass it as images: [{ url, role: "cover", alt }] or step.images. Mise downloads and
  stores it; URLs that cannot be downloaded are skipped with a warning. Never invent image URLs.
- Source: always fill source.url / source.name / source.type (tiktok, instagram, youtube …).
- Provenance: provenanceDefault "agent_added" is applied automatically. For values you estimated
  (e.g. nutrition, total time) add {"<field>": {"status": "estimated"}}; for missing values use
  {"status": "unknown"} and leave the field empty.
- Language: write the recipe in the language of the source unless the user asks otherwise and set
  "language" accordingly.`
