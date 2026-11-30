import { EQUIPMENT, OVEN_MODE_LABELS, RACK_POSITION_LABELS } from '#shared/constants'
import { formatSeconds } from '#shared/recipe'
import type { StepSettings } from '#shared/schemas/step-settings'
import { celsiusToFahrenheit, fahrenheitToCelsius } from '#shared/units'
import type { Locale } from './recipe-view'

export interface SettingChip {
  key: string
  icon: string
  label: string
  /** Visually emphasised value (e.g. "180 °C"). */
  value?: string
}

const fmtTemp = (v: number, unit: 'C' | 'F', target: 'C' | 'F') => {
  const value =
    unit === target ? v : target === 'F' ? celsiusToFahrenheit(v) : fahrenheitToCelsius(v)
  return `${Math.round(value)} °${target}`
}

/**
 * Compact, never-scaled display of temperatures, oven and appliance settings, e.g.
 * "Umluft · 180 °C · mittlere Schiene" or "Thermomix TM6 · 10 Sek. · Stufe 5 · Linkslauf".
 */
export function formatStepSettings(
  settings: StepSettings | undefined,
  locale: Locale,
  temperatureUnit: 'C' | 'F' = 'C',
): SettingChip[] {
  if (!settings) return []
  const chips: SettingChip[] = []
  const t = settings.temperature
  const tempText = t
    ? t.value !== undefined
      ? fmtTemp(t.value, t.unit ?? 'C', temperatureUnit)
      : t.min !== undefined && t.max !== undefined
        ? `${fmtTemp(t.min, t.unit ?? 'C', temperatureUnit).replace(/ °.$/, '')}–${fmtTemp(t.max, t.unit ?? 'C', temperatureUnit)}`
        : (t.label ?? undefined)
    : undefined

  if (settings.oven) {
    const o = settings.oven
    const parts = [OVEN_MODE_LABELS[o.mode]?.[locale] ?? o.mode]
    if (o.rack) parts.push(RACK_POSITION_LABELS[o.rack]?.[locale] ?? o.rack)
    if (o.preheat) parts.push(locale === 'de' ? 'vorgeheizt' : 'preheated')
    chips.push({ key: 'oven', icon: 'i-lucide-heater', label: parts.join(' · '), value: tempText })
  }

  if (settings.appliance) {
    const a = settings.appliance
    const eq = EQUIPMENT[a.equipmentKey]
    const parts: string[] = []
    if (settings.duration)
      parts.push(formatSeconds(settings.duration.min, { style: 'text', locale }))
    if (!settings.oven && tempText) parts.push(tempText)
    if (a.speed !== undefined) {
      const speed = a.speedMax !== undefined ? `${a.speed}–${a.speedMax}` : String(a.speed)
      parts.push(a.speedLabel ?? `${locale === 'de' ? 'Stufe' : 'Speed'} ${speed}`)
    } else if (a.speedLabel) parts.push(a.speedLabel)
    if (a.reverse) parts.push(locale === 'de' ? 'Linkslauf' : 'Reverse')
    const attachment = a.attachment
      ? (eq?.attachments.find((x) => x.key === a.attachment)?.labels[locale] ?? a.attachment)
      : undefined
    if (attachment) parts.push(attachment)
    chips.push({
      key: 'appliance',
      icon: 'i-lucide-cooking-pot',
      label: eq?.labels[locale] ?? a.equipmentKey,
      value: parts.join(' · ') || undefined,
    })
  } else if (!settings.oven && tempText) {
    chips.push({ key: 'temperature', icon: 'i-lucide-thermometer', label: tempText })
  }

  if (settings.duration && !settings.appliance) {
    const d = settings.duration
    const text =
      d.max !== undefined && d.max !== d.min
        ? `${formatSeconds(d.min, { style: 'text', locale })} – ${formatSeconds(d.max, { style: 'text', locale })}`
        : formatSeconds(d.min, { style: 'text', locale })
    chips.push({ key: 'duration', icon: 'i-lucide-clock', label: text })
  }

  return chips
}
