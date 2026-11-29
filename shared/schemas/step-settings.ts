import { z } from 'zod'
import { EQUIPMENT_KEYS } from '../constants/equipment'
import { OVEN_MODES, RACK_POSITIONS } from '../constants/oven'
import { LocalRef } from './common'

/**
 * Structured settings of a preparation step (ARCHITECTURE.md, "Kanonisches Rezeptdokument").
 * Durations, temperatures, speeds, rack positions and timers are never scaled with servings.
 */

const MAX_SECONDS = 7 * 24 * 3600

const seconds = z.number().int().min(0).max(MAX_SECONDS)

export const StepDuration = z
  .object({
    min: seconds.describe('Duration in SECONDS (lower bound for ranges). "10 Sek." = 10.'),
    max: seconds
      .optional()
      .describe('Upper bound in seconds for ranges ("20–25 Min." = min 1200, max 1500).'),
    kind: z
      .enum(['active', 'passive'])
      .optional()
      .describe('active = hands-on work; passive = waiting, baking, resting.'),
  })
  .refine((d) => d.max === undefined || d.max >= d.min, {
    message: 'max must not be below min',
    path: ['max'],
  })
  .describe('How long the step takes. Never scaled with servings.')
export type StepDuration = z.infer<typeof StepDuration>

export const StepTimer = z
  .object({
    id: LocalRef.describe('Timer id, unique within the step (e.g. "t1").'),
    label: z.string().min(1).max(80).optional().describe('Name shown on the timer, e.g. "Teig".'),
    seconds: z.number().int().min(1).max(MAX_SECONDS).describe('Timer length in seconds.'),
    maxSeconds: z
      .number()
      .int()
      .min(1)
      .max(MAX_SECONDS)
      .optional()
      .describe('Upper bound for ranges; the timer starts with `seconds`.'),
  })
  .refine((t) => t.maxSeconds === undefined || t.maxSeconds >= t.seconds, {
    message: 'maxSeconds must not be below seconds',
    path: ['maxSeconds'],
  })
export type StepTimer = z.infer<typeof StepTimer>

export const TEMPERATURE_TARGETS = ['oven', 'appliance', 'pan', 'liquid', 'oil', 'core'] as const

export const StepTemperature = z
  .object({
    value: z.number().min(-50).max(600).optional().describe('Single temperature, e.g. 180.'),
    min: z.number().min(-50).max(600).optional().describe('Lower bound of a range.'),
    max: z.number().min(-50).max(600).optional().describe('Upper bound of a range.'),
    unit: z.enum(['C', 'F']).default('C').describe('C = Celsius, F = Fahrenheit.'),
    target: z
      .enum(TEMPERATURE_TARGETS)
      .optional()
      .describe(
        'What the temperature applies to: oven, appliance (e.g. Thermomix bowl), pan, liquid, ' +
          'oil (frying), core (Kerntemperatur).',
      ),
    label: z
      .string()
      .min(1)
      .max(40)
      .optional()
      .describe('Named setting without a number, e.g. "Varoma" or "mittlere Hitze".'),
  })
  .refine(
    (t) =>
      t.value !== undefined
        ? t.min === undefined && t.max === undefined
        : (t.min !== undefined && t.max !== undefined && t.min <= t.max) ||
          (t.min === undefined && t.max === undefined && t.label !== undefined),
    { message: 'Use either value, or min and max (min ≤ max), or only a label' },
  )
  .describe('Temperature: either `value`, or `min` + `max` for a range, or only a `label`.')
export type StepTemperature = z.output<typeof StepTemperature>

export const OvenSettings = z
  .object({
    mode: z
      .enum(OVEN_MODES)
      .describe(
        'top_bottom = Ober-/Unterhitze, convection = Umluft, hot_air = Heißluft, grill, ' +
          'fan_grill = Umluftgrill, top = Oberhitze, bottom = Unterhitze, pizza, steam, ' +
          'steam_combi, airfryer.',
      ),
    preheat: z.boolean().optional().describe('true = preheat the oven ("vorgeheizt").'),
    rack: z.enum(RACK_POSITIONS).optional().describe('Rack position counted from the bottom.'),
    rackNote: z
      .string()
      .max(120)
      .optional()
      .describe('Free rack detail, e.g. "2. Schiene von unten".'),
  })
  .describe('Oven configuration; the temperature goes into `temperature` with target "oven".')
export type OvenSettings = z.infer<typeof OvenSettings>

export const LID_STATES = ['closed', 'open', 'no_measuring_cup', 'basket_on_lid'] as const

export const ApplianceSettings = z
  .object({
    equipmentKey: z.enum(EQUIPMENT_KEYS).describe('Device from the equipment catalog.'),
    mode: z
      .string()
      .min(1)
      .max(60)
      .optional()
      .describe(
        'Device program, e.g. "knead" (Teigknetmodus), "turbo", "browning" (Anbraten), ' +
          '"steam", "sous_vide", "fermentation", "slow_cook".',
      ),
    attachment: z
      .string()
      .min(1)
      .max(60)
      .optional()
      .describe(
        'Attachment key from the equipment catalog when possible, e.g. "butterfly" ' +
          '(Rühraufsatz), "simmering_basket", "varoma", "dough_hook", "whisk".',
      ),
    speed: z
      .number()
      .min(0)
      .max(12)
      .optional()
      .describe('Speed level, e.g. 5 for "Stufe 5"; 0.5 allowed. Never scaled.'),
    speedMax: z
      .number()
      .min(0)
      .max(12)
      .optional()
      .describe('Upper speed for ranges such as "Stufe 5–10 schrittweise ansteigend".'),
    speedLabel: z
      .string()
      .min(1)
      .max(40)
      .optional()
      .describe('Named speed without number, e.g. "Sanftrührstufe" or "Turbo".'),
    reverse: z.boolean().optional().describe('true = reverse rotation (Linkslauf).'),
    lid: z
      .enum(LID_STATES)
      .optional()
      .describe(
        'closed, open, no_measuring_cup (ohne Messbecher), basket_on_lid (Gareinsatz statt ' +
          'Messbecher auf den Deckel).',
      ),
    note: z.string().max(300).optional(),
  })
  .refine((a) => a.speedMax === undefined || (a.speed !== undefined && a.speedMax >= a.speed), {
    message: 'speedMax requires speed and must not be below it',
    path: ['speedMax'],
  })
  .describe(
    'Kitchen appliance settings. Thermomix "10 Sek./Stufe 5" = duration.min 10 + ' +
      '{ equipmentKey: "thermomix_tm6", speed: 5 }; "3 Min./100 °C/Stufe 1/Linkslauf" = ' +
      'duration.min 180, temperature { value: 100, target: "appliance" }, speed 1, reverse true.',
  )
export type ApplianceSettings = z.infer<typeof ApplianceSettings>

export const MAX_TIMERS_PER_STEP = 10

export const StepSettings = z
  .object({
    duration: StepDuration.optional(),
    timers: z
      .array(StepTimer)
      .max(MAX_TIMERS_PER_STEP)
      .optional()
      .describe('Startable timers for this step (Kochmodus).'),
    temperature: StepTemperature.optional(),
    oven: OvenSettings.optional(),
    appliance: ApplianceSettings.optional(),
  })
  .describe('Structured step settings. Only fill what the source states; do not invent values.')
export type StepSettings = z.output<typeof StepSettings>
export type StepSettingsInput = z.input<typeof StepSettings>
