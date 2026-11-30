#!/usr/bin/env node
/**
 * Sets the Mise version consistently in every versioned file:
 *   package.json (version), charts/mise/Chart.yaml (version + appVersion).
 *
 *   pnpm release:version patch|minor|major      bump the current version
 *   pnpm release:version 1.4.0 | 1.4.0-rc.1     set an explicit SemVer version
 *   pnpm release:version prerelease [--preid rc] 1.4.0 → 1.4.1-rc.0, 1.4.1-rc.0 → 1.4.1-rc.1
 *   … --dry-run                                 show the changes, write nothing
 *
 * Safety: refuses inconsistent starting states and downgrades, never touches dependencies or
 * the lockfile, writes all files atomically (all or nothing) and never commits, tags or pushes.
 */
import { readFileSync, renameSync, writeFileSync, unlinkSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const FILES = {
  pkg: join(root, 'package.json'),
  chart: join(root, 'charts/mise/Chart.yaml'),
}
const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?$/

export function parse(version) {
  const m = SEMVER.exec(version)
  if (!m) return null
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split('.') : [] }
}

const fmt = (v) => `${v.major}.${v.minor}.${v.patch}${v.pre.length ? `-${v.pre.join('.')}` : ''}`

/** SemVer precedence comparison (-1, 0, 1). */
export function compare(a, b) {
  for (const k of ['major', 'minor', 'patch']) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1
  if (!a.pre.length && !b.pre.length) return 0
  if (!a.pre.length) return 1
  if (!b.pre.length) return -1
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i]
    const y = b.pre[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    if (x === y) continue
    const nx = /^\d+$/.test(x)
    const ny = /^\d+$/.test(y)
    if (nx && ny) return +x < +y ? -1 : 1
    if (nx) return -1
    if (ny) return 1
    return x < y ? -1 : 1
  }
  return 0
}

export function nextVersion(current, spec, preid = 'rc') {
  const v = parse(current)
  if (!v) throw new Error(`Current version "${current}" is not valid SemVer`)
  switch (spec) {
    case 'major':
      return fmt({ major: v.major + 1, minor: 0, patch: 0, pre: [] })
    case 'minor':
      return fmt({ major: v.major, minor: v.minor + 1, patch: 0, pre: [] })
    case 'patch':
      // 1.2.0-rc.1 → 1.2.0 (release the prerelease), 1.2.0 → 1.2.1
      return v.pre.length ? fmt({ ...v, pre: [] }) : fmt({ ...v, patch: v.patch + 1, pre: [] })
    case 'prerelease': {
      if (v.pre.length && v.pre[0] === preid && /^\d+$/.test(v.pre.at(-1))) {
        return fmt({ ...v, pre: [...v.pre.slice(0, -1), String(+v.pre.at(-1) + 1)] })
      }
      return fmt({ ...v, patch: v.pre.length ? v.patch : v.patch + 1, pre: [preid, '0'] })
    }
    default: {
      const target = spec.replace(/^v/, '')
      if (!parse(target))
        throw new Error(`"${spec}" is neither patch/minor/major/prerelease nor a SemVer version`)
      return target
    }
  }
}

function readState() {
  const pkgText = readFileSync(FILES.pkg, 'utf8')
  const chartText = readFileSync(FILES.chart, 'utf8')
  const pkgVersion = JSON.parse(pkgText).version
  const chartVersion = /^version:\s*"?([^"\s]+)"?\s*$/m.exec(chartText)?.[1]
  const appVersion = /^appVersion:\s*"?([^"\s]+)"?\s*$/m.exec(chartText)?.[1]
  return { pkgText, chartText, pkgVersion, chartVersion, appVersion }
}

export function checkConsistency(state) {
  const problems = []
  if (!parse(state.pkgVersion ?? ''))
    problems.push(`package.json version "${state.pkgVersion}" is invalid`)
  if (state.chartVersion !== state.pkgVersion) {
    problems.push(`Chart.yaml version ${state.chartVersion} ≠ package.json ${state.pkgVersion}`)
  }
  if (state.appVersion !== state.pkgVersion) {
    problems.push(`Chart.yaml appVersion ${state.appVersion} ≠ package.json ${state.pkgVersion}`)
  }
  return problems
}

/** Writes all files or none: temp files first, then renames; restores on failure. */
function writeAtomically(changes) {
  const temps = []
  try {
    for (const [file, content] of changes) {
      const tmp = `${file}.release-tmp`
      writeFileSync(tmp, content)
      temps.push([tmp, file])
    }
  } catch (error) {
    for (const [tmp] of temps) unlinkSync(tmp)
    throw error
  }
  const originals = changes.map(([file]) => [file, readFileSync(file)])
  try {
    for (const [tmp, file] of temps) renameSync(tmp, file)
  } catch (error) {
    for (const [file, content] of originals) writeFileSync(file, content)
    throw error
  }
}

function main(argv) {
  const args = argv.filter((a) => !a.startsWith('--'))
  const dryRun = argv.includes('--dry-run')
  const allowDowngrade = argv.includes('--allow-downgrade')
  const preidIndex = argv.indexOf('--preid')
  const preid = preidIndex >= 0 ? argv[preidIndex + 1] : 'rc'
  const spec = args.filter((a) => a !== preid || preidIndex < 0)[0]

  const state = readState()
  const problems = checkConsistency(state)
  if (problems.length) {
    console.error(`Inconsistent starting state:\n- ${problems.join('\n- ')}\nFix these first.`)
    return 1
  }
  if (!spec) {
    console.log(`Current version: ${state.pkgVersion}`)
    console.log(
      'Usage: pnpm release:version <patch|minor|major|prerelease|X.Y.Z[-pre]> [--dry-run]',
    )
    return 0
  }

  const next = nextVersion(state.pkgVersion, spec, preid)
  const order = compare(parse(next), parse(state.pkgVersion))
  if (order === 0) {
    console.error(`Version is already ${next}.`)
    return 1
  }
  if (order < 0 && !allowDowngrade) {
    console.error(
      `Refusing downgrade ${state.pkgVersion} → ${next} (use --allow-downgrade if intended).`,
    )
    return 1
  }

  const pkg = JSON.parse(state.pkgText)
  pkg.version = next
  const changes = [
    [FILES.pkg, `${JSON.stringify(pkg, null, 2)}\n`],
    [
      FILES.chart,
      state.chartText
        .replace(/^version:.*$/m, `version: ${next}`)
        .replace(/^appVersion:.*$/m, `appVersion: "${next}"`),
    ],
  ]

  console.log(`${state.pkgVersion} → ${next}${dryRun ? ' (dry run, nothing written)' : ''}`)
  for (const [file] of changes) console.log(`  ${file.replace(`${root}/`, '')}`)
  if (!dryRun) {
    writeAtomically(changes)
    console.log('\nNext steps (not done automatically):')
    console.log(
      `  git commit -am "chore(release): v${next}" && git tag v${next} && git push --follow-tags`,
    )
  }
  return 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    process.exit(main(process.argv.slice(2)))
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
