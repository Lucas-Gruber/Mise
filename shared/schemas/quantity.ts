import { z } from 'zod'
import { UNIT_CODES } from '../units/catalog'

/**
 * Structured quantity of the canonical recipe document (docs/ARCHITECTURE.md,
 * "Kanonisches Rezeptdokument"). No `.transform` is used so that `z.toJSONSchema()` works.
 */

export const ScalingMode = z.enum(['linear', 'discrete', 'fixed'])
export type ScalingMode = z.infer<typeof ScalingMode>

export const UnitCodeSchema = z.enum(UNIT_CODES)

export const QuantityKind = z.enum(['exact', 'range', 'to_taste', 'as_needed', 'unspecified'])
export type QuantityKind = z.infer<typeof QuantityKind>

const amount = z.number().nonnegative()

const common = {
  /** Catalog unit code; `null` = bare count ("2 eggs") or free unit in `unitText`. */
  unit: UnitCodeSchema.nullable().default(null),
  /** Free-text unit for units outside the catalog ("Becher"). */
  unitText: z.string().min(1).max(40).optional(),
  /** Original / display text of the quantity ("1 gehäufter EL"). */
  text: z.string().max(120).optional(),
  /** Scaling behavior; defaults to the unit's catalog default when omitted. */
  scaling: ScalingMode.optional(),
}

export const ExactQuantity = z.object({ kind: z.literal('exact'), value: amount, ...common })

export const RangeQuantity = z
  .object({ kind: z.literal('range'), min: amount, max: amount, ...common })
  .refine((q) => q.min <= q.max, { message: 'min must not exceed max', path: ['min'] })

export const ToTasteQuantity = z.object({ kind: z.literal('to_taste'), ...common })
export const AsNeededQuantity = z.object({ kind: z.literal('as_needed'), ...common })
export const UnspecifiedQuantity = z.object({ kind: z.literal('unspecified'), ...common })

export const Quantity = z.discriminatedUnion('kind', [
  ExactQuantity,
  RangeQuantity,
  ToTasteQuantity,
  AsNeededQuantity,
  UnspecifiedQuantity,
])

/** Parsed (output) quantity: `unit` is always present. */
export type Quantity = z.output<typeof Quantity>
/** Accepted input quantity: `unit` may be omitted. */
export type QuantityInput = z.input<typeof Quantity>
export type ExactQuantity = z.output<typeof ExactQuantity>
export type RangeQuantity = z.output<typeof RangeQuantity>
