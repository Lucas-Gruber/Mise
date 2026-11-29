import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { Quantity, ScalingMode } from '../../../shared/schemas/quantity'

describe('Quantity schema', () => {
  it('parses all kinds and defaults unit to null', () => {
    expect(Quantity.parse({ kind: 'exact', value: 250 })).toEqual({
      kind: 'exact',
      value: 250,
      unit: null,
    })
    expect(Quantity.parse({ kind: 'range', min: 1, max: 2, unit: 'tbsp' }).unit).toBe('tbsp')
    for (const kind of ['to_taste', 'as_needed', 'unspecified']) {
      expect(Quantity.safeParse({ kind }).success).toBe(true)
    }
  })

  it('rejects invalid quantities', () => {
    expect(Quantity.safeParse({ kind: 'range', min: 3, max: 2 }).success).toBe(false)
    expect(Quantity.safeParse({ kind: 'exact', value: -1 }).success).toBe(false)
    expect(Quantity.safeParse({ kind: 'exact' }).success).toBe(false)
    expect(Quantity.safeParse({ kind: 'exact', value: 1, unit: 'gram' }).success).toBe(false)
    expect(Quantity.safeParse({ kind: 'exact', value: Infinity }).success).toBe(false)
    expect(Quantity.safeParse({ kind: 'exact', value: 1, unitText: 'x'.repeat(41) }).success).toBe(
      false,
    )
    expect(Quantity.safeParse({ kind: 'exact', value: 1, text: 'x'.repeat(121) }).success).toBe(
      false,
    )
    expect(Quantity.safeParse({ kind: 'approximately', value: 1 }).success).toBe(false)
  })

  it('accepts scaling modes', () => {
    expect(ScalingMode.options).toEqual(['linear', 'discrete', 'fixed'])
    expect(Quantity.safeParse({ kind: 'exact', value: 1, scaling: 'fixed' }).success).toBe(true)
    expect(Quantity.safeParse({ kind: 'exact', value: 1, scaling: 'log' }).success).toBe(false)
  })

  it('generates a JSON schema', () => {
    const schema = z.toJSONSchema(Quantity)
    expect(schema).toBeTypeOf('object')
    expect(JSON.stringify(schema)).toContain('to_taste')
    expect(JSON.stringify(schema)).toContain('cup_de')
    expect(() => z.toJSONSchema(Quantity, { io: 'input' })).not.toThrow()
  })
})
