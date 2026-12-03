# Mise – Versionierung und Releases

App und Helm-Chart werden **gemeinsam** versioniert (SemVer, inkl. Vorabversionen wie `1.2.0-rc.1`).

## Version ändern

```bash
pnpm release:version            # aktuelle Version anzeigen
pnpm release:version patch      # 1.2.3 → 1.2.4  (1.2.4-rc.1 → 1.2.4)
pnpm release:version minor      # 1.2.3 → 1.3.0
pnpm release:version major      # 1.2.3 → 2.0.0
pnpm release:version prerelease # 1.2.3 → 1.2.4-rc.0, 1.2.4-rc.0 → 1.2.4-rc.1 (--preid beta möglich)
pnpm release:version 1.5.0-rc.1 # explizite Version
pnpm release:version minor --dry-run
```

Aktualisiert `package.json` (`version`) und `charts/mise/Chart.yaml` (`version`, `appVersion`). Das Skript prüft vorher die Konsistenz der Dateien, verweigert Downgrades (`--allow-downgrade` zum bewussten Überschreiben), schreibt alle Dateien atomar und **committet, taggt und pusht nicht**. Abhängigkeiten und Lockfile bleiben unverändert.

## Release erstellen

```bash
pnpm release:version minor
git commit -am "chore(release): v1.3.0"
git tag v1.3.0
git push && git push origin v1.3.0
```

Nur das Pushen eines gültigen Versionstags (`X.Y.Z`, `vX.Y.Z`, `vX.Y.Z-rc.1` …) startet `.github/workflows/release.yml`:

1. **Preflight:** Tag ist SemVer; Tag = `package.json` = Chart-`version` = Chart-`appVersion`; Projektidentität (`mise`).
2. **Qualitätsprüfungen** (gleicher Workflow wie CI): eingefrorene Lockfile-Installation, Formatierung, Linting, TypeScript, Unit- und Integrationstests (PostgreSQL), App-/PWA-Build, Migrationen auf leerer DB, Schema-Drift, End-to-End-Tests (iPhone + Desktop), Docker-Build, Helm-Lint/-Rendering aller Beispiele und Rancher-Defaults, Konsistenz von `questions.yml`.
3. **Container-Image** `ghcr.io/<owner>/<repo>:<version>` für linux/amd64 + linux/arm64 (jede Plattform nativ auf eigenem Runner gebaut, keine Emulation, danach zu einem Multi-Arch-Manifest zusammengeführt) mit OCI-Labels, SBOM und Build-Provenance (Attestation). `latest` und `<major>.<minor>` werden **nur bei stabilen Releases** gesetzt.
4. **Helm-Chart:** `helm package`, SHA-256-Prüfsumme, Push nach `oci://ghcr.io/<owner>/charts/mise`.
5. **GitHub-Release** als Entwurf mit Assets (`mise-<version>.tgz`, `.sha256`, `compose.yaml` mit fest gepinnter Image-Version, `env.example`, Image-Digest); veröffentlicht wird erst, wenn alle Schritte erfolgreich waren. Vorabversionen werden als Pre-Release markiert.
6. **Helm-Repository** (`index.yaml` im Branch `gh-pages`) für Rancher und klassische `helm repo add`-Nutzung; der Index wird zusammengeführt, nie ersetzt.

Veröffentlichungen laufen serialisiert (`concurrency: release`). Fehlgeschlagene Jobs können erneut gestartet werden: bereits vorhandene, identische Assets bleiben erhalten; ein Asset gleichen Namens mit anderem Inhalt bricht den Lauf ab, statt still zu überschreiben.

## Einmalige Einrichtung im GitHub-Repository

- **Actions-Berechtigungen:** _Settings → Actions → General → Workflow permissions_ auf „Read and write“ (oder die in den Workflows deklarierten Berechtigungen zulassen). Verwendet wird ausschließlich `GITHUB_TOKEN`.
- **Pakete:** Nach dem ersten Release das Paket `mise` und `charts/mise` in GHCR auf _public_ stellen, falls die Installation ohne Anmeldung möglich sein soll.
- **GitHub Pages** (für Rancher/klassisches Helm-Repository): _Settings → Pages → Branch `gh-pages` / root_. Danach:
  ```bash
  helm repo add mise https://<owner>.github.io/<repo>
  ```
  In Rancher: _Apps → Repositories → Create_ mit dieser URL.

## Installation eines Releases

- OCI: `helm install mise oci://ghcr.io/<owner>/charts/mise --version <version>`
- Heruntergeladenes Chart: `helm install mise ./mise-<version>.tgz` (Prüfsumme mit `sha256sum -c mise-<version>.tgz.sha256` prüfen)
- Rancher: Repository wie oben hinzufügen, App „Mise“ installieren
- Docker Compose: `compose.yaml` und `env.example` aus dem Release verwenden

## Hinweis zum aktuellen Stand

Die Workflows wurden mit `actionlint` geprüft; die einzelnen Schritte (Build, Tests, Chart-Prüfungen, Docker-Build) wurden lokal ausgeführt. Ein vollständiger Release-Lauf auf GitHub ist noch nicht erfolgt – der erste Tag ist zugleich der erste echte Test der Pipeline.
