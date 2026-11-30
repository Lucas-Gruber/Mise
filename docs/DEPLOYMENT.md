# Mise – Betrieb und Deployment

Mise ist vollständig selbst hostbar. Benötigt wird nur **PostgreSQL ≥ 15** (mit der Erweiterung `pg_trgm`, auf verwalteten Clustern meist verfügbar) und für Bilder ein Volume oder optional S3-kompatibler Objektspeicher. Es gibt keine Abhängigkeiten zu Cloud- oder KI-Diensten.

> **Stand:** Docker, Docker Compose, Helm/Kubernetes, der Bildspeicher (lokal oder S3), Valkey für gemeinsame Rate Limits und optionales Single Sign-On (OpenID Connect) sind umgesetzt (siehe [`ROADMAP.md`](ROADMAP.md)).

## Konfiguration (Umgebungsvariablen)

| Variable                                                                                                                    | Standard          | Bedeutung                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                                                              | –                 | PostgreSQL-URL, z. B. `postgres://mise:…@db:5432/mise?sslmode=require`                                                                   |
| `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_SSLMODE`                 | –                 | Alternative zu `DATABASE_URL` (z. B. aus Kubernetes-Secrets); Sonderzeichen im Passwort werden korrekt kodiert                           |
| `DATABASE_MIGRATION_URL`                                                                                                    | –                 | Direkte Verbindung für Migrationen (nötig, wenn `DATABASE_URL` auf PgBouncer im Transaction-Pooling zeigt)                               |
| `DATABASE_POOL_MAX`                                                                                                         | `10`              | Verbindungen pro Instanz                                                                                                                 |
| `MISE_MIGRATIONS`                                                                                                           | `auto`            | `auto`: Migrationen beim Start; `skip`: separat ausführen                                                                                |
| `MISE_PUBLIC_URL`                                                                                                           | –                 | Öffentliche HTTPS-Adresse; **wichtig** hinter Reverse Proxy (CSRF, OAuth/MCP-Metadaten)                                                  |
| `MISE_TRUST_PROXY`                                                                                                          | `false`           | `X-Forwarded-*`-Header vertrauen (hinter Proxy/Ingress auf `true`)                                                                       |
| `MISE_REGISTRATION`                                                                                                         | `invite`          | `open` · `invite` · `closed` – das erste Konto ist immer erlaubt und wird Administrator                                                  |
| `MISE_AUTH_LOCAL_ENABLED`                                                                                                   | `true`            | Lokale Anmeldung mit E-Mail/Passwort                                                                                                     |
| `MISE_SESSION_MAX_AGE_DAYS` / `MISE_SESSION_IDLE_DAYS`                                                                      | `30` / `14`       | Sitzungsdauer                                                                                                                            |
| `MISE_STORAGE`                                                                                                              | `local`           | Bildspeicher: `local` (Dateisystem) oder `s3`                                                                                            |
| `MISE_MEDIA_PATH`                                                                                                           | `/app/data/media` | Verzeichnis für `local` (im Image vorgegeben; als Volume einhängen)                                                                      |
| `MISE_S3_ENDPOINT`, `MISE_S3_REGION`, `MISE_S3_BUCKET`, `MISE_S3_PREFIX`                                                    | –                 | S3-Ziel; Endpoint leer = AWS S3                                                                                                          |
| `MISE_S3_ACCESS_KEY_ID`, `MISE_S3_SECRET_ACCESS_KEY`                                                                        | –                 | Zugangsdaten (Pflicht bei `s3`)                                                                                                          |
| `MISE_S3_FORCE_PATH_STYLE`                                                                                                  | `false`           | Pfad-URLs, für MinIO, Garage, Ceph meist `true`                                                                                          |
| `MISE_S3_REDIRECT`                                                                                                          | `false`           | `true`: Browser laden Bilder direkt über kurzlebige signierte URLs (Bucket muss für Browser erreichbar sein)                             |
| `MISE_MEDIA_IMPORT_ALLOW_PRIVATE`                                                                                           | `false`           | Bildimport von privaten Netzadressen erlauben (nur für vertrauenswürdige interne Bildserver)                                             |
| `MISE_MEDIA_GC`                                                                                                             | `true`            | `false` deaktiviert das Aufräumen nicht verwendeter Uploads (älter als 24 h, alle 6 h)                                                   |
| `MISE_VALKEY_URL`                                                                                                           | –                 | Optional: `redis://…` / `rediss://…` eines Valkey-(oder Redis-)Servers für Rate Limits über alle Instanzen                               |
| `MISE_VALKEY_HOST`, `MISE_VALKEY_PORT`, `MISE_VALKEY_USERNAME`, `MISE_VALKEY_PASSWORD`, `MISE_VALKEY_DB`, `MISE_VALKEY_TLS` | –                 | Alternative zu `MISE_VALKEY_URL` (z. B. aus Kubernetes-Secrets)                                                                          |
| `MISE_VALKEY_PREFIX`                                                                                                        | `mise:`           | Schlüsselpräfix, wenn sich mehrere Anwendungen eine Valkey-Instanz teilen                                                                |
| `MISE_RATE_LIMIT_MULTIPLIER`                                                                                                | `1`               | Multipliziert alle Rate Limits (Login, Registrierung, Uploads, MCP), z. B. wenn viele Personen über eine gemeinsame IP-Adresse zugreifen |

