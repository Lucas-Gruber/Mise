# Mise Helm chart

Deploys [Mise](https://github.com/Lucas-Gruber/Mise) – personal recipe library with collaborative cookbooks, structured recipes, PWA support and MCP integration.

Chart version and app version are released together; the chart deploys exactly the image of its `appVersion` unless `image.tag` is set.

## Install

```bash
# OCI registry (published with every release)
helm install mise oci://ghcr.io/lucas-gruber/charts/mise --version <version> \
  --namespace mise --create-namespace -f my-values.yaml

# downloaded release asset
helm install mise ./mise-<version>.tgz -f my-values.yaml
```

Rancher: add the chart repository (see `docs/RELEASE.md`) under *Apps → Repositories*; the form is driven by `questions.yml`.

## What is supported today

| Area | Status |
| --- | --- |
| Built-in PostgreSQL (chart-managed StatefulSet, official `postgres` image) | ✅ |
| External PostgreSQL / CloudNativePG (host + secret, or full URL from a secret) | ✅ |
| Migrations at startup (advisory-locked) or as pre-install/pre-upgrade Job | ✅ |
| Ingress + TLS, HPA, PDB, NetworkPolicy, probes, hardened security contexts | ✅ |
| Rancher `questions.yml`, `values.schema.json`, validation of invalid combinations | ✅ |
| Valkey (built-in/external) for rate limits shared by all replicas | ✅ |
| Media storage (local PVC or S3-compatible object storage) | ✅ |
| OIDC single sign-on (Authentik, Keycloak, Zitadel, Authelia …) | ✅ |

The built-in PostgreSQL is a small chart-managed component instead of a third-party subchart, so no external chart dependency (and no `Chart.lock`) is required. For production with high availability, use an external PostgreSQL cluster (e.g. CloudNativePG).

## Important values

| Value | Default | Description |
| --- | --- | --- |
| `mise.publicUrl` | `""` | Public URL for OAuth/MCP metadata; derived from `ingress.host` when empty |
| `ingress.enabled` / `ingress.host` / `ingress.tlsSecretName` | | One hostname with optional TLS (Rancher form); `ingress.hosts`/`ingress.tls` for additional hosts |
| `mise.auth.registration` | `invite` | `open` · `invite` · `closed` (first account always becomes admin) |
| `mise.migrations.mode` | `startup` | `startup` or `job` (job requires `postgresql.mode=external`) |
| `postgresql.mode` | `builtin` | `builtin` or `external` |
| `postgresql.builtin.auth.existingSecret` | `""` | Otherwise a password is generated and kept across upgrades |
| `postgresql.external.host` / `existingSecret` / `passwordKey` | | Connection parts; the password is URL-encoded safely |
| `postgresql.external.urlKey` | `""` | Key with a complete URL in `existingSecret` (e.g. CloudNativePG `uri`) |
| `postgresql.external.migrationUrlKey` | `""` | Direct connection for migrations when the URL points to PgBouncer |
| `storage.type` | `local` | `local` (PVC at `/app/data/media`) or `s3` |
| `storage.local.persistence.accessMode` | `ReadWriteOnce` | `ReadWriteOnce` allows a single replica (rollouts use `Recreate`); use `ReadWriteMany` or S3 for more |
| `storage.s3.endpoint` / `region` / `bucket` / `prefix` / `forcePathStyle` | | S3 target; empty endpoint = AWS S3 |
| `storage.s3.existingSecret` | `""` | Secret with `access-key-id` / `secret-access-key` (key names configurable) |
| `storage.s3.redirect` | `false` | Let browsers load images via presigned URLs instead of streaming through Mise |
| `mise.auth.oidc.*` | disabled | Single sign-on: `issuerUrl`, `clientId`, `existingSecret`, `autoProvisionUsers`, `adminGroups`, `allowedGroups`, `claims.*` (see `examples/oidc.yaml`) |
| `valkey.mode` | `none` | `none`, `builtin` (chart-managed, no persistence) or `external` (`valkey.external.*`) |
| `replicaCount`, `autoscaling.*`, `podDisruptionBudget.*` | | Scaling |

See `values.yaml` for all options and `examples/` for complete setups:
`standalone.yaml`, `external-postgresql.yaml`, `cloudnativepg.yaml`, `ingress-tls.yaml`, `high-availability.yaml`, `s3-storage.yaml`, `oidc.yaml`.

## Notes

- **Images:** the media PVC carries `helm.sh/resource-policy: keep`, so photos survive `helm uninstall`. Allow request bodies of at least 16 MB on your ingress (ingress-nginx: `nginx.ingress.kubernetes.io/proxy-body-size: 16m`).
- **Several replicas** work with any PostgreSQL mode and need shared media storage (S3 or a ReadWriteMany volume). Use `valkey.mode=builtin` (or `external`) so login, MCP and upload rate limits are shared; without Valkey each replica counts on its own.
- **Secrets in Rancher:** password fields in the Rancher form are stored in the release values; prefer existing Kubernetes secrets for production.
- **Validation:** `pnpm chart:check` (repository root) lints the chart, renders every example and the Rancher defaults, verifies that every `questions.yml` variable exists in `values.yaml`, and checks that invalid combinations are rejected. The chart has been rendered and linted, but not yet installed into a live cluster in CI.

## Upgrading

- **From 0.1.0-rc.1:** the Mise Deployment selector now includes `app.kubernetes.io/component: app` (it overlapped with the built-in PostgreSQL/Valkey pods). Selectors are immutable, so delete the Deployment once before upgrading: `kubectl -n <namespace> delete deployment <release>-mise` (no data is lost; short downtime). The Rancher form now uses `ingress.host` and `ingress.tlsSecretName` instead of list entries.

