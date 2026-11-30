import { eq } from 'drizzle-orm'
import { EQUIPMENT, isEquipmentKey } from '#shared/constants'
import { useDb } from '../../db/client'
import { userEquipment, userPreferences } from '../../db/schema'
import { requireScope, type ActorContext } from '../../permissions/actor'

export async function getUserPreferences(actor: ActorContext) {
  requireScope(actor, 'profile:read')
  const [row] = await useDb()
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, actor.userId))
  return {
    locale: row?.locale ?? null,
    unitSystem: (row?.unitSystem ?? 'metric') as 'metric' | 'imperial',
    temperatureUnit: (row?.temperatureUnit ?? 'C') as 'C' | 'F',
    preferredVariantKinds: row?.preferredVariantKinds ?? [],
    defaultServings: row?.defaultServings ?? null,
  }
}

export async function listKitchenEquipment(actor: ActorContext) {
  requireScope(actor, 'profile:read')
  const rows = await useDb()
    .select()
    .from(userEquipment)
    .where(eq(userEquipment.userId, actor.userId))
  return rows.map((r) => ({
    id: r.id,
    equipmentKey: r.equipmentKey,
    name:
      r.label ??
      (isEquipmentKey(r.equipmentKey) ? EQUIPMENT[r.equipmentKey].labels.de : r.equipmentKey),
    model: r.model,
    attachments: r.attachments,
    note: r.note,
  }))
}
