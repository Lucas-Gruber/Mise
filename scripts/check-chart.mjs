#!/usr/bin/env node
/**
 * Helm chart consistency checks (used locally and in CI):
 *  - every questions.yml variable exists in values.yaml (resources.* may be unset: {} default)
 *  - every question group is one of the documented groups
 *  - the chart renders with defaults, with every example, and with all Rancher defaults applied
 *  - invalid combinations are rejected
 * Requires `helm` on PATH.
 */
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse, stringify } from 'yaml'

const chart = 'charts/mise'
const values = parse(readFileSync(join(chart, 'values.yaml'), 'utf8'))
const questions = parse(readFileSync(join(chart, 'questions.yml'), 'utf8')).questions
const GROUPS = new Set([
  'General',
  'Ingress & Networking',
  'PostgreSQL',
  'Valkey',
  'Media Storage',
  'Authentication & SSO',
  'Resources & Scheduling',
])
// Paths below these maps may be set freely (their default is an empty map/list).
const FREE = ['resources.']

const errors = []
const all = questions.flatMap((q) => [
  q,
  ...(q.subquestions ?? []).map((s) => ({ ...s, group: q.group })),
])

function lookup(obj, path) {
  return path
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .reduce((o, k) => (o == null ? undefined : o[k]), obj)
}

for (const q of all) {
  if (!GROUPS.has(q.group)) errors.push(`${q.variable}: unknown group "${q.group}"`)
  if (FREE.some((p) => q.variable.startsWith(p))) continue
  if (lookup(values, q.variable) === undefined) errors.push(`${q.variable}: not in values.yaml`)
  for (const cond of [q.show_if].filter(Boolean)) {
    for (const part of String(cond).split('&&')) {
      const key = part.split('=')[0]
      if (lookup(values, key) === undefined)
        errors.push(`${q.variable}: show_if references unknown ${key}`)
    }
  }
}