Ungültige Werte führen zu einem Abbruch beim Start mit verständlicher Meldung. Health-Probes: `GET /api/health/live` und `GET /api/health/ready` (503, bis Migrationen abgeschlossen sind).

## Docker

```bash
docker run -d --name mise -p 3000:3000 \
  -e DATABASE_URL='postgres://mise:secret@db:5432/mise' \
  -e MISE_PUBLIC_URL='https://mise.example.com' -e MISE_TRUST_PROXY=true \
  ghcr.io/lucas-gruber/mise:<version>
```

Das Image (linux/amd64, linux/arm64) läuft als Nicht-Root-Benutzer, enthält keine Entwicklungsabhängigkeiten, hat einen Healthcheck und beendet sich bei `SIGTERM` geordnet. Separate Migration: `docker run --rm -e DATABASE_URL=… ghcr.io/…/mise:<version> node .output/server/migrate.ts`. Bilder liegen unter `/app/data/media` – dort ein Volume einhängen (`-v mise-media:/app/data/media`) oder `MISE_STORAGE=s3` verwenden.

## Docker Compose

Die Datei [`compose.yaml`](../compose.yaml) und [`.env.example`](../.env.example) liegen im Repository und jedem Release bei.

```bash
cp .env.example .env    # POSTGRES_PASSWORD und MISE_PUBLIC_URL setzen
docker compose --profile builtin-postgres up -d   # mit eingebautem PostgreSQL
docker compose up -d mise                          # nur Mise, externe DB über DATABASE_URL in .env
```

Mise hinter einem Reverse Proxy (Caddy, Traefik, nginx) mit HTTPS betreiben; `MISE_PUBLIC_URL` und `MISE_TRUST_PROXY=true` setzen. Der Proxy muss Uploads bis 16 MB zulassen (nginx: `client_max_body_size 16m`). Bilder liegen im Volume `media`; für S3 `MISE_STORAGE=s3` und die `MISE_S3_*`-Variablen in `.env` setzen.

## Kubernetes / Helm / Rancher

Siehe [`charts/mise/README.md`](../charts/mise/README.md) und die Beispiele unter `charts/mise/examples/` (Standalone, externes PostgreSQL, CloudNativePG, Ingress/TLS, Hochverfügbarkeit).

```bash
helm install mise oci://ghcr.io/lucas-gruber/charts/mise --version <version> -n mise --create-namespace -f values.yaml
```

- **Interne Datenbank:** vom Chart verwaltetes PostgreSQL-StatefulSet (offizielles Image), Passwort wird generiert und bei Upgrades beibehalten.
- **Externe Datenbank / CloudNativePG:** Host + Secret oder vollständige URL aus einem bestehenden Secret (`postgresql.external.urlKey`, z. B. `uri` aus `<cluster>-app`).
- **Migrationen:** beim Start (Standard, mehrere Replikate sind durch einen PostgreSQL-Advisory-Lock abgesichert) oder als Helm-Hook-Job (`mise.migrations.mode=job`, nur mit externer DB).
- **Bilder:** `storage.type=local` legt ein PVC an (`/app/data/media`). Mit `ReadWriteOnce` ist nur ein Replikat möglich (Rollout per `Recreate`); für mehrere Replikate `ReadWriteMany` oder `storage.type=s3` (Zugangsdaten bevorzugt über `storage.s3.existingSecret`). Ungültige Kombinationen lehnt das Chart ab. Ingress-Controller müssen Uploads bis 16 MB erlauben (ingress-nginx: Annotation `nginx.ingress.kubernetes.io/proxy-body-size: 16m`).
- **Valkey:** `valkey.mode=builtin` (kleine Valkey-Instanz ohne Persistenz, Passwort wird erzeugt), `external` (Host, Port, TLS, Passwort aus Secret) oder `none`. Valkey speichert nur kurzlebige Zähler für Rate Limits; Schlüssel werden gehasht. Ist Valkey nicht erreichbar, zählt Mise vorübergehend pro Instanz weiter, und `/api/health/ready` meldet `valkey: unavailable`, ohne die Instanz aus dem Load Balancer zu nehmen.
- **Mehrere Replikate:** funktionieren mit jeder Datenbankvariante, mit S3 bzw. einem ReadWriteMany-Volume für Bilder und mit Valkey für gemeinsame Rate Limits (ohne Valkey zählt jede Replik für sich).
- **Upgrade von 0.1.0-rc.1:** Der Selector des Mise-Deployments wurde korrigiert (er überschnitt sich mit den PostgreSQL-/Valkey-Pods). Da Selektoren unveränderlich sind, vor dem Upgrade einmalig `kubectl -n <namespace> delete deployment <release>-mise` ausführen (Daten bleiben erhalten; kurze Downtime).
- **Rancher:** `questions.yml` bietet die wichtigsten Einstellungen als Formular. Passwortfelder in Rancher sind keine sichere Secret-Verwaltung – für Produktion bestehende Kubernetes-Secrets verwenden.
- **Getestet:** Das Chart wird in CI gelintet und mit allen Beispielen sowie den Rancher-Standardwerten gerendert (`pnpm chart:check`). Eine Installation in einen echten Cluster ist noch nicht Teil der CI.

