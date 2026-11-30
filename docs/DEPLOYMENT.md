# Mise – Betrieb und Deployment

Mise ist vollständig selbst hostbar. Benötigt wird nur **PostgreSQL ≥ 15** (mit der Erweiterung `pg_trgm`, auf verwalteten Clustern meist verfügbar). Es gibt keine Abhängigkeiten zu Cloud- oder KI-Diensten.

> **Stand:** Docker, Docker Compose und Helm/Kubernetes sind umgesetzt. **Noch nicht umgesetzt:** Valkey, Medien-/Bildspeicher (Local Storage/S3) und OIDC-SSO. Die zugehörigen Konfigurationen werden erst angeboten, wenn die Funktionen existieren (siehe [`ROADMAP.md`](ROADMAP.md)).

## Konfiguration (Umgebungsvariablen)

| Variable                                                                                                    | Standard    | Bedeutung                                                                                                      |
| ----------------------------------------------------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                                              | –           | PostgreSQL-URL, z. B. `postgres://mise:…@db:5432/mise?sslmode=require`                                         |
| `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_SSLMODE` | –           | Alternative zu `DATABASE_URL` (z. B. aus Kubernetes-Secrets); Sonderzeichen im Passwort werden korrekt kodiert |
| `DATABASE_MIGRATION_URL`                                                                                    | –           | Direkte Verbindung für Migrationen (nötig, wenn `DATABASE_URL` auf PgBouncer im Transaction-Pooling zeigt)     |
| `DATABASE_POOL_MAX`                                                                                         | `10`        | Verbindungen pro Instanz                                                                                       |
| `MISE_MIGRATIONS`                                                                                           | `auto`      | `auto`: Migrationen beim Start; `skip`: separat ausführen                                                      |
| `MISE_PUBLIC_URL`                                                                                           | –           | Öffentliche HTTPS-Adresse; **wichtig** hinter Reverse Proxy (CSRF, OAuth/MCP-Metadaten)                        |
| `MISE_TRUST_PROXY`                                                                                          | `false`     | `X-Forwarded-*`-Header vertrauen (hinter Proxy/Ingress auf `true`)                                             |
| `MISE_REGISTRATION`                                                                                         | `invite`    | `open` · `invite` · `closed` – das erste Konto ist immer erlaubt und wird Administrator                        |
| `MISE_AUTH_LOCAL_ENABLED`                                                                                   | `true`      | Lokale Anmeldung mit E-Mail/Passwort                                                                           |
| `MISE_SESSION_MAX_AGE_DAYS` / `MISE_SESSION_IDLE_DAYS`                                                      | `30` / `14` | Sitzungsdauer                                                                                                  |

Ungültige Werte führen zu einem Abbruch beim Start mit verständlicher Meldung. Health-Probes: `GET /api/health/live` und `GET /api/health/ready` (503, bis Migrationen abgeschlossen sind).

## Docker

```bash
docker run -d --name mise -p 3000:3000 \
  -e DATABASE_URL='postgres://mise:secret@db:5432/mise' \
  -e MISE_PUBLIC_URL='https://mise.example.com' -e MISE_TRUST_PROXY=true \
  ghcr.io/lucas-gruber/mise:<version>
```

Das Image (linux/amd64, linux/arm64) läuft als Nicht-Root-Benutzer, enthält keine Entwicklungsabhängigkeiten, hat einen Healthcheck und beendet sich bei `SIGTERM` geordnet. Separate Migration: `docker run --rm -e DATABASE_URL=… ghcr.io/…/mise:<version> node .output/server/migrate.ts`.

## Docker Compose

Die Datei [`compose.yaml`](../compose.yaml) und [`.env.example`](../.env.example) liegen im Repository und jedem Release bei.

```bash
cp .env.example .env    # POSTGRES_PASSWORD und MISE_PUBLIC_URL setzen
docker compose --profile builtin-postgres up -d   # mit eingebautem PostgreSQL
docker compose up -d mise                          # nur Mise, externe DB über DATABASE_URL in .env
```

Mise hinter einem Reverse Proxy (Caddy, Traefik, nginx) mit HTTPS betreiben; `MISE_PUBLIC_URL` und `MISE_TRUST_PROXY=true` setzen.

