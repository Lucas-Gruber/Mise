import { describe, expect, it } from 'vitest'
// @ts-expect-error – plain ESM script without type declarations
import { checkConsistency, compare, nextVersion, parse } from '../../scripts/release-version.mjs'

describe('release:version', () => {
  it.each([
    ['1.2.3', 'patch', '1.2.4'],
    ['1.2.3', 'minor', '1.3.0'],
    ['1.2.3', 'major', '2.0.0'],
    ['1.2.3', '1.5.0', '1.5.0'],
    ['1.2.3', 'v1.5.0-rc.1', '1.5.0-rc.1'],
    ['1.2.3', 'prerelease', '1.2.4-rc.0'],
    ['1.2.4-rc.0', 'prerelease', '1.2.4-rc.1'],
    ['1.2.4-rc.1', 'patch', '1.2.4'],
  ])('%s + %s → %s', (current, spec, expected) => {
    expect(nextVersion(current, spec)).toBe(expected)
  })

  it('rejects invalid targets', () => {
    expect(() => nextVersion('1.2.3', '1.2')).toThrow()
    expect(() => nextVersion('1.2.3', 'banana')).toThrow()
    expect(parse('01.2.3')).toBeNull()
  })

  it('orders versions by SemVer precedence', () => {
    const order = ['1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-beta', '1.0.0-rc.1', '1.0.0', '1.0.1']
    for (let i = 1; i < order.length; i++) {
      expect(compare(parse(order[i - 1]), parse(order[i]))).toBe(-1)
    }
  })

  it('detects inconsistent version files', () => {
    expect(
      checkConsistency({ pkgVersion: '1.0.0', chartVersion: '1.0.0', appVersion: '1.0.0' }),
    ).toEqual([])
    expect(
      checkConsistency({ pkgVersion: '1.0.0', chartVersion: '0.9.0', appVersion: '1.0.0' }),
    ).toHaveLength(1)
  })
})