## Single Sign-On (OpenID Connect)

Optional und standardmäßig aus. Mise bleibt ohne Identity Provider vollständig nutzbar; die Anmeldung des MCP-Servers (ChatGPT) ist davon unabhängig.

1. Beim Provider einen OAuth2-/OpenID-Client („confidential“, Authorization Code) anlegen. **Redirect-URI:** `https://<deine-domain>/api/v1/auth/oidc/callback`. Scopes `openid profile email` (für Gruppen ggf. zusätzlich einen Gruppen-Scope bzw. -Mapper).
2. Mise konfigurieren (Helm: `mise.auth.oidc.*`, siehe `charts/mise/examples/oidc.yaml`; Compose/Docker: Umgebungsvariablen):

| Variable                                                    | Standard                                           | Bedeutung                                                                                                                                                                             |
| ----------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MISE_OIDC_ENABLED`                                         | `false`                                            | SSO einschalten                                                                                                                                                                       |
| `MISE_OIDC_ISSUER_URL`                                      | –                                                  | Issuer, Discovery über `<issuer>/.well-known/openid-configuration` (z. B. Authentik `https://auth.example.org/application/o/mise/`, Keycloak `https://kc.example.org/realms/<realm>`) |
| `MISE_OIDC_CLIENT_ID` / `MISE_OIDC_CLIENT_SECRET`           | –                                                  | Client-Zugangsdaten (Secret leer = öffentlicher Client mit PKCE)                                                                                                                      |
| `MISE_OIDC_PROVIDER_NAME`                                   | `Single Sign-On`                                   | Beschriftung „Mit … anmelden“                                                                                                                                                         |
| `MISE_OIDC_SCOPES`                                          | `openid profile email`                             | muss `openid` enthalten                                                                                                                                                               |
| `MISE_OIDC_AUTO_PROVISION`                                  | `false`                                            | unbekannte Identitäten erhalten beim ersten Login automatisch ein Konto                                                                                                               |
| `MISE_OIDC_LINK_VERIFIED_EMAIL`                             | `false`                                            | unbekannte Identität mit bestehendem Konto gleicher, **vom Provider bestätigter** E-Mail verknüpfen                                                                                   |
| `MISE_OIDC_ALLOWED_GROUPS`                                  | –                                                  | nur Mitglieder dieser Gruppen (kommagetrennt) dürfen sich anmelden                                                                                                                    |
| `MISE_OIDC_ADMIN_GROUPS`                                    | –                                                  | Mitglieder werden Administrator, alle anderen Benutzer (der letzte aktive Administrator wird nie herabgestuft)                                                                        |
| `MISE_OIDC_CLAIM_USERNAME` / `_NAME` / `_EMAIL` / `_GROUPS` | `preferred_username` / `name` / `email` / `groups` | Claim-Zuordnung; verschachtelt möglich, z. B. `realm_access.roles` (Keycloak)                                                                                                         |
| `MISE_AUTH_LOCAL_ENABLED`                                   | `true`                                             | `false` = nur noch SSO (Start wird verweigert, wenn SSO nicht aktiv ist)                                                                                                              |

**Verknüpfung:** Konten werden über die stabile Provider-Identität (Issuer + `sub`) zugeordnet, nie allein über die E-Mail. Bestehende Konten verknüpfen ihre SSO-Anmeldung im Profil („Mit … verknüpfen“). Die letzte Anmeldemöglichkeit eines Kontos lässt sich nicht trennen. Auf einer frischen Installation mit ausschließlich SSO wird das erste Konto Administrator.

**Getestet** wird der vollständige Ablauf in den End-to-End-Tests gegen einen echten OpenID-Provider (`oidc-provider`); mit Authentik, Keycloak, Zitadel und Authelia im Einzelnen ist Mise noch nicht erprobt – das Verfahren ist standardkonform (Authorization Code + PKCE, Discovery, Nonce).

