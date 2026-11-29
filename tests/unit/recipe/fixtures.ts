import type { RecipeDocumentInputRaw } from '../../../shared/schemas/recipe'

/**
 * Realistic German recipe with a manual base variant and a Thermomix variant, phases, partial
 * amounts, timers, oven settings, alerts and provenance – as an MCP agent would send it.
 */
export const cinnamonRolls = {
  title: 'Fluffige Zimtschnecken',
  description: 'Weiche Hefeschnecken mit **Zimt-Butter-Füllung** und Zitronenglasur.',
  language: 'de',
  status: 'draft',
  yield: { amount: 12, unit: 'pieces', label: 'Zimtschnecken' },
  scalingNote: 'Für die doppelte Menge zwei Bleche verwenden.',
  difficulty: 'medium',
  times: {
    prep: { min: 30 },
    rest: { min: 60, max: 90 },
    bake: { min: 20, max: 25 },
  },
  categories: ['Backen', 'Süßes'],
  tags: ['Hefeteig', 'Zimt'],
  tools: [{ name: 'Nudelholz' }, { name: 'Backblech', equipmentKey: 'oven' }],
  source: {
    type: 'tiktok',
    name: 'Beispielkanal',
    url: 'https://www.tiktok.com/@example/video/1234567890',
  },
  authorName: 'Beispielkanal',
  origin: 'Schweden',
  storage: {
    instructions: 'Luftdicht verpackt bei Raumtemperatur lagern.',
    shelfLifeText: '2–3 Tage',
    shelfLifeDays: 3,
  },
  nutrition: { basis: 'per_piece', energyKcal: 310, fat: 12, carbohydrates: 44, protein: 6 },
  images: [
    { url: 'https://example.com/zimtschnecken.jpg', role: 'cover', alt: 'Zimtschnecken auf Blech' },
  ],
  variants: [
    { id: 'manual', kind: 'manual', label: 'Von Hand', isBase: true },
    { id: 'tm', kind: 'thermomix', equipmentKey: 'thermomix_tm6', label: 'Mit dem Thermomix' },
  ],
  ingredientGroups: [
    {
      id: 'g-dough',
      title: 'Für den Teig',
      ingredients: [
        {
          id: 'flour',
          name: 'Weizenmehl Type 550',
          quantity: { kind: 'exact', value: 500, unit: 'g' },
        },
        {
          id: 'milk',
          name: 'Milch',
          preparation: 'lauwarm',
          quantity: { kind: 'exact', value: 250, unit: 'ml' },
        },
        {
          id: 'yeast',
          name: 'frische Hefe',
          quantity: { kind: 'exact', value: 1, unit: 'cube', text: '1 Würfel (42 g)' },
        },
        { id: 'sugar', name: 'Zucker', quantity: { kind: 'exact', value: 120, unit: 'g' } },
        {
          id: 'butter',
          name: 'Butter',
          preparation: 'weich',
          quantity: { kind: 'exact', value: 160, unit: 'g' },
        },
        {
          id: 'margarine',
          name: 'Margarine',
          alternativeOf: 'butter',
          quantity: { kind: 'exact', value: 160, unit: 'g' },
        },
        {
          id: 'egg',
          name: 'Ei',
          note: 'Größe M',
          quantity: { kind: 'exact', value: 1, unit: null },
        },
        { id: 'salt', name: 'Salz', quantity: { kind: 'exact', value: 1, unit: 'pinch' } },
      ],
    },
    {
      id: 'g-filling',
      title: 'Für die Füllung',
      ingredients: [
        { id: 'cinnamon', name: 'Zimt', quantity: { kind: 'exact', value: 2, unit: 'tbsp' } },
        {
          id: 'vanilla',
          name: 'Vanillezucker',
          optional: true,
          quantity: { kind: 'exact', value: 1, unit: 'sachet' },
          provenance: { name: { status: 'agent_added', note: 'Ergänzung für mehr Aroma' } },
        },
      ],
    },
    {
      id: 'g-glaze',
      title: 'Für die Glasur',
      ingredients: [
        {
          id: 'powdered-sugar',
          name: 'Puderzucker',
          quantity: { kind: 'range', min: 100, max: 150, unit: 'g' },
        },
        {
          id: 'lemon',
          name: 'Zitronensaft',
          quantity: { kind: 'to_taste', text: 'nach Geschmack' },
        },
      ],
    },
  ],
  phases: [
    {
      id: 'p-dough',
      kind: 'dough',
      title: 'Teig',
      steps: [
        {
          id: 's-knead',
          variantId: 'manual',
          body: 'Milch mit Hefe und 60 g Zucker verrühren. Mit Mehl, der Hälfte der Butter, Ei und Salz 10 Minuten zu einem glatten Teig kneten.',
          settings: { duration: { min: 600, kind: 'active' } },
          ingredients: [
            { ingredientId: 'milk' },
            { ingredientId: 'yeast' },
            {
              ingredientId: 'sugar',
              amount: { mode: 'quantity', quantity: { kind: 'exact', value: 60, unit: 'g' } },
            },
            { ingredientId: 'flour', amount: { mode: 'full' } },
            { ingredientId: 'butter', amount: { mode: 'fraction', fraction: 0.5 } },
            { ingredientId: 'egg' },
            { ingredientId: 'salt' },
          ],
        },
        {
          id: 's-tm-warm',
          variantId: 'tm',
          title: 'Hefe auflösen',
          body: 'Milch, Hefe und 60 g Zucker in den Mixtopf geben und **2 Min./37 °C/Stufe 2** erwärmen.',
          settings: {
            duration: { min: 120 },
            temperature: { value: 37, unit: 'C', target: 'appliance' },
            appliance: { equipmentKey: 'thermomix_tm6', speed: 2 },
          },
          ingredients: [
            { ingredientId: 'milk' },
            { ingredientId: 'yeast' },
            {
              ingredientId: 'sugar',
              amount: { mode: 'quantity', quantity: { kind: 'exact', value: 60, unit: 'g' } },
            },
          ],
        },
        {
          id: 's-tm-knead',
          variantId: 'tm',
          body: 'Mehl, die Hälfte der Butter, Ei und Salz zugeben und **3 Min./Teigknetmodus** kneten.',
          settings: {
            duration: { min: 180 },
            appliance: { equipmentKey: 'thermomix_tm6', mode: 'knead', lid: 'closed' },
          },
          ingredients: [
            { ingredientId: 'flour' },
            { ingredientId: 'butter', amount: { mode: 'fraction', fraction: 0.5 } },
            { ingredientId: 'egg' },
            { ingredientId: 'salt' },
          ],
        },
      ],
    },
    {
      id: 'p-rest',
      kind: 'rest',
      title: 'Gehen lassen',
      alerts: [
        {
          kind: 'tip',
          title: 'Warmer Ort',
          body: 'Der Teig geht am besten im Backofen bei eingeschaltetem Licht.',
        },
      ],
      steps: [
        {
          id: 's-rise',
          body: 'Teig abgedeckt an einem warmen Ort gehen lassen, bis er sich verdoppelt hat.',
          settings: {
            duration: { min: 3600, max: 5400, kind: 'passive' },
            timers: [{ id: 't-rise', label: 'Teig gehen lassen', seconds: 3600, maxSeconds: 5400 }],
          },
          provenance: { 'settings.duration': { status: 'estimated' } },
        },
      ],
    },
    {
      id: 'p-shape',
      kind: 'shape',
      title: 'Füllen und formen',
      steps: [
        {
          id: 's-filling',
          body: 'Restliche Butter mit dem restlichen Zucker und Zimt cremig verrühren.',
          ingredients: [
            { ingredientId: 'butter', amount: { mode: 'remaining' } },
            { ingredientId: 'sugar', amount: { mode: 'remaining' } },
            { ingredientId: 'cinnamon' },
            { ingredientId: 'vanilla', note: 'optional' },
          ],
          overrides: [
            {
              variantId: 'tm',
              body: 'Restliche Butter, restlichen Zucker und Zimt in den Mixtopf geben und **20 Sek./Stufe 4** verrühren.',
              settings: {
                duration: { min: 20 },
                appliance: { equipmentKey: 'thermomix_tm6', speed: 4 },
              },
            },
          ],
        },
        {
          id: 's-roll',
          body: 'Teig ca. 40 × 30 cm ausrollen, mit der Füllung bestreichen, aufrollen und in 12 Scheiben schneiden.',
          images: [{ url: 'https://example.com/rollen.jpg', alt: 'Teig wird aufgerollt' }],
        },
      ],
    },
    {
      id: 'p-bake',
      kind: 'bake',
      title: 'Backen',
      steps: [
        {
          id: 's-bake',
          body: 'Im vorgeheizten Ofen goldbraun backen.',
          settings: {
            duration: { min: 1200, max: 1500, kind: 'passive' },
            temperature: { value: 180, unit: 'C', target: 'oven' },
            oven: { mode: 'top_bottom', preheat: true, rack: 'middle' },
            timers: [{ id: 't-bake', label: 'Backen', seconds: 1200, maxSeconds: 1500 }],
          },
          alerts: [
            {
              kind: 'warning',
              body: 'Nicht zu lange backen, sonst werden die Schnecken trocken.',
            },
          ],
          provenance: {
            'settings.duration': { status: 'estimated', note: 'Backzeit im Video nicht genannt' },
          },
        },
      ],
    },
    {
      id: 'p-decorate',
      kind: 'decorate',
      title: 'Glasieren',
      steps: [
        {
          id: 's-glaze',
          body: 'Puderzucker mit Zitronensaft glatt rühren und über die lauwarmen Schnecken geben.',
          ingredients: [{ ingredientId: 'powdered-sugar' }, { ingredientId: 'lemon' }],
          overrides: [
            {
              variantId: 'tm',
              body: 'Puderzucker und Zitronensaft **10 Sek./Stufe 3** verrühren und über die Schnecken geben.',
              settings: {
                duration: { min: 10 },
                appliance: { equipmentKey: 'thermomix_tm6', speed: 3 },
              },
            },
          ],
        },
      ],
    },
  ],
  alerts: [
    {
      kind: 'note',
      body: 'Der Teig kann auch über Nacht im Kühlschrank gehen.',
    },
    {
      kind: 'important',
      title: 'Zimmerwarme Zutaten',
      body: 'Butter und Ei rechtzeitig herausnehmen.',
    },
  ],
  provenance: {
    'times.rest': { status: 'estimated' },
    nutrition: { status: 'estimated', note: 'Berechnet aus Zutaten' },
  },
  provenanceDefault: 'agent_added',
} satisfies RecipeDocumentInputRaw