## Kubernetes / Helm / Rancher

Siehe [`charts/mise/README.md`](../charts/mise/README.md) und die Beispiele unter `charts/mise/examples/` (Standalone, externes PostgreSQL, CloudNativePG, Ingress/TLS, Hochverfügbarkeit).

```bash
helm install mise oci://ghcr.io/lucas-gruber/charts/mise --version <version> -n mise --create-namespace -f values.yaml
```

- **Interne Datenbank:** vom Chart verwaltetes PostgreSQL-StatefulSet (offizielles Image), Passwort wird generiert und bei Upgrades beibehalten.
- **Externe Datenbank / CloudNativePG:** Host + Secret oder vollständige URL aus einem bestehenden Secret (`postgresql.external.urlKey`, z. B. `uri` aus `<cluster>-app`).
- **Migrationen:** beim Start (Standard, mehrere Replikate sind durch einen PostgreSQL-Advisory-Lock abgesichert) oder als Helm-Hook-Job (`mise.migrations.mode=job`, nur mit externer DB).
- **Mehrere Replikate:** funktionieren mit jeder Datenbankvariante. Rate Limits (Login, MCP) werden derzeit pro Replik gezählt.
- **Rancher:** `questions.yml` bietet die wichtigsten Einstellungen als Formular. Passwortfelder in Rancher sind keine sichere Secret-Verwaltung – für Produktion bestehende Kubernetes-Secrets verwenden.
- **Getestet:** Das Chart wird in CI gelintet und mit allen Beispielen sowie den Rancher-Standardwerten gerendert (`pnpm chart:check`). Eine Installation in einen echten Cluster ist noch nicht Teil der CI.

## Backup und Wiederherstellung

**PostgreSQL** enthält alle Daten (Konten, Rezepte, Kochbücher, Einkaufslisten).

```bash
# Compose (eingebaute DB)
docker compose exec postgres pg_dump -U mise -Fc mise > mise-$(date +%F).dump
docker compose exec -T postgres pg_restore -U mise -d mise --clean --if-exists < mise-2026-01-01.dump

# Kubernetes (eingebaute DB)
kubectl -n mise exec statefulset/mise-postgresql -- pg_dump -U mise -Fc mise > mise.dump
```

Bei externen Clustern die dortigen Backup-Mechanismen nutzen (z. B. CloudNativePG mit Barman/Object Store). Medien-Backups werden relevant, sobald Bilder unterstützt werden.

**Wechsel interne → externe Datenbank:** Dump erstellen, in die externe DB einspielen, `postgresql.mode=external` setzen und upgraden.

## Updates

- **Server-Update:** neues Image bzw. `helm upgrade` mit neuer Chart-Version. Ausstehende Migrationen laufen automatisch (Startup) oder im Hook-Job.
- **Rollbacks:** Migrationen sind vorwärtsgerichtet. Ein Rollback auf eine ältere App-Version ist nur sicher, wenn die neuere Version keine inkompatiblen Schemaänderungen enthielt; im Zweifel vorher Backup einspielen. Startet eine Instanz mit einem Schema, das neuer ist als erwartet, wird das im Log gemeldet.
- **Fehlgeschlagenes Deployment:** `kubectl logs` des Pods bzw. Migrations-Jobs prüfen; Migrationen laufen in einer Transaktion und hinterlassen keinen halben Zustand.
- **PWA-Update ≠ Server-Update:** Die App im Browser/auf dem iPhone zeigt nach einem Server-Update einen Hinweis und lädt die neue Oberfläche erst nach Bestätigung. Ein Frontend-Update aktualisiert niemals den Server.

## Administrativer Notfallzugang

Mise funktioniert ohne externen Identity Provider. Das erste Konto wird Administrator; weitere Administratoren können über Einladungen mit Admin-Rolle angelegt werden. Ein Kommandozeilen-Werkzeug zum Zurücksetzen von Passwörtern ist geplant (siehe Roadmap); bis dahin kann ein Administrator in der Datenbank über `password_credentials` nur mit einem neu erzeugten argon2id-Hash eingreifen.