**Wiederherstellung bei fehlerhafter SSO-Konfiguration:** `MISE_AUTH_LOCAL_ENABLED=true` setzen (Helm: `mise.auth.localEnabled=true`) und neu starten; ein Administrator ohne Passwort erhält eines über die Admin-CLI (`reset-password`, siehe unten).

## Backup und Wiederherstellung

**PostgreSQL** enthält alle Daten (Konten, Rezepte, Kochbücher, Einkaufslisten).

```bash
# Compose (eingebaute DB)
docker compose exec postgres pg_dump -U mise -Fc mise > mise-$(date +%F).dump
docker compose exec -T postgres pg_restore -U mise -d mise --clean --if-exists < mise-2026-01-01.dump

# Kubernetes (eingebaute DB)
kubectl -n mise exec statefulset/mise-postgresql -- pg_dump -U mise -Fc mise > mise.dump
```

Bei externen Clustern die dortigen Backup-Mechanismen nutzen (z. B. CloudNativePG mit Barman/Object Store).

**Bilder** liegen getrennt von der Datenbank und müssen zusammen mit ihr gesichert werden (Datenbank zuerst, dann Bilder – nicht mehr referenzierte Dateien räumt Mise später selbst auf):

```bash
# Compose (Volume "media")
docker run --rm -v mise_media:/data -v "$PWD":/backup alpine tar czf /backup/mise-media.tgz -C /data .
# S3: Versionierung/Replikation des Buckets oder z. B. `rclone sync`
```

**Wechsel interne → externe Datenbank:** Dump erstellen, in die externe DB einspielen, `postgresql.mode=external` setzen und upgraden.

## Updates

- **Server-Update:** neues Image bzw. `helm upgrade` mit neuer Chart-Version. Ausstehende Migrationen laufen automatisch (Startup) oder im Hook-Job.
- **Rollbacks:** Migrationen sind vorwärtsgerichtet. Ein Rollback auf eine ältere App-Version ist nur sicher, wenn die neuere Version keine inkompatiblen Schemaänderungen enthielt; im Zweifel vorher Backup einspielen.
- **Fehlgeschlagenes Deployment:** `kubectl logs` des Pods bzw. Migrations-Jobs prüfen; Migrationen laufen in einer Transaktion und hinterlassen keinen halben Zustand.
- **PWA-Update ≠ Server-Update:** Die App im Browser/auf dem iPhone zeigt nach einem Server-Update einen Hinweis und lädt die neue Oberfläche erst nach Bestätigung. Ein Frontend-Update aktualisiert niemals den Server.

## Administrativer Notfallzugang

Mise funktioniert ohne externen Identity Provider (SSO ist optional, siehe oben). Das erste Konto wird Administrator; weitere Administratoren können über Einladungen mit Admin-Rolle angelegt werden. Für Notfälle (z. B. der einzige Administrator hat sein Passwort vergessen) gibt es eine **Admin-CLI**, die direkt auf der Datenbank arbeitet. Der Mise-Server muss dafür nicht laufen; die Datenbankverbindung wird wie beim Server über `DATABASE_URL` bzw. `DATABASE_HOST`/`…` konfiguriert.

```bash
# Docker Compose
docker compose exec mise node .output/server/admin.ts reset-password ada@example.com
# Kubernetes
kubectl -n mise exec deploy/mise -- node .output/server/admin.ts reset-password ada@example.com
# Entwicklung
pnpm admin reset-password ada@example.com
```

| Befehl                                                                         | Wirkung                                                                                                                                                                   |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list-users [--admins]`                                                        | Konten auflisten                                                                                                                                                          |
| `reset-password <E-Mail\|Benutzername> [--password-stdin] [--no-force-change]` | Erzeugt ein zufälliges Passwort und gibt es einmal aus (oder liest es von stdin), meldet alle Sitzungen ab. Beim nächsten Login muss ein eigenes Passwort gewählt werden. |
| `set-role <E-Mail\|Benutzername> <admin\|user>`                                | Rolle ändern; der letzte aktive Administrator kann nicht herabgestuft werden                                                                                              |
| `set-status <E-Mail\|Benutzername> <active\|disabled>`                         | Konto sperren oder entsperren; Sperren meldet alle Sitzungen ab; der letzte aktive Administrator kann nicht gesperrt werden                                               |

Solange nach einem Reset ein neues Passwort gewählt werden muss, lehnt der Server mit dieser Sitzung alle anderen API-Aufrufe ab (`403`, `reason: password_change_required`); die App führt direkt zum Passwortwechsel im Profil. Bestehende API-Tokens des Kontos bleiben gültig – bei Verdacht auf Missbrauch im Profil widerrufen. Alle CLI-Aktionen werden im Audit-Log festgehalten (`admin_cli.*`).