const helm = (args) =>
  execFileSync('helm', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
const dir = mkdtempSync(join(tmpdir(), 'mise-chart-'))

function render(name, args) {
  try {
    helm(['template', 'mise', chart, ...args])
    console.log(`ok      ${name}`)
  } catch (e) {
    errors.push(
      `${name}: ${String(e.stderr || e.message)
        .trim()
        .split('\n')
        .pop()}`,
    )
  }
}

helm(['lint', chart, '--strict'])
render('defaults', [])
for (const f of readdirSync(join(chart, 'examples')).filter((f) => f.endsWith('.yaml'))) {
  render(`examples/${f}`, ['-f', join(chart, 'examples', f)])
}

// Rancher form with every default filled in (builtin and external branches).
const fromQuestions = (mode) => {
  const out = {}
  for (const q of all) {
    if (q.default === undefined) continue
    if (q.show_if?.includes('postgresql.mode=') && !q.show_if.includes(`postgresql.mode=${mode}`))
      continue
    if (q.show_if?.includes('storage.type=s3')) continue
    const keys = q.variable.replace(/\[(\d+)\]/g, '.$1').split('.')
    let o = out
    keys.slice(0, -1).forEach((k, i) => {
      o[k] ??= /^\d+$/.test(keys[i + 1]) ? [] : {}
      o = o[k]
    })
    o[keys.at(-1)] = q.default
  }
  out.postgresql.mode = mode
  if (mode === 'external')
    Object.assign(out.postgresql.external, { host: 'db', existingSecret: 'db' })
  return out
}
for (const mode of ['builtin', 'external']) {
  const file = join(dir, `rancher-${mode}.yaml`)
  writeFileSync(file, stringify(fromQuestions(mode)))
  render(`rancher defaults (${mode})`, ['-f', file])
}

// Content checks: values from the Rancher form must end up in the manifests.
function expectRender(name, args, mustContain, mustNotContain = []) {
  let out = ''
  try {
    out = helm(['template', 'mise', chart, ...args])
  } catch (e) {
    errors.push(
      `${name}: ${String(e.stderr || e.message)
        .trim()
        .split('\n')
        .pop()}`,
    )
    return
  }
  const missing = mustContain.filter((s) => !out.includes(s))
  const unexpected = mustNotContain.filter((s) => out.includes(s))
  if (missing.length || unexpected.length) {
    errors.push(
      `${name}: missing ${JSON.stringify(missing)}, unexpected ${JSON.stringify(unexpected)}`,
    )
  } else console.log(`ok      ${name}`)
}
expectRender(
  'ingress host from the form (TLS, derived public URL)',
  [
    '--set',
    'ingress.enabled=true',
    '--set',
    'ingress.host=rezepte.example.org',
    '--set',
    'ingress.tlsSecretName=rezepte-tls',
  ],
  [
    'host: "rezepte.example.org"',
    'path: /',
    'pathType: Prefix',
    'secretName: rezepte-tls',
    'MISE_PUBLIC_URL: "https://rezepte.example.org"',
  ],
  ['mise.example.com'],
)
expectRender(
  'ingress host without TLS',
  ['--set', 'ingress.enabled=true', '--set', 'ingress.host=rezepte.example.org'],
  ['MISE_PUBLIC_URL: "http://rezepte.example.org"'],
  ['tls:', 'mise.example.com'],
)
expectRender(
  'explicit public URL wins',
  [
    '--set',
    'ingress.enabled=true',
    '--set',
    'ingress.host=a.example.org',
    '--set',
    'mise.publicUrl=https://b.example.org',
  ],
  ['MISE_PUBLIC_URL: "https://b.example.org"'],
)
expectRender(
  'built-in valkey',
  ['--set', 'valkey.mode=builtin'],
  [
    'name: MISE_VALKEY_HOST',
    'value: "mise-valkey"',
    'name: MISE_VALKEY_PASSWORD',
    'image: "valkey/valkey:8-alpine"',
    'component: valkey',
  ],
)
expectRender(
  'external valkey with existing secret',
  [
    '--set',
    'valkey.mode=external',
    '--set',
    'valkey.external.host=valkey.infra',
    '--set',
    'valkey.external.existingSecret=vk',
    '--set',
    'valkey.external.tls=true',
  ],
  ['value: "valkey.infra"', 'name: vk', 'name: MISE_VALKEY_TLS'],
  ['valkey/valkey'],
)
expectRender(
  'no valkey by default',
  [],
  ['MISE_VALKEY_PREFIX'],
  ['MISE_VALKEY_HOST', 'valkey/valkey'],
)
expectRender(
  'OIDC with existing secret',
  [
    '--set',
    'mise.auth.oidc.enabled=true',
    '--set',
    'mise.auth.oidc.issuerUrl=https://auth.example.org',
    '--set',
    'mise.auth.oidc.clientId=mise',
    '--set',
    'mise.auth.oidc.existingSecret=mise-oidc',
    '--set',
    'mise.auth.oidc.adminGroups={mise-admins,ops}',
  ],
  [
    'MISE_OIDC_ENABLED: "true"',
    'MISE_OIDC_ISSUER_URL: "https://auth.example.org"',
    'MISE_OIDC_SCOPES: "openid profile email"',
    'MISE_OIDC_ADMIN_GROUPS: "mise-admins,ops"',
    'name: MISE_OIDC_CLIENT_SECRET',
    'name: mise-oidc',
  ],
)
expectRender(
  'OIDC disabled by default',
  [],
  ['MISE_OIDC_ENABLED: "false"'],
  ['MISE_OIDC_ISSUER_URL'],
)
expectRender(
  'hosts list without paths gets "/"',
  ['--set', 'ingress.enabled=true', '--set', 'ingress.hosts[0].host=c.example.org'],
  ['host: "c.example.org"', 'path: /'],
)

for (const [name, args] of [
  ['ingress without host', ['--set', 'ingress.enabled=true']],
  ['OIDC without issuer', ['--set', 'mise.auth.oidc.enabled=true']],
  ['local sign-in off without OIDC', ['--set', 'mise.auth.localEnabled=false']],
  ['external valkey without host', ['--set', 'valkey.mode=external']],
  ['unknown valkey mode', ['--set', 'valkey.mode=redis-cluster']],
  ['external without host', ['--set', 'postgresql.mode=external']],
  ['job migrations with builtin db', ['--set', 'mise.migrations.mode=job']],
  ['latest image tag', ['--set', 'image.tag=latest']],
  ['unknown postgresql mode', ['--set', 'postgresql.mode=mysql']],
  ['s3 without bucket', ['--set', 'storage.type=s3']],
  ['s3 without credentials', ['--set', 'storage.type=s3', '--set', 'storage.s3.bucket=b']],
  ['several replicas with ReadWriteOnce media volume', ['--set', 'replicaCount=2']],
  ['autoscaling with ReadWriteOnce media volume', ['--set', 'autoscaling.enabled=true']],
]) {
  try {
    helm(['template', 'mise', chart, ...args])
    errors.push(`expected failure not raised: ${name}`)
  } catch {
    console.log(`ok      rejects ${name}`)
  }
}

if (errors.length) {
  console.error(`\n${errors.length} problem(s):\n- ${errors.join('\n- ')}`)
  process.exit(1)
}
console.log('\nChart checks passed.')
